import { CORNER, INSIDE } from './hilbert.ts';
import { TEN, type Id, type People } from './people.ts';
import type { Countries } from './countries.ts';
import type { Stream } from './stream.ts';

/** Points along each life at which its place is worked out. */
export const POINTS = 4;
/** Nobody in the model lives longer. */
export const LONGEST = 106;

/** A thread through the river that others are measured from: one place within one continent. */
export type Lane = { c: number; across: number; below: number };

export type Region = {
  level: number;
  /** Lives that touch these years, ... */
  from: number;
  to: number;
  /** ... within this distance of the lane: sideways, upwards and downwards. */
  lane: Lane;
  reach: number;
  above: number;
  depth: number;
};

/**
 * Marks ready to draw. Positions are relative to the lane at the same moment, and to `origin` in time, so that they
 * keep their precision however far in we are. Each mark also carries its parent's, from which it splits off.
 */
export type Batch = {
  region: Region;
  origin: number;
  count: number;
  /** POINTS numbers per mark: distance from the lane, depth below it, and people born since `origin`. */
  x: Float32Array;
  y: Float32Array;
  t: Float32Array;
  px: Float32Array;
  py: Float32Array;
  pt: Float32Array;
  /** Birth and age, then the parent's. Births are relative to `origin`. */
  years: Float32Array;
  /** Country (or 250 + continent), the parent's, and how full the mark and its parent are, of 255. */
  look: Uint8Array;
  /** Who each mark stands for: continent and period, and number. */
  cell: Uint16Array;
  who: Float64Array;
};

/** Calls `emit` once, in order, with every mark that may touch the box within the unit cube of a period. */
function marksIn(n: number, level: number, box: number[], emit: (mark: number) => void) {
  const perMark = TEN[level] / n;
  const lastMark = Math.ceil(n / TEN[level]) - 1;
  let next = 0;
  const visit = (state: number, f: number, share: number, x: number, y: number, z: number, size: number) => {
    if (x > box[1] || x + size < box[0] || y > box[3] || y + size < box[2] || z > box[5] || z + size < box[4]) return;
    const inside =
      x >= box[0] && x + size <= box[1] && y >= box[2] && y + size <= box[3] && z >= box[4] && z + size <= box[5];
    if (inside || share <= perMark) {
      const last = Math.min(lastMark, Math.ceil((f + share) / perMark - 1e-9) - 1);
      for (let mark = Math.max(next, Math.floor(f / perMark + 1e-9)); mark <= last; mark++) emit(mark);
      next = Math.max(next, last + 1);
      return;
    }
    const half = size / 2;
    for (let w = 0; w < 8; w++) {
      const corner = CORNER[state * 8 + w];
      visit(
        INSIDE[state * 8 + w], f + (w * share) / 8, share / 8,
        x + (corner & 1 ? half : 0), y + (corner & 2 ? half : 0), z + (corner & 4 ? half : 0), half,
      );
    }
  };
  visit(0, 0, 1, 0, 0, 0, 1);
}

