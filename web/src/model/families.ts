import { curveAt } from './hilbert.ts';
import { marksIn } from './marks.ts';
import type { Descent, Way } from './descent.ts';
import { chance, same, TEN, type Id, type People, type Person } from './people.ts';

/**
 * Parents and children, computed from the people themselves, so that any line can be followed without storing a tree.
 *
 * A child looks for its mother near a point: some years before its own birth, in its neighbourhood or, for a share of
 * those born, in another region (`descent.json`). She is the first person around there who fits: a woman of 15 to 46 who
 * was alive. Her partners are found in the same way, and the father is the first of them alive at the time. So brothers
 * and sisters share a mother, and a father unless he died.
 *
 * Maternal lines merge because most women of the past have no descendants today through daughters alone. In each region
 * and at each time only some people, "the kin", have any; `descent.json` says how many. The mother of kin is always kin.
 * Their patches are spread over the region, and going back the patches merge as the kin become fewer. All lines of the
 * world end in one small group in Africa. Nobody is chosen to be Eve: she is the woman in whom they meet.
 *
 * Paternal lines have pools of their own, "the clans", which became very small some 5,000 years ago. The father of a man
 * of the clans is always of the clans too, so he may be another than that of his brothers who are not. A share of
 * fathers lived in another region than the mother, as after 1492 in the Americas. None of this changes a mother.
 */
/** Years after a region was settled in which mothers may still be found where its people came from, if someone looks in vain. */
const SETTLING = 60;
/** How much of the region they came from the founders had lived in, along each side. */
const CRADLE = 0.3;
/** People in a patch of kin, at least. */
const PATCH = 1500;
/** Which of the possible histories this is. Picked for its fit to data/descent/targets.csv; see data/FORMAT.md. */
export const HISTORY = 18;
/** The same for fathers among the clans or from another region. It changes no mother, and no father of a couple today. */
export const FATHERS = 84;

export const YOUNGEST = 15;
export const OLDEST = 46;
/** Those who move a few villages on, and those who may end up anywhere in their region. */
const NEAR = 0.12;
const FAR = 0.0012;
/** Everyone who moves far within so many years moves in the same direction, so that children can be found again. */
const SLOT = 25;
/** How many people around the point to try, each way. */
const STEPS = 400;
const PARTNERS = 40;
/** From how many people a parent is drawn. Taking the first who fits would give some of them a great many children. */
const CHOICE = 4;
/** Since then most women grow up, families are smaller, and the first who fits is good enough. */
const MODERN = 1700;

/** Purposes for `chance`. Those below 30 belong to people.ts. */
const [SEX, WAY, GAP_A, GAP_B, SIDE_X, SIDE_Y, ABROAD] = [30, 31, 32, 33, 34, 35, 36];
/** Purposes of another history do not overlap with these. */
const OTHER = 10_000;
const AGAIN = 100;
const PARTNER = 200;
/** Partners from the clans, and those from another region, are drawn apart from the others. */
const CLAN = 1000;
const ELSEWHERE = 2000;
/** Whether the father lived where the mother did. */
const APART = 3000;
/** Since then both parents lived in the same region: people who moved are counted where they went. */
const TOGETHER = 1950;
/** After so many partners in vain, a man of the clans is looked for in the whole region. */
const WIDER = 20;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const fold = (v: number) => (v < 0 ? -v : v >= 1 ? 1.999999999 - v : v);
const wrap = (v: number) => v - Math.floor(v);
/** Back and forth between 0 and 1. */
const bounce = (v: number) => {
  const at = v - 2 * Math.floor(v / 2);
  return Math.min(at > 1 ? 2 - at : at, 1 - 1e-9);
};
const HOME = 0;
const VILLAGES = 1;
const ANYWHERE = 2;

/** The patches of the kin in a region: how many along each side, and which part of its own square each fills. */
type Frame = { n: number; side: number };
type Boxes = [number, number, number, number][];

export class Families {
  readonly people: People;
  private readonly descent: Descent;
  private readonly history: number;
  private readonly draw: number;
  private readonly patches: number[][];
  private readonly clanPatches: number[][];
  private readonly groups: number[][];
  private readonly mothers = new Map<number, Id | null>();
  private readonly fatherWays = new Map<number, Way[]>();

  constructor(people: People, descent: Descent, history = HISTORY, fathers = FATHERS) {
    this.people = people;
    this.descent = descent;
    this.history = history * OTHER;
    this.draw = fathers * OTHER * 1000;
    this.groups = people.births.map((list) => list.map((n) => (n ? clamp(Math.floor(Math.log10(n / 3000)), 0, 3) : 0)));
    [this.patches, this.clanPatches] = [descent.kin, descent.clans].map((pools) => pools.map((pool) =>
      people.births[0].map((_, k) => 2 ** Math.max(0, Math.floor(Math.log2(Math.max(1, Math.min(pool[k] || Infinity, pool[k + 1])) / PATCH) / 2))),
    ));
  }

