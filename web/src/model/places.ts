import { Countries } from './countries.ts';
import type { Layout, Population } from './data.ts';
import { hexX, hexY } from './hexgrid.ts';

/** The map on which people of all times are placed. */
export const MAP_YEAR = 2025;

/** Where on the hexagon map of today someone lived. */
export class Places {
  private readonly countries: Countries;
  private readonly continent: number[];
  /** Per country, and per continent for those too small for a hexagon: columns of hexagons from west to east. */
  private readonly columns: [number, number][][][];
  private readonly rest: [number, number][][][];

  constructor(population: Pick<Population, 'countries' | 'continents'>, layout: Layout, countries: Countries) {
    this.countries = countries;
    this.continent = population.countries.map((c) => c.continent);
    const { slot, q, r } = layout.at[layout.steps.indexOf(MAP_YEAR)];
    const own: [number, number][][] = population.countries.map(() => []);
    slot.forEach((s, h) => own[layout.slotCountry[s]].push([hexX(q[h], r[h]), hexY(r[h])]));
    const split = (list: [number, number][]) => {
      list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const n = Math.ceil(Math.sqrt(list.length));
      return Array.from({ length: n }, (_, i) =>
        list.slice(Math.floor((i * list.length) / n), Math.floor(((i + 1) * list.length) / n)).sort((a, b) => a[1] - b[1]),
      );
    };
    this.columns = own.map(split);
    this.rest = population.continents.map((_, c) => split(own.flatMap((list, i) => (this.continent[i] === c ? list : []))));
  }

  spot(c: number, across: number, below: number, year: number): [number, number] {
    const { country, within } = this.countries.strip(c, across, year);
    const own = this.columns[country];
    const [columns, x] = own.length ? [own, within] : [this.rest[c], across];
    const column = columns[Math.min(columns.length - 1, Math.floor(x * columns.length))];
    return column[Math.min(column.length - 1, Math.floor(below * column.length))];
  }
}
