import { Countries } from './countries.ts';
import type { Layout, Population } from './data.ts';
import type { Region } from './descent.ts';
import { hexX, hexY } from './hexgrid.ts';

/** The map on which people of all times are placed. */
export const MAP_YEAR = 2025;

/** Where on the hexagon map of today someone lived. */
export class Places {
  private readonly countries: Countries;
  /** Per country, and per region for those too small for a hexagon: columns of hexagons from west to east. */
  private readonly columns: [number, number][][][];
  private readonly rest: [number, number][][][];

  constructor(population: Pick<Population, 'countries'>, layout: Layout, countries: Countries, regions: Region[]) {
    this.countries = countries;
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
    const all = (fits: (country: number) => boolean) => own.flatMap((list, i) => (fits(i) ? list : []));
    this.rest = regions.map(({ continent }, c) => {
      const here = all((i) => countries.regionsOf(i).some((r) => r.region === c));
      return split(here.length ? here : all((i) => population.countries[i].continent === continent));
    });
  }

  spot(c: number, across: number, below: number, year: number): [number, number] {
    const { country, within, box } = this.countries.strip(c, across, year);
    const own = this.columns[country];
    const [columns, x, y] = own.length ? [own, box[0] + within * (box[1] - box[0]), box[2] + below * (box[3] - box[2])] : [this.rest[c], across, below];
    const column = columns[Math.min(columns.length - 1, Math.floor(x * columns.length))];
    return column[Math.min(column.length - 1, Math.floor(y * column.length))];
  }
}
