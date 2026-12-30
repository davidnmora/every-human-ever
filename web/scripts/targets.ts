/**
 * Compares the simulated lines with what is known (data/descent/targets.csv). Prints every target beside the
 * result; `!` marks a miss. `node web/scripts/targets.ts [history] [--save]`; saving writes the table in data/LINEAGE-TARGETS.md. Fails if more than three are missed (five of the fathers).
 * With `--fathers` it is the paternal lines and targets-fathers.csv, and `history` is that of the fathers. Targets that
 * were kept out of the fitting are marked and counted apart.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Families, FATHERS, HISTORY } from '../src/model/families.ts';
import type { Id } from '../src/model/people.ts';
import { MAP_YEAR } from '../src/model/places.ts';
import { countries, descent, layout, people, population, trace, years } from './trace.ts';

const ROOT = new URL('../../data/descent/', import.meta.url);
const paternal = process.argv.includes('--fathers');
const history = Number(process.argv[2]) || (paternal ? FATHERS : HISTORY);
/** Fathers depend on who the mothers are: `--mothers=N` takes those of another history. */
const mothers = Number(process.argv.find((a) => a.startsWith('--mothers='))?.slice(10)) || HISTORY;
const families = paternal ? new Families(people, descent, mothers, history) : new Families(people, descent, history);
const parentOf = (id: Id) => (paternal ? families.father(id) : families.mother(id));
const TARGETS = paternal ? 'targets-fathers.csv' : 'targets.csv';

/** A CSV file with quotes, as a list of records. */
function table(name: string): Record<string, string>[] {
  const [head, ...rows] = readFileSync(new URL(name, ROOT), 'utf8').trim().split('\n').map((line) =>
    [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] ?? m[2]).replaceAll('""', '"')));
  return rows.map((row) => Object.fromEntries(head.map((key, i) => [key, row[i] ?? ''])));
}
const keys = table('regions.csv').map((r) => r.region);
const ids = (names: string) => names.split(' ').map((n) => { const i = keys.indexOf(n); if (i < 0) throw new Error(`no region ${n}`); return i; });
const on = (...continents: number[]) => keys.map((_, i) => i).filter((i) => continents.includes(descent.continentOf(i)));
const west = [...on(2), ...ids('near-east arabia iran north-africa central-asia')];
const groups: Record<string, number[]> = {
  america: on(3, 4), africa: on(0).filter((i) => keys[i] !== 'north-africa'), 'west-eurasia': west, oceania: on(5), asia: on(1),
  eurasia: [...on(1, 2), ...ids('north-africa')], 'east-south-asia': on(1).filter((i) => !west.includes(i)),
};
const groupOf = (name: string) => new Set(name.startsWith('region:') ? ids(name.slice(7)) : groups[name]);

const { lines, eve } = trace(families, [], paternal ? 'fathers' : 'mothers');
const slots = layout.at[layout.steps.indexOf(MAP_YEAR)].slot;
const codes = population.countries.map((c) => (c as unknown as { code: string }).code);
const code = lines.map((l) => codes[layout.slotCountry[slots[l.hexagon]]]);
/** The line that this one has become by a year. */
function follow(l: number, year: number): number {
  while (lines[l].joins >= year && lines[l].into >= 0) l = lines[l].into;
  return l;
}
function regionAt(l: number, year: number): number {
  const y = years.reduce((best, v, i) => (Math.abs(v - year) < Math.abs(years[best] - year) ? i : best), 0);
  const { spots } = lines[follow(l, years[y])];
  return spots[Math.min(y, spots.length - 1)][2];
}
function meeting(a: number, b: number): number {
  for (;;) {
    // The one that ends first goes on as the one it joined.
    if (lines[a].into < 0 || (lines[b].into >= 0 && lines[a].joins < lines[b].joins)) [a, b] = [b, a];
    const { joins } = lines[a];
    a = lines[a].into;
    if (a === b) return joins;
  }
}

