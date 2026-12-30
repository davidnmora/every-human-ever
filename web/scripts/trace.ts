/**
 * Follows the maternal or paternal line of one person per hexagon of today's map, back to where they all meet.
 * Used by lines.ts, which saves them, and by targets.ts, which compares them with what is known.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Countries, westToEast } from '../src/model/countries.ts';
import { parseLayout, type Population } from '../src/model/data.ts';
import { Descent } from '../src/model/descent.ts';
import { Families } from '../src/model/families.ts';
import { hexX, hexY } from '../src/model/hexgrid.ts';
import { ADAM_BORN, DEEP_SPLITS } from '../src/model/adam.ts';
import { lineYears } from '../src/model/lines.ts';
import { People, type Id, type PeopleFile } from '../src/model/people.ts';
import { MAP_YEAR, Places } from '../src/model/places.ts';

export const DATA = new URL('../public/data/', import.meta.url);
const read = (name: string) => JSON.parse(readFileSync(new URL(name, DATA), 'utf8'));
export const population: Population = read('population.json');
export const layout = parseLayout(read('layout.json'), new Uint8Array(gunzipSync(readFileSync(new URL('layout.bin', DATA)))).buffer);
export const people = new People(read('people.json') as PeopleFile);
export const descent = new Descent(read('descent.json'), people.periods.length - 1);
export const countries = new Countries(population, descent.regions, westToEast(layout));
export const places = new Places(population, layout, countries, descent.regions);
export const years = [MAP_YEAR, ...lineYears(people.start)];

/** Years before our people begin, for the sketch of the oldest paternal lines. */
export const DEEP_YEARS = Array.from({ length: Math.ceil((people.start - ADAM_BORN.dot) / 1000) }, (_, i) => people.start - 1000 * (i + 1));

/** `into` is the line it joins, `joins` the year. A spot is x, y and region, for every one of `years` after that. */
export type Line = { id: Id; hexagon: number; into: number; joins: number; spots: number[][]; weight: number; /** Its place among the ends of lines, latest first. */ end: number };

