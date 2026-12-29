import { curveAt } from './hilbert.ts';
import { marksIn } from './marks.ts';
import { chance, same, type Id, type People, type Person } from './people.ts';

/**
 * Parents and children, computed from the people themselves, so that any line can be followed without storing a tree.
 *
 * A child looks for its mother near a point: some years before its own birth, in its neighbourhood. She is the first
 * person around there who fits: a woman of 15 to 46 who was alive. Her partners are found in the same way, and the father
 * is the first of them alive at the time. So brothers and sisters share a mother, and a father unless he died.
 *
 * Everyone alive today descends from one small group in Africa ("the kin") that grows until, by KIN.all, it is
 * everybody. A mother of kin is always kin. Going back, the kin's villages merge until one is left, and there all
 * mother lines meet. Nobody is chosen to be Eve: she is the woman in whom they do.
 */
const KIN = { few: -156_000, all: -56_000, size: 260, x: 0.62, y: 0.4 };

/** Where the first people of a continent came from, in the order of `continents` in population.json. As in `tree.ts`. */
const SOURCE = [0, 0, 1, 1, 3, 1];
const [AFRICA, ASIA, EUROPE, NORTH, SOUTH, OCEANIA] = [0, 1, 2, 3, 4, 5];
/**
 * Through which part of that continent they left, from west (0) to east (1): Egypt, the Near East, Siberia and so on.
 */
const GATE = [0.5, 0.88, 0.06, 0.9, 0.5, 0.92];
/** Years after the first births on a continent in which mothers may still be found on the one before it. */
const SETTLING = 60;
/** Both Americas have their first births in the same period. Until this year the mothers of the south lived in the north. */
const SOUTHWARD = -12_500;
/** A thin exchange between neighbouring continents at all times: from, to, share of those born. A rough guess. */
const EXCHANGE: [number, number, number][] = [
  [AFRICA, ASIA, 0.00004], [ASIA, AFRICA, 0.00004], [EUROPE, ASIA, 0.00004], [ASIA, EUROPE, 0.0001], [AFRICA, EUROPE, 0.00002],
  [NORTH, SOUTH, 0.00005], [SOUTH, NORTH, 0.00005], [ASIA, OCEANIA, 0.00004],
];

export const YOUNGEST = 15;
export const OLDEST = 46;
/** Those who move a few villages on, and those who may end up anywhere on their continent. */
const NEAR = 0.12;
const FAR = 0.0012;
/** Everyone who moves far within so many years moves in the same direction, so that children can be found again. */
const SLOT = 25;
/** How many people around the point to try. */
const STEPS = 400;
const PARTNERS = 40;
/** From how many people a parent is drawn. Taking the first who fits would give some of them a great many children. */
const CHOICE = 4;
/** Since then most women grow up, families are smaller, and the first who fits is good enough. */
const MODERN = 1700;

/** Purposes for `chance`. Those below 30 belong to people.ts. */
const [SEX, WAY, GAP_A, GAP_B, SIDE_X, SIDE_Y] = [30, 31, 32, 33, 34, 35];
const AGAIN = 100;
const PARTNER = 200;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const fold = (v: number) => (v < 0 ? -v : v >= 1 ? 1.999999999 - v : v);
const wrap = (v: number) => v - Math.floor(v);
const HOME = 0;
const VILLAGES = 1;
const ANYWHERE = 2;

type Spot = { x: number; y: number; w: number; h: number };

export class Families {
  readonly people: People;
  private readonly first: number[];
  /** Per continent: until when people born there may have come from the one before it. */
  private readonly settled: number[];
  /** Per continent and period: shares of those born who came from each other continent, as running totals. */
  private readonly ways: { from: number; upTo: number }[][][];
  private readonly mothers = new Map<number, Id | null>();

