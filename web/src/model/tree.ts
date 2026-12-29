import { fullness, isPooled, type Layout, type Population } from './data.ts';
import { cellKey, hexX, hexY } from './hexgrid.ts';
import { blockMoves } from './moves.ts';
import type { People } from './people.ts';

/**
 * The hexagon maps stacked through time. Every hexagon between two steps is one piece of the tree: a leaning column
 * from where it stood to where it stands next. Before the first map, the columns run down to a single trunk in Africa.
 * Pieces are in order of time.
 */
export type Tree = {
  count: number;
  /** x, y at the bottom, x, y at the top, in the units of the hexagon map. */
  place: Float32Array;
  /** Year at the bottom and at the top. */
  years: Float32Array;
  /** Radius at the bottom and at the top; a full hexagon has 1. */
  size: Float32Array;
  /** Which way is out, or 0, 0 in the middle of a continent. */
  out: Float32Array;
  /** Country, or -1 - continent. */
  who: Int16Array;
  arrivals: Arrival[];
};
export type Arrival = { continent: number; year: number; x: number; y: number };

/**
 * When people reached each continent (as in pipeline/people.py), where from, and how many years the branch takes to
 * get there. The routes are a sketch. `via` is a detour, in map units: the way to America led past the far north.
 */
const ROUTES: Record<string, { from: string; year: number; takes: number; via?: [number, number] }> = {
  Asia: { from: 'Africa', year: -52_000, takes: 6000 },
  Oceania: { from: 'Asia', year: -48_000, takes: 4000 },
  Europe: { from: 'Asia', year: -43_000, takes: 4000 },
  'North America': { from: 'Asia', year: -14_000, takes: 5000, via: [-2, 13] },
  'South America': { from: 'North America', year: -12_500, takes: 1500 },
};
/** Length of a piece before the first map, in years. */
const FINE = 500;
/** Someone is there, but too few to count. */
const FEW = 0.02;
const AROUND = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]] as const;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};
type Spot = { x: number; y: number; size: number };

export function buildTree(population: Population, layout: Layout, people: People): Tree {
  const place: number[] = [];
  const years: number[] = [];
  const size: number[] = [];
  const out: number[] = [];
  const who: number[] = [];
  const add = (a: Spot, b: Spot, from: number, to: number, nx: number, ny: number, of: number) => {
    place.push(a.x, a.y, b.x, b.y);
    years.push(from, to);
    size.push(a.size, b.size);
    out.push(nx, ny);
    who.push(of);
  };

  const arrivals = roots(population, layout, people, add);

  const cells = layout.at.map(({ q, r }) => {
    const set = new Set<number>();
    q.forEach((_, h) => set.add(cellKey(q[h], r[h])));
    return set;
  });
  /** The sum of the directions in which a hexagon has no neighbour, or null if it has them all. */
  const open = (k: number, h: number): [number, number] | null => {
    const { q, r } = layout.at[k];
    let [x, y, n] = [0, 0, 0];
    for (const [dq, dr] of AROUND) {
      if (cells[k].has(cellKey(q[h] + dq, r[h] + dr))) continue;
      x += hexX(dq, dr);
      y += hexY(dr);
      n++;
    }
    return n ? [x, y] : null;
  };

  for (let k = 0; k + 1 < layout.steps.length; k++) {
    const [a, b] = [layout.at[k], layout.at[k + 1]];
    const [from, to] = [layout.steps[k], layout.steps[k + 1]];
    const blocks = blockMoves(layout, k, k + 1);
    const grow = layout.scales[k + 1] / layout.scales[k];
    const spot = (at: typeof a, h: number): Spot => ({
      x: hexX(at.q[h], at.r[h]),
      y: hexY(at.r[h]),
      size: Math.sqrt(fullness(at.fill[h])),
    });
    for (let i = 0, j = 0; i < a.slot.length || j < b.slot.length; ) {
      const sa = i < a.slot.length ? a.slot[i] : Infinity;
      const sb = j < b.slot.length ? b.slot[j] : Infinity;
      const country = layout.slotCountry[Math.min(sa, sb)];
      const block = blocks.get(country);
      const [lower, upper] = [sa <= sb ? i++ : -1, sb <= sa ? j++ : -1];
      const [openA, openB] = [lower < 0 ? null : open(k, lower), upper < 0 ? null : open(k + 1, upper)];
      // Columns in the middle of a continent cannot be seen.
      if (lower >= 0 && upper >= 0 && !openA && !openB) continue;
      const pooled = isPooled(upper < 0 ? a.fill[lower] : b.fill[upper]);
      const of = pooled ? -1 - population.countries[country].continent : country;
      const [x, y] = [(openA?.[0] ?? 0) + (openB?.[0] ?? 0), (openA?.[1] ?? 0) + (openB?.[1] ?? 0)];
      const far = Math.hypot(x, y) || 1;
      // A hexagon that comes or goes tapers to a point, which moves with its country.
      let [low, high] = [lower < 0 ? null : spot(a, lower), upper < 0 ? null : spot(b, upper)];
      high ??= block ? { x: low!.x + block[0], y: low!.y + block[1], size: 0 } : { x: low!.x * grow, y: low!.y * grow, size: 0 };
      low ??= block ? { x: high.x - block[0], y: high.y - block[1], size: 0 } : { x: high.x / grow, y: high.y / grow, size: 0 };
      add(low, high, from, to, x / far, y / far, of);
    }
  }
  return {
    count: who.length,
    place: Float32Array.from(place),
    years: Float32Array.from(years),
    size: Float32Array.from(size),
    out: Float32Array.from(out),
    who: Int16Array.from(who),
    arrivals,
  };
}

