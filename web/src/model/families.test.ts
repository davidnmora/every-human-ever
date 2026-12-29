import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OLDEST, YOUNGEST } from './families.ts';
import { descent, families, lines, people, population, region, some } from './fixtures.ts';
import { alongCurve, curveAt } from './hilbert.ts';
import { same, type Id } from './people.ts';

const YEARS = [1995, 1940, 1870, 1720, 1300, 500, -3000, -9500, -14_000, -40_000, -54_000, -80_000, -130_000];

test('a point on the curve can be looked up', () => {
  const spot = new Float64Array(3);
  for (let i = 0; i < 4096; i++) {
    const size = alongCurve((i + 0.5) / 4096, 4, spot);
    assert.equal(Math.floor(curveAt(spot[0] + size / 2, spot[1] + size / 2, spot[2] + size / 2, 4) * 4096), i);
  }
});

test('everyone has a mother and a father who could have been that', () => {
  for (const year of YEARS) {
    for (const id of some(year, 12)) {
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

test('the maternal line of everyone alive today reaches Eve', () => {
  for (const id of some(1990, 8)) {
    if (descent.regions[id.c].name === 'Beringia') continue;
    const line = families.motherLine(id);
    assert.ok(line.some((p) => same(p, lines.eve)), descent.regions[id.c].name);
    assert.ok(line.every((p) => families.isKin(p)));
  }
});

test('Eve is the most recent one: two people today have no later mother in common', () => {
  // The two lines that go back furthest join in her.
  const [first, second] = [0, 1].map((l) => families.motherLine({ c: lines.c[l], k: lines.k[l], i: lines.i[l] }));
  const mothers = new Set(first.map((id) => families.key(id)));
  assert.ok(same(second.find((id) => mothers.has(families.key(id)))!, lines.eve));
  assert.ok(second.some((id) => same(id, lines.eve)));
});

const all = Array.from({ length: lines.count }, (_, l) => l);
/** The line that this one has become by a year, and the region it was in. */
const follow = (l: number, year: number) => {
  while (lines.joins[l] >= year && l) l = lines.into[l];
  return l;
};
const where = (l: number, year: number) => {
  const on = follow(l, year);
  return lines.region[lines.first[on] + Math.min(lines.years.indexOf(year), lines.first[on + 1] - lines.first[on] - 1)];
};
const names = population.continents;
const continent = (c: number) => names[descent.continentOf(c)];

// The whole comparison is in data/LINEAGE-TARGETS.md. These are the main ones.
test('two or three lines left Africa', () => {
  const outside = all.filter((l) => continent(lines.c[l]) !== 'Africa' && continent(where(l, -30_000)) !== 'Africa');
  assert.ok(outside.length > 6000);
  assert.ok([1, 2, 3, 4].includes(new Set(outside.map((l) => follow(l, -53_000))).size));
  const eve = 2025 - people.person(lines.eve).born;
  assert.ok(eve > 140_000 && eve < 160_000);
});

test('the lines of the Americas came from Asia once, and since 1500 from everywhere', () => {
  const american = all.filter((l) => continent(lines.c[l]).endsWith('America'));
  const share = (list: number[], year: number, from: (c: number) => boolean) => list.filter((l) => from(where(l, year))).length / list.length;
  const of = (name: string) => american.filter((l) => lines.c[l] === region(name));
  const here = (c: number) => continent(c).endsWith('America');
  assert.ok(share(of('Mexico'), 1500, here) > 0.83 && share(of('the Andes'), 1500, here) > 0.83);
  const us = share(of('the United States'), 1500, here);
  assert.ok(us > 0.1 && us < 0.21);
  const african = share(of('Brazil'), 1500, (c) => continent(c) === 'Africa');
  assert.ok(african > 0.33 && african < 0.5);
  const first = american.filter((l) => here(where(l, 1500)));
  assert.ok(share(first, -11_000, here) === 1);
  assert.ok(share(first, -20_000, (c) => continent(c) === 'Asia') === 1);
});

test('strangers share a foremother long ago, but long after Eve', () => {
  const [india, china] = [region('India'), region('southern China')].map((c) => all.filter((l) => lines.c[l] === c));
  const met = (a: number, b: number, year: number) => follow(a, year) === follow(b, year);
  let [early, late] = [0, 0];
  for (let i = 0; i < 700; i++) {
    const [a, b] = [india[i], china[(i * 7) % china.length]];
    if (met(a, b, -20_000)) late++;
    if (met(a, b, -70_000)) early++;
  }
  assert.ok(late < 60 && early > 640, `${late} by 20,000 BC, ${early} by 70,000 BC`);
});

test('nobody has too many children', () => {
  for (const year of [1200, -4000, -60_000]) {
    for (const id of some(year, 1)) assert.ok(families.children(families.mother(id)!).length < 40);
  }
  assert.ok(families.children(lines.eve).length < 40);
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
  assert.ok(sizes[13] < 0.985 * 2 ** 14, `${sizes[13]} different people in ${2 ** 14} places`);
});
