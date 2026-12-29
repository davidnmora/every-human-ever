import { ADAM_BORN } from '../../model/adam.ts';
import type { Box } from '../../model/steps.ts';
import { people as words, yearLabel } from '../../model/format.ts';
import type { Id } from '../../model/people.ts';
import { MAP_YEAR } from '../../model/places.ts';

/**
 * The guided story: from one woman today to Eve. Each step is a shot (where the camera is and what is shown) and a few
 * sentences. The page draws any mix of two shots, so one picture turns into the next.
 */

/** A real (simulated) person: the first of the lines in lines.json that starts in India with a family of this kind. */
export const PRIYANKA: Id = { c: 1, k: 158, i: 359_348_312 };
/** His mother line meets hers within the time that a first look at the threads can show. */
export const REZA: Id = { c: 1, k: 160, i: 417_013_129 };

export type Shot = {
  /** The year at the bottom of the picture, and the years in view. */
  bottom: number;
  span: number;
  /** The place on the map in the middle, and scene units per unit of the map. */
  x: number;
  y: number;
  map: number;
  turn: number;
  tilt: number;
  /** How strongly each part is shown, 0 to 1. */
  family: number;
  counts: number;
  fold: number;
  thread: number;
  pair: number;
  face: number;
  /** Where the hexagons are: on their own map (0) or inside the countries’ real outlines (1), and how far the land covers them there. */
  earth: number;
  land: number;
  /** How much the countries that the step is not about fade. */
  focus: number;
  ring: number;
  world: number;
  /** How much the threads fade that never were in the Americas. */
  single: number;
  eve: number;
  /** The made-up village: how far it is shown, how many generations have passed, how far the descendants of the neighbour
   * are followed (0 to 1), and whether everyone's are. */
  village: number;
  rows: number;
  sons: number;
  tally: number;
  /** How far the fathers' thread has come, from today (0) to Adam (1). */
  adam: number;
  /** Adam's own family, from close by. */
  couple: number;
  /** The oldest year shown of the family tree, of Priyanka's thread and of everyone's. */
  reach: number;
  tip: number;
  cursor: number;
};
export type Step = { shot: Shot; seconds: number; text: string; note?: string; /** The countries that keep their colour. */ about?: 'India' | 'both' | 'Americas' };

