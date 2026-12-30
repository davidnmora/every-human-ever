"""The regions between which descent is followed, and how many people lived in each.

Regions are groups of present-day countries (data/descent/regions.csv). China and Russia are split. Before a region was
settled, the few people our population source counts there are counted where its settlers came from, so that nobody is
lost and the world's total stays that of population.json.
"""

import csv
import functools

import numpy as np

import population
from paths import ROOT

DESCENT = ROOT / "data" / "descent"
START, HYDE, END = -150_000, -10_000, 2100
CONTINENTS = population.CONTINENTS

# Shares of a split country's people that live in its second part, by year; and where the parts are on the map of
# today (data/lineage-research/gaps.md; no figure for China in 1400 and 1800): x from west to east, y from south to north, as shares of its hexagons.
SPLIT = {
    "CHN": {"parts": ("north", "south"), "years": [-10_000, 2, 742, 1100, 1400, 1800, 2020], "second": [0.45, 0.2, 0.45, 0.64, 0.64, 0.6, 0.56],
            "boxes": ([0, 1, 0.58, 1], [0, 1, 0, 0.58])},
    "RUS": {"parts": ("west", "siberia"), "years": [-10_000, 0, 1600, 1700, 1800, 1900, 1950, 2020], "second": [0.3, 0.1, 0.025, 0.03, 0.04, 0.085, 0.14, 0.17],
            "boxes": ([0, 0.83, 0, 1], [0.83, 1, 0, 1])},
}
# People in Beringia, who are taken from Siberia. A guess.
BERINGIA = {"years": [-24_000, -23_000, -14_000, -13_000], "people": [0, 6_000, 12_000, 0], "box": [0.96, 1, 0.5, 1]}

# Schematic: world population before the first usable estimate, as a guess and its range. Sources in data/FORMAT.md.
EARLY_YEARS = [-150_000, -70_000, -50_000, -30_000, -20_000]
EARLY_WORLD = [0.3e6, 0.5e6, 1.0e6, 2.5e6, 3.0e6]
EARLY_LOW = [0.1e6, 0.1e6, 0.1e6, 1.0e6, 1.0e6]
EARLY_HIGH = [1.2e6, 1.2e6, 2.0e6, 6.0e6, 8.0e6]

PERIODS = np.array([
    *range(START, -65_000, 5000), *range(-65_000, HYDE, 1000), *range(HYDE, 0, 250), *range(0, 1700, 50), *range(1700, END + 1, 5),
])


@functools.lru_cache(maxsize=None)
def load():
    """The regions, in order: [{region, name, continent, start, source: {region: share}, sizes, countries: [(code, part)]}]."""
    with open(DESCENT / "regions.csv", newline="") as f:
        rows = list(csv.DictReader(f))
    known = {c["code"]: c for c in population.load()[2]}
    seen = set()
    for row in rows:
        row["start"] = int(row["start"])
        row["continent"] = CONTINENTS.index(row["continent"])
        row["source"] = {k: float(v) for k, v in (part.split(":") for part in row["source"].split())}
        row["sizes"] = [(float(y), float(n)) for y, n in (p.split(":") for p in row["sizes"].split())]
        row["countries"] = [(c.split(":") + [None])[:2] for c in row["countries"].split()]
        for code, part in row["countries"]:
            assert code in known, f"{code} is not a country of population.json"
            assert (code, part) not in seen
            assert part or known[code]["continent"] == row["continent"], f"{code} is on another continent"
            seen.add((code, part))
    assert {c for c, _ in seen} == set(known), f"no region: {set(known) - {c for c, _ in seen}}"
    return rows


def names():
    return [r["region"] for r in load()]


def part_share(code, part, years):
    if part is None:
        return np.ones(len(years))
    if part == "beringia":
        return np.zeros(len(years))
    split = SPLIT[code]
    second = np.interp(years, split["years"], split["second"])
    return second if part == split["parts"][1] else 1 - second


def box(code, part):
    if part is None:
        return None
    return BERINGIA["box"] if part == "beringia" else SPLIT[code]["boxes"][SPLIT[code]["parts"].index(part)]


