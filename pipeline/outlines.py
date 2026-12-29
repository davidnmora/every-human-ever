"""Export country outlines in the Equal Earth projection, for the hexagon map's other view."""

import json

import numpy as np
import shapely
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient

import geography
from paths import OUT

# How many units make 1 in the projection, whose land is about 5.4 wide.
SCALE = 10_000
TOLERANCE = 0.001


TRUE = np.array([1 / geography.STRETCH, 1])


def outlines(codes):
    """One list of outer rings per code, largest first, as whole numbers. Neighbours share the points of their border."""
    pieces = {}
    for code, ring, holes in geography.parts():
        pieces.setdefault(code, []).append(shapely.make_valid(Polygon(ring * TRUE, [h * TRUE for h in holes])))
    for code in geography.POINTS:
        pieces.setdefault(code, [Polygon(geography.dot(code) * TRUE)])
    # All countries at once, so that a border is simplified the same way on both sides.
    shapes = shapely.coverage_simplify(np.array([shapely.union_all(pieces[c]) for c in codes], object), TOLERANCE)
    return [[ring for polygon in sorted(polygons(s), key=lambda p: -p.area) if len(ring := whole(polygon)) > 2] for s in shapes]


def polygons(shape):
    return [g for g in getattr(shape, "geoms", [shape]) if g.geom_type == "Polygon"]


def whole(polygon):
    """The outer ring anticlockwise and without its closing point. Holes are left out: enclaves draw on top."""
    ring = np.round(np.array(orient(polygon).exterior.coords) * SCALE).astype(int)
    return ring[1:][np.any(np.diff(ring, axis=0) != 0, axis=1)]


def main():
    codes = [c["code"] for c in json.loads((OUT / "population.json").read_text())["countries"]]
    steps = [[np.diff(r, axis=0, prepend=[[0, 0]]).ravel().tolist() for r in rings] for rings in outlines(codes)]
    out = {"version": 1, "scale": SCALE, "countries": codes, "rings": steps}
    (OUT / "outlines.json").write_text(json.dumps(out, separators=(",", ":")))


if __name__ == "__main__":
    main()
