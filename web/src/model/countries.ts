import type { Population } from './data.ts';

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
    const { years } = this;
    if (year < years[0]) return -1;
    let [low, high] = [0, years.length - 1];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (years[middle] <= year) low = middle;
      else high = middle - 1;
    }
    const next = Math.min(low + 1, years.length - 1);
    const t = next > low ? Math.min(1, (year - years[low]) / (years[next] - years[low])) : 0;
    const [a, b] = [this.sums[c][low], this.sums[c][next]];
    const goal = across * (a.at(-1)! * (1 - t) + b.at(-1)! * t);
    let [first, last] = [0, a.length - 1];
    while (first < last) {
      const middle = (first + last) >> 1;
      if (a[middle] * (1 - t) + b[middle] * t > goal) last = middle;
      else first = middle + 1;
    }
    return this.members[c][first];
  }
}
