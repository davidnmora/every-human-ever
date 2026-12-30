import { share } from './axis.ts';
import { project, unproject } from './globe.ts';
import type { Id } from './people.ts';

/** lines.json and lines.bin: maternal lines from today to Eve. fathers.json and fathers.bin: the paternal lines of the same people. The format is described in data/FORMAT.md. */
export type LinesHead = {
  version: number;
  /** Only in lines.json: Adam lived before our people begin. */
  eve: Id;
  /** Only in fathers.json: before this year the lines are a sketch. */
  sketch?: number;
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

/**
 * Other draws of the maternal lines, to show how much is luck: lines-1.bin and so on. They were not picked by eye: these are the first
 * four, counting from 1, that miss at most two of the targets in data/descent/targets.csv, and none that is marked `high`.
 */
export const OTHERS = [1, 4, 5, 10];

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

/** Places are smoothed over a few of the years: this is a picture of moves, not a record. */
export const ROUNDS = 6;
export const smoothed = (before: number, at: number, after: number) => (before + 2 * at + after) / 4;

/**
 * The way from the Americas back to Siberia. In reality it was short, over the Bering Strait. But on our map the two are at
 * opposite edges, so lines have to cross the picture. They do it in one calm curve along the northern edge, spread over
 * more years than the move took.
 */
const NORTH = { from: -12_000, to: -22_000, way: [[-132, 84], [-100, 104], [-10, 114], [70, 104]] };

/**
 * Puts the places of a line on that way, if it leads from the Americas to Asia. `spotAt` gives its place in any of the
 * years, also after it has joined another; the result is the place in year `n`, or null if that one stays as it is.
 */
export function northward(years: number[], n: number, spotAt: (n: number) => ArrayLike<number>): [number, number] | null {
  const year = years[n];
  if (year >= NORTH.from || year <= NORTH.to) return null;
  const [start, end] = [NORTH.from, NORTH.to].map((year) => spotAt(years.indexOf(year)));
  if (!start || !end || start[0] > -90 || end[0] < 0) return null;
  return through([start, ...NORTH.way, end], share(NORTH.from, NORTH.to, year));
}

/** Part of the way along a curve through all of the points, as fast on the long pieces as on the short ones. */
function through(points: ArrayLike<number>[], t: number): [number, number] {
  const far = points.map((_, i) => (i ? Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]) : 0));
  for (let i = 1; i < far.length; i++) far[i] += far[i - 1];
  const gone = t * t * (3 - 2 * t) * far.at(-1)!;
  let i = 1;
  while (i < far.length - 1 && far[i] < gone) i++;
  const u = (gone - far[i - 1]) / (far[i] - far[i - 1] || 1);
  const [a, b, c, d] = [points[Math.max(0, i - 2)], points[i - 1], points[i], points[Math.min(points.length - 1, i + 1)]];
  return [0, 1].map((k) =>
    b[k] + 0.5 * u * (c[k] - a[k] + u * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + u * (3 * (b[k] - c[k]) + d[k] - a[k])))) as [number, number];
}

/** The same on a globe, where nothing is in the way: through Alaska, over the Bering Strait and into Siberia, as longitude and latitude in the projection. */
const STRAIT = [[-2.75, 1.13], [-3.2, 1.15], [-3.9, 1.1]];
/**
 * Where a line is in year `n` on a globe, if `northward` takes it along the edge of the flat map, or else null: a place in the
 * projection, past its western edge. `onMap` gives its places on the map, as for `northward`, and `toProjection` says where those are in the projection.
 */
export function overStrait(years: number[], n: number, onMap: (n: number) => ArrayLike<number>, toProjection: (spot: ArrayLike<number>) => [number, number]): [number, number] | null {
  const year = years[n];
  if (year >= NORTH.from || year <= NORTH.to) return null;
  const [start, end] = [NORTH.from, NORTH.to].map((year) => onMap(years.indexOf(year)));
  if (!start || !end || start[0] > -90 || end[0] < 0) return null;
  const [from, to] = [unproject(...toProjection(start)), unproject(...toProjection(end))];
  return project(...through([from, ...STRAIT, [to[0] - 2 * Math.PI, to[1]]], share(NORTH.from, NORTH.to, year)));
}
