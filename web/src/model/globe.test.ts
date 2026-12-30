import assert from 'node:assert/strict';
import { test } from 'node:test';
import { curl, flat, POLE, project, seenAt, spinTo, topAt, unproject } from './globe.ts';
import { layout, population, read } from './fixtures.ts';
import { hexX, hexY } from './hexgrid.ts';
import { layOver, mainland, parseOutlines } from './outlines.ts';
import { buildSteps } from './steps.ts';

const close = (a: number[], b: number[], by = 1e-6) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < by, `${a} is not ${b}`));
const globe = (round: number) => Object.assign(flat(), { origin: [40, -7], radius: 80, round });

test('the projection can be undone', () => {
  for (const place of [[0, 0], [3, 1.2], [-2.4, -0.8], [0.4, Math.PI / 2]]) close(unproject(...project(place[0], place[1])), place, 1e-6);
  close([project(0, Math.PI / 2)[1]], [POLE]);
});

test('a flat sheet is the map itself, and nearly so when it is hardly bent', () => {
  const g = globe(1e-4);
  topAt(g, 10, 20);
  for (const at of [[0, 0, 0], [150, 60, 5], [-90, -70, 0]] as [number, number, number][]) {
    assert.deepEqual(curl(g, at, 0).at, at);
    close(curl(g, at).at, at, 0.1);
  }
});

test('on the globe everything on the ground is one radius from the middle, and the top stays where it is', () => {
  for (const round of [0.3, 1]) {
    const g = globe(round);
    topAt(g, 95, 30);
    close(curl(g, [95, 30, 0]).at, [95, 30, 0]);
    close(curl(g, [95, 30, 4]).at, [95, 30, 4]);
  }
  const g = globe(1);
  spinTo(g, 0.6, 0.3);
  for (const at of [[0, 0, 0], [150, 60, 0], [-90, -70, 0]] as [number, number, number][]) {
    const [x, y, z] = curl(g, at).at;
    close([Math.hypot(x - g.top[0], y - g.top[1], z + g.radius)], [g.radius]);
  }
});

test('a small square keeps its area', () => {
  const g = globe(1);
  topAt(g, 0, 0);
  for (const [x, y] of [[0, 0], [120, 40], [-60, -80]]) {
    const [o, a, b] = [[x, y], [x + 0.01, y], [x, y + 0.01]].map(([u, v]) => curl(g, [u, v, 0]).at);
    const [p, q] = [a.map((v, i) => v - o[i]), b.map((v, i) => v - o[i])];
    const area = Math.hypot(p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]);
    close([area * 1e4], [1], 2e-3);
  }
});

test('what is under the pointer is found again', () => {
  const g = globe(1);
  spinTo(g, 2.5, -0.4);
  for (const lonLat of [[2.1, 0.2], [2.9, -0.9], [-3, 0]] as const) {
    const [x, y] = project(lonLat[0], lonLat[1]).map((v, i) => g.origin[i] + v * g.radius);
    const { at, up } = curl(g, [x, y, 0]);
    assert.ok(up[2] > 0);
    close(seenAt(g, at[0], at[1])!, [x, y], 1e-4);
  }
  assert.equal(seenAt(g, g.top[0] + 81, g.top[1]), null);
});

test('the hexagons of every step fit around the globe', () => {
  const land = mainland(parseOutlines(read('outlines.json')));
  buildSteps(population, layout).forEach(({ box }, k) => {
    for (const aspect of [0.5, 1.3, 2.2]) {
      const [ox, oy, radius] = layOver(land, box, aspect);
      const { q, r } = layout.at[k];
      const past = Array.from(q, (_, h) => unproject((hexX(q[h], r[h]) - ox) / radius, (hexY(r[h]) - oy) / radius)).filter(([lon]) => Math.abs(lon) > Math.PI * 1.1);
      assert.equal(past.length, 0, `step ${k}, aspect ${aspect}`);
    }
  });
});
