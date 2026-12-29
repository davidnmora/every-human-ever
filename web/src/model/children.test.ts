import assert from 'node:assert/strict';
import { test } from 'node:test';
import { families, some } from './fixtures.ts';
import { same } from './people.ts';

// Apart from families.test.ts because finding children takes seconds; test files run side by side.
const YEARS = [1995, 1940, 1870, 1720, 1300, 500, -3000, -9500, -14_000, -40_000, -54_000, -80_000, -130_000];

test('parents know their children, and brothers and sisters share parents', () => {
  let [asked, missed, whole] = [0, 0, 0];
  for (const [n, year] of YEARS.entries()) {
    // A third of the regions each time.
    for (const id of some(year, 1).filter((_, c) => c % 3 === n % 3)) {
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
    const id = some(year, 1)[3];
    const father = families.father(id)!;
    const children = families.children(father);
    assert.ok(children.some((p) => same(p, id)));
    for (const child of children) assert.ok(same(families.father(child), father));
  }
});
