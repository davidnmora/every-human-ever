import type { Layout, Population } from '../../model/data.ts';
import { hexX, hexY } from '../../model/hexgrid.ts';
import { CONTINENTS } from '../../render/palette.ts';

const YEAR = 2020;

/** A small map of where the people in view are: continents with anyone on them in colour, one country in black. */
export class SmallMap {
  private readonly canvas: HTMLCanvasElement;
  private readonly hexes: { x: number; y: number; country: number; continent: number }[];
  private readonly box: [number, number, number, number];
  private shown = '';

  constructor(canvas: HTMLCanvasElement, layout: Layout, population: Population) {
    this.canvas = canvas;
    const { slot, q, r } = layout.at[layout.steps.indexOf(YEAR)];
    this.hexes = Array.from(slot, (s, h) => {
      const country = layout.slotCountry[s];
      return { x: hexX(q[h], r[h]), y: -hexY(r[h]), country, continent: population.countries[country].continent };
    });
    const [xs, ys] = [this.hexes.map((h) => h.x), this.hexes.map((h) => h.y)];
    this.box = [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1];
  }

  draw(settled: boolean[], country: number, continent: number) {
    const ratio = Math.min(devicePixelRatio, 2);
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const key = [settled, country, continent, w, h, ratio].join();
    if (key === this.shown || !w) return;
    this.shown = key;
    this.canvas.width = w * ratio;
    this.canvas.height = h * ratio;
    const pen = this.canvas.getContext('2d')!;
    const [x0, y0, x1, y1] = this.box;
    const scale = Math.min(w / (x1 - x0), h / (y1 - y0)) * ratio;
    const size = Math.max(1, 1.9 * scale);
    const [dx, dy] = [(w * ratio - (x1 - x0) * scale) / 2, (h * ratio - (y1 - y0) * scale) / 2];
    for (const hex of this.hexes) {
      pen.globalAlpha = settled[hex.continent] && continent >= 0 && hex.continent !== continent ? 0.35 : 1;
      pen.fillStyle = hex.country === country ? '#14252c' : settled[hex.continent] ? CONTINENTS[hex.continent] : '#c9d2d2';
      pen.fillRect(dx + (hex.x - x0) * scale - size / 2, dy + (hex.y - y0) * scale - size / 2, size, size);
    }
  }
}
