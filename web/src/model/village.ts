/**
 * A small made-up village, to show what became of the women who lived beside Eve: couples, their children and so on,
 * always the same number. It is an example, not part of the simulated world; the seed was picked so that its story is short.
 */

export const COUPLES = 12;
export const GENERATIONS = 10;
const SEED = 383_578;

export type Villager = {
  row: number;
  /** Which couple of the row, from left to right. */
  slot: number;
  female: boolean;
  /** The couple of the row before, or -1 in the first row. */
  parents: number;
};
/** Women and men of each row, by couple. */
export type Village = { women: Villager[]; men: Villager[] }[];

function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function build(seed = SEED): Village {
  const random = dice(seed);
  const all = Array.from({ length: COUPLES }, (_, i) => i);
  const rows: Village = [];
  const add = (couples: { mother: number; father: number }[]) => {
    const row = rows.length;
    rows.push({
      women: couples.map(({ mother }, slot) => ({ row, slot, female: true, parents: mother })),
      men: couples.map(({ father }, slot) => ({ row, slot, female: false, parents: father })),
    });
  };
  add(all.map(() => ({ mother: -1, father: -1 })));
  for (let r = 1; r <= GENERATIONS; r++) {
    // Every girl and boy is born to any of the couples. They marry someone from nearby, but not a brother or sister.
    const born = () => all.map(() => Math.floor(random() * COUPLES)).sort((a, b) => a - b);
    const girls = born();
    const boys = born().map((p) => ({ p, at: p + (random() - 0.5) * 9 })).sort((a, b) => a.at - b.at).map(({ p }) => p);
    for (let i = 0; i < 3 * COUPLES; i++) {
      const a = i % COUPLES;
      const b = (a + 1) % COUPLES;
      if (boys[a] === girls[a]) [boys[a], boys[b]] = [boys[b], boys[a]];
    }
    add(all.map((i) => ({ mother: girls[i], father: boys[i] })).sort((a, b) => a.mother + a.father - b.mother - b.father));
  }
  return rows;
}

/** For everyone, by row: whether they descend from a woman of the first row. */
export function descendants(village: Village, founder: number): { women: boolean[]; men: boolean[] }[] {
  const found = [{ women: village[0].women.map((_, i) => i === founder), men: village[0].men.map(() => false) }];
  for (let r = 1; r < village.length; r++) {
    const { women, men } = found[r - 1];
    const from = ({ parents: p }: Villager) => women[p] || men[p];
    found.push({ women: village[r].women.map(from), men: village[r].men.map(from) });
  }
  return found;
}

/** For every woman, by row: the last row that her daughters, their daughters and so on reach. */
export function lastRows(village: Village): number[][] {
  const last = village.map(({ women }, r) => women.map(() => r));
  for (let r = village.length - 1; r > 0; r--) {
    village[r].women.forEach((w, i) => (last[r - 1][w.parents] = Math.max(last[r - 1][w.parents], last[r][i])));
  }
  return last;
}

/** For everyone, by row: whether anyone in the last row descends from them. */
export function ancestors(village: Village): { women: boolean[]; men: boolean[] }[] {
  const couples = village.map(() => new Array<boolean>(COUPLES).fill(false));
  couples[village.length - 1].fill(true);
  const kept = village.map(({ women }) => ({ women: women.map(() => true), men: women.map(() => true) }));
  for (let r = village.length - 1; r >= 0; r--) {
    for (const sex of ['women', 'men'] as const) {
      kept[r][sex] = village[r][sex].map((p) => couples[r][p.slot]);
      if (r) village[r][sex].forEach((p) => couples[r][p.slot] && (couples[r - 1][p.parents] = true));
    }
  }
  return kept;
}

/** What the story says about the village. */
export type Cast = {
  eve: number;
  /** A woman with sons but no daughters, from whom everyone in the last row descends all the same. */
  neighbour: number;
  /** Women of the first row who are ancestors of everyone in the last row. The others are ancestors of nobody in it. */
  ofAll: boolean[];
};
/** Null if this village cannot tell the story. */
export function cast(village: Village): Cast | null {
  const last = lastRows(village);
  const end = village.length - 1;
  const lines = last[0].flatMap((row, i) => (row === end ? [i] : []));
  if (lines.length !== 1) return null;
  const [eve] = lines;
  // Two of her daughters' lines go on; with one, Eve would be that daughter.
  if (village[1].women.filter((w, i) => w.parents === eve && last[1][i] === end).length < 2) return null;
  const ofAll: boolean[] = [];
  for (let f = 0; f < COUPLES; f++) {
    const { women, men } = descendants(village, f)[end];
    const n = [...women, ...men].filter(Boolean).length;
    if (n && n < 2 * COUPLES) return null;
    ofAll.push(n > 0);
  }
  const only = ofAll.flatMap((all, f) => (all && f !== eve && !village[1].women.some((w) => w.parents === f) ? [f] : []));
  if (!only.length) return null;
  const neighbour = only.reduce((a, b) => (Math.abs(b - eve) < Math.abs(a - eve) ? b : a));
  return { eve, neighbour, ofAll };
}
