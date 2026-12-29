/**
 * Follows the mother line of one person per hexagon of today's map, back to where they all meet.
 * Writes public/data/lines.json and lines.bin (see data/FORMAT.md). Run by `make data`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Countries, westToEast } from '../src/model/countries.ts';
import { parseLayout, type Population } from '../src/model/data.ts';
import { Families } from '../src/model/families.ts';
import { hexX, hexY } from '../src/model/hexgrid.ts';
import { PER_UNIT } from '../src/model/lines.ts';
import { People, type Id, type PeopleFile } from '../src/model/people.ts';
import { MAP_YEAR, Places } from '../src/model/places.ts';
import { PRIYANKA, REZA } from '../src/pages/family/story.ts';

const DATA = new URL('../public/data/', import.meta.url);
const read = (name: string) => JSON.parse(readFileSync(new URL(name, DATA), 'utf8'));
const population: Population = read('population.json');
const layout = parseLayout(read('layout.json'), new Uint8Array(gunzipSync(readFileSync(new URL('layout.bin', DATA)))).buffer);
const file: PeopleFile = read('people.json');
const people = new People(file);
const families = new Families(people, file.moved);
const countries = new Countries(population, westToEast(layout));
const places = new Places(population, layout, countries);

/** Places are given every so many years, and smoothed over a few of them: this is a picture of moves, not a record. */
const EVERY = 1000;
const ROUNDS = 6;
const years = [MAP_YEAR];
for (let year = 1000; year >= people.start; year -= EVERY) years.push(year);

let seed = 20_261_228;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// ---- One living person from the country of each hexagon ----

type Line = { id: Id; hexagon: number; into: number; joins: number; spots: number[][]; weight: number };
const lines: Line[] = [];
const wanted = new Map<number, number[]>();
layout.at[layout.steps.indexOf(MAP_YEAR)].slot.forEach((s, h) => {
  const country = layout.slotCountry[s];
  if (!wanted.has(country)) wanted.set(country, []);
  wanted.get(country)!.push(h);
});
// The two people of the story have a line whatever the draw. `story.test.ts` checks that they still fit the words.
for (const id of [PRIYANKA, REZA]) {
  const { across, below } = people.person(id);
  const [x, y] = places.spot(id.c, across, below, MAP_YEAR);
  const { q, r } = layout.at[layout.steps.indexOf(MAP_YEAR)];
  const far = (h: number) => Math.hypot(hexX(q[h], r[h]) - x, hexY(r[h]) - y);
  // The hexagon nearest to their home, so that their threads do not jump at the end.
  const free = wanted.get(countries.of(id.c, across, MAP_YEAR))!;
  const hexagon = free.reduce((best, h) => (far(h) < far(best) ? h : best));
  free.splice(free.indexOf(hexagon), 1);
  lines.push({ id, hexagon, into: -1, joins: -Infinity, spots: [], weight: 1 });
}
const periods = people.periods.map((_, k) => k).filter((k) => people.periods[k] >= MAP_YEAR - 106 && people.periods[k] < MAP_YEAR);
population.continents.forEach((_, c) => {
  const born = periods.map((k) => people.births[c][k]);
  const total = born.reduce((a, b) => a + b, 0);
  let left = [...wanted].reduce((sum, [country, list]) => sum + (population.countries[country].continent === c ? list.length : 0), 0);
  for (let tries = 0; left; tries++) {
    if (tries > 2e7) throw new Error(`nobody found for ${left} hexagons of ${population.continents[c]}`);
    let [n, at] = [random() * total, 0];
    while (at < periods.length - 1 && n >= born[at]) n -= born[at++];
    const id = { c, k: periods[at], i: Math.floor(random() * born[at]) };
    const p = people.person(id);
    if (p.born > MAP_YEAR || p.born + p.age < MAP_YEAR) continue;
    const hexagon = wanted.get(countries.of(c, p.across, MAP_YEAR))?.pop();
    if (hexagon === undefined) continue;
    lines.push({ id, hexagon, into: -1, joins: -Infinity, spots: [], weight: 1 });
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
while (heap.length > 1) {
  const head = pop();
  heads.delete(families.key(head.id));
  const mother = families.mother(head.id);
  if (!mother) throw new Error('a mother line ended before it met the others');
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
  Object.assign(lines[stop], { into: keep, joins: born });
  other.line = keep;
}
const eve = heap[0];
lines[eve.line].joins = eve.born;

// ---- Smooth, sort and write ----

/** Past its end a line goes on as the one it joined. */
function spotOf(line: number, y: number): number[] {
  while (y >= lines[line].spots.length && lines[line].into >= 0) line = lines[line].into;
  return lines[line].spots[Math.min(y, lines[line].spots.length - 1)];
}
for (let round = 0; round < ROUNDS; round++) {
  const next = lines.map(({ spots }, line) =>
    spots.map((spot, y) => {
      if (!y) return spot; // Lines start on their hexagon.
      const [a, b] = [spotOf(line, y - 1), spotOf(line, y + 1)];
      return [(a[0] + 2 * spot[0] + b[0]) / 4, (a[1] + 2 * spot[1] + b[1]) / 4, spot[2]];
    }),
  );
  next.forEach((spots, line) => (lines[line].spots = spots));
}

// Those that go back furthest first, so that the first few hundred are a tree of their own.
const order = lines.map((_, l) => l).sort((a, b) => lines[a].joins - lines[b].joins || (lines[a].into < 0 ? -1 : 1));
const rank = new Map(order.map((line, r) => [line, r]));
const sorted = order.map((line) => lines[line]);
const spots = sorted.flatMap((line) => line.spots);
const columns = [
  Float32Array.from(sorted, (l) => l.joins),
  Uint32Array.from(sorted, (l) => l.id.i),
  Uint16Array.from(sorted, (l) => (l.into < 0 ? 0 : rank.get(l.into)!)),
  Uint16Array.from(sorted, (l) => l.hexagon),
  Int16Array.from(spots, (s) => Math.round(s[0] * PER_UNIT)),
  Int16Array.from(spots, (s) => Math.round(s[1] * PER_UNIT)),
  Uint8Array.from(sorted, (l) => l.id.c),
  Uint8Array.from(sorted, (l) => l.id.k),
  Uint8Array.from(spots, (s) => s[2]),
];
const out = gzipSync(Buffer.concat(columns.map((a) => Buffer.from(a.buffer))), { level: 9 });
writeFileSync(new URL('lines.bin', DATA), out);
writeFileSync(
  new URL('lines.json', DATA),
  JSON.stringify({ version: 1, eve: eve.id, years, count: lines.length, samples: spots.length }),
);
const left = (year: number) => lines.filter((l) => l.joins < year).length;
console.log(
  `lines.bin: ${lines.length} mother lines, ${steps.toLocaleString('en-US')} mothers, ${spots.length.toLocaleString('en-US')} places, ` +
    `${out.length.toLocaleString('en-US')} bytes. Eve was born about ${Math.round(-eve.born)} BC. ` +
    `Lines left: ${[0, -10_000, -30_000, -50_000, -100_000, -140_000].map((y) => `${left(y)} in ${y}`).join(', ')}.`,
);
