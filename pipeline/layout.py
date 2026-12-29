"""Hexagon layouts: one hexagon per million people at each time step, matched from step to step. Hexagons that stand for
fewer people are partly filled.

Run directly to write web/public/data/layout.json and layout.bin (see data/FORMAT.md), and a build report.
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
from cartogram import Shapes, home_grid, settle, sheet, steady
from paths import OUT, ROOT

PEOPLE_PER_HEX = 1_000_000
# Hexagons are pointy-top with circumradius 1. Axial (q, r) sits at x = sqrt(3) (q + r/2), y = -1.5 r.
HEX_AREA = 1.5 * math.sqrt(3)
PIXELS = 5  # raster pixels per unit length
SHADES = 6
OWN = 0.2  # millions a country needs for a hexagon of its own
POOLED = 0.1  # millions the rest of a continent needs for a last, partly filled hexagon
FULL = 0.95  # from here on a hexagon counts as full
STEADY = 1.6  # time steps over which the stretched maps are averaged
ANCHOR = 1970  # every map is held to this one, and layouts are built outwards from it, each holding on to the one before
HOLD = 0.8  # what it is worth to keep a hexagon where it was; a cell wholly outside its country costs 1 more than one inside
FAR = 4  # hexagon widths; rather than travel further inside its country, a hexagon goes and another appears
# Islands that must not touch another country, except the ones named.
ISLANDS = {"AUS": set(), "NZL": set(), "MDG": set(), "JPN": set(), "GBR": {"IRL"}}


def step_years(years):
    return [y for y in years if y <= 1800 or (y <= 1950 and y % 10 == 0) or (y > 1950 and y % 5 == 0)]


def allocate(millions, continent):
    """How many hexagons each country gets, how full its last one is, and which countries stand for their neighbours.

    From one million, a country gets full hexagons, rounded up or down. From OWN it gets one that is filled to match. Everyone
    else is pooled by continent, and the pool's hexagons go to its most populous countries, one each.
    """
    big = millions >= 1
    own = (millions >= OWN) & ~big
    seats = np.where(big, np.floor(millions), own).astype(int)
    fill = np.where(own, np.where(millions >= FULL, 1, millions), 1.0)
    pooled = np.zeros(len(millions), bool)
    for c in range(continent.max() + 1):
        # Round so that the large countries of a continent add up: the largest remainders go up.
        large = np.flatnonzero((continent == c) & big)
        short = round(millions[large].sum()) - seats[large].sum()
        seats[large[np.argsort(seats[large] - millions[large], kind="stable")[:short]]] += 1
        rest = np.flatnonzero((continent == c) & (seats == 0))
        people = millions[rest].sum()
        parts = [1.0] * int(people)
        last = people - int(people)
        if last >= POOLED:
            parts.append(1.0 if last >= FULL else last)
        for k, part in zip(rest[np.argsort(-millions[rest], kind="stable")], parts):
            seats[k], fill[k], pooled[k] = 1, part, True
    return seats, fill, pooled


def map_scale(hexagons):
    """Length of the map relative to one of unit land area. Small maps are spread out, so that seas stay open."""
    spread = 1 + 0.6 * np.clip(1 - math.log(hexagons / 10) / math.log(25), 0, 1)
    return math.sqrt(hexagons * HEX_AREA) * spread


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


def shift(a, b):
    """The lattice step (q, r) that lays most of cells `a` onto cells `b`. Both are arrays of (q, r)."""
    there = set(map(tuple, b.tolist()))
    move = hex_centre(b[:, 0], b[:, 1]).mean(axis=0) - hex_centre(a[:, 0], a[:, 1]).mean(axis=0)
    q, r = (int(v) for v in nearest_hex(move))

    def score(v):
        kept = sum((x + v[0], y + v[1]) in there for x, y in a.tolist())
        return -kept, math.dist(hex_centre(*v), move)

    return min(((q + i, r + j) for i in range(-3, 4) for j in range(-3, 4) if abs(i + j) <= 3), key=score)


def fill(shapes, points, seats, extra_reach=0, avoid=(), held=None):
    """Give each country exactly `seats` lattice cells, as close to its shape as possible. Returns (country, q, r).

    `held` is the layout of the neighbouring step. Each country moves as one block where it can, and changes at its edges.
    """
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

    if held is not None:
        # First lay each country's old block where it covers the new shape best, then make those cells cheap.
        old, options = {}, {}
        for k, a, b in held.tolist():
            old.setdefault(k, []).append((a, b))
        for (cell, k), c in cost.items():
            if k in old:
                options.setdefault(k, {})[(cell // span - span // 2, cell % span - span // 2)] = c
        for k, block in old.items():
            if k not in options:
                continue
            inside = np.array([c for c, v in options[k].items() if v < 0.5] or list(options[k]))
            move = hex_centre(inside[:, 0], inside[:, 1]).mean(axis=0) - hex_centre(*np.array(block).T).mean(axis=0)
            q0, r0 = (int(v) for v in nearest_hex(move))
            tries = [(q0 + i, r0 + j) for i in range(-2, 3) for j in range(-2, 3) if abs(i + j) <= 2]
            dq, dr = min(tries, key=lambda v: (sum(min(4, options[k].get((a + v[0], b + v[1]), 4)) for a, b in block), v))
            for a, b in block:
                key = ((a + dq + span // 2) * span + b + dr + span // 2, k)
                if key in cost:
                    cost[key] -= HOLD
    for key in avoid:
        if key in cost:
            cost[key] += 20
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
        return fill(shapes, points, seats, extra_reach + 3, avoid, held)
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


def touching_islands(layout, codes):
    """(cell, country) pairs of island hexagons that touch a country they should not."""
    at = {(q, r): codes[k] for k, q, r in layout.tolist()}
    out = []
    for k, q, r in layout.tolist():
        near = {at.get((q + dq, r + dr)) for dq, dr in AROUND} - {None, codes[k]}
        if codes[k] in ISLANDS and near - ISLANDS[codes[k]]:
            out.append(((q + 1024) * 2048 + r + 1024, k))
    return out


def fill_apart(shapes, points, seats, held=None):
    """`fill`, repeated with the offending cells ruled out until no island touches another country."""
    avoid = set()
    best = None
    for attempt in range(8):
        layout = close_holes(fill(shapes, points, seats, 1.5 * (attempt > 0), avoid, held))
        touching = touching_islands(layout, shapes.codes)
        if best is None or len(touching) < len(best[1]):
            best = layout, touching
        if not touching:
            break
        avoid |= set(touching)
    return best[0]


_shapes = None


def shared_shapes():
    """One copy per process."""
    global _shapes
    _shapes = _shapes or Shapes()
    return _shapes


def sheet_step(job):
    return sheet(shared_shapes(), *job)


def settle_step(job):
    return settle(shared_shapes(), *job)


def chain(jobs):
    """Layouts for steps that follow one another in either direction, each holding on to the one before."""
    out = []
    for points, seats in jobs:
        out.append(fill_apart(shared_shapes(), points, seats, out[-1] if out else None))
    return out


def match(job):
    """For each country, pair the hexagons of two steps. The block moves as one, and only what is left over travels.

    Returns, for each hexagon of the later step, its index in the earlier one, or -1 if it is new.
    """
    before, after = job
    back = np.full(len(after), -1)
    for k in np.intersect1d(before[:, 0], after[:, 0]):
        a, b = np.flatnonzero(before[:, 0] == k), np.flatnonzero(after[:, 0] == k)
        v = shift(before[a, 1:], after[b, 1:])
        pa = hex_centre(before[a, 1] + v[0], before[a, 2] + v[1])
        pb = hex_centre(after[b, 1], after[b, 2])
        d = np.linalg.norm(pa[:, None] - pb[None], axis=2) / math.sqrt(3)
        # Capped, so that staying put always comes first; small countries never lose a hexagon to this.
        i, j = linear_sum_assignment(np.minimum(d, FAR + 1))
        near = (d[i, j] <= FAR) | (min(len(a), len(b)) < 8)
        back[b[j[near]]] = a[i[near]]
    return back


def build():
    years, _, countries = population.load()
    codes = Shapes().codes
    by_code = {c["code"]: i for i, c in enumerate(countries)}
    assert sorted(by_code) == codes
    steps = step_years(years)
    continent = np.array([c["continent"] for c in countries])
    jobs, fills = [], []
    for y in steps:
        i = years.index(y)
        millions = np.array([c["pop"][i] for c in countries]) / PEOPLE_PER_HEX
        seats, full, pooled = allocate(millions, continent)
        jobs.append((millions, seats))
        fills.append(np.rint(full * 100).astype(int) + 128 * pooled)
    # Areas follow the hexagons to be placed, so that partly filled ones get their room too.
    people = [np.where(seats > 0, seats, np.minimum(millions, 0.05)) for millions, seats in jobs]
    with ProcessPoolExecutor(max(1, os.cpu_count() - 3)) as pool:
        home = home_grid(Shapes(), people[steps.index(ANCHOR)])
        sheets = steady(list(pool.map(sheet_step, [(p, home) for p in people])), STEADY)
        maps = pool.map(settle_step, zip(sheets, people))
        ready = [(points * map_scale(seats.sum()), seats) for points, (_, seats) in zip(maps, jobs)]
        anchor = steps.index(ANCHOR)
        # Both chains start with the same layout, so they meet.
        earlier, later = pool.map(chain, [ready[anchor::-1], ready[anchor:]])
        layouts = earlier[:0:-1] + later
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
    return steps, codes, layouts, slots, np.array(slot_country), fills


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
    steps, codes, layouts, slots, slot_country, fills = build()
    assert len(slot_country) < 65536
    sorted_steps = [(s[o], l[o]) for s, l in zip(slots, layouts) for o in [np.argsort(s)]]
    columns = [
        slot_country.astype("<u2"),
        np.concatenate([s for s, _ in sorted_steps]).astype("<u2"),
        np.concatenate([l[:, 1] for _, l in sorted_steps]).astype("<i2"),
        np.concatenate([l[:, 2] for _, l in sorted_steps]).astype("<i2"),
        np.concatenate([f[l[:, 0]] for f, (_, l) in zip(fills, sorted_steps)]).astype("u1"),
    ]
    data = b"".join(c.tobytes() for c in columns)
    head = {
        "version": 2, "peoplePerHex": PEOPLE_PER_HEX, "countries": codes, "slots": len(slot_country),
        "shades": shades(layouts, len(codes)),
        "steps": steps, "counts": [len(l) for l in layouts], "scales": [round(map_scale(len(l)), 3) for l in layouts],
    }
    (OUT / "layout.json").write_text(json.dumps(head, separators=(",", ":")))
    (OUT / "layout.bin").write_bytes(gzip.compress(data, 9, mtime=0))
    travel = []
    for (sa, la), (sb, lb) in zip(sorted_steps[:-1], sorted_steps[1:]):
        _, i, j = np.intersect1d(sa, sb, return_indices=True)
        pa = hex_centre(la[i, 1], la[i, 2]) * map_scale(len(lb)) / map_scale(len(la))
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
    apart = [y for y, l in zip(steps, layouts) if touching_islands(l, codes)]
    print("islands still touching a neighbour in:", apart or "no step")
    (ROOT / "data" / "layout-report.txt").write_text("\n".join(report) + "\n")
    print(f"{len(steps)} steps, {len(slot_country)} slots, {(OUT / 'layout.bin').stat().st_size:,} bytes")


if __name__ == "__main__":
    export()