  isFemale({ c, k, i }: Id): boolean {
    return chance(c, k, i, SEX) < 0.49;
  }

  /** One number per person. */
  key({ c, k, i }: Id): number {
    return (c * 256 + k) * 4294967296 + i;
  }

  // ---- The kin ----

  /** People among whom the maternal lines of today run. */
  private kinIn(year: number, c: number, pool = this.descent.kin): number {
    const { periods } = this.people;
    const k = this.people.periodOf(year);
    const t = clamp((year - periods[k]) / (periods[k + 1] - periods[k]), 0, 1);
    return pool[c][k] + t * (pool[c][k + 1] - pool[c][k]);
  }

  private frame(c: number, year: number, clans = false): Frame {
    const alive = this.people.aliveIn(year, c);
    const share = alive > 0 ? this.kinIn(year, c, clans ? this.descent.clans : this.descent.kin) / alive : 1;
    return { n: (clans ? this.clanPatches : this.patches)[c][this.people.periodOf(year)], side: share > 0.999 ? 1 : Math.sqrt(share) };
  }

  /** From a place in the region to one among the kin, both 0 to 1, or null if nobody there is kin. */
  private among({ n, side }: Frame, v: number): number | null {
    if (side === 1) return v;
    const square = Math.min(n - 1, Math.floor(v * n));
    const at = (v * n - square - (1 - side) / 2) / side;
    return at >= 0 && at < 1 ? (square + at) / n : null;
  }
  /** And back. */
  private place({ n, side }: Frame, u: number): number {
    if (side === 1) return u;
    const square = Math.min(n - 1, Math.floor(u * n));
    return (square + (1 - side) / 2 + (u * n - square) * side) / n;
  }

  private kinPlace(c: number, p: Person, clans = false): [number, number] | null {
    const frame = this.frame(c, p.born, clans);
    const [u, v] = [this.among(frame, p.across), this.among(frame, p.below)];
    return u === null || v === null ? null : [u, v];
  }
  isKin(id: Id): boolean {
    return !!this.kinPlace(id.c, this.people.person(id));
  }

  /** Whether a paternal line of today can run through him. */
  isClan(id: Id): boolean {
    return !this.isFemale(id) && !!this.kinPlace(id.c, this.people.person(id), true);
  }
  /** From any place in the region to one among the clans: near the same place if there are any there. */
  private toClans({ n, side }: Frame, v: number): number {
    const square = Math.min(n - 1, Math.floor(v * n));
    return (square + bounce((v * n - square - (1 - side) / 2) / side)) / n;
  }
  /** The other way round: all spans of the region that lead to a span among the clans. */
  private fromClans({ n, side }: Frame, [a, b]: [number, number]): [number, number][] {
    const list: [number, number][] = [];
    for (let square = Math.floor(a * n); square < Math.min(n, b * n); square++) {
      const [low, high] = [Math.max(0, a * n - square), Math.min(1, b * n - square)];
      const most = Math.ceil((1 / side - 1) / 2);
      for (let turn = -most; turn <= most; turn++) {
        const [from, to] = turn % 2 ? [turn + 1 - high, turn + 1 - low] : [turn + low, turn + high];
        const [x, y] = [from, to].map((v) => clamp((1 - side) / 2 + v * side, 0, 1));
        if (y > x) list.push([(square + x) / n, (square + y) / n]);
      }
    }
    return list;
  }

  private luck({ c, k, i }: Id, purpose: number): number {
    return chance(c, k, i, purpose + this.history);
  }
  /** The same for partners. Those from the clans or from elsewhere have their own draw. */
  private lot({ c, k, i }: Id, purpose: number): number {
    return chance(c, k, i, purpose + (purpose < CLAN ? this.history : this.draw));
  }

  // ---- Looking for someone ----

  /** Of the first few people around a point who fit, one by lot. The lot depends on who is looking. */
  private around(c: number, year: number, x: number, y: number, looking: number, choice: number, fits: (id: Id) => boolean): Id | null {
    const { people } = this;
    if (year < people.start || year >= people.end) return null;
    const k = people.periodOf(year);
    const n = people.births[c][k];
    if (!n) return null;
    const [a, b] = [people.periods[k], people.periods[k + 1]];
    const at = Math.floor(curveAt((year - a) / (b - a), x, y, Math.ceil(Math.log2(n + 1) / 3) + 1) * n);
    let [best, least, seen] = [null as Id | null, 2, 0];
    for (let s = 0; s <= 2 * STEPS; s++) {
      const i = s % 2 ? at + (s + 1) / 2 : at - s / 2;
      if (i < 0 || i >= n) continue;
      const id = { c, k, i };
      if (!fits(id)) continue;
      const lot = choice > 1 ? chance(c * 256 + k, looking % 1_000_003, i, PARTNER + this.history) : 0;
      if (lot < least) [best, least] = [id, lot];
      if (++seen === choice) break;
    }
    return best;
  }

