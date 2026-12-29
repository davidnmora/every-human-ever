"""Births and lifespans of everyone, by continent and period, made to agree with the population.

Run directly to write web/public/data/people.json (see data/FORMAT.md).

Births follow published birth rates. Each continent is then stepped year by year with a full age structure, and every
year's mortality is set so that exactly the known population is left. So lifespans are not an input: they are what
the births and the population imply. Where even good survival leaves too few people, others moved there. They are counted
once, on the continent they moved to.
"""

import csv
import gzip
import json
from collections import defaultdict

import numpy as np

import population
from paths import INPUT, OUT

START, HYDE, END = -150_000, -10_000, 2100
AGES = 106

# Births per 1,000 people: Population Reference Bureau, How Many People Have Ever Lived on Earth?
BIRTH_RATES = {START: 80, 1: 80, 1200: 60, 1650: 60, 1750: 50, 1850: 40, 1900: 40}

# Schematic: world population before the first usable estimate, as a guess and its range. Sources in data/FORMAT.md.
EARLY_YEARS = [-150_000, -70_000, -50_000, -30_000, -20_000]
EARLY_WORLD = [0.3e6, 0.5e6, 1.0e6, 2.5e6, 3.0e6]
EARLY_LOW = [0.1e6, 0.1e6, 0.1e6, 1.0e6, 1.0e6]
EARLY_HIGH = [1.2e6, 1.2e6, 2.0e6, 6.0e6, 8.0e6]
# The year from which people have lived on each continent for good.
ARRIVAL = {"Africa": START, "Asia": -52_000, "Oceania": -48_000, "Europe": -43_000,
           "North America": -14_000, "South America": -12_500}

PERIODS = np.array([
    *range(START, HYDE, 5000), *range(HYDE, 0, 250), *range(0, 1700, 50), *range(1700, END + 1, 5),
])
# Shares of those born, in thousandths. Finer at the top: where most die young, all adults are in the last few percent.
SHARES = [*range(0, 921, 40), 940, 960, 970, 980, 985, 990, 993, 996, 998, 999, 1000]
QUANTILES = np.array(SHARES) / 1000


def mortality_levels():
    """Chance of dying at each age, for 70 levels from catastrophe to very long lives, and their life expectancy."""
    a = np.arange(AGES)
    hazard = 0.13 * np.exp(-0.7 * a) + 0.0035 + 0.00022 * np.exp(0.078 * a)
    alive = np.exp(-np.concatenate([[0], np.cumsum(hazard)]))
    logit = 0.5 * np.log((1 - alive[1:]) / alive[1:])
    tables = []
    # Brass's relational model: one standard table, shifted, and steeper where lives are long.
    for alpha in np.linspace(2.2, -3.2, 69):
        lx = np.concatenate([[1], 1 / (1 + np.exp(2 * (logit * (1 + 0.2 * max(0, -alpha)) + alpha)))])
        q = 1 - lx[1:] / lx[:-1]
        q[-1] = 1
        tables.append(q)
    tables.insert(0, np.maximum(tables[0], 0.6))  # Only for a collapse nothing else can explain.
    q = np.array(tables)
    lx = np.cumprod(np.hstack([np.ones((len(q), 1)), 1 - q]), axis=1)
    return q, lx[:, :-1], lx[:, 1:].sum(axis=1) + 0.5


Q, LX, E0 = mortality_levels()


def mix(level):
    low = np.minimum(np.floor(level).astype(int), len(Q) - 2)
    return low, (level - low)


def chance(level):
    low, t = mix(np.asarray(level))
    return Q[low] * (1 - t)[..., None] + Q[low + 1] * t[..., None]


def level_for(value, table):
    """Where a value falls in a table that runs from high to low, as a fractional index."""
    return np.interp(-value, -table, np.arange(len(table)))


def early_population(guess=EARLY_WORLD):
    """{year: people per continent} up to 10,000 BC, at the period boundaries."""
    years, _, countries = population.load()
    at = np.zeros(6)
    for c in countries:
        at[c["continent"]] += c["pop"][years.index(HYDE)]
    out = {}
    for year in PERIODS[PERIODS <= HYDE]:
        world = np.exp(np.interp(year, [*EARLY_YEARS, HYDE], np.log([*guess, at.sum()])))
        # Shares grow evenly from arrival to 10,000 BC; Africa has everyone else.
        share = np.array([
            0 if year <= ARRIVAL[name] else at[i] / at.sum() * (year - ARRIVAL[name]) / (HYDE - ARRIVAL[name])
            for i, name in enumerate(population.CONTINENTS)
        ])
        share[0] = 1 - share.sum()
        out[int(year)] = world * share
    return out