let seed = 7;
const random = () => ((seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647);
/** Lines of a place: a region, countries or a group of people. */
const all = lines.map((_, l) => l);
function linesOf(where: string): number[] {
  if (where === 'all') return all;
  if (where === 'native-america') return all.filter((l) => on(3, 4).includes(lines[l].id.c) && on(3, 4).includes(regionAt(l, 1500)));
  if (where === 'outside-africa') return all.filter((l) => !on(0).includes(lines[l].id.c) && !on(0).includes(regionAt(l, -30_000)));
  if (where.includes(':')) return all.filter((l) => ids(where.split(':')[1]).includes(lines[l].id.c));
  return all.filter((l) => where.split(' ').includes(code[l]));
}

const SAMPLE = 400;
/** People per recent mix: their lines are short to follow, and a larger sample is less noisy. The maternal table was made with fewer. */
const RECENT = 1500;
const living = people.periods.map((_, k) => k).filter((k) => people.periods[k] >= 1935 && people.periods[k] < MAP_YEAR);
/** Living people of a place, by lot: more than there are lines in a small country. */
function sample(where: string, size: number): Id[] {
  const [kind, names] = where.includes(':') ? where.split(':') : ['', where];
  const list = kind ? ids(names) : names.split(' ').flatMap((n) => countries.regionsOf(codes.indexOf(n)).map((r) => r.region));
  const born = [...new Set(list)].flatMap((c) => living.map((k) => ({ c, k, n: people.births[c][k] })));
  const total = born.reduce((sum, b) => sum + b.n, 0);
  const found: Id[] = [];
  while (found.length < size) {
    let n = random() * total;
    const at = born.find((b) => (n -= b.n) < 0) ?? born[0];
    const id = { c: at.c, k: at.k, i: Math.floor(random() * at.n) };
    const p = people.person(id);
    if (p.born + p.age < MAP_YEAR) continue;
    if (!kind && !names.split(' ').includes(codes[countries.of(id.c, p.across, MAP_YEAR)])) continue;
    if (kind === 'citizens') {
      // Recent foreign workers are not in the genetic samples.
      const mother = families.mother(id);
      if (mother && mother.c !== id.c) continue;
    }
    found.push(id);
  }
  return found;
}
function among(own: number[], year: number, group: Set<number>): number {
  return (100 * own.filter((l) => group.has(regionAt(l, year))).length) / own.length;
}
function mix(where: string, year: number, group: Set<number>): number {
  const own = where.startsWith('citizens:') ? [] : linesOf(where);
  const size = paternal && year >= 1000 ? RECENT : SAMPLE;
  if (own.length >= size) return among(own, year, group);
  let hits = 0;
  for (let id of sample(where, size)) {
    while (people.person(id).born > year) id = parentOf(id)!;
    if (group.has(id.c)) hits++;
  }
  return (100 * hits) / size;
}
/** Percent of the most common of some values. */
function largest(values: number[]): number {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return (100 * Math.max(...counts.values())) / values.length;
}
function pairs(where: string): number[] {
  const [a, b] = where.split('/').map(linesOf);
  const other = b ?? a;
  const found: number[] = [];
  while (found.length < 6000) {
    const [p, q] = [a[Math.floor(random() * a.length)], other[Math.floor(random() * other.length)]];
    if (p !== q) found.push(MAP_YEAR - meeting(p, q));
  }
  return found;
}

/**
 * The men of the 1000 Genomes project, as in Poznik 2016: how many from where. Countries with too few hexagons are
 * represented by their neighbours, and the two African American groups by Americans whose line was in Africa in 1500.
 */
const GENOMES: [string, number][] = [
  ['NGA', 105], ['region:west-africa', 97], ['KEN TZA', 44], ['african-america', 73], ['MEX', 32], ['PER', 41], ['COL', 43], ['region:antilles-spanish', 54],
  ['CHN', 98], ['region:china-south', 44], ['JPN', 56], ['VNM', 46], ['DEU FRA NLD GBR', 49], ['GBR', 46], ['region:europe-north', 38], ['ESP PRT', 54], ['ITA', 53],
  ['BGD', 42], ['IND', 170], ['PAK', 48],
];
let genomes: number[] | null = null;
function sampled(year: number): number {
  if (!genomes) {
    const taken = new Set<number>();
    for (const [where, n] of GENOMES) {
      const own = (where === 'african-america' ? all.filter((l) => on(3, 4).includes(lines[l].id.c) && on(0).includes(regionAt(l, 1500))) : linesOf(where)).filter((l) => !taken.has(l));
      for (let left = Math.min(n, own.length); left; left--) taken.add(own.splice(Math.floor(random() * own.length), 1)[0]);
    }
    genomes = [...taken];
  }
  return new Set(genomes.map((l) => follow(l, year))).size;
}

const result: string[] = ['id,wanted,low,high,result,fits,sure,use'];
let misses = 0;
let [asides, missedAsides] = [0, 0];
let score = 0;
for (const t of table(TARGETS)) {
  const year = Number(t.year);
  const value =
    t.kind === 'mix' ? mix(t.where, year, groupOf(t.group))
    : t.kind === 'line-mix' ? among(linesOf(t.where), year, groupOf(t.group))
    : t.kind === 'date' ? (MAP_YEAR - eve.born) / 1000
    : t.kind === 'lines' ? new Set(linesOf(t.where).map((l) => follow(l, year))).size
    : t.kind === 'sampled-lines' ? sampled(year)
    : t.kind === 'largest' ? largest(linesOf(t.where).map((l) => follow(l, year)))
    : t.kind === 'meet' ? pairs(t.where).reduce((sum, v) => sum + v, 0) / 6000 / 1000
    : (100 * pairs(t.where).filter((v) => v < year).length) / 6000;
  const [low, high, wanted] = [Number(t.low), Number(t.high), Number(t.value)];
  const fits = value >= low && value <= high;
  const aside = t.use === 'check';
  if (!fits) misses++;
  if (aside) asides++;
  if (aside && !fits) missedAsides++;
  score += ((value - wanted) / ((high - low) / 2)) ** 2;
  result.push([t.id, wanted, low, high, value.toFixed(1), fits ? 'yes' : 'no', t.sure, t.use ?? ''].join(','));
  if (!process.argv.includes('--brief')) console.log(`${fits ? ' ' : '!'} ${t.id.padEnd(24)} ${value.toFixed(1).padStart(7)}   wanted ${wanted} (${low} to ${high}), ${t.sure}${aside ? ', not fitted' : ''}`);
}
console.log(`History ${history}: ${misses} of ${result.length - 1} targets missed, score ${score.toFixed(1)}${asides ? `. Of the ${asides} kept out of the fitting: ${missedAsides} missed` : ''}`);
if (process.argv.includes('--save')) {
  const rows = result.slice(1).map((line, i) => {
    const [id, wanted, low, high, value, fits, sure, use] = line.split(',');
    return `| ${id} | ${wanted} (${low} to ${high}) | ${value}${fits === 'yes' ? '' : ' **miss**'} |${use ? ` ${use} |` : ''} ${sure} | ${table(TARGETS)[i].source} |`;
  });
  const file = new URL('../LINEAGE-TARGETS.md', ROOT);
  const head = paternal ? '| Target | Wanted | Result | Use | Sure? | Source |\n|---|---|---|---|---|---|' : '| Target | Wanted | Result | Sure? | Source |\n|---|---|---|---|---|';
  const [open, close] = paternal ? ['<!-- fathers -->', '<!-- fathers end -->'] : ['<!-- table -->', '<!-- end -->'];
  writeFileSync(file, readFileSync(file, 'utf8').replace(new RegExp(`${open}[^]*${close}`), () => `${open}\n${head}\n${rows.join('\n')}\n${close}`));
}
if (misses > (paternal ? 5 : 3)) process.exitCode = 1;