  /** Half the width of a neighbourhood among so many people. It grew from a village to a town. */
  private reach(year: number, among: number): number {
    const size = year < -5000 ? 250 : year < 1800 ? 250 * 6 ** ((year + 5000) / 6800) : 1500 * 20 ** clamp((year - 1800) / 200, 0, 1);
    return Math.min(0.5, Math.sqrt(size / Math.max(size, among)) / 2);
  }

  /** How far those who move go. The same for everyone in the same years, region and direction. */
  private shift(kind: number, c: number, from: number, slot: number, reach: number): [number, number] {
    if (kind === HOME) return [0, 0];
    const size = kind === VILLAGES ? 8 * reach : 1;
    const seed = slot + 100_000;
    return [0, 1].map((side) => (chance(300 + c, from, seed, 40 + kind * 2 + side + this.history) - 0.5) * size) as [number, number];
  }

  /** People who move to another region do so in groups of neighbours, of 1 to 1,000 (as a power of ten). So whole groups can be passed over. */
  private together(c: number, k: number): number {
    return this.groups[c][k];
  }
  /** The region where the mothers of the women (0) or men (1) of a group lived, or -1 if it was their own. */
  private abroad({ c, k }: Pick<Id, 'c' | 'k'>, sex: number, group: number): number {
    const at = chance(c, k, group, ABROAD + this.history);
    for (const { from, upTo } of this.descent.ways[sex][c][k]) if (at < upTo) return from;
    return -1;
  }

  /** Whether someone's mother lived nearby, further off, or in another region. */
  private way(id: Id): { kind: number; from: number } {
    const from = this.abroad(id, this.isFemale(id) ? 0 : 1, Math.floor(id.i / TEN[this.together(id.c, id.k)]));
    if (from >= 0) return { kind: ANYWHERE, from };
    return { kind: this.kindOf(id), from: id.c };
  }
  private kindOf(id: Id): number {
    const at = this.luck(id, WAY);
    return at < FAR ? ANYWHERE : at < FAR + NEAR ? VILLAGES : HOME;
  }

  mother(id: Id): Id | null {
    const key = this.key(id);
    let found = this.mothers.get(key);
    if (found === undefined) {
      found = this.findMother(id);
      if (this.mothers.size > 400_000) this.mothers.clear();
      this.mothers.set(key, found);
    }
    return found;
  }

  private findMother(id: Id): Id | null {
    const { people } = this;
    const { regions } = this.descent;
    const { c, i } = id;
    const p = people.person(id);
    const kin = this.kinPlace(c, p);
    const { kind, from } = this.way(id);
    const fits = (w: Id) => {
      if (!this.isFemale(w)) return false;
      const age = people.age(w);
      if (age < YOUNGEST) return false;
      const her = people.person(w);
      const gap = p.born - her.born;
      if (gap < YOUNGEST || gap > OLDEST || gap > age) return false;
      return !kin || !!this.kinPlace(w.c, her);
    };
    for (let again = 0; again < 24; again++) {
      const luck = (purpose: number) => this.luck(id, purpose + (again ? AGAIN + 10 * again : 0));
      const year = p.born - YOUNGEST - (luck(GAP_A) + luck(GAP_B)) * 13;
      if (year < people.start) return null;
      // The first people of a region came from others.
      let home = from;
      let settled = false;
      while (regions[home].source.length && (year < regions[home].start || (again > 12 && p.born < regions[home].start + SETTLING))) {
        let lot = chance(home, 0, i, WAY + 7 + this.history);
        const { source } = regions[home];
        home = (source.find(([, share]) => (lot -= share) < 0) ?? source.at(-1)!)[0];
        settled = true;
      }
      const [x, y] = kin ?? [p.across, p.below];
      const frame = kin ? this.frame(home, year) : null;
      // Hardly ever needed: nobody fits nearby, so anywhere.
      const [u, v] = again > 16 ? [luck(SIDE_X), luck(SIDE_Y)] : settled
        ? [this.cradle(c, 0) + (luck(SIDE_X) - 0.5) * CRADLE, this.cradle(c, 1) + (luck(SIDE_Y) - 0.5) * CRADLE]
        : this.target(x, y, home === c ? kind : ANYWHERE, home, c, p.born, frame ? this.kinIn(p.born, home) : people.aliveIn(p.born, home), luck(SIDE_X), luck(SIDE_Y));
      const mother = this.around(home, year, frame ? this.place(frame, u) : u, frame ? this.place(frame, v) : v, i, p.born < MODERN ? CHOICE : 1, fits);
      if (mother) return mother;
    }
    return null;
  }

