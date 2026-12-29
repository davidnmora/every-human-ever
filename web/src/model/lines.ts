import type { Id } from './people.ts';

/** lines.json and lines.bin: maternal lines from today to Eve. The format is described in data/FORMAT.md. */
export type LinesHead = {
  version: number;
  eve: Id;
  /** Years at which places are given, latest first. */
  years: number[];
  count: number;
  samples: number;
};

export type Lines = LinesHead & {
  /** The line each one joins, and when. The first joins none; it ends at Eve. */
  into: Uint16Array;
  joins: Float32Array;
  /** Hexagon of the map of today on which it starts. */
  hexagon: Uint16Array;
  /** Who it starts from. */
  i: Uint32Array;
  /** Region and period of birth. */
  c: Uint8Array;
  k: Uint8Array;
  /** Where the places of each line start in the three lists below; it has one for every year after it joins. */
  first: Uint32Array;
  /** Place on the map, and region. */
  x: Float32Array;
  y: Float32Array;
  region: Uint8Array;
};

export const PER_UNIT = 64;

/** Years at which places on a maternal line are given, latest first: close together where people crossed oceans, then every 1,000. */
export function lineYears(until: number): number[] {
  const years = [];
  for (let year = 2000; year > 1500; year -= 50) years.push(year);
  years.push(1500);
  for (let year = 1000; year >= until; year -= 1000) years.push(year);
  return years;
}

export function parseLines(head: LinesHead, buffer: ArrayBuffer): Lines {
  const { count: n, samples: m } = head;
  if (head.version !== 2) throw new Error(`lines.json has version ${head.version}`);
  if (buffer.byteLength !== 14 * n + 5 * m) throw new Error('lines.bin does not match lines.json');
  let at = 0;
  const cut = <T>(type: new (b: ArrayBuffer, from: number, length: number) => T, size: number, length: number): T => {
    const part = new type(buffer, at, length);
    at += size * length;
    return part;
  };
  const joins = cut(Float32Array, 4, n);
  const i = cut(Uint32Array, 4, n);
  const into = cut(Uint16Array, 2, n);
  const hexagon = cut(Uint16Array, 2, n);
  const x = Float32Array.from(cut(Int16Array, 2, m), (v) => v / PER_UNIT);
  const y = Float32Array.from(cut(Int16Array, 2, m), (v) => v / PER_UNIT);
  const c = cut(Uint8Array, 1, n);
  const k = cut(Uint8Array, 1, n);
  const region = cut(Uint8Array, 1, m);
  const first = new Uint32Array(n + 1);
  for (let l = 0; l < n; l++) first[l + 1] = first[l] + head.years.filter((year) => year > joins[l]).length;
  if (first[n] !== m) throw new Error('lines.bin has the wrong number of places');
  return { ...head, joins, i, into, hexagon, x, y, c, k, region, first };
}

/**
 * The map goes around the Earth. Its left and right edges meet in the Bering Strait, so before this year the way between
 * Asia and the Americas leaves the picture at one edge and comes back in at the other. Later moves are drawn across the map.
 */
export const AROUND = -5000;
/** The edge, and how far it is around the map. */
export type Round = { edge: number; width: number };
const MARGIN = 5;
export function roundOf(xs: Iterable<number>): Round {
  let [least, most] = [Infinity, -Infinity];
  for (const x of xs) [least, most] = [Math.min(least, x), Math.max(most, x)];
  return { edge: least - MARGIN, width: most - least + 2 * MARGIN };
}
/** How far it is from one x to another, the shorter way. */
export function apart(from: number, to: number, year: number, { width }: Round): number {
  const d = to - from;
  return year > AROUND || Math.abs(d) <= width / 2 ? d : d - Math.sign(d) * width;
}
const inside = (x: number, { edge, width }: Round) => (x < edge ? x + width : x >= edge + width ? x - width : x);

/** A place between two others, or their mean with the places before and after them. */
export const between = (from: number, to: number, t: number, year: number, round: Round) => inside(from + t * apart(from, to, year, round), round);
export const smoothed = (before: number, x: number, after: number, year: number, round: Round) =>
  inside(x + (apart(x, before, year, round) + apart(x, after, year, round)) / 4, round);

/** Where a way from one x to another has to be cut: the share of it that is done, the edge it leaves by and the one it comes back at. */
export function cutAt(from: number, to: number, year: number, round: Round): { t: number; out: number; back: number } | null {
  const d = apart(from, to, year, round);
  if (d === to - from) return null;
  const [out, back] = d < 0 ? [round.edge, round.edge + round.width] : [round.edge + round.width, round.edge];
  return { t: Math.min(1, Math.max(0, (out - from) / d)), out, back };
}
