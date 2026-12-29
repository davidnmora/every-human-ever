import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { parseLayout, type Population } from './data.ts';
import { countryAt, parseOutlines, phases, Places } from './outlines.ts';

const file = (name: string) => readFileSync(new URL(`../../public/data/${name}`, import.meta.url));
const json = (name: string) => JSON.parse(file(name).toString());
const population: Population = json('population.json');
const layout = parseLayout(json('layout.json'), new Uint8Array(gunzipSync(file('layout.bin'))).buffer);
const raw = json('outlines.json');
const outlines = parseOutlines(raw);
const places = new Places(layout, outlines);
/** From a point to the nearest edge of a ring. */
const toCoast = (ring: Float32Array, x: number, y: number) => {
  let least = Infinity;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [ax, ay, dx, dy] = [ring[j], ring[j + 1], ring[i] - ring[j], ring[i + 1] - ring[j + 1]];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    least = Math.min(least, Math.hypot(ax + t * dx - x, ay + t * dy - y));
  }
  return least;
};
const index = (name: string) => population.countries.findIndex((c) => c.name === name);

test('every country has an outline', () => {
  assert.deepEqual(raw.countries, population.countries.map((c) => c.code));
  for (const [c, o] of outlines.entries()) assert.ok(o.area > 0 && o.rings.length, population.countries[c].name);
});

test('every hexagon goes to its own country', () => {
  for (const year of [-10000, -8000, 1500, 1900, 2025, 2100]) {
    const k = layout.steps.indexOf(year);
    const at = places.at(k);
    const taken = new Set<string>();
    layout.at[k].slot.forEach((slot, h) => {
      const country = layout.slotCountry[slot];
      const { x0, x1, y0, y1 } = outlines[country];
      const [x, y, radius] = at.subarray(3 * h);
      // Places are found on a grid, so some are just off the coast.
      const near = Math.max(radius / 2, (x1 - x0) / 250, (y1 - y0) / 250);
      const off = countryAt([outlines[country]], x, y) === 0 ? 0 : Math.min(...outlines[country].rings.map((ring) => toCoast(ring, x, y)));
      assert.ok(off <= near, `${year}: ${population.countries[country].name}, ${off / near}`);
      assert.ok(radius > 0);
      taken.add(`${x} ${y}`);
    });
    assert.ok(taken.size > 0.995 * layout.at[k].slot.length, `${year}: ${layout.at[k].slot.length - taken.size} share a place`);
  }
});

test('the hexagons of a country roughly cover it, and keep their order', () => {
  const k = layout.steps.indexOf(2025);
  const at = places.at(k);
  const { slot, q, r } = layout.at[k];
  for (const name of ['China', 'India', 'United States', 'Nigeria', 'Germany']) {
    const c = index(name);
    const hexes = [...slot.keys()].filter((h) => layout.slotCountry[slot[h]] === c);
    const covered = hexes.reduce((sum, h) => sum + 1.5 * Math.sqrt(3) * at[3 * h + 2] ** 2, 0);
    assert.ok(Math.abs(covered / outlines[c].area - 1) < 0.1, `${name}: ${covered / outlines[c].area}`);
    const mean = (f: (h: number) => number) => hexes.reduce((s, h) => s + f(h), 0) / hexes.length;
    const alike = (a: (h: number) => number, b: (h: number) => number) => {
      const [ma, mb] = [mean(a), mean(b)];
      return mean((h) => (a(h) - ma) * (b(h) - mb)) / Math.sqrt(mean((h) => (a(h) - ma) ** 2) * mean((h) => (b(h) - mb) ** 2));
    };
    assert.ok(alike((h) => q[h] + r[h] / 2, (h) => at[3 * h]) > 0.85, name);
    assert.ok(alike((h) => -r[h], (h) => at[3 * h + 1]) > 0.8, name);
  }
});

test('an enclave is found before the country around it', () => {
  for (const name of ['Lesotho', 'San Marino', 'South Africa', 'Brazil']) {
    assert.equal(countryAt(outlines, ...places.middle(index(name))), index(name));
  }
  // In the middle of the Atlantic.
  assert.equal(countryAt(outlines, -0.6, 0), -1);
});

test('the change begins with hexagons only and ends with outlines only', () => {
  assert.deepEqual(phases(0), { travel: 0, close: 0, fill: 0, sink: 0 });
  assert.deepEqual(phases(1), { travel: 1, close: 1, fill: 1, sink: 1 });
});
