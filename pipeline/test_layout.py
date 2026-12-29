import gzip
import json

import numpy as np
import pytest

import layout
from paths import OUT


@pytest.fixture(scope="module")
def data():
    head = json.loads((OUT / "layout.json").read_text())
    raw = gzip.decompress((OUT / "layout.bin.gz").read_bytes())
    n, total = head["slots"], sum(head["counts"])
    assert len(raw) == 2 * n + 6 * total
    country = np.frombuffer(raw, "<u2", n)
    slot = np.frombuffer(raw, "<u2", total, 2 * n)
    q = np.frombuffer(raw, "<i2", total, 2 * (n + total))
    r = np.frombuffer(raw, "<i2", total, 2 * (n + 2 * total))
    cuts = np.cumsum(head["counts"])[:-1]
    return head, country, list(zip(np.split(slot, cuts), np.split(q, cuts), np.split(r, cuts)))


def test_hexagon_count_is_world_population_in_millions(data):
    head, _, steps = data
    pop = json.loads((OUT / "population.json").read_text())
    world = dict(zip(pop["years"], pop["world"]))
    for y, (slot, _, _) in zip(head["steps"], steps):
        assert len(slot) == round(world[y] / 1e6), y


def test_no_two_hexagons_share_a_cell_or_slot(data):
    for slot, q, r in data[2]:
        assert len(set(slot.tolist())) == len(slot)
        assert len(set(zip(q.tolist(), r.tolist()))) == len(q)


def test_countries_get_their_own_share(data):
    head, country, steps = data
    pop = json.loads((OUT / "population.json").read_text())
    for y, (slot, _, _) in zip(head["steps"], steps):
        i = pop["years"].index(y)
        people = np.array([c["pop"][i] for c in pop["countries"]]) / 1e6
        assert np.abs(np.bincount(country[slot], minlength=len(people)) - people).max() < 2.5, y


def test_matched_hexagons_barely_travel(data):
    head, _, steps = data
    for k in range(1, len(steps)):
        (sa, qa, ra), (sb, qb, rb) = steps[k - 1], steps[k]
        _, i, j = np.intersect1d(sa, sb, return_indices=True)
        grow = np.sqrt(len(sb) / len(sa))
        d = np.linalg.norm(layout.hex_centre(qa[i], ra[i]) * grow - layout.hex_centre(qb[j], rb[j]), axis=1)
        # In hexagon widths, against a map about 1.9 sqrt(n) hexagons across.
        assert np.median(d) / np.sqrt(3) < max(1.1, 0.2 * np.sqrt(len(sb))), head["steps"][k]


def test_share_out_adds_up_and_keeps_hexagons():
    quota = np.array([0.4, 0.45, 0.2])
    assert layout.share_out(quota, 1).tolist() == [0, 1, 0]
    assert layout.share_out(quota, 1, np.array([1, 0, 0])).tolist() == [1, 0, 0]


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
