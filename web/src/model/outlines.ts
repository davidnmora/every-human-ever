/** The countries' real outlines, and where the hexagons of the map go inside them. Units are those of the Equal Earth projection. */
import type { Layout } from './data.ts';
import { hexX, hexY, SQRT3 } from './hexgrid.ts';
import type { Box } from './steps.ts';

export type OutlinesFile = { version: number; scale: number; countries: string[]; rings: number[][][] };
/** Rings are x, y, x, y, ..., anticlockwise, not closed, largest first. */
export type Outline = { rings: Float32Array[]; area: number; x0: number; y0: number; x1: number; y1: number };

export function parseOutlines(file: OutlinesFile): Outline[] {
  if (file.version !== 1) throw new Error(`outlines.json has version ${file.version}`);
  return file.rings.map((steps) => {
    const rings = steps.map((ring) => {
      const at = [0, 0];
      return Float32Array.from(ring, (d, i) => (at[i % 2] += d) / file.scale);
    });
    const outline = { rings, area: 0, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const ring of rings) {
      eachEdge(ring, (ax, ay, bx, by) => {
        outline.area += (ax * by - bx * ay) / 2;
        outline.x0 = Math.min(outline.x0, ax);
        outline.x1 = Math.max(outline.x1, ax);
        outline.y0 = Math.min(outline.y0, ay);
        outline.y1 = Math.max(outline.y1, ay);
      });
    }
    return outline;
  });
}

function eachEdge(ring: Float32Array, visit: (ax: number, ay: number, bx: number, by: number) => void) {
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) visit(ring[j], ring[j + 1], ring[i], ring[i + 1]);
}

function inside({ rings, x0, y0, x1, y1 }: Outline, x: number, y: number): boolean {
  let odd = false;
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  for (const ring of rings) {
    eachEdge(ring, (ax, ay, bx, by) => {
      if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) odd = !odd;
    });
  }
  return odd;
}

/** The bounds of the land without far-off islands, which would leave wide margins of empty sea. */
export function mainland(outlines: Outline[]) {
  const total = outlines.reduce((sum, o) => sum + o.area, 0);
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const ring of outlines.flatMap((o) => o.rings)) {
    let area = 0;
    eachEdge(ring, (ax, ay, bx, by) => (area += (ax * by - bx * ay) / 2));
    if (area < 0.0005 * total) continue;
    eachEdge(ring, (x, y) => {
      box.x0 = Math.min(box.x0, x);
      box.x1 = Math.max(box.x1, x);
      box.y0 = Math.min(box.y0, y);
      box.y1 = Math.max(box.y1, y);
    });
  }
  return box;
}

/** How far the real map is moved, against its height. This is where the hexagons are, for they leave out the empty Pacific. */
const WEST = -0.22;
/**
 * Lays the outlines over the hexagons, which are framed by `box` in a free area of this `aspect`, so that they have the
 * least way to go. Returns where the outlines' origin goes, and how large they are.
 */
export function layOver(land: ReturnType<typeof mainland>, box: Box, aspect: number): [x: number, y: number, scale: number] {
  const high = Math.max(box.h, box.w / aspect);
  const wide = high * aspect;
  const { x0, x1, y0, y1 } = land;
  const scale = Math.min(high / (y1 - y0), wide / (x1 - x0));
  const west = Math.min(wide / 2 - scale * x1, Math.max(-wide / 2 - scale * x0, WEST * high));
  return [box.x + west, box.y - (scale * (y0 + y1)) / 2, scale];
}

/** From large to small. Outlines have no holes, so an enclave must be drawn after the country around it, and found before it. */
export const bySize = (outlines: Outline[]) => outlines.map((_, c) => c).sort((a, b) => outlines[b].area - outlines[a].area);

/** The country at a point, or -1. */
export const countryAt = (outlines: Outline[], x: number, y: number) => bySize(outlines).findLast((c) => inside(outlines[c], x, y)) ?? -1;

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/**
 * What happens when, on the way from the hexagon map (0) to the outlines (1). The hexagons travel; their gaps close;
 * the outlines come in over them; and what sticks out draws back under the land.
 */
export const phases = (morph: number) => ({
  travel: smooth(0, 0.7, morph),
  close: smooth(0.45, 0.72, morph),
  fill: smooth(0.62, 0.86, morph),
  sink: smooth(0.78, 1, morph),
});

/** The same in two parts, for the story: how far the hexagons have gone into the outlines, and how far the land has come in over them. */
export const inParts = (travel: number, land: number) => ({
  travel, close: smooth(0, 0.5, land), fill: smooth(0.35, 0.8, land), sink: smooth(0.7, 1, land),
});

