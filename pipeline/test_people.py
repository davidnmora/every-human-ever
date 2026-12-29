import numpy as np
import pytest

import people
import population


@pytest.fixture(scope="module")
def data():
    return people.simulate()


def test_total_ever_born_is_plausible(data):
    births = data[1]
    now = births[:, people.PERIODS[:-1] < 2025].sum()
    assert 95e9 < now < 120e9
    low, used, high = (people.early_births(g) for g in (people.EARLY_LOW, people.EARLY_WORLD, people.EARLY_HIGH))
    assert low < used < high
    assert births[:, people.PERIODS[:-1] < people.HYDE].sum() == pytest.approx(used)


def test_moving_neither_adds_nor_loses_births(data):
    births, pop = data[1], people.yearly_population()
    rates = people.birth_rates(pop, people.un_vitals()[0])
    for a, b in [(-10000, 0), (1800, 1900), (1950, 2100)]:
        i = np.arange(a, b) - people.HYDE
        expected = (rates[i] * (pop[i] + pop[i + 1]) / 2).sum()
        inside = (people.PERIODS[:-1] >= a) & (people.PERIODS[:-1] < b)
        # People are born decades before they move, so a little crosses the edges.
        assert births[:, inside].sum() == pytest.approx(expected, rel=0.002)


def test_alive_matches_the_population(data):
    years, world, _ = population.load()
    for year in (-10000, 0, 1500, 1900, 2020, 2100):
        k = int(np.searchsorted(people.PERIODS, year))
        assert data[0][:, k].sum() == pytest.approx(world[years.index(year)], rel=0.006)


def test_lifespans(data):
    _, births, life, _ = data
    mean = ((life[..., 1:] + life[..., :-1]) / 2 * np.diff(people.QUANTILES)).sum(axis=-1)
    at = lambda year: int(np.searchsorted(people.PERIODS, year))
    asia, europe, north_america = 1, 2, 3
    assert 10 < mean[asia, at(-3000)] < 16
    assert 76 < mean[europe, at(1980)] < 86
    assert mean[north_america, at(1500)] < 0.6 * mean[asia, at(1500)]
    assert (births >= 0).all()
    assert (np.diff(life, axis=-1) >= 0).all()