  /** Where the founders of a region had lived in the one they came from. */
  private cradle(c: number, side: number): number {
    return CRADLE / 2 + (1 - CRADLE) * chance(300 + c, 0, 0, 60 + side + this.history);
  }

  private target(x: number, y: number, kind: number, home: number, c: number, born: number, among: number, lx: number, ly: number): [number, number] {
    const reach = this.reach(born, among);
    if (kind !== HOME) {
      const [dx, dy] = this.shift(kind, c, home, Math.floor(born / SLOT), reach);
      [x, y] = [wrap(x + dx), wrap(y + dy)];
    }
    return [fold(x + (2 * lx - 1) * reach), fold(y + (2 * ly - 1) * reach)];
  }

  /** About when a woman's partner was born. */
  private partnerBorn(w: Id, her: Person, series: number, order: number): number {
    const at = PARTNER + series + order * 10;
    return her.born - 3 + (this.lot(w, at + 3) + this.lot(w, at + 4) - 1) * 8;
  }

  /** Which of a woman's lists of partners it is: those from her region or from another, of the clans or anyone. */
  private series(w: Id, home: number, clan: boolean): number {
    return (home === w.c ? 0 : ELSEWHERE) + (clan ? CLAN : 0);
  }

  /** A woman's partners, in order. The next one counts only when those before him have died. */
  private partner(w: Id, her: Person, home: number, clan: boolean, order: number): Id | null {
    const { people } = this;
    const series = this.series(w, home, clan);
    const lot = (purpose: number) => this.lot(w, PARTNER + series + order * 10 + purpose);
    const kind = this.partnerKind(w, home, series, order);
    const frame = clan ? this.frame(home, her.born, true) : null;
    const [x, y] = [her.across, her.below].map((v) => (frame ? this.toClans(frame, v) : v));
    const among = frame ? this.kinIn(her.born, home, this.descent.clans) : people.aliveIn(her.born, home);
    const [u, v] = clan && order >= WIDER ? [lot(1), lot(2)] : this.target(x, y, kind, home, w.c, her.born, among, lot(1), lot(2));
    const year = this.partnerBorn(w, her, series, order);
    const parent = this.mother(w);
    return this.around(home, year, frame ? this.place(frame, u) : u, frame ? this.place(frame, v) : v, w.i, CHOICE, (m) => {
      if (this.isFemale(m) || people.age(m) < 20) return false;
      const his = people.person(m);
      if (his.born <= her.born - 25 || his.born >= her.born + 6) return false;
      return (!clan || !!this.kinPlace(m.c, his, true)) && !(parent && same(this.mother(m), parent));
    });
  }
  private partnerKind(w: Id, home: number, series: number, order: number): number {
    if (home !== w.c) return ANYWHERE;
    const at = this.lot(w, PARTNER + series + order * 10);
    return at < 2 * FAR ? ANYWHERE : at < 2 * FAR + 2 * NEAR ? VILLAGES : HOME;
  }

  /**
   * The region of someone's father. As often as possible it is the mother's, but fathers from each region have the share
   * that descent.json gives them. All children of a woman draw the same lot, and so do her neighbours (`together`), so
   * that whole groups can be passed over when a man's children are looked for.
   */
  private fatherFrom(id: Id, w: Id): number {
    const lot = this.apart(w.c, w.k, Math.floor(w.i / TEN[this.together(w.c, w.k)]));
    return this.fathersBy(id.c, id.k, this.isFemale(id) ? 0 : 1, w.c).find((way) => lot < way.upTo)?.from ?? w.c;
  }
  private apart(c: number, k: number, group: number): number {
    return chance(c, k, group, APART + this.draw);
  }
  /**
   * For people of a region, period and sex whose mother lived in `from`: where the father lived, as running totals of the
   * lot. What comes after the last is the mother's region.
   */
  private fathersBy(c: number, k: number, sex: number, from: number): Way[] {
    if (this.people.periods[k] >= TOGETHER) return [];
    const key = ((c * 64 + from) * 512 + k) * 2 + sex;
    const known = this.fatherWays.get(key);
    if (known) return known;
    const [mothers, fathers] = [this.descent.ways[sex][c][k], this.descent.paternal[c][k]];
    const share = (ways: Way[], other: number) => {
      if (other === c) return 1 - (ways.at(-1)?.upTo ?? 0);
      const at = ways.findIndex((way) => way.from === other);
      return at < 0 ? 0 : ways[at].upTo - (ways[at - 1]?.upTo ?? 0);
    };
    const hers = share(mothers, from);
    const out: Way[] = [];
    // The first people of a region came as couples.
    if (hers > 0) {
      const stay = Math.min(1, share(fathers, from) / hers);
      const more = [c, ...fathers.map((way) => way.from)].map((other) => ({ other, more: Math.max(0, share(fathers, other) - share(mothers, other)) })).filter((v) => v.more > 0);
      const all = more.reduce((sum, v) => sum + v.more, 0);
      if (stay < 1) out.push({ from, upTo: stay });
      if (stay < 1) for (const v of more) out.push({ from: v.other, upTo: out.at(-1)!.upTo + ((1 - stay) * v.more) / all });
    }
    this.fatherWays.set(key, out);
    return out;
  }
  /** The lots with which women of a region and period may have had children in their own region with men of another. */
  private lotsWith(c: number, k: number, men: number): [number, number][] {
    const { periods } = this.people;
    const lots: [number, number][] = [];
    for (let at = k; at < periods.length - 1 && periods[at] <= periods[k + 1] + OLDEST && periods[at] < TOGETHER; at++) {
      for (const sex of [0, 1]) {
        const ways = this.fathersBy(c, at, sex, c);
        ways.forEach((way, n) => way.from === men && lots.push([n ? ways[n - 1].upTo : 0, way.upTo]));
      }
    }
    return lots;
  }

