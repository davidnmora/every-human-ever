"""Contiguous cartogram: stretch the map until each country's area matches its share of people.

Two stages. `rubber_sheet` does nearly all the work and keeps countries upright and recognisable. `flow` then
removes the area errors that are left, with the fast flow-based method of Gastner, Seguy and More (2018): treat
target area over current area as the density of a fluid, let it flow until it is even, and carry the borders along.
On its own that method gives exact areas but smears Europe and Russia badly.
"""

import numpy as np
from PIL import Image, ImageDraw
from scipy.fft import dctn, idctn
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.sparse import coo_matrix, identity
from scipy.sparse.linalg import factorized

from geography import ring_area, rings

HALF_W, HALF_H = 3.6, 1.8
GRID_W, GRID_H = 1024, 512
CELL = 2 * HALF_W / GRID_W
STEP = 0.0165
ROUNDS = 16
# The sea shrinks more from east to west, which brings the continents closer together.
SEA_SCALE = np.array([0.4, 0.6])
SEA_STIFFNESS, SEA_PUSH, SEA_MIN = 0.008, 1.0, 0.25
HOME = 1e-3  # pull of every point of the map towards its place in the home layout
BLURS = (2.0, 1.2, 0.8)
STEPS = 28


class Shapes:
    """All country rings in one point array, so that a deformation is a single array operation."""

    def __init__(self):
        source = rings()
        self.codes = sorted(source)
        self.spans, self.owner, points, at = [], [], [], 0
        for i, code in enumerate(self.codes):
            for r in source[code]:
                self.spans.append((at, at + len(r)))
                self.owner.append(i)
                points.append(r)
                at += len(r)
        self.points = np.concatenate(points)
        self.owner = np.array(self.owner)
        # Big rings first, so enclaves such as Lesotho are painted over what surrounds them.
        self.order = np.argsort([-ring_area(self.points[a:b]) for a, b in self.spans], kind="stable")

    def areas(self, points):
        ring = np.array([ring_area(points[a:b]) for a, b in self.spans])
        return np.bincount(self.owner, ring, len(self.codes))

    def raster(self, points, to_pixels, size):
        """Image of country index + 1, 0 for sea."""
        image = Image.new("I", size, 0)
        draw = ImageDraw.Draw(image)
        px = to_pixels(points)
        for k in self.order:
            a, b = self.spans[k]
            draw.polygon(px[a:b].ravel().tolist(), fill=int(self.owner[k]) + 1)
        return np.asarray(image)


def to_grid(p):
    return np.stack([(p[:, 0] + HALF_W) / CELL - 0.5, (p[:, 1] + HALF_H) / CELL - 0.5], axis=1)


def flow(points, density):
    mean = density.mean()
    # Solve div J = density - mean with no flow through the edges, then J = grad(psi).
    c = dctn(density - mean, type=2, norm="ortho")
    ky = 2 - 2 * np.cos(np.pi * np.arange(GRID_H) / GRID_H)
    kx = 2 - 2 * np.cos(np.pi * np.arange(GRID_W) / GRID_W)
    k = ky[:, None] + kx[None, :]
    k[0, 0] = 1
    c /= -k
    c[0, 0] = 0
    psi = idctn(c, type=2, norm="ortho")
    jy, jx = np.gradient(psi)

    def velocity(p, t):
        at = [p[:, 1], p[:, 0]]
        rho = map_coordinates(density, at, order=1, mode="nearest") * (1 - t) + mean * t
        return np.stack([map_coordinates(j, at, order=1, mode="nearest") / rho for j in (jx, jy)], axis=1)

    p = to_grid(points)
    # Most of the movement happens early, while the density is still uneven.
    times = np.linspace(0, 1, STEPS + 1) ** 1.6
    for t0, t1 in zip(times[:-1], times[1:]):
        dt = t1 - t0
        half = p + velocity(p, t0) * dt / 2
        p = p + velocity(half, (t0 + t1) / 2) * dt
    return np.stack([(p[:, 0] + 0.5) * CELL - HALF_W, (p[:, 1] + 0.5) * CELL - HALF_H], axis=1)


