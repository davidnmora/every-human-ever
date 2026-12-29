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
  /** What the camera frames: it holds every hexagon, and changes slowly from step to step. x and y are the centre. */
  box: Box;
  /** The five most populous countries that have a hexagon of their own, largest first, each with a hexagon near its middle. */
  top: { country: number; x: number; y: number; hexagons: number }[];
  /** What stands at each occupied cell, by cellKey. */
  cells: Map<number, Hexagon>;
  /** Continents with nothing but pooled hexagons, with one of those and the country it stands in. */
  alone: { continent: number; home: number; x: number; y: number; people: number }[];
};

export function buildSteps(population: Population, layout: Layout): Step[] {
  const steps = layout.steps.map((year, k) => {
    const i = population.years.indexOf(year);
    const pop = population.countries.map((c) => c.pop[i]);
    const continents = population.continents.map(() => 0);
    population.countries.forEach((c, j) => (continents[c.continent] += pop[j]));
    const { slot, q, r, fill } = layout.at[k];

    const cells = new Map<number, Hexagon>();
    const pools = new Map<number, { continent: number; home: number; x: number; y: number; people: number }>();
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
        pools.set(continent, { continent, home: country, x, y, people: continents[continent] });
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
  const boxes = calm(steps.map((s) => s.box), layout.scales);
  return steps.map((s, k) => ({ ...s, box: boxes[k] }));
}

/** Smooth the bounds over time, so that one hexagon at the edge does not nudge the whole view. */
function calm(boxes: Box[], scales: number[]): Box[] {
  const REACH = 3;
  const near = (k: number, reach: number) => boxes.map((_, i) => i).slice(Math.max(0, k - reach), k + reach + 1);
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  // Measured in map lengths, because the map itself grows.
  const x = boxes.map((_, k) => mean(near(k, 2 * REACH).map((i) => boxes[i].x / scales[i])));
  const y = boxes.map((_, k) => mean(near(k, 2 * REACH).map((i) => boxes[i].y / scales[i])));
  const half = (centre: number[], at: 'x' | 'y', size: 'w' | 'h') => {
    const needed = boxes.map((b, k) => (Math.abs(b[at] - centre[k] * scales[k]) + b[size] / 2) / scales[k]);
    // The largest nearby, then the average of those: never less than what the step itself needs.
    const largest = needed.map((_, k) => Math.max(...near(k, REACH).map((i) => needed[i])));
    return largest.map((_, k) => mean(near(k, REACH).map((i) => largest[i])));
  };
  const [w, h] = [half(x, 'x', 'w'), half(y, 'y', 'h')];
  return scales.map((s, k) => ({ x: x[k] * s, y: y[k] * s, w: 2 * w[k] * s, h: 2 * h[k] * s }));
}