  father(id: Id): Id | null {
    const w = this.mother(id);
    if (!w) return null;
    const { people } = this;
    const p = people.person(id);
    const conceived = p.born - 0.75;
    const her = people.person(w);
    const from = this.fatherFrom(id, w);
    const clan = !this.isFemale(id) && !!this.kinPlace(id.c, p, true);
    for (const home of from === w.c ? [w.c] : [from, w.c]) {
      // Where everyone is of the clans, there is one list of partners.
      const narrow = clan && this.frame(home, her.born, true).side < 1;
      for (let order = 0; order < PARTNERS; order++) {
        const m = this.partner(w, her, home, narrow, order);
        if (!m) continue;
        const his = people.person(m);
        if (conceived - his.born >= YOUNGEST && conceived <= his.born + his.age) return m;
      }
      const last = narrow ? this.anyOfClans(id, w, home, conceived) : null;
      if (last) return last;
    }
    return null;
  }

  /** Hardly ever needed: where the clans are very few, one by lot of all who could be the father. */
  private anyOfClans(id: Id, w: Id, home: number, conceived: number): Id | null {
    const { people } = this;
    const [from, to] = [Math.max(people.start, conceived - 60), conceived - YOUNGEST];
    if (to <= from) return null;
    const parent = this.mother(w);
    let [best, least] = [null as Id | null, 2];
    const her = people.person(w);
    const test = (m: Id) => {
      const lot = chance(m.c * 256 + m.k, id.i % 1_000_003, m.i, CLAN + this.draw);
      if (lot >= least || this.isFemale(m)) return;
      const his = people.person(m);
      if (conceived - his.born < YOUNGEST || conceived > his.born + his.age || !this.kinPlace(home, his, true)) return;
      if (!(parent && same(this.mother(m), parent))) [best, least] = [m, lot];
    };
    // Among the 20,000 nearest to her. Each period has patches of its own.
    for (let k = people.periodOf(from); k <= people.periodOf(to); k++) {
      const [a, b] = [Math.max(from, people.periods[k]), Math.min(to, people.periods[k + 1] - 1e-6)];
      const frame = this.frame(home, a, true);
      const reach = Math.min(0.5, Math.sqrt(20_000 / Math.max(1, this.kinIn(a, home, this.descent.clans))) / 2);
      this.born(home, a, b, this.patchesIn(home, a, b, this.toClans(frame, her.across), this.toClans(frame, her.below), reach, true), test);
    }
    return best;
  }

  // ---- The other way round ----

  /** Spans around a value from 0 to 1. They run on past the edges. */
  private sides(v: number, reach: number): [number, number][] {
    if (reach >= 0.5) return [[0, 1]];
    const [a, b] = [v - reach, v + reach];
    return a < 0 ? [[0, b], [a + 1, 1]] : b > 1 ? [[a, 1], [0, b - 1]] : [[a, b]];
  }

