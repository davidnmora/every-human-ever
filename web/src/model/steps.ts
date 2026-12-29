import type { Layout, Population } from './data.ts';
import { cellKey, hexX, hexY } from './hexgrid.ts';

export type Box = { x: number; y: number; w: number; h: number };

export type Step = {
  year: number;
  world: number;
  projected: boolean;
  /** People per country and per continent. */
  pop: number[];
  continents: number[];
  /** Bounds of the hexagons. x and y are the centre. */
  box: Box;
  /** The five most populous countries that have a hexagon, largest first, each with a hexagon near its middle. */
  top: { country: number; x: number; y: number; hexagons: number }[];
  /** Country at each occupied cell, by cellKey. */
  cells: Map<number, number>;
};

export function buildSteps(population: Population, layout: Layout): Step[] {
  return layout.steps.map((year, k) => {
    const i = population.years.indexOf(year);
    const pop = population.countries.map((c) => c.pop[i]);
    const continents = population.continents.map(() => 0);
    population.countries.forEach((c, j) => (continents[c.continent] += pop[j]));
    const { slot, q, r } = layout.at[k];

    const cells = new Map<number, number>();
    const sums = new Map<number, [x: number, y: number, n: number]>();
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let h = 0; h < slot.length; h++) {
      const country = layout.slotCountry[slot[h]];
      const x = hexX(q[h], r[h]);
      const y = hexY(r[h]);
      cells.set(cellKey(q[h], r[h]), country);
      const sum = sums.get(country) ?? [0, 0, 0];
      sums.set(country, [sum[0] + x, sum[1] + y, sum[2] + 1]);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }

    const top = [...sums.keys()]
      .sort((a, b) => pop[b] - pop[a])
      .slice(0, 5)
      .map((country) => {
        const [sx, sy, n] = sums.get(country)!;
        let best = { country, x: 0, y: 0, hexagons: n };
        let nearest = Infinity;
        for (let h = 0; h < slot.length; h++) {
          if (layout.slotCountry[slot[h]] !== country) continue;
          const x = hexX(q[h], r[h]);
          const y = hexY(r[h]);
          const d = (x - sx / n) ** 2 + (y - sy / n) ** 2;
          if (d < nearest) [nearest, best] = [d, { country, x, y, hexagons: n }];
        }
        return best;
      });

    return {
      year,
      world: population.world[i],
      projected: year > population.lastEstimate,
      pop,
      continents,
      box: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0 + 2, h: y1 - y0 + 2 },
      top,
      cells,
    };
  });
}
