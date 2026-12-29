/** Prints what the saved maternal lines say, to set beside data/LINEAGE-TARGETS.md. Run: node web/scripts/measure.ts */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseLayout, type Population } from '../src/model/data.ts';
import { parseLines } from '../src/model/lines.ts';

const DATA = new URL('../public/data/', import.meta.url);
const read = (name: string) => JSON.parse(readFileSync(new URL(name, DATA), 'utf8'));
const unzip = (name: string) => new Uint8Array(gunzipSync(readFileSync(new URL(name, DATA)))).buffer;
const population: Population = read('population.json');
const layout = parseLayout(read('layout.json'), unzip('layout.bin'));
const lines = parseLines(read('lines.json'), unzip('lines.bin'));
const { count, years, into, joins } = lines;
const names = population.continents;
const today = layout.at[layout.steps.indexOf(2025)].slot;
const country = Array.from(lines.hexagon, (h) => layout.slotCountry[today[h]]);
const code = (l: number) => (population.countries[country[l]] as unknown as { code: string }).code;

/** The line that this one has become by a year, and the year in which two lines meet. */
function follow(l: number, year: number): number {
  while (joins[l] >= year && l !== 0) l = into[l];
  return l;
}
function meet(a: number, b: number): number {
  let year = Infinity;
  while (a !== b) {
    // The first line joins none; another may meet it in Eve herself, at the same date.
    if (a === 0 || (b !== 0 && joins[a] < joins[b])) [a, b] = [b, a];
    year = joins[a];
    a = into[a];
  }
  return year;
}
function continentAt(l: number, y: number): number {
  const on = follow(l, years[y]);
  return lines.continent[lines.first[on] + Math.min(y, lines.first[on + 1] - lines.first[on] - 1)];
}

const all = Array.from({ length: count }, (_, l) => l);
console.log(`${count} lines, Eve ${Math.round(joins[0])}`);
console.log('\nWhere the lines of each continent were (percent)');
for (const year of [1900, 1800, 1500, 1000, -3000, -10000, -20000, -40000, -60000]) {
  const y = years.indexOf(year);
  if (y < 0) continue;
  console.log(year);
  names.forEach((name, c) => {
    const own = all.filter((l) => lines.c[l] === c);
    const shares = names.map((_, d) => (100 * own.filter((l) => continentAt(l, y) === d).length) / own.length);
    console.log(`  ${name.padEnd(14)} ${shares.map((s, d) => (s >= 0.05 ? `${names[d]} ${s.toFixed(1)}` : '')).filter(Boolean).join(', ')}`);
  });
}

console.log('\nDistinct lines left (all, and those of people outside Africa today)');
for (const year of [1500, 0, -3000, -8000, -10000, -20000, -30000, -40000, -50000, -60000, -70000, -100000, -140000]) {
  const outside = new Set(all.filter((l) => lines.c[l] !== 0).map((l) => follow(l, year)));
  console.log(`  ${year}: ${new Set(all.map((l) => follow(l, year))).size}, ${outside.size}`);
}

let seed = 1;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
function pairs(a: number[], b: number[]): string {
  const found: number[] = [];
  while (found.length < 4000) {
    const [p, q] = [a[Math.floor(random() * a.length)], b[Math.floor(random() * b.length)]];
    if (p !== q) found.push(2025 - meet(p, q));
  }
  found.sort((p, q) => p - q);
  const at = (s: number) => `${Math.round(found[Math.floor(s * found.length)] / 100) / 10}k`;
  const within = (n: number) => `${((100 * found.filter((v) => v < n).length) / found.length).toFixed(1)}%`;
  return `median ${at(0.5)}, middle half ${at(0.25)} to ${at(0.75)}; within 1,000 years ${within(1000)}, 5,000 ${within(5000)}`;
}
console.log('\nYears ago when two lines meet');
const of = names.map((_, c) => all.filter((l) => lines.c[l] === c));
names.forEach((n, c) => names.forEach((m, d) => {
  if (d < c) return;
  console.log(`  ${n} and ${m}: ${pairs(of[c], of[d])}`);
}));
for (const k of ['IND', 'CHN', 'JPN', 'GBR', 'NGA', 'PER', 'MEX', 'BRA', 'USA']) {
  const own = all.filter((l) => code(l) === k);
  if (own.length > 5) console.log(`  ${k} (${own.length} lines): ${pairs(own, own)}`);
}
