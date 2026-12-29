"""Births and lifespans of everyone, by region and period, made to agree with the population.

Run directly to write web/public/data/people.json (see data/FORMAT.md).

Births follow published birth rates. Each region (pipeline/regions.py) is then stepped year by year with a full age structure, and every
year's mortality is set so that exactly the known population is left. So lifespans are not an input: they are what
the births and the population imply. Where even good survival leaves too few people, others moved there. They are counted
once, in the region they moved to. Who descends from whom is a different matter: see descent.py.
"""

import csv
import gzip
import json
from collections import defaultdict

import numpy as np

import population
import regions
from paths import INPUT, OUT
from regions import EARLY_HIGH, EARLY_LOW, EARLY_WORLD, END, HYDE, PERIODS, START, early_population, yearly_population

AGES = 106
REGIONS = len(regions.load())

# Births per 1,000 people: Population Reference Bureau, How Many People Have Ever Lived on Earth?
BIRTH_RATES = {START: 80, 1: 80, 1200: 60, 1650: 60, 1750: 50, 1850: 40, 1900: 40}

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


def un_vitals():
    """{year: births per region} and {year: life expectancy per region}, 1950 to 2100."""
    _, _, countries = population.load()
    every = np.arange(1950, END + 1)
    parts = {c["code"]: [] for c in countries}
    for i, r in enumerate(regions.load()):
        for code, part in r["countries"]:
            parts[code].append((i, regions.part_share(code, part, every)))
    births, people, years = (defaultdict(lambda: np.zeros(REGIONS)) for _ in range(3))
    with gzip.open(INPUT / "wpp-indicators.csv.gz", "rt", encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            if row["ISO3_code"] in parts and row["Variant"] == "Medium" and row["Births"]:
                year = int(row["Time"])
                for i, share in parts[row["ISO3_code"]]:
                    own = share[min(year, END) - 1950]
                    births[year][i] += own * float(row["Births"]) * 1000
                    people[year][i] += own * float(row["TPopulation1July"])
                    years[year][i] += own * float(row["TPopulation1July"]) * float(row["LEx"])
    return births, {y: years[y] / np.maximum(people[y], 1e-9) for y in births}


def longest_plausible(expectancy):
    """Highest life expectancy allowed, by year and region: the UN's from 1950, a rough ceiling before."""
    every = np.arange(HYDE, END + 1)
    out = np.repeat(np.interp(every, [1700, 1800, 1900], [32, 40, 50])[:, None], REGIONS, axis=1)
    for c in range(REGIONS):
        out[1900 - HYDE :, c] = np.interp(np.arange(1900, END + 1), [1900, *expectancy], [50, *(e[c] + 0.5 for e in expectancy.values())])
    return out


def birth_rates(pop, un):
    """Births per person for every year from 10,000 BC, per region."""
    every = np.arange(HYDE, END + 1)
    rates = np.repeat(np.interp(every, list(BIRTH_RATES), list(BIRTH_RATES.values()))[:, None] / 1000, REGIONS, axis=1)
    for year in range(1950, END + 1):
        rates[year - HYDE] = un[min(year, max(un))] / np.maximum(pop[year - HYDE], 1)
    for c in range(REGIONS):
        rates[1900 - HYDE : 1951 - HYDE, c] = np.linspace(rates[1900 - HYDE, c], rates[1950 - HYDE, c], 51)
    return rates


# Those who move are mostly young adults.
MOVERS = np.exp(-0.5 * ((np.arange(AGES) - 24) / 9) ** 2)


def origins(to, spare):
    """Rough shares of those who moved to a region, by where they were born: from those with people to spare, and rather
    from the same continent. This only evens out the numbers."""
    own = np.array([r["continent"] for r in regions.load()])
    share = np.maximum(spare, 0) * np.where(own == own[to], 5, 1)
    return share / share.sum() if share.sum() > 0 else share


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
    """Returns people alive at each period boundary, births per period, and lifespan quantiles, all by region."""
    n = len(PERIODS) - 1
    alive, births, life = np.zeros((REGIONS, n + 1)), np.zeros((REGIONS, n)), np.zeros((REGIONS, n, len(QUANTILES)))
    deaths = np.zeros((REGIONS, n, AGES))
    early, pop = early_population(), yearly_population()
    un, expectancy = un_vitals()
    rates = birth_rates(pop, un)
    ceiling = longest_plausible(expectancy)
    first = int(np.searchsorted(PERIODS, HYDE))

    for k in range(first):
        # Some regions are not settled yet.
        a, b = early[int(PERIODS[k])], early[int(PERIODS[k + 1])]
        years = PERIODS[k + 1] - PERIODS[k]
        alive[:, k] = a
        births[:, k] = BIRTH_RATES[START] / 1000 * years * (a + b) / 2
        level, _ = steady(BIRTH_RATES[START] / 1000, np.log(b.sum() / a.sum()) / years)
        q = chance(level)
        life[:, k] = quantiles(np.cumprod(np.concatenate([[1], 1 - q[:-1]])) * q)

    growth = np.log(np.maximum(pop[1], 1) / np.maximum(pop[0], 1))
    ages = np.array([steady(rates[0, c], growth[c])[1] * pop[0, c] for c in range(REGIONS)])
    period_of = np.concatenate([np.repeat(np.arange(first, n), np.diff(PERIODS[first:]))])
    age, everyone = np.arange(AGES), np.arange(REGIONS)[:, None]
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
                share = origins(c, -need)
                if share.sum() == 0:
                    continue
                leaving = ages * MOVERS
                leaving *= (share * need[c] / np.maximum(leaving.sum(axis=1), 1e-9))[:, None]
                leaving = np.minimum(leaving, ages * 0.5)
                ages = ages - leaving
                ages[c] += leaving.sum(axis=0)
                known = cohort >= 0
                np.subtract.at(births, (everyone, cohort[known][None, :]), leaving[:, known])
                np.add.at(births[c], cohort[known], leaving[:, known].sum(axis=0))
            # Deaths at every mortality level; the wanted number lies between two of them.
            wanted = ages.sum(axis=1) - pop[i + 1]
            at_level = ages @ Q.T
            level = np.array([min(best[c], level_for(wanted[c], at_level[c])) for c in range(REGIONS)])
        else:
            ages = np.hstack([np.zeros((REGIONS, 1)), ages[:, :-1]])
        dying = ages * chance(level)
        ages = ages - dying
        if year < END:
            ages *= (pop[i + 1] / np.maximum(ages.sum(axis=1), 1e-9))[:, None]  # Rounding: well under 1% a year.
        known = cohort >= 0
        deaths[everyone, cohort[known][None, :], age[known][None, :]] += dying[:, known]
    alive[:, n] = pop[-1]
    for c in range(REGIONS):
        for k in range(first, n):
            life[c, k] = quantiles(deaths[c, k])
    return alive, births, life


def export():
    alive, births, life = simulate()
    doc = {
        "version": 3,
        "regions": [r["region"] for r in regions.load()],
        "continents": [r["continent"] for r in regions.load()],
        "firstEstimate": HYDE,
        "earlyBirths": [round(early_births(g)) for g in (EARLY_LOW, EARLY_WORLD, EARLY_HIGH)],
        "periods": PERIODS.tolist(),
        "alive": np.round(alive).astype(int).tolist(),
        "births": np.round(births).astype(int).tolist(),
        "shares": SHARES,
        "life": np.round(life * 10).astype(int).tolist(),
    }
    path = OUT / "people.json"
    path.write_text(json.dumps(doc, separators=(",", ":")))
    now = PERIODS[:-1] < 2025
    print(f"{path.name}: {births[:, now].sum() / 1e9:.1f} billion born before 2025, "
          f"{births.sum() / 1e9:.1f} by 2100, early {[round(v / 1e9, 1) for v in doc['earlyBirths']]}, {path.stat().st_size:,} bytes")
    return alive, births, life


if __name__ == "__main__":
    export()
