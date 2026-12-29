"""Hexagon layouts: one hexagon per million people at each time step, matched from step to step.

Run directly to write web/public/data/layout.json and layout.bin.gz (see data/FORMAT.md), and a build report.
"""

import gzip
import json
import math
import os
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from scipy.optimize import linear_sum_assignment, linprog
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree

import population
from cartogram import Shapes, cartogram
from paths import OUT, ROOT

PEOPLE_PER_HEX = 1_000_000
# Hexagons are pointy-top with circumradius 1. Axial (q, r) sits at x = sqrt(3) (q + r/2), y = -1.5 r.
HEX_AREA = 1.5 * math.sqrt(3)
PIXELS = 5  # raster pixels per unit length
SHADES = 6
KEEP_BONUS = 0.2  # a country that already has a rounded-up hexagon keeps it unless another is clearly ahead


def step_years(years):
    return [y for y in years if y <= 1800 or (y <= 1950 and y % 10 == 0) or (y > 1950 and y % 5 == 0)]


def share_out(quota, total, held=None):
    """Whole hexagons per country adding up to `total`, by largest remainder.

    `quota` is people / PEOPLE_PER_HEX. Where every country is far below one hexagon, continents are shared out
    first, so that a hexagon stands for its part of the world.
    """
    seats = np.floor(quota).astype(int)
    rest = quota - seats + (KEEP_BONUS * (held > seats) if held is not None else 0)
    left = total - seats.sum()
    if left < 0:
        raise ValueError("more whole hexagons than people")
    seats[np.argsort(-rest, kind="stable")[:left]] += 1
    return seats


def allocate(quota, continent, total, held=None):
    n = continent.max() + 1
    by_continent = np.bincount(continent, quota, n)
    by_continent *= total / by_continent.sum()
    held_c = None if held is None else np.bincount(continent, held, n)
    seats_c = share_out(by_continent, total, held_c)
    seats = np.zeros(len(quota), int)
    for c in range(n):
        members = np.flatnonzero(continent == c)
        q = quota[members]
        if q.sum() > 0:
            q = q * min(1, seats_c[c] / q.sum())
            seats[members] = share_out(q, seats_c[c], None if held is None else held[members])
    return seats


def hex_centre(q, r):
    q, r = np.asarray(q), np.asarray(r)
    return np.stack([math.sqrt(3) * (q + r / 2), -1.5 * r], axis=-1)


def nearest_hex(p):
    r = -p[..., 1] / 1.5
    q = p[..., 0] / math.sqrt(3) - r / 2
    s = -q - r
    rq, rr, rs = np.rint(q), np.rint(r), np.rint(s)
    dq, dr, ds = abs(rq - q), abs(rr - r), abs(rs - s)
    rq = np.where((dq > dr) & (dq > ds), -rr - rs, rq)
    rr = np.where((dr >= dq) & (dr > ds), -rq - rs, rr)
    return rq.astype(int), rr.astype(int)


