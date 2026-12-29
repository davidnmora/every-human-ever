import json

import numpy as np
import pytest

import population
from paths import OUT


@pytest.fixture(scope="module")
def data():
    return population.load()


@pytest.mark.parametrize("year,total", [(-10000, 4.50e6), (1900, 1.627e9), (2023, 8.09e9), (2100, 10.18e9)])
def test_world_totals_match_source(data, year, total):
    years, world, _ = data
    assert world[years.index(year)] == pytest.approx(total, rel=0.002)


def test_countries_add_up_to_the_world(data):
    years, world, countries = data
    ratio = sum(c["pop"] for c in countries) / world
    assert np.abs(ratio - 1).max() < 0.005, years[int(np.abs(ratio - 1).argmax())]


def test_known_countries(data):
    years, _, countries = data
    pop = {c["code"]: c["pop"][years.index(2020)] for c in countries}
    assert 1.38e9 < pop["IND"] < 1.42e9
    assert 1.41e9 < pop["CHN"] < 1.44e9
    top = sorted(pop, key=pop.get, reverse=True)[:5]
    assert top == ["CHN", "IND", "USA", "IDN", "PAK"]


def test_range_brackets_the_projection():
    doc = json.loads((OUT / "population.json").read_text())
    r = doc["range"]
    world = dict(zip(doc["years"], doc["world"]))
    for i, y in enumerate(r["years"]):
        assert r["low95"][i] <= r["low80"][i] <= world[y] * 1.001
        assert r["high95"][i] >= r["high80"][i] >= world[y] * 0.999
    assert r["years"][-1] == 2100