def yearly_population():
    """People per continent in every year from 10,000 BC to 2100, growing evenly between the source's years."""
    years, _, countries = population.load()
    known = np.zeros((6, len(years)))
    for c in countries:
        known[c["continent"]] += c["pop"]
    every = np.arange(HYDE, END + 1)
    return np.array([np.exp(np.interp(every, years, np.log(k))) for k in known]).T


def un_vitals():
    """{year: births per continent} and {year: life expectancy per continent}, 1950 to 2100."""
    _, _, countries = population.load()
    continent = {c["code"]: c["continent"] for c in countries}
    births, people, years = (defaultdict(lambda: np.zeros(6)) for _ in range(3))
    with gzip.open(INPUT / "wpp-indicators.csv.gz", "rt", encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            if row["ISO3_code"] in continent and row["Variant"] == "Medium" and row["Births"]:
                at = int(row["Time"]), continent[row["ISO3_code"]]
                births[at[0]][at[1]] += float(row["Births"]) * 1000
                people[at[0]][at[1]] += float(row["TPopulation1July"])
                years[at[0]][at[1]] += float(row["TPopulation1July"]) * float(row["LEx"])
    return births, {y: years[y] / people[y] for y in births}


def longest_plausible(expectancy):
    """Highest life expectancy allowed, by year and continent: the UN's from 1950, a rough ceiling before."""
    every = np.arange(HYDE, END + 1)
    out = np.repeat(np.interp(every, [1700, 1800, 1900], [32, 40, 50])[:, None], 6, axis=1)
    for c in range(6):
        out[1900 - HYDE :, c] = np.interp(np.arange(1900, END + 1), [1900, *expectancy], [50, *(e[c] + 0.5 for e in expectancy.values())])
    return out


def birth_rates(pop, un):
    """Births per person for every year from 10,000 BC, per continent."""
    every = np.arange(HYDE, END + 1)
    rates = np.repeat(np.interp(every, list(BIRTH_RATES), list(BIRTH_RATES.values()))[:, None] / 1000, 6, axis=1)
    for year in range(1950, END + 1):
        rates[year - HYDE] = un[min(year, max(un))] / pop[year - HYDE]
    for c in range(6):
        rates[1900 - HYDE : 1951 - HYDE, c] = np.linspace(rates[1900 - HYDE, c], rates[1950 - HYDE, c], 51)
    return rates


# Those who move are mostly young adults.
MOVERS = np.exp(-0.5 * ((np.arange(AGES) - 24) / 9) ** 2)


def origins(year):
    """Rough shares of those who changed continent, by where they were born."""
    if year < 1820:
        return np.array([0.7, 0.0, 0.3, 0.0, 0.0, 0.0])
    if year < 1950:
        return np.array([0.03, 0.12, 0.85, 0.0, 0.0, 0.0])
    return np.array([0.25, 0.6, 0.05, 0.0, 0.1, 0.0])


def steady(rate, growth):
    """Mortality level and age structure of a population with a constant birth rate and growth."""
    weights = LX * np.exp(-growth * (np.arange(AGES) + 0.5))
    level = level_for(rate, 1 / weights.sum(axis=1))
    low, t = mix(np.asarray(level))
    ages = weights[low] * (1 - t) + weights[low + 1] * t
    return level, ages / ages.sum()


def quantiles(deaths):
    """Ages by which the shares in SHARES have died."""
    total = np.concatenate([[0], np.cumsum(deaths)])
    if total[-1] <= 0:
        return np.zeros(len(QUANTILES))
    keep = np.concatenate([[True], np.diff(total) > total[-1] * 1e-9])
    # Dying in the calendar year of birth means at half a year at most, in the next at half to one and a half, ...
    edges = np.concatenate([[0], np.arange(AGES) + 0.5])
    return np.interp(QUANTILES, total[keep] / total[-1], edges[keep])


def early_births(guess):
    """Everyone born before 10,000 BC."""
    world = np.array([v.sum() for v in early_population(guess).values()])
    return BIRTH_RATES[START] / 1000 * float((np.diff(PERIODS[PERIODS <= HYDE]) * (world[1:] + world[:-1]) / 2).sum())


def simulate():
    """Returns people alive at each period boundary, births per period, lifespan quantiles and moves, all by continent."""
    n = len(PERIODS) - 1
    alive, births, life = np.zeros((6, n + 1)), np.zeros((6, n)), np.zeros((6, n, len(QUANTILES)))
    deaths = np.zeros((6, n, AGES))
    early, pop = early_population(), yearly_population()
    un, expectancy = un_vitals()
    rates = birth_rates(pop, un)
    ceiling = longest_plausible(expectancy)
    first = int(np.searchsorted(PERIODS, HYDE))

    for k in range(first):
        a, b = early[int(PERIODS[k])], early[int(PERIODS[k + 1])]
        years = PERIODS[k + 1] - PERIODS[k]
        alive[:, k] = a
        births[:, k] = BIRTH_RATES[START] / 1000 * years * (a + b) / 2
        level, _ = steady(BIRTH_RATES[START] / 1000, np.log(b.sum() / a.sum()) / years)
        q = chance(level)
        life[:, k] = quantiles(np.cumprod(np.concatenate([[1], 1 - q[:-1]])) * q)

    growth = np.log(pop[1] / pop[0])
    ages = np.array([steady(rates[0, c], growth[c])[1] * pop[0, c] for c in range(6)])
    period_of = np.concatenate([np.repeat(np.arange(first, n), np.diff(PERIODS[first:]))])
    age, everyone = np.arange(AGES), np.arange(6)[:, None]
    moved = np.zeros((n, 6, 6))  # By period of birth, from, to.
    for year in range(HYDE, END + AGES):
        i = year - HYDE
        born = year - age
        cohort = np.where(born >= HYDE, period_of[np.clip(born - HYDE, 0, len(period_of) - 1)], -1)
        cohort[born >= END] = -1
        if year < END:
            if year in PERIODS:
                alive[:, period_of[i]] = pop[i]
            newborn = rates[i] * (pop[i] + pop[i + 1]) / 2
            births[:, period_of[i]] += newborn
            ages = np.hstack([newborn[:, None], ages[:, :-1]])
            best = np.array([np.interp(e, E0, np.arange(len(E0))) for e in ceiling[i]])
            need = pop[i + 1] - (ages * (1 - chance(best))).sum(axis=1)
            for c in np.flatnonzero(need > 0):
                share = origins(year) * (need < 0)
                if share.sum() == 0:
                    continue
                leaving = ages * MOVERS
                leaving *= (share / share.sum() * need[c] / leaving.sum(axis=1))[:, None]
                leaving = np.minimum(leaving, ages * 0.5)
                ages = ages - leaving
                ages[c] += leaving.sum(axis=0)
                known = cohort >= 0
                np.subtract.at(births, (everyone, cohort[known][None, :]), leaving[:, known])
                np.add.at(births[c], cohort[known], leaving[:, known].sum(axis=0))
                for j in np.flatnonzero(known):
                    moved[cohort[j], :, c] += leaving[:, j]
            # Deaths at every mortality level; the wanted number lies between two of them.
            wanted = ages.sum(axis=1) - pop[i + 1]
            at_level = ages @ Q.T
            level = np.array([min(best[c], level_for(wanted[c], at_level[c])) for c in range(6)])
        else:
            ages = np.hstack([np.zeros((6, 1)), ages[:, :-1]])
        dying = ages * chance(level)
        ages = ages - dying
        if year < END:
            ages *= (pop[i + 1] / ages.sum(axis=1))[:, None]  # Rounding: well under 1% a year.
        known = cohort >= 0
        deaths[everyone, cohort[known][None, :], age[known][None, :]] += dying[:, known]
    alive[:, n] = pop[-1]
    for c in range(6):
        for k in range(first, n):
            life[c, k] = quantiles(deaths[c, k])
    return alive, births, life, moved


def export():
    alive, births, life, moved = simulate()
    doc = {
        "version": 2,
        "firstEstimate": HYDE,
        "earlyBirths": [round(early_births(g)) for g in (EARLY_LOW, EARLY_WORLD, EARLY_HIGH)],
        "periods": PERIODS.tolist(),
        "alive": np.round(alive).astype(int).tolist(),
        "births": np.round(births).astype(int).tolist(),
        "shares": SHARES,
        "life": np.round(life * 10).astype(int).tolist(),
        "moved": [[int(k), int(a), int(b), round(moved[k, a, b])] for k, a, b in np.argwhere(moved >= 0.5)],
    }
    path = OUT / "people.json"
    path.write_text(json.dumps(doc, separators=(",", ":")))
    now = PERIODS[:-1] < 2025
    print(f"{path.name}: {births[:, now].sum() / 1e9:.1f} billion born before 2025, "
          f"{births.sum() / 1e9:.1f} by 2100, {moved.sum() / 1e6:.0f} million moved continent, early {[round(v / 1e9, 1) for v in doc['earlyBirths']]}, {path.stat().st_size:,} bytes")
    return alive, births, life


if __name__ == "__main__":
    export()
