import type { Layout, Population } from './data.ts';
import type { Region } from './descent.ts';

/** Countries from west to east, as on the hexagon map of 2020. */
export function westToEast(layout: Layout): number[] {
  const middles = layout.countries.map(() => [0, 0]);
  const { slot, q, r } = layout.at[layout.steps.indexOf(2020)];
  slot.forEach((s, h) => {
    const m = middles[layout.slotCountry[s]];
    m[0] += q[h] + r[h] / 2;
    m[1]++;
  });
  const x = middles.map(([sum, n]) => sum / (n || 1));
  return x.map((_, i) => i).sort((a, b) => x[a] - x[b]);
}

/** Part of a country that is split between regions: its share of the people by year, and its place on the map of today:
 * from west to east and from south to north, as shares of the country's hexagons. */
type Part = { years: number[]; shares: number[]; box: [number, number, number, number] };
const WHOLE: Part['box'] = [0, 1, 0, 1];

function between(years: number[], values: ArrayLike<number>, year: number): number {
  let i = 0;
  while (i < years.length - 2 && years[i + 1] <= year) i++;
  const t = Math.min(1, Math.max(0, (year - years[i]) / (years[i + 1] - years[i])));
  return values[i] + t * (values[i + 1] - values[i]);
}

/** Which present-day country a person was born in. Each has a strip of its region, as wide as its share of the people. */
export class Countries {
  private readonly years: number[];
  private readonly members: { country: number; part: Part | null }[][];
  /** Per region and source year: running totals over its countries. */
  private readonly sums: Float64Array[][];

  constructor({ years, countries }: Pick<Population, 'years' | 'countries'>, regions: Region[], order: number[]) {
    this.years = years;
    const rank = new Map(order.map((country, i) => [country, i]));
    const index = new Map(countries.map(({ code }, i) => [code, i]));
    this.members = regions.map((region) =>
      region.countries
        .map(([code, shares, box]) => ({ country: index.get(code)!, part: shares && box ? { years: shares[0], shares: shares[1], box } : null }))
        .sort((a, b) => rank.get(a.country)! - rank.get(b.country)!),
    );
    this.sums = this.members.map((list) =>
      years.map((year, y) => {
        let sum = 0;
        // Everyone counts a little, so that regions without a count still have places.
        return Float64Array.from(list, ({ country, part }) => (sum += (countries[country].pop[y] + 1e-3) * (part ? Math.max(1e-3, between(part.years, part.shares, year)) : 1)));
      }),
    );
  }

  /** Index of the country, or -1 before the first estimate. */
  of(c: number, across: number, year: number): number {
    return year < this.years[0] ? -1 : this.strip(c, across, year).country;
  }

  /** The regions a country belongs to, each with the part of the country's map that it has. */
  regionsOf(country: number): { region: number; box: [number, number, number, number] }[] {
    return this.members.flatMap((list, region) => list.filter((m) => m.country === country).map(({ part }) => ({ region, box: part?.box ?? WHOLE })));
  }

  /** The country, where in its strip the place is, 0 to 1, and the part of its map. Before the first estimate, as at the first. */
  strip(c: number, across: number, year: number): { country: number; within: number; box: [number, number, number, number] } {
    const { years } = this;
    let [low, high] = [0, years.length - 1];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (years[middle] <= year) low = middle;
      else high = middle - 1;
    }
    const next = Math.min(low + 1, years.length - 1);
    const t = next > low ? Math.min(1, Math.max(0, (year - years[low]) / (years[next] - years[low]))) : 0;
    const [a, b] = [this.sums[c][low], this.sums[c][next]];
    const goal = across * (a.at(-1)! * (1 - t) + b.at(-1)! * t);
    let [first, last] = [0, a.length - 1];
    while (first < last) {
      const middle = (first + last) >> 1;
      if (a[middle] * (1 - t) + b[middle] * t > goal) last = middle;
      else first = middle + 1;
    }
    const edge = (i: number) => (i < 0 ? 0 : a[i] * (1 - t) + b[i] * t);
    const [from, to] = [edge(first - 1), edge(first)];
    const { country, part } = this.members[c][first];
    return { country, box: part?.box ?? WHOLE, within: to > from ? Math.min(1, Math.max(0, (goal - from) / (to - from))) : 0.5 };
  }
}
