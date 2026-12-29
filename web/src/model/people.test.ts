import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countries, people, population, read, region } from './fixtures.ts';
import { alongCurve } from './hilbert.ts';
import { People, type PeopleFile } from './people.ts';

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

test('the same person always reappears', () => {
  const again = new People(read('people.json') as PeopleFile);
  const id = { c: region('India'), k: 180, i: 123_456_789 };
  assert.deepEqual(again.person(id), people.person(id));
  // Fixed for good: links to a person must keep working. Change this only together with the data.
  const p = people.person({ c: 0, k: 0, i: 0 });
  assert.ok(p.born >= people.periods[0] && p.born < people.periods[1]);
});

test('the lives that cross a year are the people alive', () => {
  for (const year of [-9000, 1, 1000, 1350, 1800, 1900, 1950, 2000, 2050]) {
    let alive = 0;
    const samples = 800;
    for (let k = people.periodOf(year - 107); k <= people.periodOf(year); k++) {
      for (let c = 0; c < people.births.length; c++) {
        const n = people.births[c][k];
        for (let s = 0; s < samples && n; s++) {
          const { born, age } = people.person({ c, k, i: Math.floor(((s + 0.5) / samples) * n) });
          if (born <= year && born + age > year) alive += n / samples;
        }
      }
    }
    near(alive, people.worldIn(year), 0.09, String(year));
  }
});

test('few people of the past grew very old', () => {
  // Of those who reach 15 in 100,000 BC. The life tables say 7.5% reach 80, and hardly anyone 95.
  const k = people.periodOf(-100_000);
  const ages = Array.from({ length: 200_000 }, (_, i) => people.age({ c: 0, k, i })).filter((age) => age > 15);
  const share = (over: number) => ages.filter((age) => age > over).length / ages.length;
  assert.ok(share(80) < 0.09 && share(95) < 0.01 && share(50) > 0.4);
});

test('people are born in countries that had people', () => {
  const c = region('the Andes');
  assert.equal(countries.of(c, 0.5, -20_000), -1);
  let there = 0;
  for (let i = 0; i < 1000; i++) if (population.countries[countries.of(c, (i + 0.5) / 1000, 1900)].name === 'Peru') there++;
  const at = population.years.indexOf(1900);
  const pop = (name: string) => population.countries.find((p) => p.name === name)!.pop[at];
  near(there / 1000, pop('Peru') / ['Peru', 'Colombia', 'Ecuador', 'Bolivia'].reduce((sum, name) => sum + pop(name), 0), 0.02);
});

test('the regions of a continent hold its people', () => {
  for (const year of [-9000, 1500, 1900, 2020]) {
    const at = population.years.indexOf(year);
    population.continents.forEach((name, continent) => {
      const counted = population.countries.reduce((sum, p) => (p.continent === continent ? sum + p.pop[at] : sum), 0);
      // Siberia is counted with Asia here, and the first people of some islands where they came from.
      const loose = ['Asia', 'Europe'].includes(name) ? 0.35 : 0.06;
      near(people.aliveOn(year, continent), counted, loose, `${name} ${year}`);
    });
  }
});
