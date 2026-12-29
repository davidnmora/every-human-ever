import { fullness, isPooled, type Layout, type Population } from './data.ts';
import { cellKey, hexX, hexY } from './hexgrid.ts';

export type Box = { x: number; y: number; w: number; h: number };

/** A pooled hexagon stands for the small populations of its continent, not for its country. */
export type Hexagon = { country: number; full: number; pooled: boolean };

export type Step = {
  year: number;
  world: number;
  projected: boolean;
  /** People per country and per continent. */
  pop: number[];
  continents: number[];
  /** Bounds of the hexagons. x and y are the centre. */
  box: Box;
  /** The five most populous countries that have a hexagon of their own, largest first, each with a hexagon near its middle. */
  top: { country: number; x: number; y: number; hexagons: number }[];
  /** What stands at each occupied cell, by cellKey. */
  cells: Map<number, Hexagon>;
  /** Continents with nothing but pooled hexagons, with one of those. */
  alone: { continent: number; x: number; y: number; people: number }[];
};

export function buildSteps(population: Population, layout: Layout): Step[] {
  return layout.steps.map((year, k) => {
    const i = population.years.indexOf(year);
    const pop = population.countries.map((c) => c.pop[i]);
    const continents = population.continents.map(() => 0);
    population.countries.forEach((c, j) => (continents[c.continent] += pop[j]));
    const { slot, q, r, fill } = layout.at[k];

    const cells = new Map<number, Hexagon>();
    const pools = new Map<number, { continent: number; x: number; y: number; people: number }>();
    const settled = new Set<number>();
    const sums = new Map<number, [x: number, y: number, n: number]>();
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let h = 0; h < slot.length; h++) {
      const country = layout.slotCountry[slot[h]];
      const x = hexX(q[h], r[h]);
      const y = hexY(r[h]);
      const pooled = isPooled(fill[h]);
      const continent = population.countries[country].continent;
      cells.set(cellKey(q[h], r[h]), { country, full: fullness(fill[h]), pooled });
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      if (pooled) {
        pools.set(continent, { continent, x, y, people: continents[continent] });
        continue;
      }
      settled.add(continent);
      const sum = sums.get(country) ?? [0, 0, 0];
      sums.set(country, [sum[0] + x, sum[1] + y, sum[2] + 1]);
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
      alone: [...pools.values()].filter((p) => !settled.has(p.continent)),
    };
  });
}
