import { fullness, type Layout, type Population } from '../../model/data.ts';
import { hexX, hexY, SQRT3 } from '../../model/hexgrid.ts';
import { buildSteps, type Box } from '../../model/steps.ts';
import { CONTINENTS } from '../../render/palette.ts';

/** How much of its growth the map shows: 0 always fills the space, 0.5 is full strength. */
const GROWTH = 0.12;

/** The hexagon map of the year in focus, small. One country can be picked out in black. */
export class SmallMap {
  private readonly canvas: HTMLCanvasElement;
  private readonly layout: Layout;
  private readonly continentOf: number[];
  private readonly boxes: Box[];
  private readonly widest: number;
  private shown = '';

  constructor(canvas: HTMLCanvasElement, layout: Layout, population: Population) {
    this.canvas = canvas;
    this.layout = layout;
    this.continentOf = population.countries.map((c) => c.continent);
    this.boxes = buildSteps(population, layout).map((s) => s.box);
    this.widest = Math.max(...this.boxes.map((b) => b.w));
  }

  /** `settled` says which continents have people yet; before 10,000 BC the first map stands in for the unknown one. */
  draw(step: number, settled: boolean[], country: number, continent: number) {
    const ratio = Math.min(devicePixelRatio, 2);
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const key = [step, settled, country, continent, w, h, ratio].join();
    if (key === this.shown || !w) return;
    this.shown = key;
    this.canvas.width = w * ratio;
    this.canvas.height = h * ratio;
    const pen = this.canvas.getContext('2d')!;
    const box = this.boxes[step];
    const scale = Math.min(w / box.w, h / box.h) * ratio * (box.w / this.widest) ** GROWTH;
    const { slot, q, r, fill } = this.layout.at[step];
    // Small hexagons touch; larger ones have a gap between them.
    const size = scale * (scale > 4 ? 0.92 : 1.04);
    for (let i = 0; i < slot.length; i++) {
      const of = this.layout.slotCountry[slot[i]];
      const c = this.continentOf[of];
      const x = (w * ratio) / 2 + (hexX(q[i], r[i]) - box.x) * scale;
      const y = (h * ratio) / 2 - (hexY(r[i]) - box.y) * scale;
      const faded = continent >= 0 && c !== continent ? 0.35 : 1;
      pen.globalAlpha = faded * (0.35 + 0.65 * fullness(fill[i]));
      pen.fillStyle = !settled[c] ? '#c9d2d2' : of === country ? '#14252c' : CONTINENTS[c];
      const half = (size * SQRT3) / 2;
      pen.beginPath();
      pen.moveTo(x, y - size);
      pen.lineTo(x + half, y - size / 2);
      pen.lineTo(x + half, y + size / 2);
      pen.lineTo(x, y + size);
      pen.lineTo(x - half, y + size / 2);
      pen.lineTo(x - half, y - size / 2);
      pen.fill();
    }
  }
}
