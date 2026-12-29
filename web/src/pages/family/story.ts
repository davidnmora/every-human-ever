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
  /** How much the countries other than India fade. */
  focus: number;
  ring: number;
  world: number;
  eve: number;
  /** The oldest year shown of the family tree, of Priyanka's thread and of everyone's. */
  reach: number;
  tip: number;
  cursor: number;
};
export type Step = { shot: Shot; seconds: number; title: string; text: string; note?: string };

/** What the words and shots depend on. Some of it is only known when the relatives have been found. */
export type Facts = {
  aspect: number;
  world: Box;
  india: Box;
  home: [number, number];
  evePlace: [number, number];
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
  folded: { places: number; female: boolean } | null;
  crossing: { back: number; needed: number; alive: number };
  threads: number;
  /** Billions that descend from each of Eve's two daughters; the second is Priyanka's. */
  daughters: [number, number];
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Zooms keep one point of the picture in place, so years and places follow the scale and not the time. */
export function blend(a: Shot, b: Shot, t: number): Shot {
  if (t >= 1) return b;
  const mix = {} as Shot;
  for (const key of Object.keys(a) as (keyof Shot)[]) mix[key] = lerp(a[key], b[key], t);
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
const billions = (n: number) => `${n.toFixed(1)} billion`;

export const CLIMB = 10;
export const LAST = 11;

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
  const nothing = { family: 0, counts: 0, fold: 0, thread: 0, pair: 0, face: 0, focus: 0, ring: 0, world: 0, eve: 0 };
  const early = { reach: MAP_YEAR - 100, tip: MAP_YEAR, cursor: MAP_YEAR };
  const close = { ...nothing, ...early, x: homeX, y: homeY, map: oblique, turn: 0, tilt: 0, family: 1 };
  const above = { ...nothing, ...early, bottom: MAP_YEAR + 3000, span: 6000, turn: 0, tilt: 1.35, face: 1, ring: 1 };
  const aside = { ...nothing, ...early, x: f.world.x, y: f.world.y, map: oblique, turn: 0.12, tilt: 0.4, face: 1, ring: 1 };
  /** From just below her children to a generation. */
  const tree = (row: number, space: number) => {
    const bottom = MAP_YEAR + 6 + space * 0.4;
    return { bottom, span: bottom - f.oldest(row) + space, reach: f.oldest(row) - 0.5 };
  };
  const last = f.rows - 1;
  const ten = Math.min(10, last);
  const meeting = upTo(f.meet.year * 1.22);
  const meetingTop = meeting.bottom - meeting.span * 1.2;
  const siblings = [f.family.brothers && several(f.family.brothers, 'brother'), f.family.sisters && several(f.family.sisters, 'sister')].filter(Boolean).join(' and ');
  const who = f.folded?.female ? 'woman' : 'man';

  return [
    {
      shot: { ...close, ...tree(1, 9), map: fit(f.india, 9) }, seconds: 2,
      title: 'Priyanka',
      text: `This is a woman in India. Let’s call her Priyanka. She was born in ${Math.round(f.born)}. Both her parents are alive, she has ${siblings}, and she has ${several(f.family.children, 'child', 'children')}.`,
      note: 'She is simulated, like everyone on this page.',
    },
    {
      shot: { ...above, x: f.india.x, y: f.india.y, map: fit(f.india, 0.84), focus: 1 }, seconds: 3.2,
      title: words(f.indians),
      text: `The ${inWords(f.family.all)} of them are among the ${words(f.indians)} people of India, more than in any other country. Here <b>every hexagon is one million people</b>. The outlined one is Priyanka’s: her, and 999,999 others.`,
    },
    {
      shot: { ...above, x: f.world.x, y: f.world.y, map: fit(f.world, 0.95) }, seconds: 2.6,
      title: billions(f.humans / 1e9),
      text: `That is how many people are on the whole map: everyone alive today. And here is the mind-boggling part. <b>Every single one of them has the same great-great-…-grandmother.</b>`,
    },
    {
      shot: { ...aside, ...upTo(top) }, seconds: 3.6,
      title: 'One grand\u00admother',
      text: `Geneticists call her Mitochondrial Eve. She lived very roughly 150,000 years ago. To see her, we have to stack time on top of the map: <b>today is at the bottom, and up is the past.</b> Put about ${count(Math.round((f.mothers - 2) / 100) * 100)} “greats” before “grandmother”, and you have what she is to Priyanka, and to you.`,
    },
    {
      shot: { ...close, ...tree(3, 14) }, seconds: 3.6,
      title: 'Back in time',
      text: `How did Priyanka become one of Eve’s ${billions(f.humans / 1e9)} descendants? Let’s take the journey backwards, starting with her own family: two parents, four grandparents, eight great-grandparents.`,
    },
    {
      shot: { ...close, ...tree(ten, 22), counts: 1 }, seconds: 4.5,
      title: `${count(2 ** ten)} ancestors`,
      text: `With every generation back, the tree doubles. After ${inWords(ten)} generations, around ${near(f.middle(ten), 10)}, it has ${count(2 ** ten)} branches.`,
    },
    {
      shot: { ...close, ...tree(last, 30), fold: 1 }, seconds: 3,
      title: 'Shared ancestors',
      text: `It cannot double forever. ${count(f.crossing.back)} generations back, the tree would need ${words(f.crossing.needed)} people, and only about ${words(f.crossing.alive)} were alive. So the same people must turn up on many branches.${f.folded ? ` This ${who} is already Priyanka’s ancestor <b>${inWords(f.folded.places)} times over</b>.` : ''} Go back far enough, and everyone’s trees are full of the same people.`,
    },
    {
      shot: { ...close, ...tree(last, 30), family: 0.2, thread: 1, tip: f.oldest(last) - 200 }, seconds: 2,
      title: 'One thread each',
      text: 'We cannot draw a tree like this for everyone alive. So let’s simplify, and keep a single thread: <b>her mother, her mother’s mother, and so on.</b> Everybody has exactly one of those.',
    },
    {
      shot: { ...aside, ...meeting, thread: 1, pair: 1, tip: meetingTop }, seconds: 4,
      title: 'Two threads meet',
      text: `Here is Priyanka’s thread again, rising from her hexagon. The other one belongs to Reza, in Iran. ${count(f.meet.back)} mothers back, around ${near(f.meet.year, 1000)}, <b>both arrive at the same woman</b>. From her on up, their two threads are one.`,
    },
    {
      shot: { ...aside, ...meeting, thread: 1, pair: 1, tip: meetingTop, world: 1, cursor: meetingTop }, seconds: 5,
      title: `${count(f.threads)} threads`,
      text: 'Now everyone: one thread from every hexagon, so each stands for a million people. Wherever threads meet, they go on as one, and it gets thicker. The colour is the continent where the mothers lived. Priyanka’s thread is black.',
    },
    {
      shot: { ...aside, ...upTo(top), thread: 1, tip: f.eveBorn, world: 1, cursor: f.eveBorn }, seconds: 17,
      title: '',
      text: 'One thread is left. All the others have run into it, and it ends in <b>a single dot: one woman</b>.',
    },
    {
      shot: {
        ...close, family: 0, eve: 1, x: f.evePlace[0], y: f.evePlace[1],
        bottom: f.eveBorn + 92, span: 160, tip: f.eveBorn, cursor: f.eveBorn, reach: f.eveBorn,
      },
      seconds: 5,
      title: 'Eve',
      text: `This is her. Two of her daughters are the way to everyone alive: one leads to ${billions(f.daughters[0])} people, the other to ${billions(f.daughters[1])}, and Priyanka is one of those.`,
      note: 'Eve was not the first woman, nor the only one. She had a mother, too. Other women of her time also have descendants today, but only through a son somewhere along the way.',
    },
  ];
}

/** What to say on the way up. */
export function onTheWay(year: number): string {
  if (year > -45_000) return 'Now we climb. Each time two threads meet, one woman takes the place of two, so there are <b>fewer and fewer</b> as we go back.';
  if (year > -75_000) return 'Going back, the threads from every continent <b>return to Africa</b>, where the ancestors of everyone alive today once lived.';
  return 'Few women are left on the threads now. Many others were alive, but none whose daughters’ daughters lead to anyone today.';
}
