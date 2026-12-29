import { isPooled, type Layout, type Population } from './data.ts';
import { hexX, hexY } from './hexgrid.ts';

/** How each country moves from one step to another, as the shift that most of its hexagons share. */
function blockMoves(layout: Layout, k: number, next: number): Map<number, [dx: number, dy: number]> {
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

/** A hexagon of one step; `h` is its index there. */
export type Hex = { h: number; country: number; continent: number; x: number; y: number; fill: number };
/** One hexagon between two steps. */
export type Move = {
  /** As it stands in either step. Null in the first if it is new, in the second if it goes. */
  a: Hex | null;
  b: Hex | null;
  /** Where it starts and ends: its own place, or the hexagon that it branches off from or merges into. */
  from: Hex;
  to: Hex;
  /** How its country moves as a whole. */
  block: [dx: number, dy: number] | null;
};

/**
 * What every hexagon does between two steps. The hexagon map and the map tree both draw this.
 * No line of descent starts or ends in mid-air: a new hexagon comes out of the nearest one of its country, or else of its
 * continent, and one that goes ends in such a neighbour. The exception is a neighbour across the date line (French
 * Polynesia): then it grows in place, and that end has a fill of 0.
 */
export function moves(layout: Layout, population: Population, k: number, next: number): Move[] {
  const blocks = blockMoves(layout, k, next);
  const grow = layout.scales[next] / layout.scales[k];
  const hexes = ({ slot, q, r, fill }: Layout['at'][number]) =>
    new Map(
      Array.from(slot, (s, h): [number, Hex] => {
        const country = layout.slotCountry[s];
        return [s, { h, country, continent: population.countries[country].continent, x: hexX(q[h], r[h]), y: hexY(r[h]), fill: fill[h] }];
      }),
    );
  const group = (list: Iterable<Hex>, by: 'country' | 'continent') => {
    const groups = new Map<number, Hex[]>();
    for (const hex of list) groups.get(hex[by])?.push(hex) ?? groups.set(hex[by], [hex]);
    return groups;
  };
  const [before, after] = [hexes(layout.at[k]), hexes(layout.at[next])];
  const [had, has] = [group(before.values(), 'country'), group(after.values(), 'country')];
  const [hadNear, hasNear] = [group(before.values(), 'continent'), group(after.values(), 'continent')];
  /** How far apart two hexagons of the two steps are, once the map has moved. */
  const apart = (a: Hex, b: Hex) => Math.hypot(a.x * grow - b.x, a.y * grow - b.y);
  const nearest = (list: Hex[], x: number, y: number) => {
    let best = list[0];
    let least = Infinity;
    for (const hex of list) {
      const far = (hex.x - x) ** 2 + (hex.y - y) ** 2;
      if (far < least) [least, best] = [far, hex];
    }
    return best;
  };

  // Neighbours across the date line are at opposite edges of the map. A line right across it would be wrong.
  const across = (x: number, step: number) => Math.abs(x) > layout.scales[step];
  const out: Move[] = [];
  const add = (a: Hex | null, b: Hex | null) => {
    const block = blocks.get((b ?? a)!.country) ?? null;
    // Look where the hexagon would have been, or would be, had it moved with its country, or else with the whole map.
    let from = a ?? nearest(had.get(b!.country) ?? hadNear.get(b!.continent)!, block ? b!.x - block[0] : b!.x / grow, block ? b!.y - block[1] : b!.y / grow);
    let to = b ?? nearest(has.get(a!.country) ?? hasNear.get(a!.continent)!, block ? a!.x + block[0] : a!.x * grow, block ? a!.y + block[1] : a!.y * grow);
    if (across(from.x * grow - to.x, next)) {
      if (!a) from = { ...b!, x: b!.x / grow, y: b!.y / grow, fill: 0 };
      if (!b) to = { ...a!, x: a!.x * grow, y: a!.y * grow, fill: 0 };
    }
    out.push({ a, b, from, to, block });
  };
  const gone = new Set<Hex>();
  for (const [slot, a] of before) {
    const b = after.get(slot);
    if (b) add(a, b);
    else gone.add(a);
  }
  const fresh = new Set([...after].filter(([slot]) => !before.has(slot)).map(([, b]) => b));

  // When the hexagon of a continent's small populations changes country, it is still the same people. In a crowded
  // continent others are nearer, and it joins those instead.
  const pairs = [...gone]
    .filter((a) => isPooled(a.fill) && !has.has(a.country))
    .flatMap((a) =>
      [...fresh].filter((b) => isPooled(b.fill) && !had.has(b.country) && b.continent === a.continent).map((b) => ({ a, b, far: apart(a, b) })),
    )
    .filter(({ a, b, far }) => hasNear.get(a.continent)!.every((n) => apart(a, n) >= far) || hadNear.get(b.continent)!.every((p) => apart(p, b) >= far))
    .sort((x, y) => x.far - y.far);
  for (const { a, b } of pairs) {
    if (!gone.has(a) || !fresh.has(b)) continue;
    add(a, b);
    gone.delete(a);
    fresh.delete(b);
  }
  for (const a of gone) add(a, null);
  for (const b of fresh) add(null, b);
  return out;
}
