import gzip
import json

import numpy as np
import pytest

import geography
from paths import OUT


@pytest.fixture(scope="module")
def data():
    return json.loads((OUT / "outlines.json").read_text())


def test_every_country_has_an_outline(data):
    population = json.loads((OUT / "population.json").read_text())
    assert data["countries"] == [c["code"] for c in population["countries"]]
    assert all(rings and all(len(r) >= 6 for r in rings) for rings in data["rings"])


def test_countries_keep_their_size(data):
    full = {code: geography.ring_area(geography.dot(code)) for code in geography.POINTS}
    land = {}
    for code, ring, _ in geography.parts():
        land[code] = land.get(code, 0) + geography.ring_area(ring)
    # The second margin is for countries of tiny islands, which lose some detail.
    for code, rings in zip(data["countries"], data["rings"]):
        points = [np.cumsum(np.reshape(r, (-1, 2)), axis=0) / data["scale"] for r in rings]
        area = sum(geography.ring_area(np.vstack([p, p[:1]])) for p in points)
        assert area == pytest.approx({**full, **land}[code] / geography.STRETCH, rel=0.03, abs=2.5e-5), code


def test_the_projection_is_equal_earth(data):
    # Its published half width, at the equator and the edge of the map.
    edge = geography.equal_earth([geography.CENTRE_LON + 180 - 1e-6, 0])[0] / geography.STRETCH
    assert edge == pytest.approx(2.70663, abs=1e-4)
    points = np.vstack([np.cumsum(np.reshape(r, (-1, 2)), axis=0) for rings in data["rings"] for r in rings])
    width, height = np.ptp(points, axis=0)
    assert 2.1 < width / height < 2.5


def test_small_enough_to_load_on_the_side(data):
    assert len(gzip.compress((OUT / "outlines.json").read_bytes())) < 150_000