  constructor(people: People, moved: number[][]) {
    this.people = people;
    this.first = people.births.map((b) => b.findIndex((n) => n > 0));
    this.settled = this.first.map((k, c) => (c === SOUTH ? SOUTHWARD : people.periods[k] + SETTLING));
    this.ways = people.births.map((births) => births.map(() => []));
    const shares = new Map<string, number>();
    for (const [from, to, share] of EXCHANGE) {
      people.births[to].forEach((n, k) => n && k > this.first[to] && shares.set(`${to} ${k} ${from}`, share));
    }
    for (const [k, from, to, n] of moved) {
      const key = `${to} ${k} ${from}`;
      shares.set(key, (shares.get(key) ?? 0) + n / people.births[to][k]);
    }
    for (const [key, share] of [...shares].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const [to, k, from] = key.split(' ').map(Number);
      if (!people.births[from][k]) continue;
      const list = this.ways[to][k];
      list.push({ from, upTo: (list.at(-1)?.upTo ?? 0) + share });
    }
  }

  isFemale({ c, k, i }: Id): boolean {
    return chance(c, k, i, SEX) < 0.49;
  }

  /** One number per person. */
  key({ c, k, i }: Id): number {
    return (c * 256 + k) * 4294967296 + i;
  }

  // ---- The kin of Eve ----

  /** The kin's share of Africa, along each side. */
  private kinSide(year: number): number {
    if (year >= KIN.all) return 1;
    const all = this.people.aliveIn(KIN.all, AFRICA);
    const t = clamp((year - KIN.few) / (KIN.all - KIN.few), 0, 1);
    return Math.sqrt((KIN.size * (all / KIN.size) ** t) / this.people.aliveIn(year, AFRICA));
  }

  /** Where someone stands among the kin, both 0 to 1, or null if they are not kin. */
  private kinPlace(c: number, p: Person): [number, number] | null {
    if (p.born >= KIN.all) return [p.across, p.below];
    if (c !== AFRICA) return null;
    const side = this.kinSide(p.born);
    const u = (p.across - KIN.x * (1 - side)) / side;
    const v = (p.below - KIN.y * (1 - side)) / side;
    return u >= 0 && u < 1 && v >= 0 && v < 1 ? [u, v] : null;
  }
  isKin(id: Id): boolean {
    return !!this.kinPlace(id.c, this.people.person(id));
  }

