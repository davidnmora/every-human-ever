/** Saves the maternal lines of one person per hexagon as public/data/lines.json and lines.bin (see data/FORMAT.md). Run by `make data`. */
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Families } from '../src/model/families.ts';
import { PER_UNIT, smoothed } from '../src/model/lines.ts';
import { STORY_PEOPLE } from '../src/pages/family/people.ts';
import { DATA, descent, people, round, trace, years } from './trace.ts';

/** Places are smoothed over a few of the years: this is a picture of moves, not a record. */
const ROUNDS = 6;
const { lines, eve, steps } = trace(new Families(people, descent), STORY_PEOPLE);

// ---- Smooth, sort and write ----

/** Past its end a line goes on as the one it joined. */
function spotOf(line: number, y: number): number[] {
  while (y >= lines[line].spots.length && lines[line].into >= 0) line = lines[line].into;
  return lines[line].spots[Math.min(y, lines[line].spots.length - 1)];
}
for (let n = 0; n < ROUNDS; n++) {
  const next = lines.map(({ spots }, line) =>
    spots.map((spot, y) => {
      if (!y) return spot; // Lines start on their hexagon.
      const [a, b] = [spotOf(line, y - 1), spotOf(line, y + 1)];
      return [smoothed(a[0], spot[0], b[0], years[y], round), (a[1] + 2 * spot[1] + b[1]) / 4, spot[2]];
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
writeFileSync(new URL('lines.bin', DATA), out);
writeFileSync(
  new URL('lines.json', DATA),
  JSON.stringify({ version: 2, eve: eve.id, years, count: lines.length, samples: spots.length }),
);
const left = (year: number) => lines.filter((l) => l.joins < year).length;
console.log(
  `lines.bin: ${lines.length} maternal lines, ${steps.toLocaleString('en-US')} mothers, ${spots.length.toLocaleString('en-US')} places, ` +
    `${out.length.toLocaleString('en-US')} bytes. Eve was born about ${Math.round(-eve.born)} BC. ` +
    `Lines left: ${[0, -10_000, -30_000, -50_000, -100_000, -140_000].map((y) => `${left(y)} in ${y}`).join(', ')}.`,
);
