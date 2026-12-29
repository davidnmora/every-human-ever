import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { parseLayout, type LayoutHead, type Population } from './data.ts';
import { CATASTROPHES, membersOf } from './events.ts';
import { people, short, yearLabel } from './format.ts';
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
    assert.equal(s.cells.size, head.counts[k]);
    const shown = [...s.cells.values()].reduce((sum, h) => sum + h.full, 0) * head.peoplePerHex;
    assert.ok(Math.abs(shown / s.world - 1) < (s.year < 0 ? 0.08 : 0.015), `${s.year}: ${shown} of ${s.world}`);
  });
});

test('top five in 1900 and 2025', () => {
  const top = (year: number) => steps[head.steps.indexOf(year)].top.map((t) => population.countries[t.country].name);
  assert.deepEqual(top(1900), ['China', 'India', 'United States', 'Russia', 'Germany']);
  assert.deepEqual(top(2025).slice(0, 3), ['India', 'China', 'United States']);
});

test('Africa stands alone, partly filled, in 10,000 BC', () => {
  const africa = steps[0].alone.find((a) => population.continents[a.continent] === 'Africa')!;
  assert.ok(africa.people > 2e5 && africa.people < 3e5);
  const hexagon = [...steps[0].cells.values()].find((h) => population.countries[h.country].continent === africa.continent)!;
  assert.ok(hexagon.pooled && Math.abs(hexagon.full - 0.23) < 0.02);
});

test('nearestHex undoes the hexagon centres', () => {
  for (const [q, r] of [[0, 0], [5, -3], [-40, 17]]) {
    assert.deepEqual(nearestHex(hexX(q, r) + 0.4, hexY(r) - 0.4), [q, r]);
  }
});

test('labels', () => {
  assert.equal(yearLabel(-10000), '10,000 BC');
  assert.equal(yearLabel(0), '1 AD');
  assert.equal(yearLabel(1900), '1900 AD');
  assert.equal(people(4501152), '4.5 million');
  assert.equal(people(8.09e9), '8.09 billion');
  assert.equal(people(999.8e6), '1.00 billion');
  assert.deepEqual([1.376e9, 55.2e6, 8.6e6, 997000, 230500].map(short), ['1.38B', '55M', '8.6M', '1.0M', '230K']);
});

test('events: visible ones are falls in the data, the others are not', () => {
  const total = (members: Set<number>, year: number) => {
    const { pop } = steps[head.steps.indexOf(year)];
    return [...members].reduce((sum, c) => sum + pop[c], 0);
  };
  CATASTROPHES.forEach((e, i) => {
    assert.ok(head.steps.includes(e.from) && head.steps.includes(e.to) && e.from < e.to, e.name);
    assert.ok(!i || CATASTROPHES[i - 1].start < e.start, `${e.name} is out of order`);
    const members = membersOf(e, population);
    assert.ok(members.size > 0, e.name);
    const change = total(members, e.to) / total(members, e.from) - 1;
    assert.equal(change < -0.03, e.visible, `${e.name}: ${change}`);
    assert.ok(e.visible || e.why, e.name);
  });
});

test('the camera holds every hexagon and moves slowly', () => {
  steps.forEach((s, k) => {
    const { x, y, w, h } = s.box;
    const { q, r } = layout.at[k];
    q.forEach((_, i) => {
      assert.ok(Math.abs(hexX(q[i], r[i]) - x) <= w / 2 && Math.abs(hexY(r[i]) - y) <= h / 2, String(s.year));
    });
    if (!k) return;
    const before = steps[k - 1].box;
    assert.ok(Math.abs(x / layout.scales[k] - before.x / layout.scales[k - 1]) < 0.03, String(s.year));
  });
});
