import { continentColour, INK } from '../../render/palette.ts';
import { Figures, type Figure } from '../../render/figures.ts';
import { Strokes, type Frame, type Stroke } from '../../render/strokes.ts';

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A few people today at the bottom, whose maternal lines merge: what the thickness of a line means. */
type Knot = { x: number; y: number; from: Knot[] };
const today = (x: number): Knot => ({ x, y: 0.14, from: [] });
const mother = (y: number, from: Knot[]): Knot => ({ x: from.reduce((sum, k) => sum + k.x, 0) / from.length, y, from });
const pair = mother(0.36, [today(-0.42), today(-0.24)]);
const three = mother(0.55, [pair, today(-0.02)]);
const others = mother(0.45, [today(0.2), today(0.42)]);
const all = mother(0.76, [three, others]);
const people = (k: Knot): number => (k.from.length ? k.from.reduce((sum, child) => sum + people(child), 0) : 1);

export class MergingPicture {
  readonly strokes = new Strokes(true);
  readonly dots = new Figures();
  labels: { x: number; y: number; text: string }[] = [];
  private wide = 0;

  constructor() {
    this.strokes.mesh.renderOrder = 8;
    this.dots.mesh.renderOrder = 9;
  }

  /** One unit is the height of the room; `place` is where it stands in the scene, `line` a pixel. */
  draw(shown: number, aspect: number, place: Omit<Frame, 'strength' | 'width' | 'least'>, line: number) {
    const strength = smooth(0.55, 1, shown);
    const frame: Frame = { ...place, strength, width: line, least: 1 };
    const wide = Math.min(1, (aspect * 0.86) / 1.0);
    if (strength > 0 && wide !== this.wide) this.build((this.wide = wide));
    this.strokes.frame(frame);
    this.dots.frame(frame);
  }

  private build(wide: number) {
    const colour = continentColour(1);
    const strokes: Stroke[] = [];
    const dots: Figure[] = [];
    this.labels = [];
    const width = (n: number) => 3.2 * Math.sqrt(n);
    const add = (knot: Knot, up: Knot | null) => {
      const [x, n] = [knot.x * wide, people(knot)];
      // First straight up, then over to the mother in whom it merges with another.
      const [nx, ny] = up ? [up.x * wide, up.y] : [x, 0.97];
      const bend = up ? knot.y + (ny - knot.y) * 0.45 : ny;
      strokes.push({ a: [x, -knot.y, 0, width(n)], b: [x, -bend, 0, width(n)], colour });
      if (up) strokes.push({ a: [x, -bend, 0, width(n)], b: [nx, -ny, 0, width(n)], colour });
      const root = !knot.from.length;
      dots.push({ at: [x, -knot.y, 0], colour: root ? INK : colour.clone().lerp(INK, 0.35), female: true, size: root ? 8 : width(n) + 5 });
      if (!root) this.labels.push({ x: x + 0.075 * (0.5 + wide / 2), y: knot.y + 0.05, text: `${n} lines` });
      for (const child of knot.from) add(child, knot);
    };
    add(all, null);
    this.labels.push({ x: 0, y: 0.075, text: '5 people today, 1 line each' });
    this.strokes.set(strokes);
    this.dots.set(dots);
  }
}
