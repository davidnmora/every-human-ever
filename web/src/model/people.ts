import { alongCurve } from './hilbert.ts';

/** people.json. The format is described in data/FORMAT.md. */
export type PeopleFile = {
  version: number;
  /** Counts before this year are schematic. */
  firstEstimate: number;
  /** Everyone born before `firstEstimate`: a low guess, the one used, and a high one. */
  earlyBirths: number[];
  periods: number[];
  /** Names of the regions, in the order of descent.json. */
  regions: string[];
  /** The continent of each, in the order of population.json. */
  continents: number[];
  /** Per region: people alive at each period boundary, and born in each period. */
  alive: number[][];
  births: number[][];
  /** Shares of those born, in thousandths, and per region and period the ages, in tenths of years, by which they have died. */
  shares: number[];
  life: number[][][];
};

/** One person: region, period of birth, and number within those. This is all that is needed to find them again. */
export type Id = { c: number; k: number; i: number };
export const same = (a: Id | null, b: Id | null) => !!a && !!b && a.i === b.i && a.k === b.k && a.c === b.c;

export type Person = {
  /** Years, with fractions. */
  born: number;
  age: number;
  /** Where they stand in their region: across it, and below the surface. Both 0 to 1. */
  across: number;
  below: number;
};

/** A repeatable random number from 0 to 1 for a person and a purpose. */
export function chance(c: number, k: number, i: number, purpose: number): number {
  let h = Math.imul(c * 8191 + k + 1, 0x9e3779b1) ^ Math.imul(purpose + 1, 0x85ebca77);
  h = Math.imul(h ^ (i | 0), 0xc2b2ae3d);
  h ^= h >>> 15;
  h = Math.imul(h ^ Math.floor(i / 4294967296), 0x27d4eb2f);
  h ^= h >>> 13;
  h = Math.imul(h, 0x165667b1);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const BIRTH = 1;
const LIFE = 2;
const JITTER = 3;

export const TEN = Array.from({ length: 13 }, (_, i) => 10 ** i);

/** Everyone, computed from counts. The births of a region in a period form a numbered list. */
export class People {
  readonly periods: number[];
  readonly alive: number[][];
  readonly births: number[][];
  readonly firstEstimate: number;
  private readonly continents: number[];
  private readonly life: number[][][];
  private readonly shares: number[];
  /** For every thousandth, the last of the shares that is not above it. */
  private readonly step = new Uint8Array(1000);
  private readonly spot = new Float64Array(3);

  constructor(file: PeopleFile) {
    if (file.version !== 3) throw new Error(`people.json has version ${file.version}`);
    this.periods = file.periods;
    this.alive = file.alive;
    this.births = file.births;
    this.continents = file.continents;
    this.life = file.life;
    this.shares = file.shares;
    for (let i = 0; i < 1000; i++) this.step[i] = file.shares.findLastIndex((share) => share <= i);
    this.firstEstimate = file.firstEstimate;
  }

  get start() {
    return this.periods[0];
  }
  get end() {
    return this.periods.at(-1)!;
  }

  /** The period that holds a year. */
  periodOf(year: number): number {
    let [low, high] = [0, this.periods.length - 2];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.periods[middle] <= year) low = middle;
      else high = middle - 1;
    }
    return low;
  }

  aliveIn(year: number, c: number): number {
    const k = this.periodOf(year);
    const t = Math.min(1, Math.max(0, (year - this.periods[k]) / (this.periods[k + 1] - this.periods[k])));
    return this.alive[c][k] + t * (this.alive[c][k + 1] - this.alive[c][k]);
  }

  continentOf(c: number): number {
    return this.continents[c];
  }
  /** People alive on a whole continent. */
  aliveOn(year: number, continent: number): number {
    return this.continents.reduce((sum, on, c) => (on === continent ? sum + this.aliveIn(year, c) : sum), 0);
  }

  worldIn(year: number): number {
    let sum = 0;
    for (let c = 0; c < this.alive.length; c++) sum += this.aliveIn(year, c);
    return sum;
  }

  /** How long someone lived. Quicker than working out the whole person. */
  age({ c, k, i }: Id): number {
    const q = this.life[c][k];
    const at = chance(c, k, i, LIFE) * 1000;
    const low = this.step[Math.floor(at)];
    const [a, b] = [this.shares[low], this.shares[low + 1]];
    return (q[low] + ((at - a) / (b - a)) * (q[low + 1] - q[low])) / 10;
  }

  person({ c, k, i }: Id): Person {
    const n = this.births[c][k];
    const depth = Math.ceil(Math.log2(n + 1) / 3) + 1;
    const size = alongCurve((i + chance(c, k, i, BIRTH)) / n, depth, this.spot);
    const [x, y, z] = this.spot;
    const a = this.periods[k];
    return {
      born: a + (x + size * chance(c, k, i, JITTER)) * (this.periods[k + 1] - a),
      age: this.age({ c, k, i }),
      across: y + size * chance(c, k, i, JITTER + 1),
      below: z + size * chance(c, k, i, JITTER + 2),
    };
  }
}
