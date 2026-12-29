/** The data as the tests need them. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Countries, westToEast } from './countries.ts';
import { parseLayout, type Population } from './data.ts';
import { Descent, type DescentFile } from './descent.ts';
import { Families } from './families.ts';
import { parseLines } from './lines.ts';
import { People, type Id, type PeopleFile } from './people.ts';

const url = (name: string) => new URL(`../../public/data/${name}`, import.meta.url);
export const read = (name: string) => JSON.parse(readFileSync(url(name), 'utf8'));
const unzip = (name: string) => new Uint8Array(gunzipSync(readFileSync(url(name)))).buffer;
export const population: Population = read('population.json');
export const layout = parseLayout(read('layout.json'), unzip('layout.bin'));
export const people = new People(read('people.json') as PeopleFile);
export const descent = new Descent(read('descent.json') as DescentFile, people.periods.length - 1);
export const countries = new Countries(population, descent.regions, westToEast(layout));
export const families = new Families(people, descent);
export const lines = parseLines(read('lines.json'), unzip('lines.bin'));
export const region = (name: string) => {
  const c = descent.regions.findIndex((r) => r.name === name);
  if (c < 0) throw new Error(`no region ${name}`);
  return c;
};
/** Some people born in the period of a year, spread over all regions. */
export function some(year: number, count: number): Id[] {
  const k = people.periodOf(year);
  return people.births.flatMap((births, c) =>
    births[k] ? Array.from({ length: count }, (_, j) => ({ c, k, i: Math.floor((births[k] * (j + 0.37)) / count) })) : [],
  );
}