/** Places for a country's hexagons, and their circumradius. */
type Sites = { x: Float32Array; y: Float32Array; radius: number };
/** A country as a grid of small squares: `on` marks those on land, and x and y are their centres. */
type Land = { cell: number; w: number; h: number; on: Uint8Array; x: number[]; y: number[] };

/** Squares per hexagon, at least so many squares per country, and at most so many along its side. */
const DETAIL = 6;
const LEAST = 400;
const LONGEST = 256;
/** Up to so many hexagons are placed one by one; more of them make a honeycomb. */
const FEW = 12;

function landOf(outline: Outline, squares: number): Land {
  const { rings, area, x0, y0, x1, y1 } = outline;
  const cell = Math.max(Math.sqrt(area / squares), (x1 - x0) / LONGEST, (y1 - y0) / LONGEST);
  const w = Math.ceil((x1 - x0) / cell) + 1;
  const h = Math.ceil((y1 - y0) / cell) + 1;
  const land: Land = { cell, w, h, on: new Uint8Array(w * h), x: [], y: [] };
  // Where each row of the grid crosses the coast. Between the first and second crossing is land, and so on.
  const rows: number[][] = Array.from({ length: h }, () => []);
  for (const ring of rings) {
    eachEdge(ring, (ax, ay, bx, by) => {
      const [low, high] = ay < by ? [ay, by] : [by, ay];
      for (let r = Math.ceil((low - y0) / cell - 0.5); y0 + (r + 0.5) * cell < high; r++) rows[r].push(ax + ((y0 + (r + 0.5) * cell - ay) / (by - ay)) * (bx - ax));
    });
  }
  rows.forEach((row, r) => {
    row.sort((a, b) => a - b);
    for (let i = 0; i + 1 < row.length; i += 2) {
      for (let c = Math.ceil((row[i] - x0) / cell - 0.5); x0 + (c + 0.5) * cell < row[i + 1]; c++) {
        land.on[r * w + c] = 1;
        land.x.push(x0 + (c + 0.5) * cell);
        land.y.push(y0 + (r + 0.5) * cell);
      }
    }
  });
  if (!land.x.length) [land.x, land.y] = [[rings[0][0]], [rings[0][1]]];
  return land;
}

function nearestLand(land: Land, x: number, y: number): [number, number] {
  let best = 0;
  let least = Infinity;
  for (let i = 0; i < land.x.length; i++) {
    const far = (land.x[i] - x) ** 2 + (land.y[i] - y) ** 2;
    if (far < least) [least, best] = [far, i];
  }
  return [land.x[best], land.y[best]];
}

/** A few places, each in the middle of its share of the land. */
function spread(land: Land, n: number): Sites {
  const every = Math.max(1, Math.floor(land.x.length / LEAST));
  const count = Math.ceil(land.x.length / every);
  const x = Float32Array.from({ length: n }, (_, i) => land.x[every * Math.floor(((i + 0.5) / n) * count)]);
  const y = Float32Array.from({ length: n }, (_, i) => land.y[every * Math.floor(((i + 0.5) / n) * count)]);
  for (let round = 0; round < 12 && n < count; round++) {
    const sums = Array.from({ length: n }, () => [0, 0, 0]);
    for (let i = 0; i < land.x.length; i += every) {
      let [best, least] = [0, Infinity];
      for (let s = 0; s < n; s++) {
        const far = (land.x[i] - x[s]) ** 2 + (land.y[i] - y[s]) ** 2;
        if (far < least) [least, best] = [far, s];
      }
      sums[best][0] += land.x[i];
      sums[best][1] += land.y[i];
      sums[best][2]++;
    }
    sums.forEach(([sx, sy, m], s) => m && ([x[s], y[s]] = [sx / m, sy / m]));
  }
  for (let s = 0; s < n; s++) [x[s], y[s]] = nearestLand(land, x[s], y[s]);
  return { x, y, radius: Math.sqrt((land.x.length * land.cell ** 2) / n / (1.5 * SQRT3)) };
}

/** A honeycomb over the land with `n` cells on it. */
function honeycomb(land: Land, { x0, y0 }: Outline, n: number): Sites {
  let radius = Math.sqrt((land.x.length * land.cell ** 2) / n / (1.5 * SQRT3));
  let best = { x: [] as number[], y: [] as number[], radius };
  // The number of cells jumps as they grow, so try sizes and offsets until it is right, or as little above as possible.
  for (let attempt = 0; attempt < 14 && best.x.length !== n; attempt++) {
    const [x, y]: number[][] = [[], []];
    const shift = (attempt * 0.618) % 1;
    for (let r = 0, cy = shift * 1.5 * radius; cy < land.h * land.cell; r++, cy += 1.5 * radius) {
      const row = land.w * Math.floor(cy / land.cell);
      for (let cx = ((shift * 7 + r / 2) % 1) * SQRT3 * radius; cx < land.w * land.cell; cx += SQRT3 * radius) {
        if (!land.on[row + Math.floor(cx / land.cell)]) continue;
        x.push(x0 + cx);
        y.push(y0 + cy);
      }
    }
    if (x.length >= n && (best.x.length < n || x.length < best.x.length)) best = { x, y, radius };
    radius *= attempt < 4 ? Math.sqrt(Math.max(1, x.length) / n) : x.length < n ? 0.99 : 1.004;
  }
  if (best.x.length < n) return spread(land, n);
  return { x: Float32Array.from(best.x.slice(0, n)), y: Float32Array.from(best.y.slice(0, n)), radius: best.radius };
}

