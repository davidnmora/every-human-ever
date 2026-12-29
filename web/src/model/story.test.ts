import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { PRIYANKA, REZA } from '../pages/family/story.ts';
import { parseLayout, type Population } from './data.ts';
import { Families } from './families.ts';
import { parseLines } from './lines.ts';
import { People, same, type Id, type PeopleFile } from './people.ts';
import { MAP_YEAR } from './places.ts';

const DATA = new URL('../../public/data/', import.meta.url);
const read = (name: string) => JSON.parse(readFileSync(new URL(name, DATA), 'utf8'));
const unzip = (name: string) => new Uint8Array(gunzipSync(readFileSync(new URL(name, DATA)))).buffer;
const file: PeopleFile = read('people.json');
const population: Population = read('population.json');
const layout = parseLayout(read('layout.json'), unzip('layout.bin'));
const lines = parseLines(read('lines.json'), unzip('lines.bin'));
const people = new People(file);
const families = new Families(people, file.moved);

const alive = (id: Id) => people.person(id).born + people.person(id).age > MAP_YEAR;
const countryOf = (id: Id) => {
  const l = lines.i.findIndex((i, n) => i === id.i && lines.k[n] === id.k && lines.c[n] === id.c);
  return l < 0 ? null : population.countries[layout.slotCountry[layout.at[layout.steps.indexOf(MAP_YEAR)].slot[lines.hexagon[l]]]].name;
};

test('Priyanka and Reza are who the story says they are', () => {
  assert.equal(countryOf(PRIYANKA), 'India');
  assert.equal(countryOf(REZA), 'Iran');
  assert.ok(families.isFemale(PRIYANKA) && !families.isFemale(REZA));
  const [mother, father] = [families.mother(PRIYANKA)!, families.father(PRIYANKA)!];
  const family = [PRIYANKA, REZA, mother, father, ...families.children(mother), ...families.children(PRIYANKA)];
  assert.ok(family.every(alive));
  assert.ok(families.children(PRIYANKA).length > 1 && families.children(mother).length > 1);
});

test('their threads meet, and lead to Eve through the second of her two daughters', () => {
  const line = families.motherLine(PRIYANKA);
  const eve = line.findIndex((p) => same(p, lines.eve));
  assert.ok(eve > 0);
  const meeting = families.motherLine(REZA).find((p) => line.some((q) => same(p, q)))!;
  assert.ok(people.person(meeting).born > -20_000);
  const second = families.motherLine({ c: lines.c[1], k: lines.k[1], i: lines.i[1] });
  assert.ok(same(second[second.findIndex((p) => same(p, lines.eve)) - 1], line[eve - 1]));
});