  /** Everyone born in a region in some years and in the boxes (across from and to, then below); if `mother` is given, only groups who moved there from that region, and if `men` is, only women who may have had children with men from there. */
  private born(c: number, from: number, to: number, boxes: Boxes, emit: (id: Id) => void, mother = -1, men = -1) {
    const { people } = this;
    for (let k = people.periodOf(from); k <= people.periodOf(to); k++) {
      const n = people.births[c][k];
      if (!n) continue;
      const lots = men < 0 ? [] : this.lotsWith(c, k, men);
      if (men >= 0 && !lots.length) continue;
      const [a, b] = [people.periods[k], people.periods[k + 1]];
      // Only two boxes can hold the same person.
      const seen = boxes.length > 1 ? new Set<number>() : null;
      for (const box of boxes) {
        const level = mother < 0 && men < 0 ? 0 : this.together(c, k);
        marksIn(n, level, [(from - a) / (b - a), (to - a) / (b - a), ...box], (mark) => {
          if (seen?.has(mark)) return;
          seen?.add(mark);
          if (mother < 0 && men < 0) emit({ c, k, i: mark });
          else if (men >= 0 ? lots.some(([low, high]) => this.apart(c, k, mark) >= low && this.apart(c, k, mark) < high) : [0, 1].some((sex) => this.abroad({ c, k }, sex, mark) === mother)) {
            for (let i = mark * TEN[level]; i < Math.min(n, (mark + 1) * TEN[level]); i++) emit({ c, k, i });
          }
        });
      }
    }
  }
  private near(x: number, y: number, reach: number): Boxes {
    return this.sides(x, reach).flatMap((a) => this.sides(y, reach).map((b): Boxes[number] => [...a, ...b]));
  }
  /** Where in the region the kin around a place among them lived, in some years of one period. */
  private patchesIn(c: number, from: number, to: number, x: number, y: number, reach: number, clans = false): Boxes {
    const frames = [this.frame(c, from, clans), this.frame(c, to, clans)];
    // Everyone is kin: one patch.
    if (frames.every((f) => f.side === 1)) return this.near(x, y, reach);
    const spans = (at: number) =>
      this.sides(at, reach).flatMap(([a, b]) => {
        const { n } = frames[0];
        const list: [number, number][] = [];
        for (let square = Math.floor(a * n); square < Math.min(n, b * n); square++) {
          const [low, high] = [Math.max(a, square / n), Math.min(b, (square + 1) / n - 1e-9)];
          if (high < low) continue;
          list.push([Math.min(...frames.map((f) => this.place(f, low))), Math.max(...frames.map((f) => this.place(f, high)))]);
        }
        return list;
      });
    const below = spans(y);
    return spans(x).flatMap((a) => below.map((b): Boxes[number] => [...a, ...b]));
  }

  /** How far from the point someone may be found, as a share of the region. */
  private slack(c: number, year: number, choice = 1): number {
    const { people } = this;
    const k = people.periodOf(year);
    // Lives were short, so that more people have to be tried.
    const tries = (8 + 28 * clamp((1900 - year) / 200, 0, 1)) * choice ** 0.7;
    return 1.6 * Math.cbrt(tries / Math.max(people.births[c][k], 1));
  }

  /** Oldest first. */
  children(id: Id): Id[] {
    const { people } = this;
    const found = this.isFemale(id) ? this.childrenOfWoman(id) : this.childrenOfMan(id);
    return found.sort((a, b) => people.person(a).born - people.person(b).born);
  }

