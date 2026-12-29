import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { parseLayout, type Population } from './data.ts';
import { cellKey, hexX, hexY, nearestHex } from './hexgrid.ts';
import { People } from './people.ts';
import { buildTree } from './tree.ts';

const file = (name: string) => readFileSync(new URL(`../../public/data/${name}`, import.meta.url));
const json = (name: string) => JSON.parse(file(name).toString());
const population: Population = json('population.json');
const layout = parseLayout(json('layout.json'), new Uint8Array(gunzipSync(file('layout.bin'))).buffer);
const people = new People(json('people.json'));
const tree = buildTree(population, layout, people);
const pieces = Array.from({ length: tree.count }, (_, i) => i);

test('cut at a step, the tree has the outline of the hexagon map', () => {
  for (const year of [-10000, 0, 1500, 1900, 2020]) {
    const { q, r } = layout.at[layout.steps.indexOf(year)];
    const map = new Set([...q.keys()].map((h) => cellKey(q[h], r[h])));
    for (const [end, name] of [[0, 'above'], [1, 'below']] as const) {
      const cut = new Set<number>();
      for (const i of pieces) {
        if (tree.years[2 * i + end] !== year || !tree.size[2 * i + end]) continue;
        const [x, y] = [tree.place[4 * i + 2 * end], tree.place[4 * i + 2 * end + 1]];
        const [cq, cr] = nearestHex(x, y);
        assert.ok(Math.hypot(hexX(cq, cr) - x, hexY(cr) - y) < 1e-3, `${year} ${name}: off the grid`);
        assert.ok(map.has(cellKey(cq, cr)), `${year} ${name}: not on the map`);
        cut.add(cellKey(cq, cr));
      }
      for (const h of q.keys()) {
        const coast = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]].some(([dq, dr]) => !map.has(cellKey(q[h] + dq, r[h] + dr)));
        assert.ok(!coast || cut.has(cellKey(q[h], r[h])), `${year} ${name}: a gap in the coast`);
      }
    }
  }
});

test('before the first map there is one trunk, in Africa, and branches begin on another branch', () => {
  const africa = -1 - population.continents.indexOf('Africa');
  const begun = new Set<number>();
  for (const i of pieces) {
    if (tree.years[2 * i] >= layout.steps[0]) break;
    const [who, year] = [tree.who[i], tree.years[2 * i]];
    if (year < -58_000) assert.equal(who, africa);
    if (begun.has(who)) continue;
    begun.add(who);
    if (who === africa) continue;
    const near = pieces.some(
      (j) => tree.years[2 * j] === year && tree.who[j] !== who && Math.hypot(tree.place[4 * j] - tree.place[4 * i], tree.place[4 * j + 1] - tree.place[4 * i + 1]) < 1.5,
    );
    assert.ok(near, `${population.continents[-1 - who]} starts in mid-air in ${year}`);
  }
  assert.equal(begun.size, population.continents.length);
});

test('the area of the trunk is the number of people', () => {
  for (const year of [-100_000, -30_000]) {
    const area = pieces.reduce((sum, i) => sum + (tree.years[2 * i] === year ? tree.size[2 * i] ** 2 : 0), 0) * layout.peoplePerHex;
    // The first map rounds its hexagons, and the trunk below follows it.
    assert.ok(Math.abs(area / people.worldIn(year) - 1) < 0.15, `${year}: ${area}`);
  }
});

test('columns join up from one piece to the next', () => {
  const tops = new Map<string, number>();
  const key = (year: number, x: number, y: number) => `${year} ${x.toFixed(2)} ${y.toFixed(2)}`;
  for (const i of pieces) tops.set(key(tree.years[2 * i + 1], tree.place[4 * i + 2], tree.place[4 * i + 3]), tree.size[2 * i + 1]);
  for (const i of pieces) {
    if (tree.years[2 * i] > layout.steps[0] || tree.years[2 * i] === people.start) continue;
    const below = tops.get(key(tree.years[2 * i], tree.place[4 * i], tree.place[4 * i + 1]));
    if (below !== undefined) assert.ok(Math.abs(below - tree.size[2 * i]) < 0.02);
  }
});
