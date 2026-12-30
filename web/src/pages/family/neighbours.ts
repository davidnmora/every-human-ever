import { heightAt, share } from '../../model/axis.ts';
import type { Lines } from '../../model/lines.ts';
import { GROUND, INK } from '../../render/palette.ts';
import type { Stroke } from '../../render/strokes.ts';

/** What merging and thickness mean, on the real lines of the three people and of a few who live near them. */

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The line that one has become by a year. */
export function follow(lines: Lines, l: number, year: number): number {
  while (l && lines.joins[l] >= year) l = lines.into[l];
  return l;
}
/** When two lines become one. */
export function meeting(lines: Lines, a: number, b: number): number {
  let year = Infinity;
  while (a !== b) {
    if (a && (!b || lines.joins[a] > lines.joins[b])) [year, a] = [lines.joins[a], lines.into[a]];
    else [year, b] = [lines.joins[b], lines.into[b]];
  }
  return year;
}

/** How near they must live, in hexagons, and before when their lines must not have met. */
const [NEAR, LATEST] = [26, 1000];
/** For each person, some from hexagons near theirs, picked so that the places where lines merge are far from each other. */
export function neighbours(lines: Lines, people: number[], each: number, spot: (l: number) => [number, number]): number[] {
  const chosen = people.slice();
  const taken = people.slice(1).map((l, i) => heightAt(Math.max(...people.slice(0, i + 1).map((p) => meeting(lines, l, p)))));
  for (let n = 0; n < each; n++) {
    for (const person of people) {
      const [x, y] = spot(person);
      let [best, room] = [-1, -1];
      for (let l = 0; l < lines.count; l++) {
        const [px, py] = spot(l);
        const away = Math.hypot(px - x, py - y);
        // Not so close to anyone chosen that their figures would overlap.
        if (away > NEAR || chosen.some((c) => Math.hypot(px - spot(c)[0], py - spot(c)[1]) < 9)) continue;
        const year = Math.max(...chosen.map((c) => meeting(lines, l, c)));
        if (year > LATEST) continue;
        const free = Math.min(...taken.map((height) => Math.abs(height - heightAt(year))));
        if (free > room) [best, room] = [l, free];
      }
      if (best < 0) continue;
      taken.push(heightAt(Math.max(...chosen.map((c) => meeting(lines, best, c)))));
      chosen.push(best);
    }
  }
  return chosen.slice(people.length);
}

/** Only the lines of some people, as wide as the number of them that have merged. The first few are the darkest. */
export function strokesOf(lines: Lines, members: number[], dark: number, spot: (l: number) => [number, number], detour: (l: number, year: number) => [number, number] | null): Stroke[] {
  const placeAt = (l: number, year: number): [number, number] => {
    const [from, n] = [lines.first[l], lines.first[l + 1] - lines.first[l]];
    let s = 0;
    while (s < n - 1 && lines.years[s + 1] >= year) s++;
    const next = Math.min(s + 1, n - 1);
    const t = next > s ? Math.min(1, share(lines.years[s], lines.years[next], year)) : 0;
    // The first place is the hexagon itself, as in the picture of everyone's lines.
    const at = (i: number): [number, number] => (i ? [lines.x[from + i], lines.y[from + i]] : spot(l));
    return [lerp(at(s)[0], at(next)[0], t), lerp(at(s)[1], at(next)[1], t)];
  };
  // When each of them comes to each line that they run through.
  const comers = new Map<number, { year: number; dark: boolean }[]>();
  members.forEach((member, i) => {
    for (let l = member, year = lines.years[0]; ; year = lines.joins[l], l = lines.into[l]) {
      comers.set(l, [...(comers.get(l) ?? []), { year, dark: i < dark }]);
      if (!l) break;
    }
  });
  const strokes: Stroke[] = [];
  const pale = INK.clone().lerp(GROUND, 0.42);
  for (const [l, all] of comers) {
    all.sort((a, b) => b.year - a.year);
    const end = lines.joins[l];
    const stops = [...new Set([...all.map((c) => c.year), ...lines.years.filter((year) => year < all[0].year && year > end), end])].sort((a, b) => b - a);
    for (let s = 0; s + 1 < stops.length; s++) {
      const on = all.filter((c) => c.year >= stops[s]);
      const width = Math.sqrt(on.length);
      const [a, b] = [placeAt(l, stops[s]), l && stops[s + 1] === end ? placeAt(lines.into[l], end) : placeAt(l, stops[s + 1])];
      const over: Stroke['over'] = [detour(l, stops[s]), l && stops[s + 1] === end ? detour(lines.into[l], end) : detour(l, stops[s + 1])];
      strokes.push({ over, a: [a[0], stops[s], -a[1], width], b: [b[0], stops[s + 1], -b[1], width], colour: on.some((c) => c.dark) ? INK : pale });
    }
  }
  return strokes;
}