/** What the words and shots depend on. Some of it is only known when the relatives have been found. */
export type Facts = {
  aspect: number;
  world: Box;
  india: Box;
  /** India and Iran together. */
  both: Box;
  home: [number, number];
  /** The land, India and her home on the map with real outlines. */
  real: { world: Box; india: Box; home: [number, number] };
  /** India’s share of the land and of all people, and hexagons of India and Canada. */
  shares: { land: number; people: number };
  hexagons: { india: number; canada: number };
  evePlace: [number, number];
  adamPlace: [number, number];
  born: number;
  eveBorn: number;
  /** The oldest person in a generation, and the average year of birth. */
  oldest: (row: number) => number;
  middle: (row: number) => number;
  rows: number;
  family: { brothers: number; sisters: number; children: number; all: number };
  indians: number;
  humans: number;
  mothers: number;
  /** When and how many mothers back the second thread meets the first. */
  meet: { year: number; back: number };
  /** When Reza was born. */
  strangerBorn: number;
  folded: { places: number; female: boolean } | null;
  crossing: { back: number; needed: number; alive: number };
  threads: number;
  /** Threads left, going back to a year. */
  left: (year: number) => number;
  /** Billions that descend from each of Eve's two daughters; the second is Priyanka's. */
  daughters: [number, number];
  /** Women in the village, those who are ancestors of everyone in its last row, and its generations. */
  village: { women: number; ofAll: number; generations: number };
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Zooms keep one point of the picture in place, so years and places follow the scale and not the time. */
export function blend(a: Shot, b: Shot, t: number): Shot {
  if (t >= 1) return b;
  const mix = {} as Shot;
  for (const key of Object.keys(a) as (keyof Shot)[]) mix[key] = lerp(a[key], b[key], t);
  // The land gives way to hexagons before they set off, and comes back once they have arrived.
  if (a.earth !== b.earth && a.land !== b.land) {
    const part = (from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
    const [land, earth] = a.earth > b.earth ? [part(0, 0.4), part(0.2, 1)] : [part(0.6, 1), part(0, 0.8)];
    mix.land = lerp(a.land, b.land, land);
    mix.earth = lerp(a.earth, b.earth, earth);
  }
  mix.span = a.span * (b.span / a.span) ** t;
  mix.map = a.map * (b.map / a.map) ** t;
  const along = (from: number, to: number, at: number) => (Math.abs(to / from - 1) < 1e-3 ? t : (at - from) / (to - from));
  const inTime = along(a.span, b.span, mix.span);
  for (const key of ['bottom', 'reach', 'tip', 'cursor'] as const) mix[key] = lerp(a[key], b[key], inTime);
  const inSpace = along(1 / a.map, 1 / b.map, 1 / mix.map);
  for (const key of ['x', 'y'] as const) mix[key] = lerp(a[key], b[key], inSpace);
  return mix;
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const inWords = (n: number) => NUMBERS[n] ?? n.toLocaleString('en-US');
const several = (n: number, one: string, many = `${one}s`) => `${inWords(n)} ${n === 1 ? one : many}`;
const count = (n: number) => Math.round(n).toLocaleString('en-US');
const near = (year: number, grain: number) => yearLabel(Math.round(year / grain) * grain);
const percent = (share: number) => `${Math.round(share * 100)}%`;
const billions = (n: number) => `${n.toFixed(1)} billion`;

const ORDER = [
  'priyanka', 'india', 'land', 'sized', 'hexagon', 'grandmother', 'parents', 'doubling', 'folding', 'thread', 'stranger', 'meeting',
  'everyone', 'crossings', 'apart', 'bridge', 'africa', 'climb', 'eve', 'beside', 'mothers', 'sons', 'tally', 'adam', 'couple',
] as const;
const at = (name: (typeof ORDER)[number]) => ORDER.indexOf(name);
export const [LAND, SIZED, HEXAGON, GRANDMOTHER] = [at('land'), at('sized'), at('hexagon'), at('grandmother')];
export const [PARENTS, DOUBLING, STRANGER, CROSSINGS, BRIDGE] = [at('parents'), at('doubling'), at('stranger'), at('crossings'), at('bridge')];
export const [CLIMB, EVE, BESIDE, MOTHERS, SONS, TALLY] = [at('climb'), at('eve'), at('beside'), at('mothers'), at('sons'), at('tally')];
export const [ADAM, COUPLE, LAST] = [at('adam'), at('couple'), ORDER.length - 1];
export { ADAM_BORN };

export function script(f: Facts): Step[] {
  const [homeX, homeY] = f.home;
  /** Today is a little above the bottom, because the map needs room there. */
  const upTo = (top: number, foot = 0.17) => {
    const span = (MAP_YEAR - top) / (1 - foot);
    return { bottom: MAP_YEAR + span * foot, span };
  };
  const oblique = Math.min(f.aspect * 0.94, 1.6) / f.world.w;
  const fit = (box: Box, share: number) => share * Math.min(f.aspect / box.w, 1 / box.h);
  const top = f.eveBorn - 9000;
  const nothing = { family: 0, counts: 0, fold: 0, thread: 0, pair: 0, face: 0, earth: 0, land: 0, focus: 0, ring: 0, world: 0, single: 0, eve: 0, village: 0, rows: 0, sons: 0, tally: 0, adam: 0, couple: 0 };
  const early = { reach: MAP_YEAR - 100, tip: MAP_YEAR, cursor: MAP_YEAR };
  const close = { ...nothing, ...early, x: homeX, y: homeY, map: oblique, turn: 0, tilt: 0, family: 1 };
  const above = { ...nothing, ...early, bottom: MAP_YEAR + 3000, span: 6000, turn: 0, tilt: 1.35, face: 1, ring: 1 };
  const aside = { ...nothing, ...early, x: f.world.x, y: f.world.y, map: oblique, turn: 0.12, tilt: 0.4, face: 1, ring: 1 };
  /** From just below her children to a generation. */
  const tree = (row: number, space: number) => {
    const bottom = MAP_YEAR + 6 + space * 0.4;
    return { bottom, span: bottom - f.oldest(row) + space, reach: f.oldest(row) - 0.5 };
  };
  const real = { ...above, ring: 0, earth: 1, land: 1 };
  /** Everyone's threads back to a year, which is where the picture ends. */
  const threads = (top: number) => ({ ...aside, ...upTo(top), ring: 0, world: 1, cursor: top });
  const americas = { single: 1, focus: 1 };
  const last = f.rows - 1;
  const ten = Math.min(10, last);
  const meeting = upTo(f.meet.year * 1.22);
  const meetingTop = meeting.bottom - meeting.span * 1.2;
  const siblings = [f.family.brothers && several(f.family.brothers, 'brother'), f.family.sisters && several(f.family.sisters, 'sister')].filter(Boolean).join(' and ');
  const who = f.folded?.female ? 'woman' : 'man';

  const besideEve = {
    ...close, family: 0, eve: 1, x: f.evePlace[0], y: f.evePlace[1],
    bottom: f.eveBorn + 92, span: 160, tip: f.eveBorn, cursor: f.eveBorn, reach: f.eveBorn,
  };
  const village = { ...besideEve, eve: 0, village: 1 };
  const { women, ofAll, generations } = f.village;

  const steps: Record<(typeof ORDER)[number], Step> = {
    priyanka: {
      shot: { ...close, ...tree(1, 9), earth: 1, land: 1, x: f.real.home[0], y: f.real.home[1], map: fit(f.real.india, 9) }, seconds: 2,
      text: `This is <b>Priyanka</b>, a woman in India. She was born in ${Math.round(f.born)}. She has two living parents, ${siblings}, and <b>${several(f.family.children, 'child', 'children')}</b>.`,
      note: 'She is simulated, like everyone on this page.',
    },
    india: {
      shot: { ...real, x: f.real.india.x, y: f.real.india.y, map: fit(f.real.india, 0.7), focus: 1 }, seconds: 3.2, about: 'India',
      text: `Her family of ${inWords(f.family.all)} is part of the <b>${words(f.indians)} people in India</b>.`,
    },
    land: {
      shot: { ...real, x: f.real.world.x, y: f.real.world.y, map: fit(f.real.world, 0.92), focus: 0.75 }, seconds: 3, about: 'India',
      text: `On a regular map, it’s hard to see how much of the world that is. India has only <b>${percent(f.shares.land)} of the land</b>, but <b>${percent(f.shares.people)} of all people</b>. What if we sized countries by <b>population</b> instead?`,
    },
    sized: {
      shot: { ...above, ring: 0, x: f.world.x, y: f.world.y, map: fit(f.world, 0.95) }, seconds: 5,
      text: `To keep it simple, here is <b>one hexagon for every million people</b>. Crowded countries swell, and empty ones shrink. India gets ${count(f.hexagons.india)} hexagons, and Canada only ${count(f.hexagons.canada)}. The whole map is everyone alive today: <b>${billions(f.humans / 1e9)} people</b>.`,
    },
    hexagon: {
      shot: { ...above, x: f.india.x, y: f.india.y, map: fit(f.india, 0.6) }, seconds: 3,
      text: 'Here is <b>Priyanka’s hexagon</b>. What’s wild is that she and every person in <b>all of these hexagons</b> share one <b>great-great-…-grandmother</b>.',
    },
    grandmother: {
      shot: { ...aside, ...upTo(top) }, seconds: 3.6,
      text: `Geneticists call her <b>Mitochondrial Eve</b>. She lived roughly <b>150,000 years ago</b>. Today is at the bottom; <b>up is the past</b>.`,
      note: 'How do we know? Mothers pass a small piece of DNA, in the cell’s mitochondria, to their children almost unchanged. Comparing it between people today shows whose mothers’ lines are closely related.',
    },
    parents: {
      shot: { ...close, ...tree(3, 14) }, seconds: 3.6,
      text: `How did Priyanka become one of Eve’s ${billions(f.humans / 1e9)} descendants? Let’s go <b>back in time</b>, starting with her parents, grandparents and great-grandparents.`,
    },
    doubling: {
      shot: { ...close, ...tree(ten, 22), counts: 1 }, seconds: 4.5,
      text: `Each generation back, <b>the tree doubles</b>. ${inWords(ten)[0].toUpperCase()}${inWords(ten).slice(1)} generations ago, around ${near(f.middle(ten), 10)}, it has <b>${count(2 ** ten)} branches</b>.`,
    },
    folding: {
      shot: { ...close, ...tree(last, 30), fold: 1 }, seconds: 3,
      text: `It can’t double forever: ${count(f.crossing.back)} generations back it would need <b>more people than were alive</b>. So branches <b>share ancestors</b>.${f.folded ? ` This one ${who} fills <b>${inWords(f.folded.places)} places</b> in Priyanka’s tree.` : ''}`,
    },
    thread: {
      shot: { ...close, ...tree(last, 30), family: 0.2, thread: 1, tip: f.oldest(last) - 200 }, seconds: 2,
      text: 'Trees like this are too big to draw for everyone. So let’s keep <b>one thread per person</b>: their mother, her mother, her mother, and so on.',
    },
    stranger: {
      shot: { ...above, x: f.both.x, y: f.both.y, map: fit(f.both, 0.84), focus: 1, thread: 1, pair: 1 }, seconds: 3.2, about: 'both',
      text: `Do two strangers really share a grandmother? Let’s test it. This is <b>Reza</b>, a man <b>alive today in Iran</b>, born in ${Math.round(f.strangerBorn)}. As far as he and Priyanka know, they are <b>not related</b>.`,
    },
    meeting: {
      shot: { ...aside, ...meeting, thread: 1, pair: 1, tip: meetingTop }, seconds: 4,
      text: `Follow both threads back, mother by mother. After about ${count(Math.round(f.meet.back / 10) * 10)} mothers, around ${near(f.meet.year, 1000)}, they reach <b>the same woman</b>. The two strangers are <b>distant cousins</b>, and from here up they share one thread.`,
      note: 'With real people, DNA gives the date: small copying errors build up at a fairly steady rate, so more differences mean an older shared mother.',
    },
    everyone: {
      shot: { ...threads(1480), ring: 1, thread: 1, pair: 1, tip: 1480 }, seconds: 5,
      text: `It works for any two people. So here is <b>everyone</b>: ${count(f.threads)} threads, <b>one per hexagon</b>. The colour is the continent where each mother lived. Let’s start with just the <b>last 500 years</b>.`,
    },
    crossings: {
      shot: { ...threads(1480), ...americas }, seconds: 2, about: 'Americas',
      text: 'Look at <b>the Americas</b>. In the last few centuries, many of their threads <b>cross an ocean</b>, to mothers in Europe, Africa and Asia. These are families who <b>migrated</b>, or were <b>enslaved and taken</b> there.',
      note: 'Our simulation has too few of these crossings. In reality, most threads from the United States, Canada and Brazil leave the continent.',
    },
    apart: {
      shot: { ...threads(-11_500), ...americas }, seconds: 7, about: 'Americas',
      text: 'Before that, the crossings <b>stop</b>. For more than <b>10,000 years</b>, the threads of the Americas join only <b>each other</b>. They are a world of their own.',
      note: 'There were a few contacts, such as the Vikings in Newfoundland, but they hardly show in anyone’s ancestry.',
    },
    bridge: {
      shot: { ...threads(-19_000), ...americas }, seconds: 6, about: 'Americas',
      text: 'Then, roughly <b>15,000 years ago</b>, all of them lead to <b>Asia</b>. The first Americans came from <b>Siberia</b>, over land that is now under the sea.',
      note: 'The two continents almost touch at the Bering Strait. On this map it is at the left and right edges, so the threads have to cross the whole picture.',
    },
    africa: {
      shot: threads(-66_000), seconds: 8,
      text: `Now everyone again. The threads of Europe, Asia and Australia merge, too, and by about <b>60,000 years ago</b> all of them <b>lead back to Africa</b>. Only <b>${count(f.left(-60_000))} threads</b> are left.`,
      note: 'Most people outside Africa descend from a small group that left it around then.',
    },
    climb: {
      shot: { ...aside, ...upTo(top), thread: 1, tip: f.eveBorn, world: 1, cursor: f.eveBorn }, seconds: 12,
      text: '<b>One thread is left</b>, and it ends in a single dot: <b>one woman</b>.',
    },
    eve: {
      shot: besideEve,
      seconds: 5,
      text: `This is <b>Eve</b>. Everyone alive descends from two of her daughters: ${billions(f.daughters[0])} people from one, ${billions(f.daughters[1])} from the other, <b>including Priyanka</b>.`,
      note: 'Why Africa? The oldest branches of the mothers’ tree are found among people there. She was not the first woman, nor the only one alive.',
    },
    beside: {
      shot: village, seconds: 3,
      text: `Other women lived <b>at the same time as Eve</b>, and they had children, too. What became of <b>their descendants</b>?`,
      note: `To find out, here is a small made-up village: Eve and ${inWords(women - 1)} other women.`,
    },
    mothers: {
      shot: { ...village, rows: generations }, seconds: 14,
      text: `After ${inWords(generations)} generations, <b>only Eve’s thread is left</b>. She was not special. It was <b>chance</b>, and in the end it always comes down to one.`,
    },
    sons: {
      shot: { ...village, rows: generations, sons: 1 }, seconds: 9,
      text: `But a thread shows only mothers and daughters. This <b>neighbour had only sons</b>, so her thread ended at once. Follow <b>her sons, and all their children</b>: in the end, <b>everyone</b> in the village descends from her, too.`,
    },
    tally: {
      shot: { ...village, rows: generations, sons: 1, tally: 1 }, seconds: 3,
      text: `So the others did not die out. <b>${inWords(ofAll)[0].toUpperCase()}${inWords(ofAll).slice(1)} of the ${inWords(women)} women</b> are ancestors of <b>everyone</b> in the last row. The other ${inWords(women - ofAll)} are ancestors of <b>no one</b>. Eve is just the one we reach through <b>mothers alone</b>.`,
      note: 'Real populations are thought to work the same way, over a much longer time.',
    },
    adam: {
      shot: { ...aside, ...upTo(ADAM_BORN.from - 22_000), world: 0.4, cursor: f.eveBorn, tip: f.eveBorn, rows: generations, sons: 1, tally: 1, adam: 1 }, seconds: 8,
      text: `And through <b>fathers alone</b>? That thread leads to one man, <b>Y‑chromosomal Adam</b>. He probably lived <b>200,000 to 300,000 years ago</b>, long before Eve. It was in Africa, but <b>nobody knows where</b>.`,
      note: 'Fathers pass their Y chromosome only to sons, and it is compared and dated in the same way. Estimates vary widely. The dashed line is a sketch.',
    },
    couple: {
      shot: {
        ...close, family: 0, adam: 1, couple: 1, x: f.adamPlace[0], y: f.adamPlace[1],
        bottom: ADAM_BORN.dot + 92, span: 160, tip: f.eveBorn, cursor: f.eveBorn, reach: f.eveBorn,
      },
      seconds: 5,
      text: 'Adam had children with <b>at least one woman</b>. Why isn’t <b>she</b> Eve? His thread runs through <b>sons</b>, hers through <b>daughters</b>. His never ended. Hers <b>most likely did</b>, and Eve is a different woman, from <b>much later</b>.',
      note: 'Like the neighbour in the village, she may still be an ancestor of everyone, just not through mothers alone. We know nothing about her: this family is a sketch.',
    },
  };
  return ORDER.map((name) => steps[name]);
}

/** What to say while the village's threads end. */
export const ENDING = 'Let’s follow <b>only mothers and daughters</b> again, this time <b>forward</b>. A woman’s thread ends when she has <b>no daughters</b>, even if she has sons.';

/** What to say on the way up. */
export function onTheWay(year: number): string {
  if (year > -100_000) return 'Now we are in Africa, and we keep climbing. Every time two threads merge, there are <b>fewer left</b>.';
  return 'Only a few women’s threads still lead to <b>everyone alive today</b>.';
}