  private childrenOfWoman(w: Id): Id[] {
    const { people } = this;
    const her = people.person(w);
    const [from, to] = [her.born + YOUNGEST, Math.min(her.born + Math.min(OLDEST, her.age), people.end - 0.001)];
    if (to <= from) return [];
    const found: Id[] = [];
    const seen = new Set<number>();
    const choice = her.born < MODERN ? CHOICE : 1;
    const spread = 2.2 * this.slack(w.c, her.born, choice) * this.length(her.born);
    const test = (p: Id) => {
      // The quickest test first: did they look for a mother born at about this time?
      const gap = YOUNGEST + (this.luck(p, GAP_A) + this.luck(p, GAP_B)) * 13;
      if (her.born + gap < people.periods[p.k] - spread || her.born + gap > people.periods[p.k + 1] + spread) return;
      const { born } = people.person(p);
      if (born < from || born > to || Math.abs(born - gap - her.born) > spread) return;
      const key = this.key(p);
      if (seen.has(key)) return;
      seen.add(key);
      if (same(this.mother(p), w)) found.push(p);
    };
    const slack = this.slack(w.c, her.born, choice);
    const frame = this.frame(w.c, her.born);
    const kin = this.kinPlace(w.c, her);
    for (const c of [w.c, ...this.descent.reached[w.c].filter((other) => other !== w.c)]) {
      const settlers = c !== w.c && from < this.descent.regions[c].start + SETTLING;
      // One piece per direction of moving and per period, so that each has one size of neighbourhood and one set of patches.
      const cuts = [from, to];
      for (let slot = Math.floor(from / SLOT) + 1; slot * SLOT < to; slot++) cuts.push(slot * SLOT);
      for (let k = people.periodOf(from) + 1; people.periods[k] < to; k++) cuts.push(people.periods[k]);
      cuts.sort((a, b) => a - b);
      for (let piece = 0; piece + 1 < cuts.length; piece++) {
        const [a, b] = [cuts[piece], cuts[piece + 1] - 1e-6];
        const k = people.periodOf(a);
        if (b <= a || !people.births[c][k]) continue;
        const usual = c === w.c || this.descent.ways.some((ways) => ways[c][k].some((v) => v.from === w.c));
        if (!settlers && !usual) continue;
        if (settlers) {
          this.born(c, a, b, [[0, 1, 0, 1]], test);
          continue;
        }
        for (const kind of c === w.c ? [HOME, VILLAGES, ANYWHERE] : [ANYWHERE]) {
          const look = (p: Id) => {
            // Cheap tests first: there may be a million people to go through.
            if (c === w.c && this.kindOf(p) !== kind) return;
            const way = this.way(p);
            if (way.kind === kind && way.from === w.c) test(p);
          };
          const middle = (a + b) / 2;
          const slot = Math.floor(middle / SLOT);
          // Children who are kin looked for her among the kin, others in the whole region.
          if (kin) {
            const reach = this.reach(middle, this.kinIn(middle, w.c));
            const [dx, dy] = this.shift(kind, c, w.c, slot, reach);
            // Moving by some villages depends on the size of a village, which changes a little from year to year.
            const wide = reach * (kind === VILLAGES ? 1.1 : 1.02) + slack / frame.side;
            this.born(c, a, b, this.patchesIn(c, a, b, wrap(kin[0] - dx), wrap(kin[1] - dy), wide), look, c === w.c ? -1 : w.c);
          }
          if (!kin || frame.side < 1 || this.frame(c, middle).side < 1) {
            const reach = this.reach(middle, people.aliveIn(middle, w.c));
            const [dx, dy] = this.shift(kind, c, w.c, slot, reach);
            this.born(c, a, b, this.near(wrap(her.across - dx), wrap(her.below - dy), reach * (kind === VILLAGES ? 1.1 : 1.02) + slack), look, c === w.c ? -1 : w.c);
          }
        }
      }
    }
    return found;
  }

