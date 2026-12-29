"""Who descends from whom, between regions: writes web/public/data/descent.json (see data/FORMAT.md).

Inputs, each with its source, are in data/descent/: regions.csv (when settled, from where, how many people today's lines
go through), moves.csv (movements: share of the mothers, a range, and how much stronger among fathers) and
stocks-2024.csv (recent migrants). The shares are moved within their ranges until today's mixes in targets.csv fit.
"""

import csv
import json
from collections import defaultdict

import numpy as np
from scipy.optimize import least_squares

import people
import regions
from paths import OUT
from regions import DESCENT, PERIODS, START

GENERATION = 28
ROWS = regions.load()
NAMES = regions.names()
AT = {n: i for i, n in enumerate(NAMES)}
N = len(NAMES)
STARTS = np.array([r["start"] for r in ROWS])
SOURCES = np.array([[r["source"].get(n, 0) for n in NAMES] for r in ROWS])
SOURCES /= np.maximum(SOURCES.sum(axis=1, keepdims=True), 1e-9)
MIDDLES = (PERIODS[1:] + PERIODS[:-1]) / 2

# Neighbours who exchange a few mothers all the time, each way, per generation: about 6% in 10,000 years. A guess.
EXCHANGE = 0.00017
# Between Africa and Asia only since then: all lines outside Africa come down to M and N, but for recent ones.
ACROSS = -8000
NEIGHBOURS = """
east-africa nile|east-africa zambezi|east-africa central-africa|zambezi south-africa|zambezi central-africa|central-africa west-africa
central-africa nile|nile north-africa|nile arabia|west-africa north-africa|north-africa near-east|near-east arabia|near-east iran
near-east europe-south|near-east europe-east|iran indus|iran central-asia|iran arabia|indus india|india bengal|bengal southeast-mainland
bengal china-south|southeast-mainland china-south|southeast-mainland southeast-islands|china-south china-north|china-south southeast-islands
china-north korea|china-north siberia|korea japan|siberia central-asia|siberia europe-east|central-asia europe-east|central-asia indus
central-asia china-north|europe-east europe-south|europe-east europe-west|europe-east europe-north|europe-south europe-west
europe-west europe-north|southeast-islands new-guinea|north-america canada|north-america mexico|mexico central-america
central-america andes|central-america venezuela|andes venezuela|andes brazil|andes chile|andes argentina|venezuela brazil|brazil argentina
chile argentina|venezuela antilles|antilles antilles-spanish|pacific new-zealand
"""
# How many of those born in a year were migrants, against the share of migrants among everyone in 2024. Most are adults.
MIGRANTS = [(1900, 0), (1925, 0.15), (1940, 0.4), (1955, 0.8), (1970, 1.3), (1995, 1.35), (2005, 0.7), (2015, 0.3), (2025, 0.12), (2100, 0.12)]

GROUPS = {
    "america": [r["region"] for r in ROWS if r["continent"] in (3, 4)],
    "africa": [r["region"] for r in ROWS if r["continent"] == 0 and r["region"] != "north-africa"],
    "west-eurasia": [r["region"] for r in ROWS if r["continent"] == 2] + ["near-east", "arabia", "iran", "north-africa", "central-asia"],
    "oceania": [r["region"] for r in ROWS if r["continent"] == 5],
    "asia": [r["region"] for r in ROWS if r["continent"] == 1],
    "eurasia": [r["region"] for r in ROWS if r["continent"] in (1, 2)] + ["north-africa"],
}
GROUPS["east-south-asia"] = [r for r in GROUPS["asia"] if r not in GROUPS["west-eurasia"]]


def group(name):
    return [AT[n] for n in (name[7:].split() if name.startswith("region:") else GROUPS[name])]


def moves():
    with open(DESCENT / "moves.csv", newline="") as f:
        return [
            {**row, **{k: float(row[k]) for k in ("start", "end", "share", "low", "high", "men")}, "at": (AT[row["to"]], AT[row["from"]])}
            for row in csv.DictReader(f)
        ]


