import assert from 'node:assert/strict';
import { test } from 'node:test';
import { follow, meeting as meetingOf, neighbours, strokesOf } from '../pages/family/neighbours.ts';
import { JOAO, PRIYANKA, ROSA } from '../pages/family/people.ts';
import { BEND, EVEN, heightAt, share, yearAt } from './axis.ts';
import { descent, families, layout, lines, people, population } from './fixtures.ts';
import { same, type Id } from './people.ts';
import { hexX, hexY } from './hexgrid.ts';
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

test('the way from the Americas back to Siberia is one curve along the northern edge of the map', () => {
  const placeAt = (l: number, year: number) => {
    while (l && lines.joins[l] >= year) l = lines.into[l];
    const at = lines.first[l] + lines.years.indexOf(year);
    return [lines.x[at], lines.y[at]];
  };
  const l = lineOf(ROSA);
  const way = lines.years.filter((year) => year <= -11_000 && year >= -23_000).map((year) => placeAt(l, year));
  assert.ok(way[0][0] < -90 && way.at(-1)![0] > 50);
  way.slice(1).forEach(([x], i) => assert.ok(Math.abs(x - way[i][0]) < 60, 'spread over many of the years'));
  // North of Europe and Africa all the way.
  for (const [x, y] of way) if (x > -80 && x < 60) assert.ok(y > 85, `${x}, ${y}`);
});

test('no line jumps from one side of the map to the other before people crossed oceans', () => {
  for (let l = 0; l < lines.count; l++) {
    for (let s = lines.first[l] + 1; s < lines.first[l + 1]; s++) {
      if (lines.years[s - lines.first[l]] < -5000) assert.ok(Math.abs(lines.x[s] - lines.x[s - 1]) < 90);
    }
  }
});

test('the axis can be read both ways, and its bend is without a corner', () => {
  for (const year of [2100, 2025, 1500, -12_000, -143_000]) for (const bend of [BEND, EVEN]) assert.ok(Math.abs(yearAt(heightAt(year, bend), bend) - year) < 0.01);
  assert.ok(Math.abs(heightAt(1000, EVEN) - 1025) < 0.1);
  assert.ok(Math.abs(share(1000, -1000, yearAt((heightAt(1000) + heightAt(-1000)) / 2)) - 0.5) < 1e-9);
});

test('the neighbours who show how lines merge are nine, live apart, and add up to one line of twelve', () => {
  const today = layout.at[layout.steps.indexOf(MAP_YEAR)];
  const spot = (l: number): [number, number] => [hexX(today.q[lines.hexagon[l]], today.r[lines.hexagon[l]]), hexY(today.r[lines.hexagon[l]])];
  const three = [PRIYANKA, ROSA, JOAO].map(lineOf);
  const near = neighbours(lines, three, 3, spot);
  assert.equal(new Set([...three, ...near]).size, 12);
  // The dates in the words come from the people themselves, those here from the lines.
  assert.ok(Math.abs(meetingOf(lines, three[0], three[1]) - born(meeting(hers, rosas))) < 100);
  const all = [...three, ...near];
  const strokes = strokesOf(lines, all, 3, spot, () => null);
  const top = strokes.reduce((a, b) => (b.b[1] < a.b[1] ? b : a));
  const oldest = Math.min(...all.slice(1).map((l) => meetingOf(lines, three[0], l)));
  assert.ok(all.every((l) => follow(lines, l, oldest) === follow(lines, three[0], oldest)));
  assert.ok(Math.abs(top.b[3] ** 2 - 12) < 1e-9);
  // Each piece goes on where another ended, or starts today.
  const ends = new Set(strokes.map(({ b }) => b.slice(0, 3).map((v) => v.toFixed(2)).join()));
  for (const { a } of strokes) assert.ok(a[1] === lines.years[0] || ends.has(a.slice(0, 3).map((v) => v.toFixed(2)).join()));
});
