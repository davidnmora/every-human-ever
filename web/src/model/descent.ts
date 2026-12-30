/** descent.json: between which regions people descend from each other. The format is described in data/FORMAT.md. */
export type Region = {
  name: string;
  continent: number;
  /** When it was settled, and by people from which regions, with their shares. */
  start: number;
  source: [number, number][];
  /** Codes of its countries. Of a split country, the share of its people by year, and the part of its map. */
  countries: [string, [number[], number[]]?, [number, number, number, number]?][];
};
export type DescentFile = {
  version: number;
  regions: Region[];
  /** Per region and period boundary: people among whom all of today's maternal lines run. */
  kin: number[][];
  /** Of the women, and of the men, born in a region: the share whose mother lived in another. To, from, first and last period, share in 1/100,000. */
  mothers: number[][];
  fathers: number[][];
  /** The same for fathers: of those born in a region, the share whose father lived in another. */
  paternal: number[][];
  /** Per region and period boundary: people among whom all of today's paternal lines run. */
  clans: number[][];
};
/** Shares of those born who came from each other region, as running totals. */
export type Way = { from: number; upTo: number };

export class Descent {
  readonly regions: Region[];
  readonly kin: number[][];
  /** For women, then men: per region and period. */
  readonly ways: Way[][][][];
  /** Per region: those in which someone's mother may have come from it. */
  readonly reached: number[][];
  readonly clans: number[][];
  /** Where fathers lived: per region and period. */
  readonly paternal: Way[][][];
  /** Per region: those with women who may have had children with a man from it. */
  readonly mates: number[][];

  constructor(file: DescentFile, periods: number) {
    if (file.version !== 2) throw new Error(`descent.json has version ${file.version}`);
    this.regions = file.regions;
    this.kin = file.kin;
    this.clans = file.clans;
    const [women, men, paternal] = [file.mothers, file.fathers, file.paternal].map((runs) => {
      const ways: Way[][][] = file.regions.map(() => Array.from({ length: periods }, () => []));
      for (const [to, from, first, last, share] of runs) {
        for (let k = first; k <= last; k++) ways[to][k].push({ from, upTo: (ways[to][k].at(-1)?.upTo ?? 0) + share / 1e5 });
      }
      return ways;
    });
    this.ways = [women, men];
    this.paternal = paternal;
    const mates = file.regions.map(() => new Set<number>());
    for (const [to, from] of file.paternal) {
      mates[from].add(to);
      mates[to].add(from);
    }
    this.mates = mates.map((set) => [...set].sort((a, b) => a - b));
    const reached = file.regions.map(() => new Set<number>());
    for (const [to, from] of [...file.mothers, ...file.fathers]) reached[from].add(to);
    file.regions.forEach(({ source }, to) => source.forEach(([from]) => reached[from].add(to)));
    this.reached = reached.map((set) => [...set].sort((a, b) => a - b));
  }

  continentOf(c: number): number {
    return this.regions[c].continent;
  }
}
