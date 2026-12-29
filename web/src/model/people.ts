import { alongCurve } from './hilbert.ts';

/** people.json. The format is described in data/FORMAT.md. */
export type PeopleFile = {
  version: number;
  /** Counts before this year are schematic. */
  firstEstimate: number;
  /** Everyone born before `firstEstimate`: a low guess, the one used, and a high one. */
  earlyBirths: number[];
  periods: number[];
  /** Per continent: people alive at each period boundary, and born in each period. */
  alive: number[][];
  births: number[][];
  /** Shares of those born, in thousandths, and per continent and period the ages, in tenths of years, by which they have died. */
  shares: number[];
  life: number[][][];
  /** Those who changed continent: period of birth, from, to, and how many. They are counted in the births of `to`. */
  moved: number[][];
};

/** One person: continent, period of birth, and number within those. This is all that is needed to find them again. */
export type Id = { c: number; k: number; i: number };
export const same = (a: Id | null, b: Id | null) => !!a && !!b && a.i === b.i && a.k === b.k && a.c === b.c;

export type Person = {
  /** Years, with fractions. */
  born: number;
  age: number;
  /** Where they stand in their continent's part of the stream: across it, and below the surface. Both 0 to 1. */
  across: number;
  below: number;
};

/** A repeatable random number from 0 to 1 for a person and a purpose. */
export function chance(c: number, k: number, i: number, purpose: number): number {
  let h = Math.imul(c * 8191 + k + 1, 0x9e3779b1) ^ Math.imul(purpose + 1, 0x85ebca77);
  h = Math.imul(h ^ (i % 4294967296 | 0), 0xc2b2ae3d);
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
const PICK = 10;

export const TEN = Array.from({ length: 13 }, (_, i) => 10 ** i);

/**
 * Everyone, computed from counts. The births of a continent in a period form a numbered list. A mark of level L stands
 * for 10^L people in a row; the last mark of a list may stand for fewer. So the marks of every level add up exactly.
 */
export class People {
  readonly periods: number[];
  readonly alive: number[][];
  readonly births: number[][];
  readonly firstEstimate: number;
  /** Everyone born before each period boundary, in the whole world. */
  readonly bornBefore: number[];
  readonly total: number;
  private readonly life: number[][][];
  private readonly shares: number[];
  /** For every thousandth, the last of the shares that is not above it. */
  private readonly step = new Uint8Array(1000);
  private readonly spot = new Float64Array(3);

  constructor(file: PeopleFile) {
    if (file.version !== 2) throw new Error(`people.json has version ${file.version}`);
    this.periods = file.periods;
    this.alive = file.alive;
    this.births = file.births;
    this.life = file.life;
    this.shares = file.shares;
    for (let i = 0; i < 1000; i++) this.step[i] = file.shares.findLastIndex((share) => share <= i);
    this.firstEstimate = file.firstEstimate;
    this.bornBefore = [0];
    for (let k = 0; k + 1 < file.periods.length; k++) {
      this.bornBefore.push(this.bornBefore[k] + file.births.reduce((sum, b) => sum + b[k], 0));
    }
    this.total = this.bornBefore.at(-1)!;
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

  /** Everyone born up to a year. Runs on past both ends, so that lives there keep their length. */
  bornBy(year: number): number {
    const k = this.periodOf(year);
    const [a, b] = [this.periods[k], this.periods[k + 1]];
    return this.bornBefore[k] + ((year - a) / (b - a)) * (this.bornBefore[k + 1] - this.bornBefore[k]);
  }

  /** The year by which so many people had been born. */
  yearOf(born: number): number {
    let [low, high] = [0, this.periods.length - 2];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.bornBefore[middle] <= born) low = middle;
      else high = middle - 1;
    }
    const [a, b] = [this.bornBefore[low], this.bornBefore[low + 1]];
    return this.periods[low] + ((born - a) / (b - a)) * (this.periods[low + 1] - this.periods[low]);
  }

  aliveIn(year: number, c: number): number {
    const k = this.periodOf(year);
    const t = Math.min(1, Math.max(0, (year - this.periods[k]) / (this.periods[k + 1] - this.periods[k])));
    return this.alive[c][k] + t * (this.alive[c][k + 1] - this.alive[c][k]);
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

  /** How many marks of a level a period has. */
  marks(c: number, k: number, level: number): number {
    return Math.ceil(this.births[c][k] / TEN[level]);
  }

  /** How many people a mark stands for. */
  weight(c: number, k: number, level: number, mark: number): number {
    return Math.min(TEN[level], this.births[c][k] - mark * TEN[level]);
  }

  /**
   * The one person drawn for a mark. A mark and one of its ten children always share theirs, so zooming in on a mark
   * leads to that person.
   */
  standsFor(c: number, k: number, level: number, mark: number): number {
    const n = this.births[c][k];
    for (let l = level; l > 0; l--) {
      const children = Math.min(10, Math.ceil(n / TEN[l - 1]) - mark * 10);
      mark = mark * 10 + Math.floor(chance(c, k, mark, PICK + l) * children);
    }
    return mark;
  }
}