  /** The kin's village around a place. Villages split in two as the kin grow, each in its own time. */
  private village(year: number, u: number, v: number): Spot {
    const side = this.kinSide(year);
    let alive = side * side * this.people.aliveIn(year, AFRICA);
    const spot = { x: 0, y: 0, w: 1, h: 1 };
    for (let depth = 0, name = 1; depth < 40; depth++) {
      if (alive < KIN.size * 2 * (0.75 + 0.7 * chance(7, depth, name, SEX))) break;
      alive /= 2;
      name *= 2;
      if (depth % 2) {
        spot.h /= 2;
        if (v >= spot.y + spot.h) [spot.y, name] = [spot.y + spot.h, name + 1];
      } else {
        spot.w /= 2;
        if (u >= spot.x + spot.w) [spot.x, name] = [spot.x + spot.w, name + 1];
      }
    }
    return spot;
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
      const lot = choice > 1 ? chance(c * 256 + k, looking % 1_000_003, i, PARTNER) : 0;
      if (lot < least) [best, least] = [id, lot];
      if (++seen === choice) break;
    }
    return best;
  }

  /** Half the width of a neighbourhood. It grew from a village to a town. */
  private reach(c: number, year: number): number {
    const { people } = this;
    const size = year < -5000 ? 250 : year < 1800 ? 250 * 6 ** ((year + 5000) / 6800) : 1500 * 20 ** clamp((year - 1800) / 200, 0, 1);
    return Math.min(0.5, Math.sqrt(size / Math.max(size, people.aliveIn(year, c))) / 2);
  }

  /** How far those who move go. The same for everyone in the same years, continent and direction. */
  private shift(kind: number, c: number, from: number, slot: number, reach: number): [number, number] {
    if (kind === HOME) return [0, 0];
    const size = kind === VILLAGES ? 8 * reach : 1;
    const seed = slot + 100_000;
    return [0, 1].map((side) => (chance(8 + c, from, seed, 40 + kind * 2 + side) - 0.5) * size) as [number, number];
  }

  /** Whether someone's mother lived nearby, further off, or on another continent. */
  private way(id: Id): { kind: number; from: number } {
    let at = chance(id.c, id.k, id.i, WAY);
    for (const { from, upTo } of this.ways[id.c][id.k]) if (at < upTo) return { kind: ANYWHERE, from };
    const abroad = this.ways[id.c][id.k].at(-1)?.upTo ?? 0;
    at -= abroad;
    return { kind: at < FAR ? ANYWHERE : at < FAR + NEAR ? VILLAGES : HOME, from: id.c };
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
    const { c, k, i } = id;
    const p = people.person(id);
    const kin = this.kinPlace(c, p);
    const inside = kin && p.born < KIN.all ? this.village(p.born, ...kin) : null;
    const { kind, from } = this.way(id);
    const fits = (w: Id) => {
      if (!this.isFemale(w)) return false;
      const age = people.age(w);
      if (age < YOUNGEST) return false;
      const her = people.person(w);
      const gap = p.born - her.born;
      if (gap < YOUNGEST || gap > OLDEST || gap > age) return false;
      if (!kin) return true;
      const place = this.kinPlace(w.c, her);
      if (!place) return false;
      if (!inside) return true;
      const [u, v] = [place[0] - inside.x, place[1] - inside.y];
      return u >= 0 && u < inside.w && v >= 0 && v < inside.h;
    };
    let home = from;
    for (let again = 0; again < 24; again++) {
      const luck = (purpose: number) => chance(c, k, i, purpose + (again ? AGAIN + 10 * again : 0));
      const year = p.born - YOUNGEST - (luck(GAP_A) + luck(GAP_B)) * 13;
      if (year < people.start) return null;
      // The first people on a continent came from another.
      let settled = c === SOUTH && home === c && p.born < SOUTHWARD;
      if (settled) home = NORTH;
      while (year < people.periods[this.first[home]] || (again > 12 && k === this.first[home])) {
        if (home === AFRICA) break;
        home = SOURCE[home];
        settled = true;
      }
      let [x, y] = [p.across, p.below];
      if (inside) {
        const side = this.kinSide(year);
        x = KIN.x * (1 - side) + side * (inside.x + inside.w * luck(SIDE_X));
        y = KIN.y * (1 - side) + side * (inside.y + inside.h * luck(SIDE_Y));
      } else if (settled) {
        [x, y] = [fold(GATE[c] + (luck(SIDE_X) - 0.5) * 0.16), luck(SIDE_Y)];
      } else {
        [x, y] = this.target(x, y, home === c ? kind : ANYWHERE, home, c, p.born, luck(SIDE_X), luck(SIDE_Y));
      }
      const mother = this.around(home, year, x, y, i, p.born < MODERN ? CHOICE : 1, fits);
      if (mother) return mother;
    }
    return null;
  }

  private target(x: number, y: number, kind: number, home: number, c: number, born: number, lx: number, ly: number): [number, number] {
    const reach = this.reach(home, born);
    if (kind !== HOME) {
      const [dx, dy] = this.shift(kind, c, home, Math.floor(born / SLOT), reach);
      [x, y] = [wrap(x + dx), wrap(y + dy)];
    }
    return [fold(x + (2 * lx - 1) * reach), fold(y + (2 * ly - 1) * reach)];
  }

  /** About when a woman's partner was born. */
  private partnerBorn({ c, k, i }: Id, her: Person, order: number): number {
    const at = PARTNER + order * 10;
    return her.born - 3 + (chance(c, k, i, at + 3) + chance(c, k, i, at + 4) - 1) * 8;
  }

  /** A woman's partners, in order. The next one counts only when those before him have died. */
  private partner(w: Id, her: Person, order: number): Id | null {
    const { people } = this;
    const { c, k, i } = w;
    const luck = (purpose: number) => chance(c, k, i, PARTNER + order * 10 + purpose);
    const at = luck(0);
    const kind = at < 2 * FAR ? ANYWHERE : at < 2 * FAR + 2 * NEAR ? VILLAGES : HOME;
    const [x, y] = this.target(her.across, her.below, kind, c, c, her.born, luck(1), luck(2));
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

  /** Everyone born on a continent in some years and near a place. Boxes run on past the edges. */
  private born(c: number, from: number, to: number, x: number, y: number, reach: number, emit: (id: Id) => void) {
    const { people } = this;
    const sides = (v: number): [number, number][] => {
      if (reach >= 0.5) return [[0, 1]];
      const [a, b] = [v - reach, v + reach];
      return a < 0 ? [[0, b], [a + 1, 1]] : b > 1 ? [[a, 1], [0, b - 1]] : [[a, b]];
    };
    for (let k = people.periodOf(from); k <= people.periodOf(to); k++) {
      const n = people.births[c][k];
      if (!n) continue;
      const [a, b] = [people.periods[k], people.periods[k + 1]];
      const [across, below] = [sides(x), sides(y)];
      // Only two boxes can hold the same person.
      const seen = across.length * below.length > 1 ? new Set<number>() : null;
      for (const [x0, x1] of across) {
        for (const [y0, y1] of below) {
          marksIn(n, 0, [(from - a) / (b - a), (to - a) / (b - a), x0, x1, y0, y1], (i) => {
            if (seen?.has(i)) return;
            seen?.add(i);
            emit({ c, k, i });
          });
        }
      }
    }
  }

  /** How far from the point someone may be found, as a share of the continent. */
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
      const gap = YOUNGEST + (chance(p.c, p.k, p.i, GAP_A) + chance(p.c, p.k, p.i, GAP_B)) * 13;
      const { born } = people.person(p);
      if (born < from || born > to || Math.abs(born - gap - her.born) > spread) return;
      const key = this.key(p);
      if (seen.has(key)) return;
      seen.add(key);
      if (same(this.mother(p), w)) found.push(p);
    };
    const kin = this.kinPlace(w.c, her);
    if (kin && from < KIN.all) {
      // Her village, which may have been larger or split while she lived there.
      const village = this.village(from, ...kin);
      const side = this.kinSide(to);
      const x = KIN.x * (1 - side) + side * (village.x + village.w / 2);
      const y = KIN.y * (1 - side) + side * (village.y + village.h / 2);
      this.born(w.c, from, to, x, y, 0.52 * side * Math.max(village.w, village.h) + 0.001, test);
    }
    // Children who were not kin looked for her in the usual way, too.
    const slack = this.slack(w.c, her.born, choice);
    people.births.forEach((births, c) => {
      const settlers = SOURCE[c] === w.c && c !== w.c && from < this.settled[c];
      for (let slot = Math.floor(from / SLOT); slot <= Math.floor(to / SLOT); slot++) {
        const [a, b] = [Math.max(from, slot * SLOT), Math.min(to, (slot + 1) * SLOT - 1e-6)];
        if (!births[people.periodOf(a)] && !births[people.periodOf(b)]) continue;
        if (c !== w.c && !settlers && !this.ways[c][people.periodOf(a)].some((v) => v.from === w.c)) continue;
        for (const kind of c === w.c ? [HOME, VILLAGES, ANYWHERE] : [ANYWHERE]) {
          const reach = this.reach(w.c, (a + b) / 2);
          const [dx, dy] = this.shift(kind, c, w.c, slot, reach);
          // Moving by some villages depends on the size of a village, which changes a little from year to year.
          const wide = reach * (kind === VILLAGES ? 1.1 : 1.02) + slack;
          this.born(c, a, b, wrap(her.across - dx), wrap(her.below - dy), settlers ? 0.5 : wide, (p) => {
            const way = this.way(p);
            if (settlers || (way.kind === kind && way.from === w.c)) test(p);
          });
        }
      }
    });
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
        const reach = this.reach(m.c, (a + b) / 2);
        const [dx, dy] = this.shift(kind, m.c, m.c, slot, reach);
        const wide = reach * (kind === VILLAGES ? 1.1 : 1.02) + slack;
        this.born(m.c, a, b, wrap(his.across - dx), wrap(his.below - dy), wide, (w) => {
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