def recent():
    """Per period, to and from: shares of those born who moved in lately, women and men."""
    out = np.zeros((2, len(MIDDLES), N, N))
    much = np.interp(MIDDLES, *zip(*MIGRANTS))
    with open(DESCENT / "stocks-2024.csv", newline="") as f:
        for row in csv.DictReader(f):
            for sex, key in enumerate(("women", "men")):
                out[sex, :, AT[row["to"]], AT[row["from"]]] = much * float(row[key])
    return out


SETTLED = PERIODS[1:, None] > STARTS[None, :]


def shares_of(events, sizes, stock, sex):
    """Per period, to and from: the shares of those born whose mother lived in the other region."""
    table = stock[sex].copy()
    for event, share in zip(events, sizes):
        a, b = event["start"], event["end"]
        each = 1 - (1 - min(share, 0.995)) ** (GENERATION / max(b - a, GENERATION))
        if sex:
            each = min(0.9, each * event["men"])
        inside = np.clip(np.minimum(PERIODS[1:], b) - np.maximum(PERIODS[:-1], a), 0, None) / np.diff(PERIODS)
        table[(slice(None), *event["at"])] += each * inside
    for pair in NEIGHBOURS.replace("\n", "|").split("|"):
        if pair:
            a, b = (AT[n] for n in pair.split())
            since = ACROSS if (ROWS[a]["continent"] == 0) != (ROWS[b]["continent"] == 0) else START
            table[MIDDLES > since, a, b] += EXCHANGE
            table[MIDDLES > since, b, a] += EXCHANGE
    table *= SETTLED[:, :, None] * SETTLED[:, None, :]
    ended = MIDDLES > -13_000  # Beringia.
    table[ended, :, AT["beringia"]] = 0
    # Even in the greatest movements some mothers were local.
    total = table.sum(axis=2, keepdims=True)
    return table * np.minimum(1, 0.97 / np.maximum(total, 1e-9))


def chain(birth, until):
    """Years of birth from one generation to the mother's, and how many steps are taken at once: far back little changes."""
    year, out = birth, []
    while year > until:
        many = 1 if year > -9000 else 8
        out.append((year, many))
        year -= GENERATION * many
    return out


def steps_of(table, years):
    """For each year: where the mothers of those born about then lived."""
    k = np.clip(np.searchsorted(PERIODS, years, side="right") - 1, 0, len(MIDDLES) - 1)
    m = table[k]
    m[:, np.arange(N), np.arange(N)] = 1 - m.sum(axis=2)
    # The first in a region had mothers from elsewhere, and so perhaps had those.
    early = np.array(years)[:, None] - GENERATION < STARTS[None, :]
    early[:, AT["east-africa"]] = False
    home = np.where(early[:, :, None], SOURCES[None], np.eye(N)[None])
    for _ in range(2):
        home = home @ home
    return m @ home


# The living were born over a century: a mean over three births.
BIRTHS = [(1957, 0.3), (1985, 0.4), (2010, 0.3)]


def origins(table, goals):
    """For goals (weights of today's regions, year): the shares of those whose line was in each region in that year."""
    out = np.zeros((len(goals), N))
    now = np.array([w for w, _ in goals])
    until = np.array([y for _, y in goals])
    for birth, weight in BIRTHS:
        links = chain(birth, until.min())
        each = steps_of(table, [y for y, _ in links])
        for _ in range(3):  # Eight steps at once are three squarings.
            some = np.array([many == 8 for _, many in links])
            each[some] = each[some] @ each[some]
        at = now.copy()
        for (year, _), m in zip(links, each):
            going = year > until
            at[going] = at[going] @ m
        out += weight * at
    return out


def targets():
    with open(DESCENT / "targets.csv", newline="") as f:
        return list(csv.DictReader(f))


def mixes():
    """The targets that can be compared by region: weights of today's regions, year, group, value and range."""
    alive = regions.known_population()[1][:, -76]
    of = {c: i for i, r in enumerate(ROWS) for c, part in r["countries"]}
    out = []
    for t in targets():
        if t["kind"] == "mix":
            names = t["where"].split(":")[-1].split()
            own = [AT[n] if ":" in t["where"] else of[n] for n in names]
            if t["where"] in ("CHN",):
                own = [AT["china-north"], AT["china-south"]]
            weight = np.zeros(N)
            for i in set(own):
                weight[i] = alive[i]
            out.append({**t, "weight": weight / weight.sum(), "group": group(t["group"]), "year": int(t["year"]),
                        **{k: float(t[k]) / 100 for k in ("value", "low", "high")}})
    return out