/** The people in `first` have a line whatever the draw. The same people are picked for both sides. */
export function trace(families: Families, first: Id[], side: 'mothers' | 'fathers' = 'mothers') {
  const parentOf = (id: Id) => (side === 'mothers' ? families.mother(id) : families.father(id));
  let seed = 20_261_228;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // ---- One living person from the country of each hexagon ----

  const lines: Line[] = [];
  /** Hexagons still without a person, by region and country. A split country's go to the region whose part of the map they are on. */
  const wanted = new Map<string, number[]>();
  const { q, r, slot } = layout.at[layout.steps.indexOf(MAP_YEAR)];
  const own = new Map<number, number[]>();
  slot.forEach((s, h) => own.set(layout.slotCountry[s], [...(own.get(layout.slotCountry[s]) ?? []), h]));
  for (const [country, list] of own) {
    const homes = countries.regionsOf(country);
    const n = Math.ceil(Math.sqrt(list.length));
    const across = [...list].sort((a, b) => hexX(q[a], r[a]) - hexX(q[b], r[b]));
    for (let column = 0; column < n; column++) {
      const own = across.slice(Math.floor((column * list.length) / n), Math.floor(((column + 1) * list.length) / n)).sort((a, b) => hexY(r[a]) - hexY(r[b]));
      own.forEach((h, row) => {
        const [x, y] = [(column + 0.5) / n, (row + 0.5) / own.length];
        const home = homes.find(({ region, box }) => descent.regions[region].name !== 'Beringia' && x >= box[0] && x < box[1] && y >= box[2] && y < box[3])!;
        const key = `${home.region} ${country}`;
        wanted.set(key, [...(wanted.get(key) ?? []), h]);
      });
    }
  }
  for (const id of first) {
    const { across, below } = people.person(id);
    const [x, y] = places.spot(id.c, across, below, MAP_YEAR);
    const far = (h: number) => Math.hypot(hexX(q[h], r[h]) - x, hexY(r[h]) - y);
    // The hexagon nearest to their home, so that their lines do not jump at the end.
    const free = wanted.get(`${id.c} ${countries.of(id.c, across, MAP_YEAR)}`)!;
    const hexagon = free.reduce((best, h) => (far(h) < far(best) ? h : best));
    free.splice(free.indexOf(hexagon), 1);
    lines.push({ id, hexagon, into: -1, joins: -Infinity, spots: [], weight: 1, end: 0 });
  }
  const taken = new Set(first.map((id) => families.key(id)));
  const periods = people.periods.map((_, k) => k).filter((k) => people.periods[k] >= MAP_YEAR - 106 && people.periods[k] < MAP_YEAR);
  descent.regions.forEach((_, c) => {
    const born = periods.map((k) => people.births[c][k]);
    const total = born.reduce((a, b) => a + b, 0);
    let left = [...wanted].reduce((sum, [key, list]) => sum + (Number(key.split(' ')[0]) === c ? list.length : 0), 0);
    for (let tries = 0; left; tries++) {
      if (tries > 2e6) throw new Error(`nobody found for ${left} hexagons of ${descent.regions[c].name}`);
      let [n, at] = [random() * total, 0];
      while (at < periods.length - 1 && n >= born[at]) n -= born[at++];
      const id = { c, k: periods[at], i: Math.floor(random() * born[at]) };
      const p = people.person(id);
      if (p.born > MAP_YEAR || p.born + p.age < MAP_YEAR || taken.has(families.key(id))) continue;
      // In very small countries it takes too long to find someone, so any neighbour will do.
      const country = countries.of(c, p.across, MAP_YEAR);
      const key = tries < 2e5 ? `${c} ${country}` : [...wanted].find(([key, list]) => list.length && Number(key.split(' ')[0]) === c)![0];
      const hexagon = wanted.get(key)?.pop();
      if (hexagon === undefined) continue;
      taken.add(families.key(id));
      lines.push({ id, hexagon, into: -1, joins: -Infinity, spots: [], weight: 1, end: 0 });
      left--;
    }
  });

  // ---- Back in time: the latest born of all lines goes on to her mother ----

  /** `next` is the first of the years whose place is not known yet. */
  type Head = { id: Id; line: number; born: number; next: number };
  const heap: Head[] = [];
  function push(head: Head) {
    let at = heap.push(head) - 1;
    while (at > 0) {
      const up = (at - 1) >> 1;
      if (heap[up].born >= head.born) break;
      heap[at] = heap[up];
      at = up;
    }
    heap[at] = head;
  }
  function pop(): Head {
    const top = heap[0];
    const end = heap.pop()!;
    if (!heap.length) return top;
    let at = 0;
    for (;;) {
      let down = 2 * at + 1;
      if (down >= heap.length) break;
      if (down + 1 < heap.length && heap[down + 1].born > heap[down].born) down++;
      if (heap[down].born <= end.born) break;
      heap[at] = heap[down];
      at = down;
    }
    heap[at] = end;
    return top;
  }
  /** Places the line where this person lived, in all years after `until` that it has no place for yet. */
  function note(head: Head, id: Id, until: number) {
    if (head.next >= years.length || years[head.next] <= until) return;
    const { across, below } = people.person(id);
    for (; head.next < years.length && years[head.next] > until; head.next++) {
      lines[head.line].spots.push([...places.spot(id.c, across, below, years[head.next]), id.c]);
    }
  }

  const heads = new Map<number, Head>();
  lines.forEach(({ id }, line) => {
    const key = families.key(id);
    if (heads.has(key)) throw new Error('the same person twice');
    const head = { id, line, born: people.person(id).born, next: 0 };
    heads.set(key, head);
    push(head);
  });
  let steps = 0;
  /** Paternal lines that reach the first of our people without having met. */
  const beyond: Head[] = [];
  while (heap.length > (side === 'mothers' ? 1 : 0)) {
    const head = pop();
    heads.delete(families.key(head.id));
    const mother = parentOf(head.id);
    if (!mother) {
      if (side === 'mothers' || head.born > people.start + 200) throw new Error(`a line ended in ${Math.round(head.born)}, before it met the others`);
      note(head, head.id, -Infinity);
      beyond.push(head);
      continue;
    }
    steps++;
    note(head, head.id, head.born);
    const { born } = people.person(mother);
    const other = heads.get(families.key(mother));
    if (!other) {
      Object.assign(head, { id: mother, born });
      heads.set(families.key(mother), head);
      push(head);
      continue;
    }
    // Two lines meet in her. The one that stands for more people goes on.
    note(head, mother, born);
    note(other, mother, born);
    const [keep, stop] = lines[other.line].weight >= lines[head.line].weight ? [other.line, head.line] : [head.line, other.line];
    lines[keep].weight += lines[stop].weight;
    Object.assign(lines[stop], { into: keep, joins: born, end: steps });
    other.line = keep;
  }
  if (side === 'fathers') {
    // A sketch: they join the largest one at dates known from today's Y chromosomes, those with the fewest people last.
    const [main, ...others] = beyond.map((head) => head.line).sort((a, b) => lines[b].weight - lines[a].weight);
    const dates = [...DEEP_SPLITS, ADAM_BORN.dot];
    while (dates.length < others.length) dates.unshift((people.start + dates[0]) / 2);
    dates.splice(0, dates.length - others.length);
    others.forEach((line, n) => {
      const [from, to] = [lines[line].spots.at(-1)!, lines[main].spots.at(-1)!];
      for (const year of DEEP_YEARS) {
        if (year <= dates[n]) break;
        const t = (year - people.start) / (dates[n] - people.start);
        lines[line].spots.push([from[0] + t * (to[0] - from[0]), from[1] + t * (to[1] - from[1]), from[2]]);
      }
      lines[main].weight += lines[line].weight;
      Object.assign(lines[line], { into: main, joins: dates[n], end: steps + 1 + n });
    });
    const last = lines[main].spots.at(-1)!;
    for (const year of DEEP_YEARS) if (year > ADAM_BORN.dot) lines[main].spots.push(last);
    Object.assign(lines[main], { joins: ADAM_BORN.dot, end: Infinity });
    return { lines, eve: { id: null, born: ADAM_BORN.dot }, steps, beyond: beyond.length };
  }
  const eve = heap[0];
  Object.assign(lines[eve.line], { joins: eve.born, end: Infinity });
  return { lines, eve: { id: eve.id, born: eve.born }, steps, beyond: 1 };
}
