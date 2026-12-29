import type { Layout, Population } from './data.ts';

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

/** Which present-day country a person was born in. Each has a strip of its continent, as wide as its share of the people. */
export class Countries {
  private readonly years: number[];
  private readonly members: number[][];
  /** Per continent and source year: running totals over its countries. */
  private readonly sums: Float64Array[][];

  constructor({ years, countries, continents }: Pick<Population, 'years' | 'countries' | 'continents'>, order: number[]) {
    this.years = years;
    const rank = new Map(order.map((country, i) => [country, i]));
    this.members = continents.map((_, c) =>
      countries.flatMap((country, i) => (country.continent === c ? [i] : [])).sort((a, b) => rank.get(a)! - rank.get(b)!),
    );
    this.sums = this.members.map((list) =>
      years.map((_, y) => {
        let sum = 0;
        return Float64Array.from(list, (i) => (sum += countries[i].pop[y]));
      }),
    );
  }

  /** Index of the country, or -1 before the first estimate. */
  of(c: number, across: number, year: number): number {
    return year < this.years[0] ? -1 : this.strip(c, across, year).country;
  }

  /** The country, and where in its strip the place is, 0 to 1. Before the first estimate, as at the first. */
  strip(c: number, across: number, year: number): { country: number; within: number } {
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
    return { country: this.members[c][first], within: to > from ? Math.min(1, Math.max(0, (goal - from) / (to - from))) : 0.5 };
  }
}