  private childrenOfMan(m: Id): Id[] {
    const { people } = this;
    const his = people.person(m);
    if (his.age < YOUNGEST) return [];
    const found: Id[] = [];
    const spread = 2.2 * this.slack(m.c, his.born, CHOICE) * this.length(his.born);
    const [from, to] = [Math.max(people.start, his.born - 5 - spread), Math.min(people.end - 0.001, his.born + 11 + spread)];
    const slack = this.slack(m.c, his.born, CHOICE);
    const seen = new Set<number>();
    const known = new Set<number>();
    const place = this.kinPlace(m.c, his, true);
    const look = (w: Id, series: number, clan: boolean) => {
      if (!this.isFemale(w) || people.age(w) < YOUNGEST) return;
      const key = this.key(w);
      if (seen.has(key)) return;
      const her = people.person(w);
      let theirs = false;
      for (let order = 0; order < 6 && !theirs; order++) {
        // The quickest test first, as above.
        if (Math.abs(this.partnerBorn(w, her, series, order) - his.born) <= spread) theirs = same(this.partner(w, her, m.c, clan, order), m);
      }
      if (!theirs) return;
      seen.add(key);
      found.push(...this.childrenOfWoman(w).filter((p) => !known.has(this.key(p)) && same(this.father(p), m)));
    };
    for (const c of [m.c, ...this.descent.mates[m.c].filter((other) => other !== m.c)]) {
      if (c !== m.c) {
        this.childrenAtHis(m, his, c, from, to, (p) => {
          const { born } = people.person(p);
          if (born - his.born < YOUNGEST || born - 0.75 > his.born + his.age || known.has(this.key(p)) || !same(this.father(p), m)) return;
          if (found.some((q) => same(q, p))) return;
          known.add(this.key(p));
          found.push(p);
        });
      }
      const cuts = [from, to];
      for (let slot = Math.floor(from / SLOT) + 1; slot * SLOT < to; slot++) cuts.push(slot * SLOT);
      for (let k = people.periodOf(from) + 1; people.periods[k] < to; k++) cuts.push(people.periods[k]);
      cuts.sort((a, b) => a - b);
      for (let piece = 0; piece + 1 < cuts.length; piece++) {
        const [a, b] = [cuts[piece], cuts[piece + 1] - 1e-6];
        const middle = (a + b) / 2;
        if (b <= a || !people.births[c][people.periodOf(a)] || (c !== m.c && !this.pairs(c, m.c, a, b + OLDEST))) continue;
        for (const kind of c === m.c ? [HOME, VILLAGES, ANYWHERE] : [ANYWHERE]) {
          const wide = kind === VILLAGES ? 1.1 : 1.02;
          const search = (x: number, y: number, among: number, more: number): Boxes => {
            const reach = this.reach(middle, among);
            const [dx, dy] = this.shift(kind, c, m.c, Math.floor(middle / SLOT), reach);
            return this.near(wrap(x - dx), wrap(y - dy), reach * wide + more);
          };
          this.born(c, a, b, search(his.across, his.below, people.aliveIn(middle, m.c), slack), (w) => look(w, this.series(w, m.c, false), false), -1, c === m.c ? -1 : m.c);
          const frame = this.frame(m.c, middle, true);
          if (!place || frame.side === 1) continue;
          // Her place leads to one among the clans, and he was found near that.
          const boxes = search(...place, this.kinIn(middle, m.c, this.descent.clans), slack / frame.side)
            .flatMap(([w, e, s, n]) => this.fromClans(frame, [w, e]).flatMap((a) => this.fromClans(frame, [s, n]).map((b): Boxes[number] => [...a, ...b])));
          this.born(c, a, b, boxes.length > 60 ? [[0, 1, 0, 1]] : boxes, (w) => look(w, this.series(w, m.c, true), true), -1, c === m.c ? -1 : m.c);
        }
      }
    }
    return found;
  }
  /** Children born in a man's own region to mothers from another, found from where he lived by way of her. */
  private childrenAtHis(m: Id, his: Person, c: number, from: number, to: number, emit: (id: Id) => void) {
    const { people } = this;
    const last = Math.min(to + OLDEST, TOGETHER, people.end - 0.001);
    let some = false;
    for (let k = people.periodOf(from); k < people.periods.length - 1 && people.periods[k] < last; k++) {
      for (const sex of [0, 1]) some ||= this.fathersBy(m.c, k, sex, c).some((way) => way.from === m.c);
    }
    if (!some) return;
    const slots = (a: number, b: number) => Array.from({ length: Math.floor(b / SLOT) - Math.floor(a / SLOT) + 1 }, (_, n) => {
      const slot = Math.floor(a / SLOT) + n;
      return { slot, a: Math.max(a, slot * SLOT), b: Math.min(b, (slot + 1) * SLOT - 1e-6) };
    });
    for (const hers of slots(from, to)) {
      for (const child of slots(hers.a + YOUNGEST, Math.min(last, hers.b + OLDEST))) {
        if (child.b <= child.a) continue;
        const [then, born] = [(hers.a + hers.b) / 2, (child.a + child.b) / 2];
        const [one, two] = [this.reach(then, people.aliveIn(then, m.c)), this.reach(born, people.aliveIn(born, c))];
        const [ax, ay] = this.shift(ANYWHERE, c, m.c, hers.slot, one);
        const [bx, by] = this.shift(ANYWHERE, m.c, c, child.slot, two);
        // Where only some are kin or of the clans, places do not lead straight to each other.
        const narrow = [this.frame(m.c, born), this.frame(m.c, then, true)].some((f) => f.side < 1);
        const wide = narrow ? 0.5 : 1.05 * (one + two) + this.slack(m.c, then, CHOICE) + this.slack(c, then, CHOICE);
        this.born(m.c, child.a, child.b, this.near(wrap(his.across - ax - bx), wrap(his.below - ay - by), wide), emit, c);
      }
    }
  }
  /** Whether women of a region had children with men of another in some years. */
  private pairs(women: number, men: number, from: number, to: number): boolean {
    const { periods } = this.people;
    for (let k = this.people.periodOf(from); k <= this.people.periodOf(Math.min(to, this.people.end - 1)) && periods[k] < TOGETHER; k++) {
      if (this.descent.paternal[women][k].some((way) => way.from === men)) return true;
    }
    return false;
  }

  /** Length of the period around a year. */
  private length(year: number): number {
    const k = this.people.periodOf(year);
    return this.people.periods[k + 1] - this.people.periods[k];
  }

  /** Those with the same mother or the same father, oldest first. */
  siblings(id: Id): Id[] {
    const [mother, father] = [this.mother(id), this.father(id)];
    const all = [...(mother ? this.children(mother) : []), ...(father ? this.children(father) : [])];
    const seen = new Set([this.key(id)]);
    return all
      .filter((p) => !seen.has(this.key(p)) && seen.add(this.key(p)))
      .sort((a, b) => this.people.person(a).born - this.people.person(b).born);
  }

  /** Mother, grandmother and so on, to the first whose own mother lived before the simulation starts. */
  motherLine(id: Id): Id[] {
    const line = [id];
    for (let at = this.mother(id); at; at = this.mother(at)) line.push(at);
    return line;
  }
  /** Father, grandfather and so on, in the same way. */
  fatherLine(id: Id): Id[] {
    const line = [id];
    for (let at = this.father(id); at; at = this.father(at)) line.push(at);
    return line;
  }
}