/** Everything before the first map: one column down from each of its hexagons, joined into branches. */
function roots(
  population: Population,
  layout: Layout,
  people: People,
  add: (a: Spot, b: Spot, from: number, to: number, nx: number, ny: number, of: number) => void,
): Arrival[] {
  const first = layout.at[0];
  const end = layout.steps[0];
  const names = population.continents;
  const strands = names.map((_, c) =>
    [...first.slot.keys()]
      .filter((h) => population.countries[layout.slotCountry[first.slot[h]]].continent === c)
      .map((h) => ({ x: hexX(first.q[h], first.r[h]), y: hexY(first.r[h]), full: fullness(first.fill[h]) })),
  );
  const whole = strands.map((list) => list.reduce((sum, s) => sum + s.full, 0));
  const hubs = strands.map((list, c) => ({
    x: list.reduce((sum, s) => sum + s.x * s.full, 0) / whole[c],
    y: list.reduce((sum, s) => sum + s.y * s.full, 0) / whole[c],
  }));

  const at = (c: number, s: (typeof strands)[number][number], year: number): Spot => {
    const route = ROUTES[names[c]];
    const hub = hubs[c];
    const settled = route?.year ?? people.start;
    // Counts meet those of the first map at its year.
    const crowd = year >= end ? s.full : (people.aliveIn(year, c) / people.aliveIn(end, c)) * s.full;
    const size = Math.max(FEW, Math.sqrt(crowd));
    let { x, y } = hub;
    if (year < settled) {
      const t = ease((year - settled + route.takes) / route.takes);
      const from = hubs[names.indexOf(route.from)];
      const via = route.via ?? [(from.x + x) / 2, (from.y + y) / 2];
      x = (1 - t) ** 2 * from.x + 2 * t * (1 - t) * via[0] + t * t * x;
      y = (1 - t) ** 2 * from.y + 2 * t * (1 - t) * via[1] + t * t * y;
    }
    const [dx, dy] = [s.x - hub.x, s.y - hub.y];
    const far = Math.hypot(dx, dy);
    if (far > 0) {
      const apart = lerp(Math.min(far, size * 0.9), far, ease((year - settled) / (end - settled)));
      x += (dx / far) * apart;
      y += (dy / far) * apart;
    }
    return { x, y, size };
  };

  for (let year = people.start; year < end; year += FINE) {
    strands.forEach((list, c) => {
      const route = ROUTES[names[c]];
      if (route && year < route.year - route.takes) return;
      for (const s of list) add(at(c, s, year), at(c, s, year + FINE), year, year + FINE, 0, 0, -1 - c);
    });
  }
  return names.flatMap((name, c) => (ROUTES[name] ? [{ continent: c, year: ROUTES[name].year, ...hubs[c] }] : []));
}
