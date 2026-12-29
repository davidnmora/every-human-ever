import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { Families, OLDEST, YOUNGEST } from './families.ts';
import { alongCurve, curveAt } from './hilbert.ts';
import { parseLines } from './lines.ts';
import { marksIn } from './marks.ts';
import { People, same, type Id, type PeopleFile } from './people.ts';

const url = (name: string) => new URL(`../../public/data/${name}`, import.meta.url);
const file: PeopleFile = JSON.parse(readFileSync(url('people.json'), 'utf8'));
const people = new People(file);
const families = new Families(people, file.moved);
const lines = parseLines(JSON.parse(readFileSync(url('lines.json'), 'utf8')), new Uint8Array(gunzipSync(readFileSync(url('lines.bin')))).buffer);
const YEARS = [1995, 1940, 1870, 1720, 1300, 500, -3000, -9500, -14_000, -40_000, -54_000, -80_000, -130_000];

/** Some people born in the period of a year, spread over all continents. */
function some(year: number, count: number): Id[] {
  const k = people.periodOf(year);
  return people.births.flatMap((births, c) =>
    births[k] ? Array.from({ length: count }, (_, j) => ({ c, k, i: Math.floor((births[k] * (j + 0.37)) / count) })) : [],
  );
}

test('a point on the curve can be looked up', () => {
  const spot = new Float64Array(3);
  for (let i = 0; i < 4096; i++) {
    const size = alongCurve((i + 0.5) / 4096, 4, spot);
    assert.equal(Math.floor(curveAt(spot[0] + size / 2, spot[1] + size / 2, spot[2] + size / 2, 4) * 4096), i);
  }
});

test('everyone has a mother and a father who could have been that', () => {
  for (const year of YEARS) {
    for (const id of some(year, 60)) {
      const { born } = people.person(id);
      const [mother, father] = [families.mother(id), families.father(id)];
      assert.ok(mother && father, `${year}: no parents`);
      const [her, his] = [people.person(mother), people.person(father)];
      assert.ok(families.isFemale(mother) && !families.isFemale(father));
      assert.ok(born - her.born >= YOUNGEST && born - her.born <= OLDEST && born <= her.born + her.age);
      assert.ok(born - 0.75 - his.born >= YOUNGEST && born - 0.75 <= his.born + his.age);
      assert.ok(!same(families.mother(mother), families.mother(father)), 'brother and sister');
    }
  }
});

test('the mother line of everyone alive today reaches Eve', () => {
  // A line takes steps of at most OLDEST years, and stays among the kin once it is there. So each line has someone among
  // the kin born in any window of that length. All of those are tried.
  const [to, k] = [-137_000, 2];
  const from = to - OLDEST;
  const [a, b] = [people.periods[k], people.periods[k + 1]];
  assert.ok(from > a && to < b && people.person(lines.eve).born < from);
  const window: Id[] = [];
  marksIn(people.births[0][k], 0, [(from - a) / (b - a), (to - a) / (b - a), 0.55, 0.7, 0.35, 0.47], (i) => {
    const id = { c: 0, k, i };
    const { born, across, below } = people.person(id);
    if (born < from || born > to || !families.isKin(id)) return;
    assert.ok(across > 0.56 && across < 0.69 && below > 0.36 && below < 0.46, 'the box holds all the kin');
    window.push(id);
  });
  assert.ok(window.length > 500);
  for (const id of window) assert.ok(families.motherLine(id).some((p) => same(p, lines.eve)));
  // And the lines of people today do pass through the kin.
  for (const id of some(1990, 12)) {
    const line = families.motherLine(id);
    const passes = line.filter((p) => people.person(p).born < -56_000 && people.person(p).born > people.person(lines.eve).born);
    assert.ok(passes.length > 2500 && passes.every((p) => families.isKin(p)));
    assert.ok(line.some((p) => same(p, lines.eve)));
  }
});

test('Eve is the most recent one: two people today have no later mother in common', () => {
  // The two lines that go back furthest join in her.
  const [first, second] = [0, 1].map((l) => families.motherLine({ c: lines.c[l], k: lines.k[l], i: lines.i[l] }));
  const mothers = new Set(first.map((id) => families.key(id)));
  assert.ok(same(second.find((id) => mothers.has(families.key(id)))!, lines.eve));
  assert.ok(second.some((id) => same(id, lines.eve)));
});

test('lines leave each continent the way people came', () => {
  // Continents in the order in which people reached them, and where from.
  const names = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];
  const { continents } = JSON.parse(readFileSync(url('population.json'), 'utf8'));
  assert.deepEqual(continents, names);
  const ways: Record<string, string[]> = {
    Africa: ['Africa'], Asia: ['Asia', 'Africa'], Europe: ['Europe', 'Asia', 'Africa'], Oceania: ['Oceania', 'Asia', 'Africa'],
    'North America': ['North America', 'Asia', 'Africa'], 'South America': ['South America', 'North America', 'Asia', 'Africa'],
  };
  const tally = new Map<string, number>();
  for (const id of some(1300, 60)) {
    const path = families.motherLine(id).map((p) => names[p.c]).filter((c, i, all) => c !== all[i - 1]);
    if (path.join() === ways[names[id.c]].join()) tally.set(names[id.c], (tally.get(names[id.c]) ?? 0) + 1);
  }
  // Some moved back and forth in between, but not many.
  for (const name of names) assert.ok(tally.get(name)! >= 40, `${name}: ${tally.get(name)} of 60 came the usual way`);
});

test('nobody has too many children', () => {
  for (const year of [1200, -4000, -60_000]) {
    for (const id of some(year, 5)) assert.ok(families.children(families.mother(id)!).length < 32);
  }
  assert.ok(families.children(lines.eve).length < 32);
});

test('saved lines are the computed ones', () => {
  for (const l of [40, 700, 3000, lines.count - 1]) {
    const [own, other] = [l, lines.into[l]].map((m) => families.motherLine({ c: lines.c[m], k: lines.k[m], i: lines.i[m] }));
    const mothers = new Set(other.map((id) => families.key(id)));
    // The line it joined may have joined another by then, but never one that ends sooner.
    const meet = own.find((id) => mothers.has(families.key(id)))!;
    assert.ok(Math.abs(people.person(meet).born - lines.joins[l]) < 0.01);
    assert.ok(lines.into[l] < l);
  }
});

test('ancestors overlap: the same people fill many places', () => {
  let row = [{ c: lines.c[5], k: lines.k[5], i: lines.i[5] }];
  const sizes = Array.from({ length: 14 }, () => {
    const next = new Map<number, Id>();
    for (const id of row) for (const p of [families.mother(id)!, families.father(id)!]) next.set(families.key(p), p);
    return (row = [...next.values()]).length;
  });
  assert.deepEqual(sizes.slice(0, 3), [2, 4, 8]);
  assert.ok(sizes[13] < 0.98 * 2 ** 14, `${sizes[13]} different people in ${2 ** 14} places`);
});
