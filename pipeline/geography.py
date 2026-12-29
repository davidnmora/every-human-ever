"""Country shapes in the Equal Earth projection, as rings of points ready to be deformed."""

import functools
import json
import math

import numpy as np
from shapely import segmentize
from shapely.geometry import Polygon

from paths import INPUT

# Centred a little east of Greenwich so that the seam falls in the Bering Strait, not through Chukotka.
CENTRE_LON = 11.0
A1, A2, A3, A4 = 1.340264, -0.081106, 0.000893, 0.003796
# `equal_earth` makes everything this much too wide: a mistake found after the hexagon maps were built on it. They depend
# on it, and so do the people on them, so it stays until all data is made anew. True shapes divide x by it.
STRETCH = math.sqrt(3)
MAX_SEGMENT = 0.012
TOLERANCE = 0.0025

# Without people, or without a figure in the population data.
UNPEOPLED = {"ATA", "ATF", "HMD", "IOT", "NFK", "PCN", "SGS"}
# French overseas departments are part of France in Natural Earth: (lon min, lon max, lat min, lat max).
FRANCE_PARTS = {
    "GUF": (-55, -51, 2, 6), "GLP": (-62, -61, 15.8, 16.6), "MTQ": (-61.3, -60.7, 14.3, 15),
    "REU": (55, 56, -22, -20.5), "MYT": (45, 45.4, -13.1, -12.5),
}
# Too small to have a shape at this scale: (lon, lat).
POINTS = {"GIB": (-5.35, 36.14), "BES": (-68.27, 12.18), "SJM": (16, 78.5), "TKL": (-171.8, -9.2), "TUV": (179.2, -8.5)}
MERGE = {"SOL": "SOM", "CYN": "CYP", "KAS": "IND", "KOS": "XKX", "ALD": "FIN"}


def equal_earth(lonlat):
    lon = (np.asarray(lonlat)[..., 0] - CENTRE_LON + 180) % 360 - 180
    t = np.arcsin(math.sqrt(3) / 2 * np.sin(np.radians(np.asarray(lonlat)[..., 1])))
    t2 = t * t
    t6 = t2**3
    d = math.sqrt(3) * (9 * A4 * t6 * t2 + 7 * A3 * t6 + 3 * A2 * t2 + A1)
    x = 2 * np.radians(lon) * math.sqrt(3) * np.cos(t) / d
    y = t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))
    return np.stack([x, y], axis=-1)


def country_code(properties):
    code = MERGE.get(properties["ADM0_A3"], properties["ISO_A3_EH"])
    return properties["ADM0_A3"] if code == "-99" else code


def parts():
    """Every piece of land as (code, outer ring, holes), projected, in the detail of the source."""
    with open(INPUT / "ne-countries-50m.geojson") as f:
        features = json.load(f)["features"]
    for feature in features:
        code = country_code(feature["properties"])
        if code in UNPEOPLED:
            continue
        geometry = feature["geometry"]
        for part in geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]:
            lon, lat = np.mean(part[0], axis=0)[:2]
            home = code
            if code == "FRA":
                for other, (w, e, s, n) in FRANCE_PARTS.items():
                    if w <= lon <= e and s <= lat <= n:
                        home = other
            xy = equal_earth(np.array(part[0])[:, :2])
            if np.ptp(xy[:, 0]) > 3:
                # Crosses the seam: keep the side most of it is on.
                side = np.sign(np.median(xy[:, 0]))
                xy = xy[np.sign(xy[:, 0]) == side]
            yield home, xy, [equal_earth(np.array(hole)[:, :2]) for hole in part[1:]]


def dot(code):
    """A small square for a country without a shape."""
    c = equal_earth(np.array(POINTS[code], float))
    return c + 0.002 * np.array([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]])


@functools.lru_cache(maxsize=None)
def rings():
    """{code: [outer ring as an (n, 2) array, ...]}, largest first. Holes are left out: enclaves draw on top."""
    out = {}
    for code, xy, _ in parts():
        shape = Polygon(xy).simplify(TOLERANCE)
        shape = Polygon(xy) if shape.is_empty else shape
        out.setdefault(code, []).append(np.array(segmentize(shape, MAX_SEGMENT).exterior.coords))
    for code in POINTS:
        if code not in out:
            out[code] = [dot(code)]
    for code in out:
        out[code].sort(key=lambda r: -ring_area(r))
    return out


def ring_area(r):
    x, y = r[:, 0], r[:, 1]
    return 0.5 * abs(np.dot(x[:-1], y[1:]) - np.dot(x[1:], y[:-1]))