/** Put the `middle` smallest by `key` first, in no other order. */
function halve(items: Uint16Array, key: ArrayLike<number>, middle: number) {
  for (let low = 0, high = items.length - 1; low < high; ) {
    const pivot = key[items[(low + high) >> 1]];
    let [i, j] = [low, high];
    while (i <= j) {
      while (key[items[i]] < pivot) i++;
      while (key[items[j]] > pivot) j--;
      if (i <= j) {
        const item = items[i];
        items[i++] = items[j];
        items[j--] = item;
      }
    }
    if (middle <= j) high = j;
    else if (middle >= i) low = i;
    else return;
  }
}

/** Where the hexagons of each step go. Everything is worked out when first asked for, and kept. */
export class Places {
  private readonly lands = new Map<number, Land>();
  private readonly sites = new Map<string, Sites>();
  private readonly steps = new Map<number, Float32Array>();
  /** The most hexagons each country ever has. */
  private readonly most = new Uint16Array(256);
  private readonly layout: Layout;
  private readonly outlines: Outline[];

  constructor(layout: Layout, outlines: Outline[]) {
    this.layout = layout;
    this.outlines = outlines;
    for (const { slot } of layout.at) {
      const counts = new Uint16Array(outlines.length);
      for (const s of slot) counts[layout.slotCountry[s]]++;
      counts.forEach((n, c) => (this.most[c] = Math.max(this.most[c], n)));
    }
  }

  private land(country: number): Land {
    const land = this.lands.get(country) ?? landOf(this.outlines[country], Math.max(LEAST, DETAIL * this.most[country]));
    this.lands.set(country, land);
    return land;
  }

  /** The middle of a country's largest piece of land, for its label. */
  middle(country: number): [number, number] {
    const [sum, x, y] = [[0, 0, 0], 0, 1];
    eachEdge(this.outlines[country].rings[0], (ax, ay, bx, by) => {
      const cross = ax * by - bx * ay;
      sum[x] += (ax + bx) * cross;
      sum[y] += (ay + by) * cross;
      sum[2] += 3 * cross;
    });
    return nearestLand(this.land(country), sum[x] / sum[2], sum[y] / sum[2]);
  }

  /** x, y and circumradius of every hexagon of a step, in the order of the layout. */
  at(step: number): Float32Array {
    const known = this.steps.get(step);
    if (known) return known;
    const { slot, q, r } = this.layout.at[step];
    const x = Float32Array.from(q, (_, h) => hexX(q[h], r[h]));
    const y = Float32Array.from(r, hexY);
    const groups = new Map<number, number[]>();
    slot.forEach((s, h) => {
      const country = this.layout.slotCountry[s];
      groups.get(country)?.push(h) ?? groups.set(country, [h]);
    });
    const out = new Float32Array(3 * slot.length);
    for (const [country, hexes] of groups) {
      const n = hexes.length;
      const name = `${country} ${n}`;
      const land = this.land(country);
      const sites = this.sites.get(name) ?? (n > FEW ? honeycomb(land, this.outlines[country], n) : spread(land, n));
      this.sites.set(name, sites);
      // Halve both along the same line, again and again: west goes to west and north to north, so neighbours stay close.
      const match = (from: Uint16Array, to: Uint16Array) => {
        if (from.length === 1) return out.set([sites.x[to[0]], sites.y[to[0]], sites.radius], 3 * from[0]);
        const range = (values: Float32Array) => {
          let [low, high] = [Infinity, -Infinity];
          for (const i of to) [low, high] = [Math.min(low, values[i]), Math.max(high, values[i])];
          return high - low;
        };
        const wide = range(sites.x) > range(sites.y);
        const middle = from.length >> 1;
        halve(from, wide ? x : y, middle);
        halve(to, wide ? sites.x : sites.y, middle);
        match(from.subarray(0, middle), to.subarray(0, middle));
        match(from.subarray(middle), to.subarray(middle));
      };
      match(Uint16Array.from(hexes), Uint16Array.from(hexes, (_, i) => i));
    }
    this.steps.set(step, out);
    return out;
  }
}
