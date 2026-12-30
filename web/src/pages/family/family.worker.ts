import { Countries, westToEast } from '../../model/countries.ts';
import type { Layout, Population } from '../../model/data.ts';
import { Descent, type DescentFile } from '../../model/descent.ts';
import { Families } from '../../model/families.ts';
import { lineYears, northward, ROUNDS, smoothed } from '../../model/lines.ts';
import { People, same, type Id, type PeopleFile, type Person } from '../../model/people.ts';
import { Places } from '../../model/places.ts';

export type Someone = Id & Person & { female: boolean };
/** One generation of ancestors: everyone once, and for each the places in the next generation of their parents, or -1. */
export type Row = { members: Someone[]; mothers: number[]; fathers: number[]; places: number[] };

export type Start = { file: PeopleFile; descent: DescentFile; population: Pick<Population, 'years' | 'countries'>; layout: Layout };
export type Question =
  /** Everything about the person in the middle. `most` limits the size of a generation. */
  | { ask: 'root'; id: Id; most: number }
  /** Where someone else's maternal line meets that of the person in the middle. */
  | { ask: 'meet'; id: Id; root: Id }
  /** Eve's own family: her mother, and her daughters on the maternal lines of some people. */
  | { ask: 'eve'; eve: Id; from: Id[] }
  /** The paternal lines of some people. */
  | { ask: 'fathers'; ids: Id[] }
  /** Which of some people are women. */
  | { ask: 'women'; ids: Id[] };
export type Answer =
  | { got: 'line'; root: Id; line: Someone[]; places: [number, number][] }
  | { got: 'row'; root: Id; row: number; data: Row; last: boolean }
  | { got: 'siblings'; root: Id; siblings: Someone[] }
  | { got: 'children'; root: Id; children: Someone[]; partner: Someone | null; shared: boolean[] }
  | { got: 'meet'; root: Id; id: Id; line: Someone[]; places: [number, number][]; at: number; ofRoot: number }
  | { got: 'eve'; root: Id; mother: Someone | null; daughters: Someone[] }
  | { got: 'fathers'; root: Id; lines: { line: Someone[]; places: [number, number][] }[] }
  | { got: 'women'; root: Id; women: boolean[] };

let families: Families;
let places: Places;
let current: Id | null = null;

const know = (id: Id): Someone => ({ ...id, ...families.people.person(id), female: families.isFemale(id) });
const say = (answer: Answer) => postMessage(answer);
/** Lets newer questions in. */
const pause = () => new Promise((done) => setTimeout(done));

/** The route of a maternal or paternal line on the map: where it was every 1,000 years, smoothed as in scripts/lines.ts. */
function route(line: Someone[]): [number, number][] {
  const spots: [number, number][] = [places.spot(line[0].c, line[0].across, line[0].below, line[0].born)];
  const years = [line[0].born];
  let at = 0;
  for (const year of lineYears(line.at(-1)!.born)) {
    if (year >= line[0].born || year <= line.at(-1)!.born) continue;
    while (at < line.length - 1 && line[at].born > year) at++;
    const { c, across, below } = line[at];
    spots.push(places.spot(c, across, below, year));
    years.push(year);
  }
  const raw = spots.slice();
  for (let i = 1; i < spots.length; i++) spots[i] = northward(years, i, (n) => raw[n]) ?? raw[i];
  for (let n = 0; n < ROUNDS; n++) {
    const old = spots.map((s) => [...s]);
    for (let i = 1; i < spots.length; i++) {
      const next = old[Math.min(i + 1, spots.length - 1)];
      spots[i] = [smoothed(old[i - 1][0], old[i][0], next[0]), smoothed(old[i - 1][1], old[i][1], next[1])];
    }
  }
  return spots;
}

function offspring(id: Id) {
  const female = families.isFemale(id);
  const children = families.children(id);
  const others = children.map((p) => (female ? families.father(p) : families.mother(p)));
  say({
    got: 'children', root: id, children: children.map(know),
    partner: others[0] ? know(others[0]) : null, shared: others.map((p) => same(p, others[0])),
  });
}

async function root(id: Id, most: number) {
  current = id;
  const line = families.motherLine(id).map(know);
  say({ got: 'line', root: id, line, places: route(line) });
  const mother = families.mother(id);

  let members = [know(id)];
  /** Where each stands, 0 to 1, if all ancestors were in a row; and how many places they fill. */
  let [stand, filled] = [[0.5], [1]];
  for (let row = 0; ; row++) {
    const next = new Map<number, { who: Id; sum: number; places: number }>();
    const parents = members.map((child, i) =>
      [families.mother(child), families.father(child)].map((parent, side) => {
        if (!parent) return null;
        const key = families.key(parent);
        const known = next.get(key) ?? { who: parent, sum: 0, places: 0 };
        // Mothers to the left, fathers to the right.
        known.sum += (stand[i] + (side - 0.5) * 2 ** -(row + 1)) * filled[i];
        known.places += filled[i];
        next.set(key, known);
        return key;
      }),
    );
    const order = [...next].sort(([, a], [, b]) => a.sum / a.places - b.sum / b.places);
    const rank = new Map(order.map(([key], i) => [key, i]));
    const last = order.length === 0 || order.length > most;
    const [mothers, fathers] = [0, 1].map((side) => parents.map((p) => (last || p[side] === null ? -1 : rank.get(p[side]!)!)));
    say({ got: 'row', root: id, row, data: { members, mothers, fathers, places: filled }, last });
    if (row === 3) {
      say({ got: 'siblings', root: id, siblings: mother ? families.children(mother).filter((p) => !same(p, id)).map(know) : [] });
      if (families.isFemale(id)) offspring(id);
    }
    if (last) break;
    members = order.map(([, { who }]) => know(who));
    stand = order.map(([, { sum, places }]) => sum / places);
    filled = order.map(([, { places }]) => places);
    await pause();
    if (!same(current, id)) return;
  }
  // Last, because finding the children of a man takes a second or two.
  if (!families.isFemale(id)) offspring(id);
}

addEventListener('message', ({ data }: MessageEvent<Start | Question>) => {
  if ('file' in data) {
    const people = new People(data.file);
    const descent = new Descent(data.descent, people.periods.length - 1);
    const { regions } = descent;
    families = new Families(people, descent);
    places = new Places(data.population, data.layout, new Countries(data.population, regions, westToEast(data.layout)), regions);
  } else if (data.ask === 'root') {
    void root(data.id, data.most);
  } else if (data.ask === 'eve') {
    const mother = families.mother(data.eve);
    const daughters = data.from.map((id) => {
      const line = families.motherLine(id);
      return know(line[line.findIndex((p) => same(p, data.eve)) - 1]);
    });
    say({ got: 'eve', root: data.eve, mother: mother && know(mother), daughters });
  } else if (data.ask === 'fathers') {
    const lines = data.ids.map((id) => families.fatherLine(id).map(know));
    say({ got: 'fathers', root: data.ids[0], lines: lines.map((line) => ({ line, places: route(line) })) });
  } else if (data.ask === 'women') {
    say({ got: 'women', root: data.ids[0], women: data.ids.map((id) => families.isFemale(id)) });
  } else {
    const mine = new Map(families.motherLine(data.root).map((id, i) => [families.key(id), i]));
    const line = families.motherLine(data.id).map(know);
    const at = line.findIndex((id) => mine.has(families.key(id)));
    say({ got: 'meet', root: data.root, id: data.id, line, places: route(line), at, ofRoot: at < 0 ? -1 : mine.get(families.key(line[at]))! });
  }
});
