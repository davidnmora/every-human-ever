import { ADAM_BORN } from '../../model/adam.ts';
import { BEND, EVEN, heightAt, yearAt, yearHeight } from '../../model/axis.ts';
import { SPACE } from '../../model/crowd.ts';
import type { Box } from '../../model/steps.ts';
import { people as words, yearLabel } from '../../model/format.ts';
import { MAP_YEAR } from '../../model/places.ts';

/**
 * The guided story: from Eve down to one woman today, and back up. Each step is a shot (where the camera is and what is shown) and a few
 * sentences. The page draws any mix of two shots, so one picture turns into the next.
 */

/** Where the picture is taken from. The reader can take it over (`main.ts`); all else in a shot goes on by itself. */
export type Camera = {
  /** The height at the bottom of the picture, above today, and the height of the picture. Both as in model/axis.ts. */
  foot: number;
  span: number;
  /** The place on the map in the middle, and scene units per unit of the map. */
  x: number;
  y: number;
  map: number;
  /** Years that would fill the picture where a family is drawn: how wide it is follows from that. */
  years: number;
  turn: number;
  tilt: number;
};
export type Shot = Camera & {
  /** How fast years get closer together going up. */
  bend: number;
  /** How much further away than it was meant the reader has taken the picture. 1 in every step; see `taken` in main.ts. */
  away: number;
  /** How strongly each part is shown, 0 to 1. */
  family: number;
  counts: number;
  fold: number;
  /** Priyanka's maternal line, Rosa's and João's, each with its hexagon. */
  line: number;
  pair: number;
  third: number;
  /** The demonstration of merging: first the three lines get thicker where they meet, then a few of their neighbours' come. */
  merge: number;
  /** Eve (up to 1) and Adam (up to 2) as the story first shows them, high above today, and how dark it is there. */
  first: number;
  night: number;
  face: number;
  /** Where the hexagons are: on their own map (0) or inside the countries’ real outlines (1), and how far the land covers them there. */
  earth: number;
  land: number;
  /** How much the countries that the step is not about fade. */
  focus: number;
  ring: number;
  world: number;
  /** How much the lines fade that never were in the Americas. */
  single: number;
  eve: number;
  /** The made-up village: how far it is shown, how many generations have passed, how far the descendants of the neighbour
   * are followed (0 to 1), and whether everyone's are. */
  village: number;
  rows: number;
  sons: number;
  tally: number;
  /** How strongly the maternal lines of the three people are drawn, and how far Priyanka's paternal line and then the other two's have grown. */
  moms: number;
  dad: number;
  dads: number;
  /** Everyone's paternal lines. */
  men: number;
  /** The oldest year shown of the three people's paternal lines, and of everyone's. */
  dadsTo: number;
  menTo: number;
  /** Eve has left the village and is above the map again. */
  back: number;
  /** Adam, at the end of the paternal lines. */
  adam: number;
  /** Adam's own family, from close by. */
  couple: number;
  /** The oldest year shown of the family tree, of the lines of the three people and of everyone's. */
  reach: number;
  /** The same for the generations after those that are counted, which come later. */
  higher: number;
  tip: number;
  cursor: number;
  /** The most recent year shown of everyone's lines, while they come down from Eve. */
  since: number;
  /** Only on the globe: how much further round the camera goes, and how far the globe rolls towards the home of the one in the middle. */
  around: number;
  pull: number;
};
/** What the words of a step rest on. Shown before the note, and explained in "About". */
export type Basis = 'measured' | 'estimated' | 'model' | 'example';
export const BASIS: Record<Basis, string> = { measured: 'Measured', estimated: 'Estimated', model: 'Our model', example: 'Made-up example' };
export type Step = { shot: Shot; seconds: number; text: string; basis: Basis[]; note?: string; /** Where the picture passes on its way from the step before. */ via?: Shot; /** The countries that keep their colour. */ about?: 'India' | 'pair' | 'Brazil' | 'Americas' };

export type Friend = { born: number; away: number; mothers: number; from: string; meet: number; back: number; where: string };

/** What the words and shots depend on. Some of it is only known when the relatives have been found. */
export type Facts = {
  /** Whether the map is a globe now. */
  globe: boolean;
  aspect: number;
  world: Box;
  india: Box;
  /** India and Peru together. */
  pair: Box;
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
  youngest: (row: number) => number;
  middle: (row: number) => number;
  rows: number;
  family: { brothers: number; sisters: number; children: number; all: number };
  indians: number;
  humans: number;
  mothers: number;
  /** When each was born; when, how many mothers back and to which region their line left the Americas; and when, after how
   * many mothers and where it meets Priyanka's. */
  rosa: Friend;
  joao: Friend;
  /** Lines that start in the Americas, those that left within 500 years, and what is left of the others in Beringia. */
  americas: { all: number; left: number; founders: number };
  folded: { places: number; female: boolean } | null;
  crossing: { back: number; needed: number; alive: number };
  lines: number;
  /** People near the three whose lines show how merging works. */
  neighbours: number;
  /** The same for paternal lines: when Rosa's and João's left the Americas and for where, when Priyanka's meets Rosa's, how many of those
   * that start in the Americas were there in 1500, and how many are left. */
  fathers: { rosa: Pick<Friend, 'away' | 'from'>; joao: Pick<Friend, 'away' | 'from'>; meet: number; stayed: number; left: (year: number) => number };
  /** Lines left, going back to a year, and people alive then. */
  left: (year: number) => number;
  alive: (year: number) => number;
  /** Women in the village, those who are ancestors of everyone in its last row, and its generations. */
  village: { women: number; ofAll: number; generations: number };
};