export function buildMarks(people: People, stream: Stream, countries: Countries, region: Region): Batch {
  const { level, from, to, lane, reach, above, depth } = region;
  const middle = (from + to) / 2;
  const found: number[] = [];
  const first = people.periodOf(from - LONGEST);
  const final = people.periodOf(to);
  for (let k = first; k <= final; k++) {
    const [a, b] = [people.periods[k], people.periods[k + 1]];
    for (let c = 0; c < people.alive.length; c++) {
      const n = people.births[c][k];
      if (!n) continue;
      // Where the box cuts the continent, over the years in which people of this period are in it.
      let [low, high, top, deep] = [1, 0, 1, 0];
      const [y0, y1] = [Math.max(a, from), Math.min(b + LONGEST, to)];
      for (let s = 0; s <= 4; s++) {
        const year = Math.min(people.end, y0 + ((y1 - y0) * s) / 4);
        const x = stream.x(year, lane.c, lane.across);
        const slice = stream.slice(year, c, x - reach, x + reach);
        if (!slice) continue;
        low = Math.min(low, slice[0]);
        high = Math.max(high, slice[1]);
        const [left, right] = [stream.depth(year, x - reach), stream.depth(year, x + reach)];
        const here = stream.depth(year, x);
        // The same distance is a larger share of the depth near the banks, where the river is shallow.
        const at = lane.below * here;
        top = Math.min(top, (at - above) / Math.max(1e-9, left, right, here));
        deep = Math.max(deep, (at + depth) / Math.max(1e-9, Math.min(left, right, here)));
      }
      if (high < low) continue;
      const box = [(from - LONGEST - a) / (b - a), (to - a) / (b - a), low, high, Math.max(0, top), Math.min(1, deep)];
      marksIn(n, level, box, (mark) => found.push(c, k, mark));
    }
  }

  let count = found.length / 3;
  const make = (per: number) => new Float32Array(count * per);
  const batch: Batch = {
    region, origin: middle, count,
    x: make(POINTS), y: make(POINTS), t: make(POINTS), px: make(POINTS), py: make(POINTS), pt: make(POINTS),
    years: make(4), look: new Uint8Array(count * 4), cell: new Uint16Array(count * 2), who: new Float64Array(count),
  };
  const bornAtOrigin = people.bornBy(middle);

  type Placed = { x: number[]; y: number[]; t: number[]; born: number; age: number; country: number };
  const place = (id: Id): Placed => {
    const p = people.person(id);
    const out: Placed = {
      x: [], y: [], t: [], born: p.born - middle, age: p.age,
      country: countries.of(id.c, p.across, p.born),
    };
    if (out.country < 0) out.country = 250 + id.c;
    for (let s = 0; s < POINTS; s++) {
      const year = p.born + (p.age * s) / (POINTS - 1);
      // Past 2100 the river has no shape of its own; it keeps the last one.
      const x = stream.x(year, id.c, p.across);
      const middle = stream.x(year, lane.c, lane.across);
      out.x.push(x - middle);
      out.y.push(p.below * stream.depth(year, x) - lane.below * stream.depth(year, middle));
      out.t.push(people.bornBy(year) - bornAtOrigin);
    }
    return out;
  };

  let at = 0;
  let parentKey = '';
  let parent: Placed | null = null;
  let parentWho = -1;
  for (let f = 0; f < found.length; f += 3) {
    const [c, k, mark] = [found[f], found[f + 1], found[f + 2]];
    const above = Math.floor(mark / 10);
    const key = `${c},${k},${above}`;
    if (key !== parentKey) {
      parentKey = key;
      parentWho = people.standsFor(c, k, level + 1, above);
      parent = place({ c, k, i: parentWho });
    }
    const i = people.standsFor(c, k, level, mark);
    const own = i === parentWho ? parent! : place({ c, k, i });
    // Neither this mark nor the one it came from is ever in sight.
    const gone = (p: Placed) => p.born + p.age < from - middle || p.born > to - middle;
    if (gone(own) && gone(parent!)) continue;
    batch.x.set(own.x, at * POINTS);
    batch.y.set(own.y, at * POINTS);
    batch.t.set(own.t, at * POINTS);
    batch.px.set(parent!.x, at * POINTS);
    batch.py.set(parent!.y, at * POINTS);
    batch.pt.set(parent!.t, at * POINTS);
    batch.years.set([own.born, own.age, parent!.born, parent!.age], at * 4);
    const full = Math.sqrt(people.weight(c, k, level, mark) / TEN[level]);
    const parentFull = Math.sqrt(people.weight(c, k, level + 1, above) / TEN[level + 1]);
    batch.look.set([own.country, parent!.country, full * 255, parentFull * 255], at * 4);
    batch.cell.set([c, k], at * 2);
    batch.who[at] = i;
    at++;
  }
  count = at;
  const cut = <T extends Float32Array | Uint8Array | Uint16Array | Float64Array>(a: T, per: number) => a.slice(0, count * per) as T;
  return {
    region, origin: middle, count,
    x: cut(batch.x, POINTS), y: cut(batch.y, POINTS), t: cut(batch.t, POINTS),
    px: cut(batch.px, POINTS), py: cut(batch.py, POINTS), pt: cut(batch.pt, POINTS),
    years: cut(batch.years, 4), look: cut(batch.look, 4), cell: cut(batch.cell, 2), who: cut(batch.who, 1),
  };
}
