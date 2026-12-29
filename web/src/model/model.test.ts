import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { parseLayout, type LayoutHead, type Population } from './data.ts';
import { people, yearLabel } from './format.ts';
import { hexX, hexY, nearestHex } from './hexgrid.ts';
import { buildSteps } from './steps.ts';

const file = (name: string) => readFileSync(new URL(`../../public/data/${name}`, import.meta.url));
const population: Population = JSON.parse(file('population.json').toString());
const head: LayoutHead = JSON.parse(file('layout.json').toString());
const raw = gunzipSync(file('layout.bin'));
const layout = parseLayout(head, new Uint8Array(raw).buffer);
const steps = buildSteps(population, layout);

test('files agree with each other', () => {
  assert.deepEqual(head.countries, population.countries.map((c) => c.code));
  steps.forEach((s, k) => {
    assert.equal(head.counts[k], Math.round(s.world / head.peoplePerHex));
    assert.equal(s.cells.size, head.counts[k]);
  });
});

test('top five in 1900 and 2025', () => {
  const top = (year: number) => steps[head.steps.indexOf(year)].top.map((t) => population.countries[t.country].name);
  assert.deepEqual(top(1900), ['China', 'India', 'United States', 'Russia', 'Germany']);
  assert.deepEqual(top(2025).slice(0, 3), ['India', 'China', 'United States']);
});

test('nearestHex undoes the hexagon centres', () => {
  for (const [q, r] of [[0, 0], [5, -3], [-40, 17]]) {
    assert.deepEqual(nearestHex(hexX(q, r) + 0.4, hexY(r) - 0.4), [q, r]);
  }
});

test('labels', () => {
  assert.equal(yearLabel(-10000), '10,000 BCE');
  assert.equal(yearLabel(0), '1 CE');
  assert.equal(yearLabel(1900), '1900');
  assert.equal(people(4501152), '4.5 million');
  assert.equal(people(8.09e9), '8.09 billion');
  assert.equal(people(999.8e6), '1.00 billion');
});
