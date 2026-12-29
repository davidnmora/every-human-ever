import type { Population } from '../../model/data.ts';
import { yearLabel } from '../../model/format.ts';
import type { Step } from '../../model/steps.ts';
import { CONTINENTS } from '../../render/palette.ts';

const AXIS = 20;
const TICKS = {
  stretched: [-10000, -5000, 0, 1000, 1500, 1800, 1900, 1950, 2000, 2050, 2100],
  even: [-10000, -8000, -6000, -4000, -2000, 0, 1000, 2000],
};
export type Axis = keyof typeof TICKS;
const MORPH_MS = 700;
/** Room above the highest value. */
const HEADROOM = 1.06;
/** `full` shows everything. `growing` shows only what is behind the playhead, as tall as the chart allows. */
export type Reach = 'full' | 'growing';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The population chart, which is also the slider. The time axis is either stretched (equal steps) or even (years). */
export class Timeline {
  /** Called with a position in steps; `done` is true when the person lets go. */
  onSeek: (at: number, done: boolean) => void = () => {};
  private readonly canvas: HTMLCanvasElement;
  private readonly playhead: HTMLElement;
  private readonly root: HTMLElement;
  private readonly steps: Step[];
  private readonly population: Population;
  private at = 0;
  private axis: Axis = 'stretched';
  /** 0 is the stretched axis, 1 the even one. In between while it morphs. */
  private even = 0;
  private reach: Reach = 'growing';
  /** 0 shows the full timeline, 1 only the past. In between while it morphs. */
  private growing = 1;
  private width = 0;
  private height = 0;
  /** Highest value up to each step, UN range included. */
  private readonly highest: number[];
  /** Called whenever positions along the axis have changed. */
  onLayout: () => void = () => {};

  constructor(root: HTMLElement, steps: Step[], population: Population) {
    this.root = root;
    this.steps = steps;
    this.population = population;
    this.canvas = root.querySelector('canvas')!;
    this.playhead = root.querySelector('#playhead')!;
    let most = 0;
    this.highest = steps.map((s) => {
      const i = population.range.years.indexOf(s.year);
      return (most = Math.max(most, s.world, i < 0 ? 0 : population.range.high95[i]));
    });
    root.setAttribute('aria-valuemin', '0');
    root.setAttribute('aria-valuemax', String(steps.length - 1));

    const seek = (e: PointerEvent, done: boolean) => {
      const box = root.getBoundingClientRect();
      const share = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
      this.onSeek(this.stepAt(share), done);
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
    const moved = at !== this.at;
    this.at = at;
    if (moved && this.growing > 0) this.draw();
    this.playhead.style.left = `${100 * this.share(at)}%`;
    this.root.setAttribute('aria-valuenow', String(Math.round(at)));
    this.root.setAttribute('aria-valuetext', label);
  }

  setAxis(axis: Axis, animate: boolean) {
    this.axis = axis;
    this.morph(this.even, axis === 'even' ? 1 : 0, animate, () => this.axis === axis, (v) => {
      this.even = v;
      this.onLayout();
    });
  }

  setReach(reach: Reach, animate: boolean) {
    this.reach = reach;
    this.morph(this.growing, reach === 'growing' ? 1 : 0, animate, () => this.reach === reach, (v) => (this.growing = v));
  }

  private morph(from: number, to: number, animate: boolean, wanted: () => boolean, apply: (value: number) => void) {
    const start = performance.now();
    const frame = (now: number) => {
      if (!wanted()) return;
      const t = animate ? Math.min(1, Math.max(0, (now - start) / MORPH_MS)) : 1;
      apply(from + (to - from) * t * t * (3 - 2 * t));
      this.draw();
      if (t < 1) requestAnimationFrame(frame);
    };
    frame(start);
  }

  /** Call when the space for the chart has changed. */
  resize() {
    ({ width: this.width, height: this.height } = this.root.getBoundingClientRect());
    this.draw();
    this.onLayout();
  }

  /** The value at the top of the chart. */
  private ceiling(): number {
    const all = this.highest.at(-1)!;
    const k = Math.min(this.steps.length - 2, Math.floor(this.at));
    const past = this.highest[k] + (this.highest[k + 1] - this.highest[k]) * (this.at - k);
    // Morph by ratio: the two can be a thousand times apart.
    return HEADROOM * all * (past / all) ** this.growing;
  }

  /** Where a position in steps falls along the axis, from 0 to 1. */
  share(at: number): number {
    const last = this.steps.length - 1;
    const k = Math.min(last - 1, Math.floor(at));
    const [a, b] = [this.steps[k].year, this.steps[k + 1].year];
    const first = this.steps[0].year;
    const even = (a + (b - a) * (at - k) - first) / (this.steps[last].year - first);
    return (at / last) * (1 - this.even) + even * this.even;
  }

  private stepAt(share: number): number {
    let [low, high] = [0, this.steps.length - 1];
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2;
      if (this.share(middle) < share) low = middle;
      else high = middle;
    }
    return high;
  }

