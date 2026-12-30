import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RINGS, stands } from './crowd.ts';

test('a full hexagon is exactly a million people, one of them in the middle', () => {
  let count = 0;
  for (let a = -RINGS - 1; a <= RINGS + 1; a++) for (let b = -RINGS - 1; b <= RINGS + 1; b++) count += Number(stands(a, b));
  assert.equal(count, 1_000_000);
  assert.ok(stands(0, 0));
});
