import type { Population } from '../../model/data.ts';
import { yearLabel } from '../../model/format.ts';
import type { Step } from '../../model/steps.ts';
import { CONTINENTS } from '../../render/palette.ts';

const AXIS = 20;
const TICKS = [-10000, -5000, 0, 1000, 1500, 1800, 1900, 1950, 2000, 2050, 2100];
const LINES = [5e9, 10e9];

/** The population chart, which is also the slider. Its horizontal axis is time steps, not years. */
export class Timeline {
  /** Called with a position in steps; `done` is true when the person lets go. */
  onSeek: (at: number, done: boolean) => void = () => {};
  private readonly canvas: HTMLCanvasElement;
  private readonly playhead: HTMLElement;
  private readonly root: HTMLElement;
  private readonly steps: Step[];
  private readonly population: Population;
  private at = 0;

  constructor(root: HTMLElement, steps: Step[], population: Population) {
    this.root = root;
    this.steps = steps;
    this.population = population;
    this.canvas = root.querySelector('canvas')!;
    this.playhead = root.querySelector('#playhead')!;
    root.setAttribute('aria-valuemin', '0');
    root.setAttribute('aria-valuemax', String(steps.length - 1));

    const seek = (e: PointerEvent, done: boolean) => {
      const box = root.getBoundingClientRect();
      const share = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
      this.onSeek(share * (steps.length - 1), done);
    };
    root.addEventListener('pointerdown', (e) => {
      root.setPointerCapture(e.pointerId);
      seek(e, false);
    });
    root.addEventListener('pointermove', (e) => root.hasPointerCapture(e.pointerId) && seek(e, false));
    root.addEventListener('pointerup', (e) => seek(e, true));
    root.addEventListener('pointercancel', () => this.onSeek(this.at, true));
    root.addEventListener('keydown', (e) => {
      const now = Math.round(this.at);
      const to = {
        ArrowLeft: now - 1, ArrowDown: now - 1, ArrowRight: now + 1, ArrowUp: now + 1,
        PageDown: now - 10, PageUp: now + 10, Home: 0, End: steps.length - 1,
      }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      this.onSeek(Math.min(steps.length - 1, Math.max(0, to)), true);
    });
  }

  set(at: number, label: string) {
    this.at = at;
    this.playhead.style.left = `${(100 * at) / (this.steps.length - 1)}%`;
    this.root.setAttribute('aria-valuenow', String(Math.round(at)));
    this.root.setAttribute('aria-valuetext', label);
  }

  /** Position of a year on the axis, in steps. */
  private position(year: number): number {
    const next = this.steps.findIndex((s) => s.year >= year);
    if (next <= 0) return Math.max(0, next);
    const [a, b] = [this.steps[next - 1].year, this.steps[next].year];
    return next - 1 + (year - a) / (b - a);
  }

  draw() {
    const { width, height } = this.root.getBoundingClientRect();
    const ratio = devicePixelRatio;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    const g = this.canvas.getContext('2d')!;
    g.scale(ratio, ratio);
    const style = getComputedStyle(this.root);
    const { range } = this.population;
    const floor = height - AXIS;
    const x = (at: number) => (at / (this.steps.length - 1)) * width;
    const y = (n: number) => floor - (n / Math.max(...range.high95)) * (floor - 4);
    const now = x(this.position(this.population.lastEstimate));

    // The UN range first, so that it only shows above the medium projection and as a cut below it.
    const band = new Path2D();
    range.years.forEach((year, i) => band.lineTo(x(this.position(year)), y(range.high95[i])));
    [...range.years.keys()].reverse().forEach((i) => band.lineTo(x(this.position(range.years[i])), y(range.low95[i])));
    band.closePath();

    let base = this.steps.map(() => 0);
    const scale = this.steps.map((s) => s.world / s.continents.reduce((a, b) => a + b, 0));
    // Africa and Asia at the bottom, where most of the change is.
    for (const c of [0, 1, 2, 3, 4, 5]) {
      const top = this.steps.map((s, i) => base[i] + s.continents[c] * scale[i]);
      g.beginPath();
      top.forEach((n, i) => g.lineTo(x(i), y(n)));
      for (let i = base.length - 1; i >= 0; i--) g.lineTo(x(i), y(base[i]));
      g.fillStyle = CONTINENTS[c];
      g.fill();
      base = top;
    }
    // The future is paler.
    g.fillStyle = 'rgb(228 233 232 / 0.4)';
    g.fillRect(now, 0, width - now, floor);
    g.fillStyle = 'rgb(20 37 44 / 0.2)';
    g.fill(band);

    g.font = `12px ${style.fontFamily}`;
    g.textBaseline = 'alphabetic';
    for (const n of LINES) {
      g.fillStyle = 'rgb(20 37 44 / 0.22)';
      g.fillRect(0, Math.round(y(n)), now * 0.98, 1);
      g.fillStyle = '#4d5f66';
      g.fillText(`${n / 1e9} billion`, 0, y(n) + 14);
    }

    g.fillStyle = '#14252c';
    g.fillRect(0, floor, width, 1);
    // From the right, because the recent years matter most when there is not room for all.
    let taken = Infinity;
    const first = g.measureText(yearLabel(TICKS[0])).width + 10;
    for (const year of [...TICKS].reverse()) {
      const at = x(this.position(year));
      const text = yearLabel(year);
      const w = g.measureText(text).width;
      const left = Math.min(width - w, Math.max(0, at - w / 2));
      if (left + w + 10 > taken || (left < first && year !== TICKS[0])) continue;
      taken = left;
      g.fillRect(Math.min(width - 1, at), floor, 1, 5);
      g.fillText(text, left, height - 2);
    }
  }
}
