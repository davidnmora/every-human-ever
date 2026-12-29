import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JOAO, PRIYANKA, ROSA } from '../pages/family/people.ts';
import { descent, families, layout, lines, people, population } from './fixtures.ts';
import { AROUND, between, cutAt, roundOf, smoothed } from './lines.ts';
import { same, type Id } from './people.ts';
import { MAP_YEAR } from './places.ts';

const alive = (id: Id) => people.person(id).born + people.person(id).age > MAP_YEAR;
const lineOf = (id: Id) => lines.i.findIndex((i, n) => i === id.i && lines.k[n] === id.k && lines.c[n] === id.c);
const countryOf = (id: Id) => {
  const l = lineOf(id);
  return l < 0 ? null : population.countries[layout.slotCountry[layout.at[layout.steps.indexOf(MAP_YEAR)].slot[lines.hexagon[l]]]].name;
};
const continent = (id: Id) => population.continents[descent.continentOf(id.c)];
const born = (id: Id) => people.person(id).born;
const [hers, rosas, joaos] = [PRIYANKA, ROSA, JOAO].map((id) => families.motherLine(id));
const meeting = (a: Id[], b: Id[]) => b.find((p) => a.some((q) => same(p, q)))!;

test('Priyanka, Rosa and João are who the story says they are', () => {
  assert.deepEqual([PRIYANKA, ROSA, JOAO].map(countryOf), ['India', 'Peru', 'Brazil']);
  assert.ok(families.isFemale(PRIYANKA) && families.isFemale(ROSA) && !families.isFemale(JOAO));
  const [mother, father] = [families.mother(PRIYANKA)!, families.father(PRIYANKA)!];
  const family = [PRIYANKA, ROSA, JOAO, mother, father, ...families.children(mother), ...families.children(PRIYANKA)];
  assert.ok(family.every(alive));
  assert.ok(families.children(PRIYANKA).length > 1 && families.children(mother).length > 1);
});

test('Rosa’s line stays in the Americas for over 10,000 years and comes from Siberia', () => {
  const first = rosas.findIndex((id) => !continent(id).endsWith('America'));
  assert.ok(born(rosas[first]) < -12_500 && born(rosas[first]) > -20_000);
  const names = [...new Set(rosas.map((id) => descent.regions[id.c].name))];
  assert.ok(names.includes('Siberia and Mongolia'));
  // Priyanka's mothers of that time are in South Asia.
  assert.ok(hers.filter((id) => born(id) > -45_000).every((id) => id.c === PRIYANKA.c));
});

test('Rosa’s line meets Priyanka’s outside Africa, soon after people left it', () => {
  const met = meeting(hers, rosas);
  assert.ok(born(met) < -45_000 && born(met) > -62_000);
  assert.equal(continent(met), 'Asia');
});

test('João’s line crosses to Africa in the time of the slave trade, stays there, and is further from both', () => {
  const first = joaos.findIndex((id) => !continent(id).endsWith('America'));
  assert.ok(born(joaos[first]) > 1550 && born(joaos[first]) < 1860);
  assert.ok(joaos.slice(first).every((id) => continent(id) === 'Africa'));
  assert.ok(born(meeting(hers, joaos)) < -70_000);
  assert.ok(same(meeting(rosas, joaos), meeting(hers, joaos)));
});

test('all three lines lead to Eve through the same one of her two daughters', () => {
  const daughters = [hers, rosas, joaos].map((line) => line[line.findIndex((p) => same(p, lines.eve)) - 1]);
  assert.ok(daughters.every((p) => p && same(p, daughters[0])));
});

test('in the Americas, about half of the lines cross an ocean and the rest stay', () => {
  const isAmerican = (c: number) => population.continents[descent.continentOf(c)].endsWith('America');
  const slots = layout.at[layout.steps.indexOf(MAP_YEAR)].slot;
  const at = (l: number, year: number) => {
    while (l && lines.joins[l] >= year) l = lines.into[l];
    let s = lines.first[l];
    while (s + 1 < lines.first[l + 1] && lines.years[s + 1 - lines.first[l]] >= year) s++;
    return lines.region[s];
  };
  const own = Array.from(lines.hexagon, (_, l) => l).filter((l) =>
    population.continents[population.countries[layout.slotCountry[slots[lines.hexagon[l]]]].continent].endsWith('America'));
  const left = own.filter((l) => !isAmerican(at(l, 1500)));
  assert.ok(left.length / own.length > 0.4 && left.length / own.length < 0.65);
  // Those that stay really do: none is anywhere else until the first people came.
  const stayed = own.filter((l) => isAmerican(at(l, 1500)));
  assert.ok(stayed.every((l) => [1000, 0, -5000, -10_000].every((year) => isAmerican(at(l, year)))));
});

test('lines join others that go back further, so that no weight is lost', () => {
  for (let l = 1; l < lines.count; l++) assert.ok(lines.into[l] < l);
});

test('the way between Asia and the Americas goes around the edge of the map', () => {
  const round = roundOf([0, 90]);
  assert.deepEqual(round, { edge: -5, width: 100 });
  assert.equal(cutAt(10, 80, 1000, round), null);
  assert.equal(cutAt(10, 40, AROUND - 1, round), null);
  assert.deepEqual(cutAt(10, 80, AROUND - 1, round), { t: 0.5, out: -5, back: 95 });
  assert.equal(between(10, 80, 2 / 3, AROUND - 1, round), 90);
  assert.equal(smoothed(5, 0, 85, AROUND - 1, round), -2.5);
});