/** Height of the picture when the map is seen from above. */
const ABOVE_SPAN = 900;
/** From here the Bering Strait is in the middle of the globe, with America on one side and Siberia on the other. */
const OVER_STRAIT = 2.3;
/** Two places are far apart if so many pictures would fit between them. */
const FAR = 4;
/** The same among the people of a hexagon: Priyanka's line leaves the picture before it gets to her mother. */
const NEAR_SPAN = 40;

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
  // Everyone's lines grow out of the map and sink back into it. They do not have to fade as well, except when they have no height.
  if (!a.world !== !b.world) {
    const part = (from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
    if (a.earth === b.earth) mix.world = lerp(a.world, b.world, b.world ? part(0, 0.15) : part(0.85, 1));
    // Hexagons only set off when no line stands on them any more.
    else if (a.world) [mix.world, mix.earth, mix.land] = [a.world * (1 - part(0.4, 0.55)), part(0.5, 0.9), part(0.8, 1)];
    else [mix.land, mix.earth, mix.world] = [1 - part(0, 0.2), 1 - part(0.1, 0.5), b.world * part(0.45, 0.6)];
  }
  if (!a.men !== !b.men) mix.men = lerp(a.men, b.men, b.men ? Math.min(1, t / 0.15) : Math.max(0, (t - 0.85) / 0.15));
  mix.span = a.span * (b.span / a.span) ** t;
  mix.map = a.map * (b.map / a.map) ** t;
  mix.years = a.years * (b.years / a.years) ** t;
  mix.bend = a.bend * (b.bend / a.bend) ** t;
  mix.away = a.away * (b.away / a.away) ** t;
  const along = (from: number, to: number, at: number) => (Math.abs(to / from - 1) < 1e-3 ? t : (at - from) / (to - from));
  const inTime = along(a.span, b.span, mix.span);
  mix.foot = lerp(a.foot, b.foot, inTime);
  // Years by their height, so that the ends of lines move as steadily as the picture.
  for (const key of ['reach', 'higher', 'tip', 'cursor', 'since', 'dadsTo', 'menTo'] as const) {
    mix[key] = a[key] === b[key] ? a[key] : yearAt(lerp(heightAt(a[key], mix.bend), heightAt(b[key], mix.bend), inTime), mix.bend);
  }
  const inSpace = along(1 / a.map, 1 / b.map, 1 / mix.map);
  for (const key of ['x', 'y'] as const) mix[key] = lerp(a[key], b[key], inSpace);
  // From one close-up to another far from it, the way leads up and down again, instead of past thousands of people.
  const far = Math.hypot(b.x - a.x, b.y - a.y) * Math.min(a.map, b.map);
  if (far > FAR) {
    const part = Math.min(1, Math.max(0, (t - 0.2) / 0.6));
    for (const key of ['x', 'y'] as const) mix[key] = lerp(a[key], b[key], part * part * (3 - 2 * part));
    mix.map /= (far / FAR) ** Math.sin(Math.PI * t);
  }
  return mix;
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const inWords = (n: number) => NUMBERS[n] ?? n.toLocaleString('en-US');
const several = (n: number, one: string, many = `${one}s`) => `${inWords(n)} ${n === 1 ? one : many}`;
const count = (n: number) => Math.round(n).toLocaleString('en-US');
/** Numbers that come out of the simulation, only as exact as they deserve: another draw would give others. */
export function rough(n: number): string {
  if (n <= 20) return count(n);
  if (n < 100) return count(Math.round(n / 5) * 5);
  const digit = 10 ** Math.floor(Math.log10(n));
  return count(n < 2 * digit ? Math.round((10 * n) / digit) * (digit / 10) : Math.round(n / digit) * digit);
}
const near = (year: number, grain: number) => yearLabel(Math.round(year / grain) * grain);
const percent = (share: number) => `${Math.round(share * 100)}%`;
const billions = (n: number) => `${n.toFixed(1)} billion`;

export const ORDER = [
  'sacred', 'tree', 'priyanka', 'land', 'sized', 'grandmother', 'parents', 'doubling', 'folding', 'line',
  'rosa', 'alone', 'strait', 'meeting', 'joao', 'cousins', 'merging', 'among', 'sample',
  'everyone', 'crossings', 'apart', 'bridge', 'africa', 'climb', 'eve', 'beside', 'mothers', 'sons', 'tally',
  'fathers', 'oceans', 'sides', 'narrowing', 'adam', 'couple', 'end',
] as const;
const at = (name: (typeof ORDER)[number]) => ORDER.indexOf(name);
/** The parts of the story, each with its first step. */
export const CHAPTERS = [
  { title: 'Two family trees', from: at('sacred') },
  { title: 'One woman in India', from: at('priyanka') },
  { title: 'Three strangers', from: at('rosa') },
  { title: 'Everyone’s mothers', from: at('among') },
  { title: 'Eve', from: at('eve') },
  { title: 'Fathers and Adam', from: at('fathers') },
];
export const [SACRED, TREE, PRIYANKA_STEP] = [at('sacred'), at('tree'), at('priyanka')];
export const [LAND, SIZED, GRANDMOTHER] = [at('land'), at('sized'), at('grandmother')];
export const [AMONG, SAMPLE] = [at('among'), at('sample')];
export const [PARENTS, DOUBLING, ROSA_STEP, MEETING, JOAO_STEP, COUSINS, MERGING] = [at('parents'), at('doubling'), at('rosa'), at('meeting'), at('joao'), at('cousins'), at('merging')];
export const [EVERYONE, CROSSINGS, BRIDGE, AFRICA] = [at('everyone'), at('crossings'), at('bridge'), at('africa')];
export const [CLIMB, EVE, BESIDE, MOTHERS, SONS, TALLY] = [at('climb'), at('eve'), at('beside'), at('mothers'), at('sons'), at('tally')];
export const [FATHERS, OCEANS, SIDES, NARROWING] = [at('fathers'), at('oceans'), at('sides'), at('narrowing')];
export const [ADAM, COUPLE, LAST] = [at('adam'), at('couple'), at('end')];
export { ADAM_BORN };

/** The view that shows the least of the world's lines fills the picture with the map. */
const NEAREST_TOP = 1480;
/** How much of a zoom is made by squeezing the lines, as a power: 0 for none, 1 for all of it. */
const SHRINK = 0.45;

/** A picture of nothing in particular, which each step fills. */
const nothing = { around: 0, pull: 0, away: 1, years: 1000, family: 0, counts: 0, fold: 0, line: 0, pair: 0, third: 0, merge: 0, first: 0, night: 0, since: MAP_YEAR + 100, face: 0, earth: 0, land: 0, focus: 0, ring: 0, world: 0, single: 0, eve: 0, village: 0, rows: 0, sons: 0, tally: 0, moms: 1, dad: 0, dads: 0, men: 0, dadsTo: MAP_YEAR, menTo: MAP_YEAR, back: 0, adam: 0, couple: 0 };
/** Before any step has been shown, when the page is opened to explore. */
export const BLANK: Shot = { ...nothing, foot: 0, span: 1, x: 0, y: 0, map: 1, turn: 0, tilt: 0, bend: BEND, higher: MAP_YEAR, reach: MAP_YEAR, tip: MAP_YEAR, cursor: MAP_YEAR };

export function script(f: Facts): Step[] {
  const [homeX, homeY] = f.home;
  const oblique = Math.min(f.aspect * 0.94, 1.6) / f.world.w;
  /**
   * The picture back to a year. To show more, the camera moves away: lines keep their shape, but for a small part (`SHRINK`),
   * without which the map would get too small. Today is a little above the bottom, because the map needs room there.
   */
  const upTo = (top: number) => {
    // The first and nearest of these pictures leaves some room above, so that the others do not have to go as far.
    const full = heightAt(NEAREST_TOP) / 0.64;
    const map = Math.max(1, heightAt(top) / 0.9 / full) ** (SHRINK - 1);
    const foot = 0.04 + 0.13 * map;
    const span = Math.max(full, heightAt(top) / (0.965 - foot));
    return { bend: BEND, foot: -span * foot, span, map: oblique * map };
  };
  const fit = (box: Box, share: number) => share * Math.min(f.aspect / box.w, 1 / box.h);
  const top = f.eveBorn - 9000;
  const early = { higher: MAP_YEAR + 100, reach: MAP_YEAR - 100, tip: MAP_YEAR, cursor: MAP_YEAR };
  const close = { ...nothing, ...early, x: homeX, y: homeY, map: oblique, bend: EVEN, turn: 0, tilt: 0, family: 1 };
  const above = { ...nothing, ...early, bend: BEND, foot: -ABOVE_SPAN / 2, span: ABOVE_SPAN, turn: 0, tilt: 1.35, face: 1, ring: 1 };
  const aside = { ...nothing, ...early, x: f.world.x, y: f.world.y, turn: 0.12, tilt: 0.4, face: 1, ring: 1 };
  /** From just below her children to a generation. */
  const tree = (row: number, space: number) => {
    const below = 6 + space * 0.4;
    const span = below + MAP_YEAR - f.oldest(row) + space;
    return { foot: -below, span, years: span, reach: f.oldest(row) - 0.5 };
  };
  /** The tree stands on her hexagon, on a pale map seen as in the step before, with room for the map below it. */
  const onMap = <T extends { foot: number; span: number }>(shot: T) => {
    const below = 0.1 * shot.span;
    return { ...close, ...shot, foot: shot.foot - below, span: shot.span + below, turn: aside.turn, tilt: aside.tilt, face: 0.3, ring: 0.6 };
  };
  const last = f.rows - 1;
  /** The same picture as of the whole tree, but on the axis on which all of the rest is told. */
  const line = (() => {
    const { foot, years } = tree(last, 30);
    const top = f.oldest(last) - 30;
    return { bend: BEND, foot, years, span: heightAt(top) - foot, reach: f.oldest(last) - 0.5, tip: f.oldest(last) - 200 };
  })();
  const real = { ...above, ring: 0, earth: 1, land: 1 };
  /** Everyone's lines back to a year, which is where the picture ends. */
  const lines = (top: number) => ({ ...aside, ...upTo(top), world: 1, cursor: top, tip: top });
  /** The same for the paternal ones. */
  const men = (top: number) => ({ ...aside, ...upTo(top), men: 1, menTo: top, dadsTo: top, moms: 0, back: 1 });
  const three = { line: 1, pair: 1, third: 1 };
  const americas = { single: 1, focus: 1 };
  const ten = Math.min(10, last);
  /** Some of the three people's lines back to a year, and on beyond the top of the picture if they are to meet. */
  const own = (top: number, beyond = false) => ({ ...aside, ...upTo(top), line: 1, tip: beyond ? top * 1.2 : top });
  const siblings = [f.family.brothers && several(f.family.brothers, 'brother'), f.family.sisters && several(f.family.sisters, 'sister')].filter(Boolean).join(' and ');
  const who = f.folded?.female ? 'woman' : 'man';

  /** So close to someone long ago that 160 years fill the picture. */
  const beside = (year: number) => {
    const [span, far] = [160 * yearHeight(year), upTo(top)];
    return { bend: BEND, foot: heightAt(year) - 92 * yearHeight(year), span, years: 160, map: (far.map * far.span) / span };
  };
  const besideEve = {
    ...close, family: 0, world: 1, eve: 1, x: f.evePlace[0], y: f.evePlace[1], ...beside(f.eveBorn), tip: f.eveBorn, cursor: f.eveBorn, reach: f.eveBorn,
  };
  /** Everything from today up to Adam, by night: how the story opens and ends. */
  const whole = { ...aside, ...upTo(ADAM_BORN.from - 22_000), ring: 0, world: 1, cursor: top, tip: f.eveBorn, night: 1, first: 2 };
  /** Only the two of them, high up in the dark. */
  const pair = (() => {
    const [[ex, ey], [ax, ay]] = [f.evePlace, f.adamPlace];
    const [low, high] = [heightAt(f.eveBorn), heightAt(ADAM_BORN.dot)];
    const span = 2.6 * (high - low);
    return { ...whole, face: 0, turn: 0, tilt: 0, x: (ex + ax) / 2, y: (ey + ay) / 2, span, foot: (low + high) / 2 - span / 2, map: (0.4 * Math.min(f.aspect, 1)) / Math.max(1, Math.abs(ax - ex)), since: f.eveBorn };
  })();
  const village = { ...besideEve, eve: 0, village: 1 };
  const { women, ofAll, generations } = f.village;

  const steps: Record<(typeof ORDER)[number], Step> = {
    sacred: {
      shot: pair, seconds: 6,
      basis: ['measured', 'estimated'],
      text: 'Sacred texts of <b>Judaism, Christianity and Islam</b> tell of one woman and one man from whom we all descend. Amazingly, science has since found <b>a real-life Eve</b>: a woman everyone alive descends from, mother by mother. And <b>a real-life Adam</b>, through fathers.',
      note: 'They are not the couple of those texts, and they probably never met. They were not the first people, either. Nobody has found their remains: we know of them only from the DNA of people today.',
    },
    tree: {
      shot: whole, seconds: 11,
      basis: ['model'],
      text: `Today, let’s draw <b>Eve’s and Adam’s entire family trees</b>, from the <b>${billions(f.humans / 1e9)} people</b> alive today back to the two of them. As far as we can find, <b>nobody has drawn them like this before</b>. Eve’s comes first. There will be some surprises.`,
      note: '“Entire” means one line for every million people: through mothers only for Eve, and through fathers only for Adam. Both are simulated, to fit what DNA and history tell us.',
    },
    priyanka: {
      shot: { ...close, ...tree(1, 9), earth: 1, land: 1, x: f.real.home[0], y: f.real.home[1], map: fit(f.real.india, 9) }, seconds: 9,
      // The lines sink into the map, and it turns into the real one, before we come down to her.
      via: { ...real, x: f.real.world.x, y: f.real.world.y, map: fit(f.real.world, 0.92) },
      basis: ['model'],
      text: `Let’s start with one person at the bottom. This is <b>Priyanka</b>, a woman in India, born in ${Math.round(f.born)}. She has two living parents, ${siblings}, and <b>${several(f.family.children, 'child', 'children')}</b>.`,
      note: 'She is simulated, like everyone on this page.',
    },
    land: {
      shot: { ...real, x: f.real.world.x, y: f.real.world.y, map: fit(f.real.world, 0.92), focus: 0.75, pull: 0.8 }, seconds: 5, about: 'India',
      basis: ['measured'],
      text: `Her family of ${inWords(f.family.all)} is part of the <b>${words(f.indians)} people in India</b>. That is <b>${percent(f.shares.people)} of all people</b>, on only <b>${percent(f.shares.land)} of the land</b>. A regular map hides that. What if we sized countries by <b>population</b> instead?`,
    },
    sized: {
      shot: { ...above, x: f.world.x, y: f.world.y, map: fit(f.world, 0.95), pull: 0.6 }, seconds: 5,
      basis: ['measured'],
      text: `To keep it simple, here is <b>one hexagon for every million people</b>. Crowded countries swell, and empty ones shrink. India gets ${count(f.hexagons.india)} hexagons, and Canada only ${count(f.hexagons.canada)}. <b>One of India’s is Priyanka’s</b>.`,
    },
    grandmother: {
      shot: { ...aside, ...upTo(top) }, seconds: 3.6,
      basis: ['estimated'],
      text: `And there is <b>Eve</b> again, far above them all: the <b>great-great-…-grandmother</b> of every person on this map. She lived roughly <b>150,000 years ago</b>. Today is at the bottom; <b>up is the past</b>, and higher up, the same distance is <b>more years</b>.`,
      note: 'Geneticists call her Mitochondrial Eve. They compare a small piece of DNA that comes from the mother alone, in the cell’s mitochondria. Their dates range from about 100,000 to 200,000 years ago.',
    },
    parents: {
      shot: { ...onMap(tree(3, 14)), ...(f.aspect > 1 && { years: 0.8 * tree(3, 14).years }) }, seconds: 3.6,
      basis: ['model'],
      text: `How did Priyanka become one of Eve’s ${billions(f.humans / 1e9)} descendants? Let’s go <b>back in time</b>, starting with her parents, grandparents and great-grandparents.`,
    },
    doubling: {
      shot: { ...onMap(tree(ten, 22)), counts: 1, higher: f.youngest(ten) }, seconds: 4.5,
      basis: ['model'],
      text: `Each generation back, <b>the tree doubles</b>. ${inWords(ten)[0].toUpperCase()}${inWords(ten).slice(1)} generations ago, around ${near(f.middle(ten), 10)}, it has <b>${count(2 ** ten)} branches</b>.`,
    },
    folding: {
      shot: { ...onMap(tree(last, 30)), fold: 1, higher: tree(last, 30).reach }, seconds: 3,
      basis: ['estimated', 'model'],
      text: `It can’t double forever: ${count(f.crossing.back)} generations back it would need <b>more people than were alive</b>. So branches <b>share ancestors</b>.${f.folded ? ` This one ${who} fills <b>${inWords(f.folded.places)} places</b> in Priyanka’s tree.` : ''}`,
    },
    line: {
      shot: { ...onMap(line), family: 0.2, line: 1, higher: line.reach }, seconds: 2,
      basis: ['model'],
      text: 'Trees like this are too big to draw for everyone. So let’s follow only <b>one line per person</b>: their mother, her mother, her mother, and so on. It is called the <b>maternal line</b>, and each step on it is <b>one woman</b>.',
      note: 'That leaves out nearly all ancestors: every father, and every father’s mother. Most of our DNA came to us through them.',
    },
    rosa: {
      shot: { ...above, x: f.pair.x, y: f.pair.y, map: fit(f.pair, 0.88), focus: 1, line: 1, pair: 1 }, seconds: 3.2, about: 'pair',
      basis: ['measured', 'model'],
      text: `Do two strangers really share a grandmother? Let’s see how that could look, with someone from <b>the other side of the world</b>. This is <b>Rosa</b>, born in ${Math.round(f.rosa.born)} in <b>Peru</b>. Like most Peruvians, she has an <b>Indigenous</b> maternal line.`,
      note: 'In studies of Peruvians’ DNA, about 9 in 10 maternal lines are Indigenous. Rosa is simulated, too.',
    },
    alone: {
      shot: { ...own(-11_800), pair: 1 }, seconds: 5,
      basis: ['measured', 'model'],
      text: `Follow both lines back, mother by mother. For about <b>${count(Math.round(f.rosa.mothers / 10) * 10)} mothers</b>, all of Rosa’s live <b>in the Americas</b>, and all of Priyanka’s in South Asia. In ${count(Math.round((f.rosa.born - f.rosa.away) / 1000) * 1000)} years, <b>the two never come near each other</b>.`,
      note: 'Each mother is simulated. The long separation is real: DNA from living people and from old bones shows it.',
    },
    strait: {
      shot: { ...own(-27_000), pair: 1, around: OVER_STRAIT }, seconds: 5,
      basis: ['estimated', 'model'],
      text: `Around ${near(f.rosa.away, 1000)}, Rosa’s line reaches the <b>first Americans</b>. They came from <b>Siberia</b>, over land that is now under the sea. ${f.globe ? 'As the globe shows, that way was <b>short</b>.' : 'That way was <b>short</b>. It only looks long because our map has the two at opposite edges.'}`,
      note: 'The date and the way are debated: footprints in New Mexico may be thousands of years older. We draw the crossing slower than it was, so that you can follow it.',
    },
    meeting: {
      shot: { ...own(f.rosa.meet * 1.22, true), pair: 1 }, seconds: 5,
      basis: ['model'],
      text: `In our model, after about ${count(Math.round(f.rosa.back / 100) * 100)} mothers, around ${near(f.rosa.meet, 1000)}, both lines reach <b>the same woman</b>, in ${f.rosa.where}, soon after people had left Africa. The strangers are <b>distant cousins</b>. From here up, they share one line.`,
      note: 'That is through mothers only. Computer models suggest that through all their other ancestors, the two are related much sooner, perhaps within a few thousand years.',
    },
    joao: {
      shot: { ...own(1480), third: 1, focus: 1 }, seconds: 5, about: 'Brazil',
      basis: ['measured', 'model'],
      text: `Not every line in the Americas is like Rosa’s. This is <b>João</b>, born in ${Math.round(f.joao.born)} in <b>Brazil</b>. Around ${near(f.joao.away, 10)}, his <b>crosses the Atlantic</b> to ${f.joao.from}. In real life, such a line nearly always leads to a woman who was <b>enslaved</b>.`,
      note: 'Slave ships took an estimated 12.5 million Africans; about 10.7 million survived the crossing. In a study of 2,723 Brazilians, about 4 in 10 had a maternal line from Africa.',
    },
    cousins: {
      shot: { ...own(f.joao.meet * 1.1, true), pair: 1, third: 1 }, seconds: 6,
      basis: ['estimated', 'model'],
      text: `Before that, João’s line stays <b>in Africa</b>. It meets the other two only around <b>${near(f.joao.meet, 1000)}</b>. So Rosa is closer to <b>Priyanka in India</b> than to João next door, <b>through mothers</b>.`,
      note: 'With real people, DNA gives the date. Small copying errors build up at a fairly steady rate, so more differences mean an older shared mother.',
    },
    merging: {
      shot: { ...own(f.joao.meet * 1.1, true), pair: 1, third: 1, merge: 1 }, seconds: 11,
      basis: ['model'],
      text: `Look at <b>where they meet</b>. Priyanka’s line and Rosa’s become one, so we draw it as thick as <b>two lines</b>. Then João’s joins: <b>three</b>. Now add <b>${inWords(f.neighbours)} of their neighbours</b>. Going back, lines only ever <b>merge</b>, and each time the line gets <b>thicker</b>.`,
      note: 'So a thick line means many descendants today. It does not mean that many people were alive back then.',
    },
    among: {
      shot: { ...close, family: 0, line: 1, face: 1, ring: 1, bend: BEND, foot: -0.38 * NEAR_SPAN, span: NEAR_SPAN, map: 0.3 / SPACE, tip: MAP_YEAR - 400, turn: Math.PI / 6, tilt: 0.6 }, seconds: 8,
      basis: ['model'],
      text: 'So a line can be drawn for <b>anyone</b>. But for whom? Let’s follow Priyanka’s back down, right <b>into her hexagon</b>. Here she is, among the people it stands for. <b>Every figure is one person</b>.',
      note: 'They stand in rows so that they can be counted. Their places mean nothing else.',
    },
    sample: {
      shot: { ...above, x: homeX, y: homeY, map: fit(f.india, 0.6), line: 1, tip: MAP_YEAR - 400 }, seconds: 16,
      basis: ['model'],
      text: 'That was <b>one hexagon</b>, and <b>every other one</b> is a crowd like it. All of these people have maternal lines, too many to draw. So we pick <b>one person from each hexagon</b>, one out of <b>every million</b>. In hers, we picked <b>Priyanka</b>.',
      note: 'The million are really there: zoom in on any hexagon to see them. Only countries’ last hexagons may have fewer.',
    },
    everyone: {
      shot: { ...lines(1480), line: 1 }, seconds: 7,
      basis: ['estimated', 'model'],
      text: `Now <b>every hexagon</b> grows its line, like Priyanka’s: <b>${count(f.lines)} maternal lines</b>, for everyone alive. The colour is the continent where each mother lived. Let’s start with just the <b>last 500 years</b>.`,
      note: 'How many people lived where is estimated from historical records. Who had which mother is drawn by lot, so that each region’s mix of lines fits DNA studies and records of migration.',
    },
    crossings: {
      shot: { ...lines(1480), ...americas, pair: 1, third: 1 }, seconds: 2, about: 'Americas',
      basis: ['estimated', 'model'],
      text: `Look at <b>the Americas</b>. Within 500 years, <b>about ${rough(f.americas.left)} of their ${rough(f.americas.all)} lines</b> leave, most of them across the Atlantic, <b>like João’s</b>. These families <b>migrated</b>, or were <b>enslaved and taken</b> there.`,
      note: 'Only lines that reach someone alive are drawn. After 1492, disease, war and forced labour killed perhaps as many as 9 in 10 Indigenous people within a century. Estimates vary widely. Many lines ended.',
    },
    apart: {
      shot: { ...lines(-11_800), ...americas, pair: 1 }, seconds: 7, about: 'Americas',
      basis: ['measured', 'model'],
      text: `The other ${rough(f.americas.all - f.americas.left)} or so are Indigenous, <b>like Rosa’s</b>. For more than <b>10,000 years</b>, they join only <b>each other</b>. The Americas are a world of their own.`,
      note: 'There were a few contacts, such as the Vikings in Newfoundland, but they hardly show in anyone’s ancestry.',
    },
    bridge: {
      shot: { ...lines(-27_000), ...americas, pair: 1, around: OVER_STRAIT }, seconds: 6, about: 'Americas',
      basis: ['estimated', 'model'],
      text: `Then all of them sweep over to <b>Siberia</b>, as Rosa’s did. By 15,000 BC only <b>about ${rough(f.americas.founders)} lines</b> are left: millions of people today go back to a <b>small group of women</b>.`,
      note: 'DNA studies count at least 15 founding maternal lines. Their people seem to have lived cut off, in or near today’s Bering Strait, for thousands of years.',
    },
    africa: {
      shot: { ...lines(-66_000), ...three }, seconds: 8,
      basis: ['estimated', 'model'],
      text: `Now everyone again. Somewhere between <b>70,000 and 50,000 years ago</b>, all lines <b>lead back to Africa</b>. How do we know? The <b>oldest branches</b> of the maternal tree are found among people there. In our model, only <b>about ${rough(f.left(-60_000))} lines</b> are left.`,
      note: 'Dates and routes are rough. And this is not all of our DNA: outside Africa, people also have 1 to 2% from Neanderthals.',
    },
    climb: {
      shot: { ...aside, ...upTo(top), ...three, tip: f.eveBorn, world: 1, cursor: f.eveBorn }, seconds: 12,
      basis: ['model'],
      text: '<b>One line is left</b>, and it ends in <b>one woman</b>.',
    },
    eve: {
      shot: besideEve,
      seconds: 5,
      basis: ['estimated', 'model'],
      text: `This is <b>Eve</b>. She almost certainly lived <b>in Africa</b>, but nobody knows where. Everyone alive descends from <b>two of her daughters</b>: most people from one, Priyanka, Rosa and João among them, and a smaller group, nearly all in Africa, from the other.`,
      note: 'How large the smaller branch gets in our model is luck. We also start with one small group in East Africa; more likely, several groups across Africa were in touch.',
    },
    beside: {
      shot: village, seconds: 3,
      basis: ['example'],
      text: `Eve was not the first woman, nor the only one. Others lived <b>at the same time</b>, and they had children, too. What became of <b>their descendants</b>?`,
      note: `To find out, here is a small made-up village: Eve and ${inWords(women - 1)} other women. We picked one where things happen fast. Usually it takes longer.`,
    },
    mothers: {
      shot: { ...village, rows: generations }, seconds: 14,
      basis: ['example'],
      text: `After ${inWords(generations)} generations, <b>only Eve’s line is left</b>. She was not special. It was <b>chance</b>, and in the end it always comes down to one.`,
    },
    sons: {
      shot: { ...village, rows: generations, sons: 1 }, seconds: 9,
      basis: ['example'],
      text: `But a maternal line shows only mothers and daughters. This <b>neighbour had only sons</b>, so hers ended at once. Follow <b>her sons, and all their children</b>: in the end, <b>everyone</b> in the village descends from her, too.`,
    },
    tally: {
      shot: { ...village, rows: generations, sons: 1, tally: 1 }, seconds: 3,
      basis: ['example'],
      text: `So the others did not die out. <b>${inWords(ofAll)[0].toUpperCase()}${inWords(ofAll).slice(1)} of the ${inWords(women)} women</b> are ancestors of <b>everyone</b> in the last row. The other ${inWords(women - ofAll)} are ancestors of <b>no one</b>. Eve is just the one we reach through <b>mothers alone</b>.`,
      note: 'Real populations are thought to work the same way, over a much longer time. Most ancestors that far back left us none of their DNA, though.',
    },
    fathers: {
      shot: { ...own(NEAREST_TOP), x: homeX, y: homeY, map: 2.6 * oblique, back: 1, dad: 1, dadsTo: NEAREST_TOP }, seconds: 11,
      // Eve goes back to her place above the map, and then her tree sinks into it.
      via: { ...aside, ...upTo(top), world: 1, cursor: f.eveBorn, tip: f.eveBorn, rows: generations, sons: 1, tally: 1, back: 1, dadsTo: NEAREST_TOP },
      basis: ['model'],
      text: 'All of that was through <b>mothers alone</b>. But everyone also has a <b>paternal line</b>: their father, his father, his father, and so on. Here is Priyanka’s, drawn <b>hollow</b>. Each step on it is <b>one man</b>.',
      note: 'Fathers pass their Y chromosome only to sons, so it can be compared and dated, too. Women have none, but their fathers do.',
    },
    oceans: {
      shot: { ...own(NEAREST_TOP), ...three, back: 1, dad: 1, dads: 1, dadsTo: NEAREST_TOP }, seconds: 6,
      basis: ['measured', 'model'],
      text: `Now <b>Rosa’s and João’s</b>. Her maternal line stays in the Americas, but around ${near(f.fathers.rosa.away, 10)} her paternal line is in <b>${f.fathers.rosa.from}</b>. His leads to <b>${f.fathers.joao.from}</b> around ${near(f.fathers.joao.away, 10)}, while his mothers came from Africa. One person, <b>two continents</b>.`,
      note: 'In studies, about 7 in 10 paternal lines in Brazil are European. In Peru it is only about 1 in 5: most are Indigenous.',
    },
    sides: {
      shot: { ...men(NEAREST_TOP), ...americas, pair: 1, third: 1, dads: 1 }, seconds: 12, about: 'Americas',
      // First the maternal lines, as in `crossings`; then the paternal ones take their place.
      via: { ...lines(NEAREST_TOP), ...americas, back: 1, pair: 1, third: 1, dadsTo: NEAREST_TOP },
      basis: ['measured', 'model'],
      text: `These are the paternal lines. In 1500, only <b>about ${rough(f.fathers.stayed)}</b> of the Americas’ ${rough(f.americas.all)} were there, but <b>about ${rough(f.americas.all - f.americas.left)}</b> of the maternal ones. The reason is <b>conquest and slavery</b>: European men had children with Indigenous and African women, often <b>by force</b>.`,
      note: 'Many Indigenous and African men were killed, or kept from having families. In Mexico, about 9 in 10 maternal lines are Indigenous, but only 3 in 10 paternal ones.',
    },
    narrowing: {
      shot: { ...men(-11_800), line: 1, pair: 1, third: 1, dad: 1, dads: 1 }, seconds: 12,
      basis: ['estimated', 'model'],
      text: `From 1000 back to 5000 BC, our paternal lines shrink from <b>about ${rough(f.fathers.left(-1000))} to ${rough(f.fathers.left(-5000))}</b>. Maternal lines shrink <b>far less</b>. Men had not died out. But <b>a few men’s lines</b> spread widely, and most others <b>ended</b>.`,
      note: 'DNA shows this narrowing, and our model is set to follow it, but probably makes the contrast with mothers too strong. The cause is debated: perhaps clans of related men fought, or some just grew faster.',
    },
    adam: {
      shot: { ...men(ADAM_BORN.dot), ...upTo(ADAM_BORN.from - 22_000), line: 1, pair: 1, third: 1, dad: 1, dads: 1, adam: 1 }, seconds: 12,
      basis: ['estimated', 'model'],
      text: `Our three meet around <b>${near(f.fathers.meet, 1000)}</b>. In the end, all paternal lines lead to one man in Africa, <b>Y‑chromosomal Adam</b>. He probably lived <b>about 250,000 years ago</b>, and so before Eve. <b>Nobody knows where</b>.`,
      note: 'Most estimates lie between 190,000 and 307,000 years ago: the grey band. One study has him and Eve at about the same time. Our simulated people begin in 150,000 BC. The dashed part above that is a sketch.',
    },
    couple: {
      shot: {
        ...close, ...men(ADAM_BORN.dot), ring: 0, face: 0, family: 0, turn: 0, tilt: 0, dad: 1, dads: 1, adam: 1, couple: 1, x: f.adamPlace[0], y: f.adamPlace[1],
        ...beside(ADAM_BORN.dot), tip: f.eveBorn, cursor: f.eveBorn, reach: f.eveBorn,
      },
      seconds: 5,
      basis: ['estimated', 'example'],
      text: 'Adam had children with <b>at least one woman</b>. Why isn’t <b>she</b> Eve? His line runs through <b>sons</b>, hers through <b>daughters</b>. His never ended. Hers <b>most likely did</b>, and Eve is a different woman, probably from <b>much later</b>.',
      note: 'Like the neighbour in the village, she may still be an ancestor of everyone, just not through mothers alone. We know nothing about her: this family is a sketch.',
    },
    end: {
      shot: { ...whole, ...three, ring: 1, back: 1, adam: 1, dad: 1, dads: 1, men: 1, menTo: ADAM_BORN.dot, dadsTo: ADAM_BORN.dot }, seconds: 9,
      basis: ['model'],
      text: 'So we do share <b>one foremother and one forefather</b>, who probably never met. Here are <b>both trees at once</b>, from Priyanka, Rosa, João and all of us. <b>Your</b> mother’s line joins one and your father’s the other, and so do those of <b>everyone you will ever meet</b>.',
      note: 'This is one history that fits what DNA and written records tell us. Others fit, too. Explore the tree to see some.',
    },
  };
  return ORDER.map((name) => steps[name]);
}

/** The dark before the first step, out of which Eve and Adam appear. */
export const prologue = (first: Shot): Shot => ({ ...first, first: 0, span: first.span * 1.25, foot: first.foot - first.span * 0.125, map: first.map / 1.25 });

/** What to say while the village's lines end. */
export const ENDING = 'Let’s follow <b>only mothers and daughters</b> again, this time <b>forward</b>. A woman’s line ends when she has <b>no daughters</b>, even if she has sons.';

/** What to say on the way out of the crowd, by how many people are in the picture. */
export function sofar(people: number): string {
  if (people < 60) return 'This is <b>Priyanka</b>, and each of the others is <b>one person</b>, too.';
  if (people < 1500) return 'Step back, and there are <b>hundreds</b> of people.';
  if (people < 20_000) return 'Now there are <b>thousands</b>. That is a small town.';
  if (people < 1e6) return 'Now there are <b>tens, then hundreds of thousands</b>: a whole city. They are too small to make out, but they are <b>all still there</b>.';
  return 'And this is <b>one million people</b>. Together, they are <b>Priyanka’s hexagon</b>.';
}

/** What to say while the maternal lines are there again, before the paternal ones take their place. */
export const AGAIN = 'Here are <b>everyone’s maternal lines</b> again, back to about 1500. Watch the Americas: now the <b>paternal lines</b> of the same people take their place.';

/** What to say on the way up. */
export function onTheWay(year: number): string {
  if (year > -100_000) return 'Now we are in Africa, and we keep climbing. Every time two lines merge, there are <b>fewer left</b>.';
  return 'Only a few women’s lines still lead to <b>everyone alive today</b>.';
}
