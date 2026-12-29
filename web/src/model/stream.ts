import type { People } from './people.ts';

/** The continents side by side, roughly west to east. Indices into `continents` in population.json. */
export const ORDER = [4, 3, 2, 0, 1, 5];
/** How deep the stream is, for a half-width of 1. */
export const DEPTH = 1 / 3;

const TABLE = 8192;
/** For a share of the area of a half disc, counted from the left, the place across it (-1 to 1). */
const ACROSS = new Float64Array(TABLE + 1);
{
  let angle = -Math.PI / 2;
  for (let i = 1; i < TABLE; i++) {
    let high = Math.PI / 2;
    for (let n = 0; n < 40; n++) {
      const middle = (angle + high) / 2;
      if (0.5 + (Math.sin(2 * middle) / 2 + middle) / Math.PI < i / TABLE) angle = middle;
      else high = middle;
    }
    ACROSS[i] = Math.sin(angle);
  }
  ACROSS[0] = -1;
  ACROSS[TABLE] = 1;
}
function acrossOf(share: number): number {
  const at = Math.min(1, Math.max(0, share)) * TABLE;
  const low = Math.min(TABLE - 1, Math.floor(at));
  return ACROSS[low] + (at - low) * (ACROSS[low + 1] - ACROSS[low]);
}
function shareOf(across: number): number {
  const x = Math.min(1, Math.max(-1, across));
  let [low, high] = [0, TABLE - 1];
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (ACROSS[middle] <= x) low = middle;
    else high = middle - 1;
  }
  return (low + (x - ACROSS[low]) / (ACROSS[low + 1] - ACROSS[low])) / TABLE;
}

/**
 * The shape of the river. Its cross-section is half an ellipse, flat side up, and its area is the number of people
 * alive: one person takes one square unit. Continents are side by side, each with its share of the area, and a person
 * keeps their place within their continent for life.
 */
export class Stream {
  readonly people: People;
  /** Continents' shares of the area at the year last asked for, as running totals in ORDER. */
  private readonly edge = new Float64Array(ORDER.length + 1);
  private readonly place = new Uint8Array(ORDER.length);
  private year = NaN;
  private half = 0;

  constructor(people: People) {
    this.people = people;
    ORDER.forEach((c, at) => (this.place[c] = at));
  }

  private at(year: number) {
    if (year === this.year) return;
    this.year = year;
    const { people, edge } = this;
    const k = people.periodOf(year);
    const [a, b] = [people.periods[k], people.periods[k + 1]];
    const t = Math.min(1, Math.max(0, (year - a) / (b - a)));
    let sum = 0;
    for (let i = 0; i < ORDER.length; i++) {
      const alive = people.alive[ORDER[i]];
      sum += alive[k] + t * (alive[k + 1] - alive[k]);
      edge[i + 1] = sum;
    }
    for (let i = 1; i <= ORDER.length; i++) edge[i] /= sum;
    this.half = Math.sqrt((2 * sum) / (Math.PI * DEPTH));
  }

  /** Distance from the middle to the bank. */
  halfWidth(year: number): number {
    this.at(year);
    return this.half;
  }

  x(year: number, c: number, across: number): number {
    this.at(year);
    const i = this.place[c];
    return this.half * acrossOf(this.edge[i] + across * (this.edge[i + 1] - this.edge[i]));
  }

  /** How deep the stream is at x. */
  depth(year: number, x: number): number {
    this.at(year);
    return DEPTH * this.half * Math.sqrt(Math.max(0, 1 - (x / this.half) ** 2));
  }

  /** Who is at x: a continent and the place within it. */
  who(year: number, x: number): { c: number; across: number } {
    this.at(year);
    const share = shareOf(x / this.half);
    let i = 0;
    while (i < ORDER.length - 1 && (share >= this.edge[i + 1] || this.edge[i + 1] === this.edge[i])) i++;
    while (i > 0 && this.edge[i + 1] === this.edge[i]) i--;
    const width = this.edge[i + 1] - this.edge[i];
    return { c: ORDER[i], across: width ? Math.min(1, Math.max(0, (share - this.edge[i]) / width)) : 0.5 };
  }

  /** The part of a continent's width that lies between two x, or null if none does. */
  slice(year: number, c: number, x0: number, x1: number): [number, number] | null {
    this.at(year);
    const i = this.place[c];
    const width = this.edge[i + 1] - this.edge[i];
    if (!width) return null;
    const a = (shareOf(x0 / this.half) - this.edge[i]) / width;
    const b = (shareOf(x1 / this.half) - this.edge[i]) / width;
    return b < 0 || a > 1 || x1 < -this.half || x0 > this.half ? null : [Math.max(0, a), Math.min(1, b)];
  }
}
