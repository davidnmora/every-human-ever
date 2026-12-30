import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { ADAM_BORN, ADAM_SPOT } from './adam.ts';
import { Families, HISTORY } from './families.ts';
import { descent, families, lines, people, population, read, region, some } from './fixtures.ts';
import { parseLines } from './lines.ts';
import { same, type Id } from './people.ts';
import { JOAO, PRIYANKA, ROSA } from '../pages/family/people.ts';

const url = new URL('../../public/data/fathers.bin', import.meta.url);
const paternal = parseLines(read('fathers.json'), new Uint8Array(gunzipSync(readFileSync(url))).buffer);
const all = Array.from({ length: paternal.count }, (_, l) => l);
const follow = (l: number, year: number) => {
  while (paternal.joins[l] >= year && l) l = paternal.into[l];
  return l;
};
const where = (l: number, year: number) => {
  const on = follow(l, year);
  return paternal.region[paternal.first[on] + Math.min(paternal.years.indexOf(year), paternal.first[on + 1] - paternal.first[on] - 1)];
};
const continent = (c: number) => population.continents[descent.continentOf(c)];
const american = (c: number) => continent(c).endsWith('America');
const share = (name: string, year: number, from: (c: number) => boolean) => {
  const own = all.filter((l) => paternal.c[l] === region(name));
  return own.filter((l) => from(where(l, year))).length / own.length;
};

test('the fathers\u2019 draw changes no mother', () => {
  const other = new Families(people, descent, HISTORY, 1);
  for (const year of [1990, 1700, -3000, -30_000]) for (const id of some(year, 2)) assert.deepEqual(other.mother(id), families.mother(id));
});

test('both files follow the same people, from the same hexagons', () => {
  const key = (from: typeof lines, l: number) => [from.c[l], from.k[l], from.i[l], from.hexagon[l]].join();
  const mothers = new Set(Array.from({ length: lines.count }, (_, l) => key(lines, l)));
  assert.equal(paternal.count, lines.count);
  assert.ok(all.every((l) => mothers.has(key(paternal, l))));
});

test('the father of a man of the clans is of the clans', () => {
  for (const year of [-500, -2400, -9500, -40_000, -80_000]) {
    for (const id of some(year, 20).filter((p) => families.isClan(p))) assert.ok(families.isClan(families.father(id)!));
  }
});

test('saved paternal lines are the computed ones', () => {
  for (const l of [40, 700, 3000, paternal.count - 1]) {
    const [own, other] = [l, paternal.into[l]].map((m) => families.fatherLine({ c: paternal.c[m], k: paternal.k[m], i: paternal.i[m] }));
    const meet = own.find((id) => other.some((p) => same(p, id)))!;
    assert.ok(Math.abs(people.person(meet).born - paternal.joins[l]) < 0.01);
    assert.ok(paternal.into[l] < l);
  }
});

// The whole comparison is in data/LINEAGE-TARGETS.md. These are the main ones.
test('in Latin America paternal lines are mostly European where maternal ones are Indigenous', () => {
  assert.ok(share('Mexico', 1500, american) < 0.45 && share('Argentina and Uruguay', 1500, american) < 0.15);
  assert.ok(share('Brazil', 1500, (c) => continent(c) === 'Europe') > 0.6);
});

test('a few lines left Africa, and all lead to Adam, before our people begin', () => {
  const outside = all.filter((l) => continent(paternal.c[l]) !== 'Africa' && continent(where(l, -30_000)) !== 'Africa');
  const left = new Set(outside.map((l) => follow(l, -53_000))).size;
  assert.ok(left >= 2 && left <= 5, `${left}`);
  assert.equal(paternal.joins[0], ADAM_BORN.dot);
  assert.equal(paternal.sketch, people.start);
  assert.ok(all.filter((l) => paternal.joins[l] < people.start).length <= 6);
});

test('paternal lines narrow far more than maternal ones in the last 10,000 years', () => {
  const left = (joins: Float32Array) => joins.filter((year) => year < -10_000).length;
  assert.ok(left(paternal.joins) < left(lines.joins) / 3);
});

test('Adam stands where the paternal lines end', () => {
  const end = paternal.first[1] - 1;
  assert.ok(Math.hypot(paternal.x[end] - ADAM_SPOT[0], paternal.y[end] - ADAM_SPOT[1]) < 0.05);
});

test('Rosa’s and João’s paternal lines lead to Europe, and all three meet soon after people left Africa, as the story says', () => {
  const [hers, rosas, joaos] = [PRIYANKA, ROSA, JOAO].map((id) => families.fatherLine(id));
  const born = (id: Id) => people.person(id).born;
  for (const line of [rosas, joaos]) {
    const first = line.find((id) => !american(id.c))!;
    assert.equal(continent(first.c), 'Europe');
    assert.ok(born(first) > 1550 && born(first) < 1950);
  }
  assert.ok(hers.filter((id) => born(id) > -5000).every((id) => continent(id.c) === 'Asia'));
  const met = hers.find((p) => [rosas, joaos].every((line) => line.some((q) => same(p, q))))!;
  assert.ok(born(met) < -45_000 && born(met) > -62_000);
  assert.notEqual(continent(met.c), 'Africa');
});

test('the narrowing falls between 1000 and 5000 BC, and only among paternal lines', () => {
  const left = (joins: Float32Array, year: number) => joins.filter((y) => y < year).length;
  assert.ok(left(paternal.joins, -5000) < left(paternal.joins, -1000) / 10);
  assert.ok(left(lines.joins, -5000) > left(lines.joins, -1000) * 0.8);
});
