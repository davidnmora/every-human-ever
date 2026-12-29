import type { Id } from './people.ts';

/** lines.json and lines.bin: mother lines from today to Eve. The format is described in data/FORMAT.md. */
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
  c: Uint8Array;
  k: Uint8Array;
  /** Where the places of each line start in the three lists below; it has one for every year after it joins. */
  first: Uint32Array;
  /** Place on the map, and continent. */
  x: Float32Array;
  y: Float32Array;
  continent: Uint8Array;
};

export const PER_UNIT = 64;

/** Years at which places on a mother line are given, latest first: close together where people crossed oceans, then every 1,000. */
export function lineYears(until: number): number[] {
  const years = [];
  for (let year = 2000; year > 1500; year -= 50) years.push(year);
  years.push(1500);
  for (let year = 1000; year >= until; year -= 1000) years.push(year);
  return years;
}

export function parseLines(head: LinesHead, buffer: ArrayBuffer): Lines {
  const { count: n, samples: m } = head;
  if (head.version !== 1) throw new Error(`lines.json has version ${head.version}`);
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
  const continent = cut(Uint8Array, 1, m);
  const first = new Uint32Array(n + 1);
  for (let l = 0; l < n; l++) first[l + 1] = first[l] + head.years.filter((year) => year > joins[l]).length;
  if (first[n] !== m) throw new Error('lines.bin has the wrong number of places');
  return { ...head, joins, i, into, hexagon, x, y, c, k, continent, first };
}