  /** Position of a year, in steps. */
  position(year: number): number {
    const next = this.steps.findIndex((s) => s.year >= year);
    if (next <= 0) return Math.max(0, next);
    const [a, b] = [this.steps[next - 1].year, this.steps[next].year];
    return next - 1 + (year - a) / (b - a);
  }

  draw() {
    const { width, height } = this;
    const ratio = devicePixelRatio;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    const g = this.canvas.getContext('2d')!;
    g.scale(ratio, ratio);
    const style = getComputedStyle(this.root);
    const { range } = this.population;
    const floor = height - AXIS;
    const ceiling = this.ceiling();
    const x = (at: number) => this.share(at) * width;
    const y = (n: number) => floor - (n / ceiling) * floor;
    const now = x(this.position(this.population.lastEstimate));

    // What lies ahead of the playhead fades out when only the past is wanted.
    const ahead = x(this.at);
    g.save();
    g.beginPath();
    g.rect(0, 0, width, floor);
    g.clip();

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

    if (this.growing > 0) {
      g.fillStyle = `rgb(228 233 232 / ${this.growing})`;
      g.fillRect(ahead, 0, width - ahead, floor);
    }
    g.restore();

    g.font = `12px ${style.fontFamily}`;
    g.textBaseline = 'alphabetic';
    // Round numbers, whatever the chart's height stands for, with room for a label between them.
    const power = 10 ** Math.floor(Math.log10(ceiling));
    const unit = [0.5, 1, 2, 5, 10].map((m) => m * power).find((m) => (m / ceiling) * floor >= 24) ?? 10 * power;
    for (let n = unit; y(n) > 0; n += unit) {
      const text = n >= 1e9 ? `${n / 1e9} billion` : `${n / 1e6} million`;
      g.fillStyle = 'rgb(20 37 44 / 0.22)';
      g.fillRect(0, Math.round(y(n)), lerp(now * 0.98, width, this.growing), 1);
      if (y(n) + 14 > floor) continue;
      // Over the chart itself the label gets a pale edge.
      g.lineWidth = 3;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgb(228 233 232 / 0.85)';
      g.strokeText(text, 0, y(n) + 14);
      g.fillStyle = '#4d5f66';
      g.fillText(text, 0, y(n) + 14);
    }

    g.fillStyle = '#14252c';
    g.fillRect(0, floor, width, 1);
    // From the right, because the recent years matter most when there is not room for all.
    const ticks = TICKS[this.axis];
    let taken = Infinity;
    const first = g.measureText(yearLabel(ticks[0])).width + 10;
    for (const year of [...ticks].reverse()) {
      const at = x(this.position(year));
      const text = yearLabel(year);
      const w = g.measureText(text).width;
      const left = Math.min(width - w, Math.max(0, at - w / 2));
      if (left + w + 10 > taken || (left < first && year !== ticks[0])) continue;
      taken = left;
      g.fillRect(Math.min(width - 1, at), floor, 1, 5);
      g.fillText(text, left, height - 2);
    }
    this.playhead.style.left = `${100 * this.share(this.at)}%`;
  }
}