def fill(shapes, points, seats, extra_reach=0):
    """Give each country exactly `seats` lattice cells, as close to its shape as possible. Returns (country, q, r)."""
    lo = points.min(axis=0) - 6
    size = np.ceil((points.max(axis=0) + 6 - lo) * PIXELS).astype(int)
    image = shapes.raster(points, lambda p: (p - lo) * PIXELS, tuple(int(v) for v in size))
    yy, xx = np.nonzero(image)
    owner = image[yy, xx] - 1
    where = np.stack([xx, yy], axis=1) / PIXELS + lo
    q, r = nearest_hex(where)

    span = 2048
    keys, inverse = np.unique(((q + span // 2) * span + r + span // 2) * len(seats) + owner, return_inverse=True)
    overlap = np.bincount(inverse) / (HEX_AREA * PIXELS**2)
    pair_cell, pair_country = keys // len(seats), keys % len(seats)
    cost = {(c, k): 1 - min(1, o) for c, k, o in zip(pair_cell.tolist(), pair_country.tolist(), overlap.tolist()) if seats[k]}

    # Also offer every country the cells just around it, in case neighbours or rounding take its own.
    for k in np.flatnonzero(seats):
        mine = where[owner == k]
        if len(mine) == 0:
            a, b = next(s for s, o in zip(shapes.spans, shapes.owner) if o == k)
            mine = points[a:b]
        reach = 2.6 + extra_reach + 1.2 * math.sqrt(seats[k] / math.pi) * (seats[k] < 30)
        base_q, base_r = nearest_hex(mine)
        cells = np.unique(np.stack([base_q, base_r], axis=1), axis=0)
        d = int(math.ceil(reach / 1.5))
        ring = np.array([(a, b) for a in range(-d, d + 1) for b in range(-d, d + 1) if abs(a + b) <= d])
        near = np.unique((cells[:, None] + ring[None]).reshape(-1, 2), axis=0)
        # A country with few hexagons keeps them around its middle instead of on scattered islands.
        middle = np.median(mine, axis=0) if seats[k] < 4 else None
        distance, _ = cKDTree(mine).query(hex_centre(near[:, 0], near[:, 1]))
        for (a, b), dist in zip(near.tolist(), distance.tolist()):
            key = ((a + span // 2) * span + b + span // 2, int(k))
            c = cost.get(key, 1 + dist * dist)
            if middle is not None:
                x, y = math.sqrt(3) * (a + b / 2), -1.5 * b
                c += 0.15 * math.hypot(x - middle[0], y - middle[1])
            cost[key] = c

    pairs = np.array(list(cost))
    cells, cell_row = np.unique(pairs[:, 0], return_inverse=True)
    n = len(pairs)
    column = np.arange(n)
    result = linprog(
        np.fromiter(cost.values(), float, n),
        A_ub=coo_matrix((np.ones(n), (cell_row, column))).tocsr(),
        b_ub=np.ones(len(cells)),
        A_eq=coo_matrix((np.ones(n), (pairs[:, 1], column)), shape=(len(seats), n)).tocsr(),
        b_eq=seats,
        bounds=(0, 1),
        method="highs-ds",
    )
    if result.status == 2 and extra_reach < 12:
        # Squeezed between neighbours: look further out.
        return fill(shapes, points, seats, extra_reach + 3)
    if not result.success:
        raise RuntimeError(result.message)
    chosen = pairs[result.x > 0.5]
    order = np.lexsort((chosen[:, 0], chosen[:, 1]))
    chosen = chosen[order]
    return np.stack([chosen[:, 1], chosen[:, 0] // span - span // 2, chosen[:, 0] % span - span // 2], axis=1)


AROUND = ((1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1))


def close_holes(layout):
    """Fill single empty cells inside the land by moving in a loose hexagon from the edge of a bordering country."""
    at = {(q, r): k for k, q, r in layout.tolist()}

    def neighbours(cell):
        return [at[n] for dq, dr in AROUND if (n := (cell[0] + dq, cell[1] + dr)) in at]

    candidates = {(q + dq, r + dr) for q, r in at for dq, dr in AROUND} - set(at)
    for hole in sorted(candidates):
        around = neighbours(hole)
        if len(around) < 5:
            continue
        best = None
        for k in sorted(set(around), key=lambda k: (-around.count(k), k)):
            own = [c for c, o in at.items() if o == k]
            if len(own) < 8:
                continue
            loose = min(own, key=lambda c: (len(neighbours(c)), math.dist(hex_centre(*c), hex_centre(*hole)), c))
            if len(neighbours(loose)) <= 3 and math.dist(hex_centre(*loose), hex_centre(*hole)) > 2:
                best = loose, k
                break
        if best:
            del at[best[0]]
            at[hole] = best[1]
    return np.array(sorted((k, q, r) for (q, r), k in at.items()))


_shapes = None


def layout_step(job):
    global _shapes
    _shapes = _shapes or Shapes()
    people, seats = job
    points = cartogram(_shapes, people) * math.sqrt(seats.sum() * HEX_AREA)
    return close_holes(fill(_shapes, points, seats))


def match(job):
    """For each country, pair hexagons of two steps so that they travel least, measured on maps of equal size.

    Returns, for each hexagon of the later step, its index in the earlier one, or -1 if it is new.
    """
    before, after = job
    back = np.full(len(after), -1)
    pa = hex_centre(before[:, 1], before[:, 2]) / math.sqrt(len(before))
    pb = hex_centre(after[:, 1], after[:, 2]) / math.sqrt(len(after))
    for k in np.intersect1d(before[:, 0], after[:, 0]):
        a, b = np.flatnonzero(before[:, 0] == k), np.flatnonzero(after[:, 0] == k)
        d = ((pa[a][:, None] - pb[b][None]) ** 2).sum(axis=2)
        i, j = linear_sum_assignment(d)
        back[b[j]] = a[i]
    return back


def build():
    years, world, countries = population.load()
    codes = Shapes().codes
    by_code = {c["code"]: i for i, c in enumerate(countries)}
    assert sorted(by_code) == codes
    steps = step_years(years)
    continent = np.array([c["continent"] for c in countries])
    jobs, held = [], None
    for y in steps:
        i = years.index(y)
        people = np.array([c["pop"][i] for c in countries])
        held = allocate(people / PEOPLE_PER_HEX, continent, round(world[i] / PEOPLE_PER_HEX), held)
        jobs.append((people, held))
    with ProcessPoolExecutor(max(1, os.cpu_count() - 3)) as pool:
        layouts = list(pool.map(layout_step, jobs[::-1]))[::-1]
        links = list(pool.map(match, zip(layouts[:-1], layouts[1:])))
    # Chain the links into slots: one slot is one hexagon for as long as it exists.
    slots = [np.arange(len(layouts[0]))]
    slot_country = layouts[0][:, 0].tolist()
    for layout, back in zip(layouts[1:], links):
        ids = np.where(back >= 0, slots[-1][back], -1)
        for h in np.flatnonzero(ids < 0):
            ids[h] = len(slot_country)
            slot_country.append(int(layout[h, 0]))
        slots.append(ids)
    return steps, codes, layouts, slots, np.array(slot_country)


def shades(layouts, n):
    """A small number per country, different from that of every country it ever touches, for telling them apart."""
    touching = [dict() for _ in range(n)]
    for layout in layouts:
        at = {(q, r): k for k, q, r in layout.tolist()}
        for (q, r), k in at.items():
            for dq, dr in ((1, 0), (0, 1), (1, -1)):
                other = at.get((q + dq, r + dr), k)
                if other != k:
                    touching[k][other] = touching[k].get(other, 0) + 1
                    touching[other][k] = touching[other].get(k, 0) + 1
    size = np.zeros(n)
    for layout in layouts:
        size += np.bincount(layout[:, 0], minlength=n)
    out = [None] * n
    for k in np.argsort(-size, kind="stable"):
        # The shade least used along its borders so far; ties spread the shades evenly.
        load = [0] * SHADES
        for other, length in touching[k].items():
            if out[other] is not None:
                load[out[other]] += length
        out[k] = min(range(SHADES), key=lambda c: (load[c], out.count(c)))
    return out


def export():
    steps, codes, layouts, slots, slot_country = build()
    assert len(slot_country) < 65536
    sorted_steps = [(s[o], l[o]) for s, l in zip(slots, layouts) for o in [np.argsort(s)]]
    columns = [
        slot_country.astype("<u2"),
        np.concatenate([s for s, _ in sorted_steps]).astype("<u2"),
        np.concatenate([l[:, 1] for _, l in sorted_steps]).astype("<i2"),
        np.concatenate([l[:, 2] for _, l in sorted_steps]).astype("<i2"),
    ]
    data = b"".join(c.tobytes() for c in columns)
    head = {
        "version": 1, "peoplePerHex": PEOPLE_PER_HEX, "countries": codes, "slots": len(slot_country),
        "shades": shades(layouts, len(codes)),
        "steps": steps, "counts": [len(l) for l in layouts],
    }
    (OUT / "layout.json").write_text(json.dumps(head, separators=(",", ":")))
    (OUT / "layout.bin.gz").write_bytes(gzip.compress(data, 9, mtime=0))
    travel = []
    for (sa, la), (sb, lb) in zip(sorted_steps[:-1], sorted_steps[1:]):
        _, i, j = np.intersect1d(sa, sb, return_indices=True)
        pa = hex_centre(la[i, 1], la[i, 2]) * math.sqrt(len(lb) / len(la))
        travel.append(np.linalg.norm(pa - hex_centre(lb[j, 1], lb[j, 2]), axis=1) / math.sqrt(3))
    report = ["year  hexagons  new  gone  median move  99th percentile (hexagon widths)"]
    for k, y in enumerate(steps):
        if k == 0:
            report.append(f"{y:>6} {len(layouts[0]):>7}")
            continue
        both = len(np.intersect1d(slots[k - 1], slots[k]))
        t = travel[k - 1]
        report.append(f"{y:>6} {len(layouts[k]):>7} {len(slots[k]) - both:>5} {len(slots[k - 1]) - both:>5}"
                      f" {np.median(t) if len(t) else 0:>8.2f} {np.percentile(t, 99) if len(t) else 0:>8.2f}")
    (ROOT / "data" / "layout-report.txt").write_text("\n".join(report) + "\n")
    print(f"{len(steps)} steps, {len(slot_country)} slots, {(OUT / 'layout.bin.gz').stat().st_size:,} bytes")


if __name__ == "__main__":
    export()