@functools.lru_cache(maxsize=None)
def known_population():
    """Source years, and people per region in each."""
    years, _, countries = population.load()
    pop = {c["code"]: c["pop"] for c in countries}
    rows, at = load(), {n: i for i, n in enumerate(names())}
    out = np.array([sum(pop[c] * part_share(c, p, years) for c, p in r["countries"]) for r in rows])
    # Not settled yet: counted at the source. Later settlements first, because a source may be unsettled itself.
    for r in sorted(rows, key=lambda r: -r["start"]):
        early = np.array(years) < r["start"]
        if early.any() and r["source"]:
            i = at[r["region"]]
            for source, share in r["source"].items():
                out[at[source], early] += out[i, early] * share
            out[i, early] = 0
    return np.array(years), out


def early_population(guess=EARLY_WORLD):
    """{year: people per region} up to 10,000 BC, at the period boundaries."""
    years, known = known_population()
    at, rows = known[:, list(years).index(HYDE)], load()
    where = {r["region"]: i for i, r in enumerate(rows)}
    africa = [i for i, r in enumerate(rows) if r["continent"] == 0 and r["start"] < -90_000]
    out = {}
    for year in PERIODS[PERIODS <= HYDE]:
        world = np.exp(np.interp(year, [*EARLY_YEARS, HYDE], np.log([*guess, at.sum()])))
        # Shares grow evenly from arrival to 10,000 BC. The first regions of Africa have everyone else.
        share = np.array([at[i] / at.sum() * np.clip((year - r["start"]) / (HYDE - r["start"]), 0, 1) if r["start"] < HYDE else 0
                          for i, r in enumerate(rows)])
        # But never fewer than the founders.
        founders = np.array([min(r["sizes"][0][1], at[i] * 0.8) if r["start"] <= year and r["start"] < HYDE else 0 for i, r in enumerate(rows)])
        share = np.maximum(share, founders / world)
        share[africa] = 0
        rest = 1 - share.sum()
        open_ = np.array([max(at[i], at[africa].sum() * 0.05) * np.clip((year - rows[i]["start"]) / 20_000, 0.02, 1) if year > rows[i]["start"] else 0 for i in africa])
        if year == START:
            open_[africa.index(where["east-africa"])] = 1
        share[africa] = rest * open_ / open_.sum()
        people = world * share
        if year == HYDE:
            people = at.copy()
        some = min(np.interp(year, BERINGIA["years"], BERINGIA["people"]), people[where["siberia"]] * 0.6)
        people[where["beringia"]] += some
        people[where["siberia"]] -= some
        out[int(year)] = people
    return out


def yearly_population():
    """People per region in every year from 10,000 BC to 2100, growing evenly between the source's years."""
    years, known = known_population()
    every = np.arange(HYDE, END + 1)
    out = []
    for k in known:
        some = k > 0
        grown = np.interp(every, years, np.log(np.maximum(k, 1e-9)))
        first = years[np.argmax(some)] if some.any() else END + 1
        out.append(np.where(every >= first, np.exp(grown), 0))
    return np.array(out).T


# By this year all of today's maternal lines may run through anyone. For fathers it depends on the region: clans.csv.
EVERYONE = -1000


def pool(alive, sizes, everyone):
    """People among whom all of today's lines run, in one region at each period boundary: `sizes`, then ever more until in
    the year `everyone` it is all."""
    years, size = zip(*sizes)
    size = np.log(size)
    rate = (size[-1] - size[-2]) / (years[-1] - years[-2])
    listed = np.where(PERIODS > years[-1], size[-1] + rate * (PERIODS - years[-1]), np.interp(PERIODS, years, size))
    people = np.log(np.maximum(alive, 1e-9))
    # The share that is missing after the last size shrinks evenly.
    missing = max(0, np.interp(years[-1], PERIODS, people) - size[-1])
    left = np.clip((everyone - PERIODS) / max(everyone - years[-1], 1), 0, 1)
    later = np.where(PERIODS > years[-1], people - missing * left, -np.inf)
    return np.minimum(alive, np.exp(np.minimum(np.maximum(listed, later), 40)))


def kin(alive):
    """The pools of the maternal lines (regions.csv)."""
    return np.array([pool(alive[i], r["sizes"], EVERYONE) for i, r in enumerate(load())])


def clans(alive):
    """The pools of the paternal lines (clans.csv)."""
    with open(DESCENT / "clans.csv", newline="") as f:
        rows = list(csv.DictReader(f))
    assert [r["region"] for r in rows] == names()
    sizes = [[tuple(map(float, p.split(":"))) for p in r["sizes"].split()] for r in rows]
    return np.array([pool(alive[i], sizes[i], int(r["all"])) for i, r in enumerate(rows)])