def rubber_sheet(shapes, target, home=None):
    """Stretch a grid so that each country is a scaled, upright copy of itself as nearly as its neighbours allow.

    Every grid edge inside a country wants to be `scale` times as long and to keep its direction. Sea edges are soft.
    That is linear least squares. The scales are then nudged until the areas come out right. `home` is the grid of
    another map: a weak pull towards it keeps the continents in the same places at all times.

    Returns the moved points and the grid.
    """
    p0 = shapes.points
    lo = p0.min(axis=0) - 0.15
    nx, ny = np.ceil((p0.max(axis=0) + 0.15 - lo) / STEP).astype(int) + 1
    owner = shapes.raster(p0, lambda q: (q - lo) / STEP, (int(nx), int(ny)))
    ids = np.arange(nx * ny).reshape(ny, nx)
    pairs = [(ids[:, :-1], ids[:, 1:], (1, 0)), (ids[:-1], ids[1:], (0, 1)),
             (ids[:-1, :-1], ids[1:, 1:], (1, 1)), (ids[:-1, 1:], ids[1:, :-1], (-1, 1))]
    i = np.concatenate([a.ravel() for a, _, _ in pairs])
    j = np.concatenate([b.ravel() for _, b, _ in pairs])
    rest = np.concatenate([np.tile(d, (a.size, 1)) for a, _, d in pairs]) * STEP
    flat = owner.ravel()
    oi, oj = flat[i], flat[j]
    sea = (oi == 0) | (oj == 0)

    area0 = shapes.areas(p0)
    want = np.sqrt(np.clip(target / area0, 0.004, 60))
    scale = want.copy()
    stiff = np.concatenate([[0], np.clip(want, 0.8, 2.5)])
    soft = np.full(len(i), SEA_STIFFNESS)
    n = nx * ny
    grid = None
    for step in range(ROUNDS):
        if step % 4 == 0:
            w = np.where(sea, soft, (stiff[oi] + stiff[oj]) / 2)
            incidence = coo_matrix(
                (np.concatenate([np.ones(len(i)), -np.ones(len(i))]), (np.tile(np.arange(len(i)), 2), np.concatenate([j, i]))),
                shape=(len(i), n),
            ).tocsr()
            weighted = incidence.T.multiply(w).tocsr()
            solve = factorized((weighted @ incidence + identity(n) * (1e-7 if home is None else HOME)).tocsc())
        s = np.concatenate([[0], scale])
        length = np.where(sea[:, None], SEA_SCALE, np.minimum(s[oi], s[oj])[:, None])
        rhs = weighted @ (rest * length)
        if home is not None:
            rhs = rhs + HOME * home
        grid = np.stack([solve(rhs[:, 0]), solve(rhs[:, 1])], axis=1)
        # Where the sea is being crushed or folded over, make it push back.
        along = ((grid[j] - grid[i]) * rest).sum(axis=1) / (rest**2).sum(axis=1)
        soft = np.where(sea & (along < SEA_MIN), np.minimum(soft * 3, SEA_PUSH), soft)
        q = (p0 - lo) / STEP
        moved = np.stack([map_coordinates(grid[:, k].reshape(ny, nx), [q[:, 1], q[:, 0]], order=1) for k in (0, 1)], axis=1)
        ratio = target / np.maximum(shapes.areas(moved), 1e-9)
        scale = np.clip(scale * np.clip(ratio, 0.25, 4) ** 0.35, want / 4, want * 3)
    return moved, grid


def targets(shapes, people):
    """Area each country should have, on a map with the land area of the real one."""
    return people / people.sum() * shapes.areas(shapes.points).sum()


def unit_area(shapes, points):
    return points / np.sqrt(shapes.areas(points).sum())


def home_grid(shapes, people):
    """The layout that all other maps are held to, centred."""
    points, grid = rubber_sheet(shapes, targets(shapes, people))
    return grid - (points.min(axis=0) + points.max(axis=0)) / 2


def sheet(shapes, people, home):
    """First stage. `people` is one number per shapes.codes. Total land area comes out as 1."""
    return unit_area(shapes, rubber_sheet(shapes, targets(shapes, people), home)[0])


def steady(sheets, sigma):
    """Take the jitter out of a series of maps by averaging each with its neighbours in time."""
    sheets = np.array(sheets)
    at = np.arange(len(sheets))
    out = []
    for k in at:
        near = np.exp(-0.5 * ((at - k) / sigma) ** 2) * (abs(at - k) <= 3 * sigma)
        # The same reach on both sides, so that the first and last maps are not pulled inwards.
        near[abs(at - k) > min(k, at[-1] - k)] = 0
        out.append(np.tensordot(near / near.sum(), sheets, axes=1))
    return out


def settle(shapes, points, people):
    """Second stage: exact areas."""
    target = targets(shapes, people)
    points = unit_area(shapes, points) * np.sqrt(target.sum())
    for blur in BLURS:
        area = shapes.areas(points)
        density = np.clip(target / np.maximum(area, 1e-9), 0.3, 3)
        grid = shapes.raster(points, to_grid, (GRID_W, GRID_H))
        points = flow(points, gaussian_filter(np.concatenate([[1.0], density])[grid], blur, mode="nearest"))
    return unit_area(shapes, points)
