"""Population by present-day country and year, cleaned from Our World in Data, plus the UN projection range.

Run directly to write web/public/data/population.json (see data/FORMAT.md).
"""

import csv
import functools
import gzip
import json
from collections import defaultdict

import numpy as np

from paths import INPUT, OUT

CONTINENTS = ["Africa", "Asia", "Europe", "North America", "South America", "Oceania"]
LAST_ESTIMATE = 2023

# Places Natural Earth files under "Seven seas", or has no shape for at this scale.
CONTINENT_FIXES = {
    "MDV": "Asia", "MUS": "Africa", "SYC": "Africa", "SHN": "Africa", "REU": "Africa", "MYT": "Africa",
    "GLP": "North America", "MTQ": "North America", "BES": "North America", "GUF": "South America",
    "GIB": "Europe", "SJM": "Europe", "TKL": "Oceania", "TUV": "Oceania",
}
NAME_FIXES = {
    "COD": "DR Congo", "COG": "Congo", "FSM": "Micronesia", "MAF": "Saint Martin", "SXM": "Sint Maarten",
    "BES": "Caribbean Netherlands", "TLS": "Timor-Leste",
}


def read_owid():
    """{code or name: {year: population}}. Aggregates have no 3-letter code and are keyed by name."""
    series, names = defaultdict(dict), {}
    with open(INPUT / "owid-population.csv", newline="") as f:
        for row in csv.DictReader(f):
            value = row["population_historical"] or row["population_projection__projected"]
            if value:
                key = row["code"] if len(row["code"]) == 3 else row["entity"]
                series[key][int(row["year"])] = float(value)
                names[key] = row["entity"]
    return series, names


def interpolate(points, years):
    """Straight lines between known years, zero outside them."""
    known = sorted(points)
    return np.interp(years, known, [points[y] for y in known], left=0, right=0)


def apply_border_fixes(series, years):
    """Fill the holes left by countries the source files under another name in some periods."""
    # Serbia before 1800 is only given together with Montenegro.
    union = series["Serbia and Montenegro"]
    series["SRB"].update({y: v for y, v in union.items() if y < 1800})
    # Kosovo is separate from Serbia from 1950, when the UN series starts.
    series["XKX"] = {y: v for y, v in series["Kosovo"].items() if y >= 1950}
    # Curacao carries the Netherlands Antilles until its own series starts in 1950.
    antilles = series.pop("ANT")
    series["CUW"].update({y: v for y, v in antilles.items() if y < 1950})
    # Ireland is given as a whole island from 1800, and not at all before that. Until 1800 it gets
    # what is left of the world total once every other country is counted.
    series["IRL"].update({y: v for y, v in series["Ireland (whole island)"].items() if y < 1950})
    codes = [k for k in series if len(k) == 3]
    for y in years:
        if y < 1800:
            rest = sum(interpolate(series[c], [y])[0] for c in codes if c != "IRL")
            series["IRL"][y] = max(0.0, series["World"][y] - rest)


def read_range():
    """World projection range: {"80": {year: (low, high)}, "95": ...}."""
    found = {}
    with gzip.open(INPUT / "wpp-total.csv.gz", "rt", encoding="utf-8-sig", newline="") as f:
        for line in f:
            if ",World," in line and " PI," in line:
                row = next(csv.reader([line]))
                if row[9] == "World":
                    side, level, _ = row[11].split() if row[11] != "Median PI" else ("Median", "", "")
                    if side != "Median":
                        found[level, side, int(row[12])] = float(row[16]) * 1000
    years = sorted({y for _, _, y in found})
    return {lv: {y: (found[lv, "Lower", y], found[lv, "Upper", y]) for y in years} for lv in ("80", "95")}


def natural_earth_continents():
    with open(INPUT / "ne-countries-50m.geojson") as f:
        features = json.load(f)["features"]
    out = {}
    for p in (f["properties"] for f in features):
        out[p["ADM0_A3"]] = out[p["ISO_A3_EH"]] = p["CONTINENT"]
    out["XKX"] = "Europe"
    return {**out, **CONTINENT_FIXES}


@functools.lru_cache(maxsize=None)
def load():
    """Returns years, world totals, and countries as [{code, name, continent, pop: array over years}]."""
    series, names = read_owid()
    years = sorted(series["World"])
    apply_border_fixes(series, years)
    names["XKX"] = "Kosovo"
    continents = natural_earth_continents()
    countries = [
        {
            "code": code,
            "name": NAME_FIXES.get(code, names[code]),
            "continent": CONTINENTS.index(continents[code]),
            "pop": interpolate(series[code], years),
        }
        for code in sorted(k for k in series if len(k) == 3)
    ]
    world = np.array([series["World"][y] for y in years])
    return years, world, countries


def export():
    years, world, countries = load()
    rng = read_range()
    range_years = [y for y in rng["95"] if y > LAST_ESTIMATE]
    doc = {
        "version": 1,
        "lastEstimate": LAST_ESTIMATE,
        "years": years,
        "world": [round(v) for v in world],
        "continents": CONTINENTS,
        "countries": [
            {k: c[k] for k in ("code", "name", "continent")} | {"pop": [round(v) for v in c["pop"]]}
            for c in countries
        ],
        "range": {
            "years": range_years,
            **{
                name: [round(rng[lv][y][i]) for y in range_years]
                for name, lv, i in [("low95", "95", 0), ("low80", "80", 0), ("high80", "80", 1), ("high95", "95", 1)]
            },
        },
    }
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / "population.json"
    path.write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    print(f"{path.name}: {len(countries)} countries, {len(years)} years, {path.stat().st_size:,} bytes")


if __name__ == "__main__":
    export()
