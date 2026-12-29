import { curveAt } from './hilbert.ts';
import { marksIn } from './marks.ts';
import type { Descent } from './descent.ts';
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
 */
/** Years after a region was settled in which mothers may still be found where its people came from, if someone looks in vain. */
const SETTLING = 60;
/** How much of the region they came from the founders had lived in, along each side. */
const CRADLE = 0.3;
/** People in a patch of kin, at least. */
const PATCH = 1500;
/** Which of the possible histories this is. Picked for its fit to data/descent/targets.csv; see data/FORMAT.md. */
export const HISTORY = 18;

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

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const fold = (v: number) => (v < 0 ? -v : v >= 1 ? 1.999999999 - v : v);
const wrap = (v: number) => v - Math.floor(v);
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
  private readonly patches: number[][];
  private readonly groups: number[][];
  private readonly mothers = new Map<number, Id | null>();

  constructor(people: People, descent: Descent, history = HISTORY) {
    this.people = people;
    this.descent = descent;
    this.history = history * OTHER;
    this.groups = people.births.map((list) => list.map((n) => (n ? clamp(Math.floor(Math.log10(n / 3000)), 0, 3) : 0)));
    this.patches = descent.kin.map((kin) =>
      people.births[0].map((_, k) => 2 ** Math.max(0, Math.floor(Math.log2(Math.max(1, Math.min(kin[k] || Infinity, kin[k + 1])) / PATCH) / 2))),
    );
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
  private kinIn(year: number, c: number): number {
    const { periods } = this.people;
    const k = this.people.periodOf(year);
    const t = clamp((year - periods[k]) / (periods[k + 1] - periods[k]), 0, 1);
    return this.descent.kin[c][k] + t * (this.descent.kin[c][k + 1] - this.descent.kin[c][k]);
  }

  private frame(c: number, year: number): Frame {
    const alive = this.people.aliveIn(year, c);
    const share = alive > 0 ? this.kinIn(year, c) / alive : 1;
    return { n: this.patches[c][this.people.periodOf(year)], side: share > 0.999 ? 1 : Math.sqrt(share) };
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

  private kinPlace(c: number, p: Person): [number, number] | null {
    const frame = this.frame(c, p.born);
    const [u, v] = [this.among(frame, p.across), this.among(frame, p.below)];
    return u === null || v === null ? null : [u, v];
  }
  isKin(id: Id): boolean {
    return !!this.kinPlace(id.c, this.people.person(id));
  }

  private luck({ c, k, i }: Id, purpose: number): number {
    return chance(c, k, i, purpose + this.history);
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
  private partnerBorn(w: Id, her: Person, order: number): number {
    const at = PARTNER + order * 10;
    return her.born - 3 + (this.luck(w, at + 3) + this.luck(w, at + 4) - 1) * 8;
  }

  /** A woman's partners, in order. The next one counts only when those before him have died. */
  private partner(w: Id, her: Person, order: number): Id | null {
    const { people } = this;
    const { c, i } = w;
    const luck = (purpose: number) => this.luck(w, PARTNER + order * 10 + purpose);
    const at = luck(0);
    const kind = at < 2 * FAR ? ANYWHERE : at < 2 * FAR + 2 * NEAR ? VILLAGES : HOME;
    const [x, y] = this.target(her.across, her.below, kind, c, c, her.born, people.aliveIn(her.born, c), luck(1), luck(2));
    const year = this.partnerBorn(w, her, order);
    const parent = this.mother(w);
    return this.around(c, year, x, y, i, CHOICE, (m) => {
      if (this.isFemale(m) || people.age(m) < 20) return false;
      const { born } = people.person(m);
      return born > her.born - 25 && born < her.born + 6 && !(parent && same(this.mother(m), parent));
    });
  }

  father(id: Id): Id | null {
    const w = this.mother(id);
    if (!w) return null;
    const { people } = this;
    const conceived = people.person(id).born - 0.75;
    const her = people.person(w);
    for (let order = 0; order < PARTNERS; order++) {
      const m = this.partner(w, her, order);
      if (!m) continue;
      const his = people.person(m);
      if (conceived - his.born >= YOUNGEST && conceived <= his.born + his.age) return m;
    }
    return null;
  }

  // ---- The other way round ----

  /** Spans around a value from 0 to 1. They run on past the edges. */
  private sides(v: number, reach: number): [number, number][] {
    if (reach >= 0.5) return [[0, 1]];
    const [a, b] = [v - reach, v + reach];
    return a < 0 ? [[0, b], [a + 1, 1]] : b > 1 ? [[a, 1], [0, b - 1]] : [[a, b]];
  }

  /** Everyone born in a region in some years and in the boxes (across from and to, then below); if `mother` is given, only groups who moved there from that region. */
  private born(c: number, from: number, to: number, boxes: Boxes, emit: (id: Id) => void, mother = -1) {
    const { people } = this;
    for (let k = people.periodOf(from); k <= people.periodOf(to); k++) {
      const n = people.births[c][k];
      if (!n) continue;
      const [a, b] = [people.periods[k], people.periods[k + 1]];
      // Only two boxes can hold the same person.
      const seen = boxes.length > 1 ? new Set<number>() : null;
      for (const box of boxes) {
        const level = mother < 0 ? 0 : this.together(c, k);
        marksIn(n, level, [(from - a) / (b - a), (to - a) / (b - a), ...box], (mark) => {
          if (seen?.has(mark)) return;
          seen?.add(mark);
          if (mother < 0) emit({ c, k, i: mark });
          else if ([0, 1].some((sex) => this.abroad({ c, k }, sex, mark) === mother)) {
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
  private patchesIn(c: number, from: number, to: number, x: number, y: number, reach: number): Boxes {
    const frames = [this.frame(c, from), this.frame(c, to)];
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
    for (let slot = Math.floor(from / SLOT); slot <= Math.floor(to / SLOT); slot++) {
      const [a, b] = [Math.max(from, slot * SLOT), Math.min(to, (slot + 1) * SLOT - 1e-6)];
      for (const kind of [HOME, VILLAGES, ANYWHERE]) {
        const reach = this.reach((a + b) / 2, people.aliveIn((a + b) / 2, m.c));
        const [dx, dy] = this.shift(kind, m.c, m.c, slot, reach);
        const wide = reach * (kind === VILLAGES ? 1.1 : 1.02) + slack;
        this.born(m.c, a, b, this.near(wrap(his.across - dx), wrap(his.below - dy), wide), (w) => {
          if (!this.isFemale(w) || people.age(w) < YOUNGEST) return;
          const her = people.person(w);
          let theirs = false;
          for (let order = 0; order < 6 && !theirs; order++) {
            // The quickest test first, as above.
            if (Math.abs(this.partnerBorn(w, her, order) - his.born) <= spread) theirs = same(this.partner(w, her, order), m);
          }
          const key = this.key(w);
          if (!theirs || seen.has(key)) return;
          seen.add(key);
          found.push(...this.childrenOfWoman(w).filter((p) => same(this.father(p), m)));
        });
      }
    }
    return found;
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
}
