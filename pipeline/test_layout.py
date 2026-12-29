import gzip
import json

import numpy as np
import pytest

import layout
from paths import OUT


@pytest.fixture(scope="module")
def data():
    head = json.loads((OUT / "layout.json").read_text())
    raw = gzip.decompress((OUT / "layout.bin").read_bytes())
    n, total = head["slots"], sum(head["counts"])
    assert len(raw) == 2 * n + 7 * total
    country = np.frombuffer(raw, "<u2", n)
    slot = np.frombuffer(raw, "<u2", total, 2 * n)
    q = np.frombuffer(raw, "<i2", total, 2 * (n + total))
    r = np.frombuffer(raw, "<i2", total, 2 * (n + 2 * total))
    cuts = np.cumsum(head["counts"])[:-1]
    return head, country, list(zip(np.split(slot, cuts), np.split(q, cuts), np.split(r, cuts)))


@pytest.fixture(scope="module")
def fills(data):
    head, _, _ = data
    raw = gzip.decompress((OUT / "layout.bin").read_bytes())
    column = np.frombuffer(raw, "u1", sum(head["counts"]), 2 * head["slots"] + 6 * sum(head["counts"]))
    return np.split(column, np.cumsum(head["counts"])[:-1])


def test_filled_hexagons_add_up_to_the_world(data, fills):
    pop = json.loads((OUT / "population.json").read_text())
    world = dict(zip(pop["years"], pop["world"]))
    for y, f in zip(data[0]["steps"], fills):
        assert (f % 128).sum() / 100 == pytest.approx(world[y] / 1e6, rel=0.08 if y < 0 else 0.015), y


def test_every_continent_shows_from_the_start(data):
    head, country, steps = data
    continent = np.array([c["continent"] for c in json.loads((OUT / "population.json").read_text())["countries"]])
    for y, (slot, _, _) in zip(head["steps"], steps):
        assert len(set(continent[country[slot]])) == 6, y


def test_australia_never_touches_another_country(data):
    head, country, steps = data
    for y, (slot, q, r) in zip(head["steps"], steps):
        grid = np.stack([country[slot], q, r], axis=1).astype(int)
        touching = layout.touching_islands(grid, head["countries"])
        assert "AUS" not in {head["countries"][k] for _, k in touching}, y


def test_no_two_hexagons_share_a_cell_or_slot(data):
    for slot, q, r in data[2]:
        assert len(set(slot.tolist())) == len(slot)
        assert len(set(zip(q.tolist(), r.tolist()))) == len(q)


def test_countries_get_their_own_share(data, fills):
    head, country, steps = data
    pop = json.loads((OUT / "population.json").read_text())
    for y, (slot, _, _), f in zip(head["steps"], steps, fills):
        i = pop["years"].index(y)
        millions = np.array([c["pop"][i] for c in pop["countries"]]) / 1e6
        own = f < 128
        shown = np.bincount(country[slot[own]], f[own] / 100, len(millions))
        assert np.abs(shown - millions)[millions >= layout.OWN].max() < 1, y
        assert (shown[millions < layout.OWN] == 0).all(), y


def test_matched_hexagons_barely_travel(data):
    head, _, steps = data
    for k in range(1, len(steps)):
        (sa, qa, ra), (sb, qb, rb) = steps[k - 1], steps[k]
        _, i, j = np.intersect1d(sa, sb, return_indices=True)
        grow = head["scales"][k] / head["scales"][k - 1]
        d = np.linalg.norm(layout.hex_centre(qa[i], ra[i]) * grow - layout.hex_centre(qb[j], rb[j]), axis=1)
        # In hexagon widths, against a map about 2.3 sqrt(n) hexagons across.
        assert np.median(d) / np.sqrt(3) < max(1.1, 0.2 * np.sqrt(len(sb))), head["steps"][k]


def test_allocate():
    seats, fill, pooled = layout.allocate(np.array([2.4, 0.3, 0.15, 0.1, 0.02]), np.array([0, 0, 0, 0, 1]))
    assert seats.tolist() == [2, 1, 1, 0, 0]
    assert fill[1] == 0.3 and fill[2] == pytest.approx(0.25)
    assert pooled.tolist() == [False, False, True, False, False]


def test_the_atlantic_stays_open(data):
    head, country, steps = data
    pop = json.loads((OUT / "population.json").read_text())
    names = pop["continents"]
    continent = [names[c["continent"]] for c in pop["countries"]]
    for y, (slot, q, r) in zip(head["steps"], steps):
        if y < 1500:
            continue
        at = {(a, b): continent[country[s]] for s, a, b in zip(slot, q.tolist(), r.tolist())}
        for (a, b), here in at.items():
            for dq, dr in ((1, 0), (0, 1), (1, -1)):
                pair = {here, at.get((a + dq, b + dr), here)}
                assert not (pair & {"Africa", "Europe"} and pair & {"North America", "South America"}), (y, pair)


def test_countries_move_as_blocks(data):
    head, country, steps = data
    for k in range(1, len(steps)):
        (sa, qa, ra), (sb, qb, rb) = steps[k - 1], steps[k]
        _, i, j = np.intersect1d(sa, sb, return_indices=True)
        moves = np.stack([country[sb[j]], qb[j].astype(int) - qa[i], rb[j].astype(int) - ra[i]], axis=1)
        kinds, n = np.unique(moves, axis=0, return_counts=True)
        together = sum(n[kinds[:, 0] == c].max() for c in np.unique(kinds[:, 0]))
        assert together / len(moves) > 0.9, head["steps"][k]


def test_the_americas_keep_their_place(data):
    head, country, steps = data
    pop = json.loads((OUT / "population.json").read_text())
    continent = np.array([c["continent"] for c in pop["countries"]])
    for name in ("North America", "South America"):
        c = pop["continents"].index(name)
        middles = np.array([
            layout.hex_centre(q, r)[continent[country[slot]] == c].mean(axis=0) / scale
            for y, scale, (slot, q, r) in zip(head["steps"], head["scales"], steps) if y >= 1000
        ])
        # In map lengths; the whole map is about 2.3 wide.
        assert np.linalg.norm(middles - middles[-1], axis=1).max() < 0.15, name
