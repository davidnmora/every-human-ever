/**
 * Saves the lines of one person per hexagon (see data/FORMAT.md). Run by `make data`.
 * `node web/scripts/lines.ts mothers` writes lines.json and lines.bin, `fathers` writes fathers.json and fathers.bin.
 * `mothers 4` writes the lines of history 4 as lines-4.json and lines-4.bin.
 */
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Families, HISTORY } from '../src/model/families.ts';
import { northward, PER_UNIT, ROUNDS, smoothed } from '../src/model/lines.ts';
import { STORY_PEOPLE } from '../src/pages/family/people.ts';
import { DATA, DEEP_YEARS, descent, people, trace, years as known } from './trace.ts';

const side = process.argv[2];
if (side !== 'mothers' && side !== 'fathers') throw new Error('which lines: mothers or fathers?');
const other = Number(process.argv[3]) || 0;
if (other && side === 'fathers') throw new Error('other histories have maternal lines only');
const { lines, eve, steps, beyond } = trace(new Families(people, descent, other || HISTORY), STORY_PEOPLE, side);
const years = side === 'fathers' ? [...known, ...DEEP_YEARS] : known;
const name = side === 'fathers' ? 'fathers' : other ? `lines-${other}` : 'lines';

// ---- Smooth, sort and write ----

/** Past its end a line goes on as the one it joined. */
function spotOf(line: number, y: number): number[] {
  while (y >= lines[line].spots.length && lines[line].into >= 0) line = lines[line].into;
  return lines[line].spots[Math.min(y, lines[line].spots.length - 1)];
}
{
  const moved = lines.map(({ spots }, line) => spots.map((spot, y) => [...(northward(years, y, (n) => spotOf(line, n)) ?? spot.slice(0, 2)), spot[2]]));
  moved.forEach((spots, line) => (lines[line].spots = spots));
}
for (let n = 0; n < ROUNDS; n++) {
  const next = lines.map(({ spots }, line) =>
    spots.map((spot, y) => {
      if (!y) return spot; // Lines start on their hexagon.
      const [a, b] = [spotOf(line, y - 1), spotOf(line, y + 1)];
      return [smoothed(a[0], spot[0], b[0]), smoothed(a[1], spot[1], b[1]), spot[2]];
    }),
  );
  next.forEach((spots, line) => (lines[line].spots = spots));
}

// Those that go back furthest first, so that the first few hundred are a tree of their own. Several can end in one woman.
const order = lines.map((_, l) => l).sort((a, b) => lines[b].end - lines[a].end);
const rank = new Map(order.map((line, r) => [line, r]));
const sorted = order.map((line) => lines[line]);
const spots = sorted.flatMap((line) => line.spots);
const columns = [
  Float32Array.from(sorted, (l) => l.joins),
  Uint32Array.from(sorted, (l) => l.id.i),
  Uint16Array.from(sorted, (l) => (l.into < 0 ? 0 : rank.get(l.into)!)),
  Uint16Array.from(sorted, (l) => l.hexagon),
  Int16Array.from(spots, (s) => Math.round(s[0] * PER_UNIT)),
  Int16Array.from(spots, (s) => Math.round(s[1] * PER_UNIT)),
  Uint8Array.from(sorted, (l) => l.id.c),
  Uint8Array.from(sorted, (l) => l.id.k),
  Uint8Array.from(spots, (s) => s[2]),
];
const out = gzipSync(Buffer.concat(columns.map((a) => Buffer.from(a.buffer))), { level: 9 });
writeFileSync(new URL(`${name}.bin`, DATA), out);
writeFileSync(
  new URL(`${name}.json`, DATA),
  JSON.stringify({ version: 2, ...(eve.id ? { eve: eve.id } : { sketch: people.start }), years, count: lines.length, samples: spots.length }),
);
const left = (year: number) => lines.filter((l) => l.joins < year).length;
console.log(
  `${name}.bin: ${lines.length} lines, ${steps.toLocaleString('en-US')} ${side}, ${spots.length.toLocaleString('en-US')} places, ` +
    `${out.length.toLocaleString('en-US')} bytes. ${side === 'mothers' ? 'Eve' : 'Adam'} was born about ${Math.round(-eve.born)} BC` +
    `${eve.id ? '' : ` (a sketch: ${beyond} lines are left where our people begin)`}. ` +
    `Lines left: ${[0, -10_000, -30_000, -50_000, -100_000, -140_000].map((y) => `${left(y)} in ${y}`).join(', ')}.`,
);
