import type * as THREE from 'three';
import { ancestors, COUPLES, descendants, GENERATIONS, lastRows, type Cast, type Village } from '../../model/village.ts';
import { continentColour, GROUND, INK } from '../../render/palette.ts';
import { Figures, type Figure } from '../../render/figures.ts';
import { Strokes, type Frame, type Stroke } from '../../render/strokes.ts';
import type { Shot } from './story.ts';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Blue for the neighbour, whose descendants must stand apart from Eve's red and the others' grey. */
const NEIGHBOUR = continentColour(2);
const OTHERS = INK.clone().lerp(GROUND, 0.35);
const FAINT = 0.8;
/** Height at which Eve stood in the picture before (`beside` in story.ts), where she starts. */
const EVE_AT = 92 / 160;

/** The made-up village: one row per generation, the first on top.  */
export class VillagePicture {
  readonly strokes = new Strokes(true);
  readonly dots = new Figures();
  private readonly last: number[][];
  private readonly hers: ReturnType<typeof descendants>;
  private readonly kept: ReturnType<typeof ancestors>;
  private readonly ofEve: boolean[][];
  private readonly village: Village;
  private readonly cast: Cast;
  private readonly eve: THREE.Color;
  private founders: { x: number; y: number; size: number }[] = [];

  constructor(village: Village, cast: Cast, eve: THREE.Color) {
    this.village = village;
    this.cast = cast;
    this.eve = eve;
    this.last = lastRows(village);
    this.hers = descendants(village, cast.neighbour);
    this.kept = ancestors(village);
    this.ofEve = [village[0].women.map((_, i) => i === cast.eve)];
    for (let r = 1; r < village.length; r++) this.ofEve.push(village[r].women.map((w) => this.ofEve[r - 1][w.parents]));
    this.strokes.mesh.renderOrder = 8;
    this.dots.mesh.renderOrder = 9;
  }

  /** Maternal lines of the first row that still go on after so many generations. */
  left(rows: number): number {
    return this.last[0].filter((row) => row >= Math.floor(rows + 0.01)).length;
  }
  founder(slot: number) {
    return this.founders[slot];
  }

  /** One unit is the height of the room; `place` is where that stands in the scene, `line` a pixel. */
  draw(shot: Shot | null, aspect: number, height: number, place: Omit<Frame, 'strength' | 'width' | 'least'>, line: number, away: number) {
    const shown = shot ? shot.adam > 0 ? smooth(0.6, 1, shot.village) : shot.village > 0 ? 1 : 0 : 0;
    const frame: Frame = { ...place, strength: shown, width: line * Math.min(1, place.scale * away), least: 0.8 };
    if (shot && shown > 0) this.build(shot, aspect, height);
    this.strokes.frame(frame);
    this.dots.frame(frame);
  }

  private build({ village: come, rows, sons, tally, adam }: Shot, aspect: number, height: number) {
    const { village, cast, last } = this;
    const width = Math.min(aspect * 0.94, 1.7);
    const step = width / COUPLES;
    const top = lerp(0.6, 0.9, smooth(0, 1.4, rows));
    const yOf = (row: number) => top - (row * (top - 0.04)) / GENERATIONS;
    /** Men join when sons are followed. Then husband and wife stand side by side. */
    const men = smooth(0, 0.15, sons);
    const beside = step * 0.21 * men;
    const xOf = (slot: number, female: boolean) => (slot + 0.5) * step - width / 2 + (female ? -beside : beside);
    const middle = (slot: number) => (slot + 0.5) * step - width / 2;
    const size = Math.min(10, step * height * 0.155);
    /** How far down her descendants have been followed. */
    const reached = lerp(0, GENERATIONS + 0.5, smooth(0, 1, (sons - 0.15) / 0.8));
    const mix = (from: THREE.Color, pale: number) => from.clone().lerp(GROUND, pale);

    /** The colour of someone and of the line that leads to them, how strong it is, and what is drawn on top. */
    const look = (row: number, slot: number, female: boolean): { colour: THREE.Color; pale: number; rank: number } => {
      const sex = female ? 'women' : 'men';
      const eves = female && this.ofEve[row][slot];
      const ends = female ? last[row][slot] : -1;
      // A line goes pale once nobody carries it on.
      const over = ends < GENERATIONS ? smooth(ends + 0.25, ends + 1, rows) : 0;
      const colour = (eves ? this.eve : OTHERS).clone();
      let pale = female ? over * FAINT : 1;
      const lit = this.hers[row][sex][slot] ? smooth(row - 0.6, row, reached) : 0;
      const founderEve = eves && row === 0;
      pale = lerp(pale, founderEve ? 0 : eves && ends === GENERATIONS ? 0.55 : FAINT, men);
      colour.lerp(NEIGHBOUR, lit * men);
      pale = lerp(pale, 0, lit * men);
      if (tally > 0) {
        colour.lerp(founderEve ? this.eve : OTHERS, tally);
        pale = lerp(pale, this.kept[row][sex][slot] ? 0 : FAINT, tally);
      }
      return { colour, pale, rank: 1 - pale + (eves ? 0.5 : 0) + lit * men * 2 };
    };

    const strokes: (Stroke & { rank: number })[] = [];
    const list: Figure[] = [];
    this.founders = [];
    village.forEach((row, r) => {
      const grown = r ? Math.min(1, Math.max(0, rows - (r - 1))) : 1;
      if (!grown) return;
      const y = yOf(r);
      for (const female of men > 0 ? [false, true] : [true]) {
        for (const { slot, parents } of female ? row.women : row.men) {
          let { colour, pale, rank } = look(r, slot, female);
          let [px, py, radius] = [xOf(slot, female), y, size];
          if (!r && female) {
            if (slot === cast.eve) {
              // She stays while the others appear beside her.
              const t = smooth(0.2, 0.9, come);
              [px, py, radius] = [lerp(0, px, t), lerp(EVE_AT, y, t), lerp(26, size * 1.35, t)];
            } else pale = lerp(1, pale, smooth(0.5, 1, come));
            this.founders.push({ x: px, y: py, size: radius });
          }
          if (r) {
            const above = yOf(r - 1);
            const from = lerp(xOf(parents, true), middle(parents), men);
            strokes.push({
              a: [from, -above, 0, 1.3], b: [lerp(from, px, grown), -lerp(above, y, grown), 0, 1.3], colour: mix(colour, pale), rank,
            });
          }
          // On the way out of the village she goes to her place above the map; see `drawFirst` in main.ts.
          if (adam > 0 && !r && female && slot === cast.eve) continue;
          if (grown > 0.85) list.push({ at: [px, -py, 0], colour, female, size: radius, pale });
        }
      }
      if (men > 0) {
        row.women.forEach((_, slot) => {
          const [her, him] = [look(r, slot, true), look(r, slot, false)];
          const { colour, pale, rank } = her.rank > him.rank ? her : him;
          strokes.push({ a: [xOf(slot, true), -y, 0, 1.3], b: [xOf(slot, false), -y, 0, 1.3], colour: mix(colour, lerp(1, pale, men)), rank });
        });
      }
    });
    this.strokes.set(strokes.sort((a, b) => a.rank - b.rank));
    this.dots.set(list);
  }
}
