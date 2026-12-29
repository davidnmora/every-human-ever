import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ancestors, build, cast, COUPLES, descendants, GENERATIONS, lastRows } from './village.ts';

const village = build();
const roles = cast(village)!;

test('the village can tell its story', () => {
  assert.ok(roles, 'one mother line is left, and every woman of the first row is an ancestor of all or of nobody');
  assert.equal(village.length, GENERATIONS + 1);
  const none = roles.ofAll.filter((all) => !all).length;
  assert.ok(none > 0 && none < COUPLES / 2);
  assert.ok(roles.ofAll[roles.eve] && roles.ofAll[roles.neighbour]);
});

test('the neighbour had sons but no daughters, and everyone in the last row descends from her', () => {
  assert.ok(!village[1].women.some((w) => w.parents === roles.neighbour));
  assert.ok(village[1].men.some((m) => m.parents === roles.neighbour));
  const { women, men } = descendants(village, roles.neighbour)[GENERATIONS];
  assert.ok([...women, ...men].every(Boolean));
});

test('threads end one after another, the last but one just before the end', () => {
  const left = village.map((_, r) => lastRows(village)[0].filter((row) => row >= r).length);
  assert.equal(left[GENERATIONS], 1);
  assert.ok(left[GENERATIONS - 1] > 1);
});

test('nobody marries a brother or sister, and both ways of counting ancestors agree', () => {
  for (const { women, men } of village.slice(1)) assert.ok(women.every((w, i) => w.parents !== men[i].parents));
  assert.deepEqual(ancestors(village)[0].women, roles.ofAll);
});