def fit():
    """Shares of the movements, as close to the sourced ones as today's mixes allow."""
    events, goals, stock = moves(), mixes(), recent()
    own = [g for g in goals if not g["where"].startswith("citizens:")]
    first = np.array([e["share"] for e in events])
    low, high = (np.array([e[k] for e in events]) for k in ("low", "high"))
    assert (low <= first).all() and (first <= high).all(), [e for e in events if not e["low"] <= e["share"] <= e["high"]]
    ask = [(g["weight"], g["year"]) for g in own]
    inside = np.array([np.isin(np.arange(N), g["group"]) for g in own])
    value, wide = np.array([g["value"] for g in own]), np.array([g["high"] - g["low"] for g in own])

    def result_of(shares):
        return (origins(shares_of(events, shares, stock, 0), ask) * inside).sum(axis=1)

    def misses(shares):
        return np.concatenate([(result_of(shares) - value) * 4 / wide, (shares - first) * 0.5 / (high - low)])

    result = least_squares(misses, np.clip(first, low + 1e-6, high - 1e-6), bounds=(low, high), x_scale=high - low, diff_step=1e-3, max_nfev=12)
    return events, result.x, stock, list(zip(own, result_of(result.x)))


def table_of(shares):
    """[[period, to, from, share in 1/100,000], ...] for all that are not nothing."""
    whole = np.round(shares * 1e5).astype(int)
    out = defaultdict(list)
    for k, to, origin in np.argwhere(whole > 0):
        out[f"{to} {origin}"].append((int(k), int(whole[k, to, origin])))
    # Runs of the same share: to, from, first period, last period, share.
    runs = []
    for key, items in out.items():
        to, origin = map(int, key.split())
        for k, v in items:
            if runs and runs[-1][:2] == [to, origin] and runs[-1][3] == k - 1 and runs[-1][4] == v:
                runs[-1][3] = k
            else:
                runs.append([to, origin, k, k, v])
    return runs


def export():
    events, sizes, stock, found = fit()
    alive = people.simulate()[0]
    kin = regions.kin(alive)
    doc = {
        "version": 1,
        "regions": [
            {"name": r["name"], "continent": r["continent"], "start": r["start"],
             "source": [[AT[n], v] for n, v in r["source"].items()],
             "countries": [[c, *([part_shares(c, p), regions.box(c, p)] if p else [])] for c, p in r["countries"]]}
            for r in ROWS
        ],
        "kin": np.round(kin).astype(int).tolist(),
        "mothers": table_of(shares_of(events, sizes, stock, 0)),
        "fathers": table_of(shares_of(events, sizes, stock, 1)),
    }
    path = OUT / "descent.json"
    path.write_text(json.dumps(doc, separators=(",", ":")))
    print(f"{path.name}: {path.stat().st_size:,} bytes, {len(events)} movements")
    for g, value in found:
        mark = " " if g["low"] - 0.005 <= value <= g["high"] + 0.005 else "!"
        print(f" {mark} {g['id']:24} {100 * value:5.1f}  wanted {100 * g['value']:.0f} ({100 * g['low']:.0f}-{100 * g['high']:.0f})")
    print("Movements far from their source:")
    for e, s in zip(events, sizes):
        if abs(s - e["share"]) > 0.35 * (e["high"] - e["low"]):
            print(f"   {e['from']} to {e['to']} {e['start']:.0f}: {s:.3f} not {e['share']} ({e['low']}-{e['high']})")


def part_shares(code, part):
    """[years, shares] of a split country's people in one of its parts."""
    years = regions.SPLIT[code]["years"]
    return [years, [round(float(v), 4) for v in regions.part_share(code, part, years)]]


if __name__ == "__main__":
    export()
