import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Countries } from './countries.ts';
import type { Population } from './data.ts';
import { alongCurve } from './hilbert.ts';
import { buildMarks, type Region } from './marks.ts';
import { People, TEN, type PeopleFile } from './people.ts';
import { DEPTH, Stream } from './stream.ts';

const file = (name: string) => readFileSync(new URL(`../../public/data/${name}`, import.meta.url), 'utf8');
const population: Population = JSON.parse(file('population.json'));
const people = new People(JSON.parse(file('people.json')) as PeopleFile);
const stream = new Stream(people);
const countries = new Countries(population, population.countries.map((_, i) => i));
const near = (a: number, b: number, share: number, what = '') => assert.ok(Math.abs(a / b - 1) < share, `${what} ${a} is not near ${b}`);

test('the curve visits every cell once and never jumps', () => {
  const spot = new Float64Array(3);
  const seen = new Set<string>();
  let last: number[] | null = null;
  for (let i = 0; i < 512; i++) {
    alongCurve((i + 0.5) / 512, 3, spot);
    const here = [...spot].map((v) => v * 8);
    seen.add(String(here));
    if (last) assert.equal(here.reduce((sum, v, j) => sum + Math.abs(v - last![j]), 0), 1);
    last = here;
  }
  assert.equal(seen.size, 512);
});

test('every zoom level adds up to the same total', () => {
  for (let level = 0; level <= 9; level++) {
    let sum = 0;
    people.births.forEach((births, c) =>
      births.forEach((n, k) => {
        const marks = people.marks(c, k, level);
        // All but the last are full.
        if (marks) sum += (marks - 1) * TEN[level] + people.weight(c, k, level, marks - 1);
        assert.ok(!n || people.weight(c, k, level, marks - 1) > 0);
      }),
    );
    assert.equal(sum, people.total);
  }
});

test('a mark stands for one of its own people, whom one of its children shares', () => {
  for (const [c, k] of [[1, 100], [0, 5], [5, 60]]) {
    for (let level = 1; level <= 7; level++) {
      const marks = people.marks(c, k, level);
      for (const mark of [0, marks >> 1, marks - 1]) {
        const who = people.standsFor(c, k, level, mark);
        assert.equal(Math.floor(who / TEN[level]), mark);
        assert.ok(who < people.births[c][k]);
        assert.equal(people.standsFor(c, k, level - 1, Math.floor(who / TEN[level - 1])), who);
      }
    }
  }
});

test('the same person always reappears', () => {
  const again = new People(JSON.parse(file('people.json')) as PeopleFile);
  const id = { c: 1, k: 90, i: 123_456_789 };
  assert.deepEqual(again.person(id), people.person(id));
  // Fixed for good: links to a person must keep working. Change this only together with the data.
  const p = people.person({ c: 0, k: 0, i: 0 });
  assert.ok(p.born >= people.periods[0] && p.born < people.periods[1]);
});

test('the lives that cross a year are the people alive', () => {
  for (const year of [-9000, 1, 1000, 1350, 1800, 1900, 1950, 2000, 2050]) {
    let alive = 0;
    const samples = 3000;
    for (let k = people.periodOf(year - 107); k <= people.periodOf(year); k++) {
      for (let c = 0; c < 6; c++) {
        const n = people.births[c][k];
        for (let s = 0; s < samples && n; s++) {
          const { born, age } = people.person({ c, k, i: Math.floor(((s + 0.5) / samples) * n) });
          if (born <= year && born + age > year) alive += n / samples;
        }
      }
    }
    near(alive, people.worldIn(year), 0.07, String(year));
  }
});

test('few people of the past grew very old', () => {
  // Of those who reach 15 in 100,000 BC. The life tables say 7.5% reach 80, and hardly anyone 95.
  const k = people.periodOf(-100_000);
  const ages = Array.from({ length: 200_000 }, (_, i) => people.age({ c: 0, k, i })).filter((age) => age > 15);
  const share = (over: number) => ages.filter((age) => age > over).length / ages.length;
  assert.ok(share(80) < 0.09 && share(95) < 0.01 && share(50) > 0.4);
});

test('the river is as thick as the population, and places in it can be looked up', () => {
  for (const year of [-60000, 0, 1800, 2023]) {
    const w = stream.halfWidth(year);
    near((Math.PI / 2) * w * w * DEPTH, people.worldIn(year), 1e-9);
    for (const x of [-0.8, -0.2, 0.3, 0.9]) {
      const { c, across } = stream.who(year, x * w);
      near(stream.x(year, c, across), x * w, 1e-6, String(year));
    }
  }
  near(people.worldIn(2020), population.world[population.years.indexOf(2020)], 0.01);
});

test('years and births convert both ways', () => {
  for (const year of [-149_000, -10_000, -1, 1066, 1999, 2099]) near(people.yearOf(people.bornBy(year)), year, 1e-9);
});

test('a batch holds everyone in sight, and a smaller one finds the same people', () => {
  const lane = { ...stream.who(1500, 1000), below: 0.4 };
  const wide: Region = { level: 1, from: 1490, to: 1510, lane, reach: 60, above: 40, depth: 40 };
  const a = buildMarks(people, stream, countries, wide);
  const b = buildMarks(people, stream, countries, { ...wide, reach: 30, above: 20, depth: 20 });
  assert.ok(b.count > 20 && a.count > b.count);
  const name = (batch: typeof a, m: number) => `${batch.cell[2 * m]}.${batch.cell[2 * m + 1]}.${batch.who[m]}`;
  const all = new Set(Array.from({ length: a.count }, (_, m) => name(a, m)));
  assert.equal(all.size, a.count);
  for (let m = 0; m < b.count; m++) {
    const close = [0, 1, 2, 3].every((s) => Math.abs(b.x[4 * m + s]) < 30 && Math.abs(b.y[4 * m + s]) < 20);
    if (close) assert.ok(all.has(name(b, m)));
  }
  // One person per square unit: count those alive in 1500 within the smaller box.
  let alive = 0;
  for (let m = 0; m < a.count; m++) {
    const [born, age] = [a.years[4 * m], a.years[4 * m + 1]];
    if (born > 0 || born + age < 0) continue;
    const at = Math.min(3, Math.round((-born / age) * 3));
    if (Math.abs(a.x[4 * m + at]) < 30 && Math.abs(a.y[4 * m + at]) < 20) alive += TEN[1];
  }
  near(alive, 60 * 40, 0.25);
});

test('people are born in countries that had people', () => {
  const name = (c: number, across: number, year: number) => population.countries[countries.of(c, across, year)];
  assert.equal(countries.of(0, 0.5, -20_000), -1);
  let chinese = 0;
  for (let i = 0; i < 1000; i++) if (name(1, (i + 0.5) / 1000, 1900).code === 'CHN') chinese++;
  const at = population.years.indexOf(1900);
  const asia = population.countries.filter((c) => c.continent === 1).reduce((sum, c) => sum + c.pop[at], 0);
  near(chinese / 1000, population.countries.find((c) => c.code === 'CHN')!.pop[at] / asia, 0.02);
});
