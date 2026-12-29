import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Families } from './families.ts';
import { People, same, type Id, type PeopleFile } from './people.ts';

// Apart from families.test.ts because finding children takes seconds; test files run side by side.
const file: PeopleFile = JSON.parse(readFileSync(new URL('../../public/data/people.json', import.meta.url), 'utf8'));
const people = new People(file);
const families = new Families(people, file.moved);
const YEARS = [1995, 1940, 1870, 1720, 1300, 500, -3000, -9500, -14_000, -40_000, -54_000, -80_000, -130_000];

/** Some people born in the period of a year, spread over all continents. */
function some(year: number, count: number): Id[] {
  const k = people.periodOf(year);
  return people.births.flatMap((births, c) =>
    births[k] ? Array.from({ length: count }, (_, j) => ({ c, k, i: Math.floor((births[k] * (j + 0.37)) / count) })) : [],
  );
}

test('parents know their children, and brothers and sisters share parents', () => {
  let [asked, missed, whole] = [0, 0, 0];
  for (const year of YEARS) {
    for (const id of some(year, 2)) {
      const mother = families.mother(id)!;
      const children = families.children(mother);
      asked++;
      if (!children.some((p) => same(p, id))) missed++;
      for (const child of children) {
        assert.ok(same(families.mother(child), mother));
        if (same(families.father(child), families.father(id))) whole++;
      }
    }
  }
  assert.ok(missed <= asked * 0.02, `${missed} of ${asked} children not found`);
  assert.ok(whole > asked * 2, 'most families have more than one child of the same father');
});

test('a father knows his children', () => {
  for (const year of [1300, -9500, -40_000]) {
    const [id] = some(year, 1);
    const father = families.father(id)!;
    const children = families.children(father);
    assert.ok(children.some((p) => same(p, id)));
    for (const child of children) assert.ok(same(families.father(child), father));
  }
});
