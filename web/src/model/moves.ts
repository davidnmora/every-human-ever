import type { Layout } from './data.ts';
import { hexX, hexY } from './hexgrid.ts';

/** How each country moves from one step to another, as the shift that most of its hexagons share. */
export function blockMoves(layout: Layout, k: number, next: number): Map<number, [dx: number, dy: number]> {
  const [a, b] = [layout.at[k], layout.at[next]];
  const counts = new Map<number, Map<string, { n: number; by: [number, number] }>>();
  for (let i = 0, j = 0; i < a.slot.length && j < b.slot.length; ) {
    if (a.slot[i] < b.slot[j]) i++;
    else if (a.slot[i] > b.slot[j]) j++;
    else {
      const [dq, dr] = [b.q[j] - a.q[i], b.r[j] - a.r[i]];
      const country = layout.slotCountry[a.slot[i]];
      const shifts = counts.get(country) ?? new Map();
      counts.set(country, shifts);
      const shift = shifts.get(`${dq},${dr}`) ?? { n: 0, by: [hexX(dq, dr), hexY(dr)] };
      shift.n++;
      shifts.set(`${dq},${dr}`, shift);
      i++;
      j++;
    }
  }
  return new Map([...counts].map(([c, shifts]) => [c, [...shifts.values()].reduce((x, y) => (y.n > x.n ? y : x)).by]));
}
