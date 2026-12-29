import * as THREE from 'three';
import type { Layout } from '../../model/data.ts';
import { countryAt, mainland, parseOutlines, phases, Places, type Outline } from '../../model/outlines.ts';
import type { Box, Step } from '../../model/steps.ts';
import type { HexField } from '../../render/hexes.ts';
import { Outlines } from '../../render/outlines.ts';

const SECONDS = 1.5;
/** How far the real map is moved, against its height. This is where the hexagons are, for they leave out the empty Pacific. */
const WEST = -0.22;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The other face of the hexagon map: the same countries in their real outlines. `morph` runs from 0, hexagons, to 1. */
export class Earth {
  morph = 0;
  /** Which of the two is wanted. The outlines may still be on their way. */
  wanted = false;
  /** Stay at this point in between, if set. */
  held: number | null = null;
  readonly group = new THREE.Group();
  places: Places | null = null;
  private outlines: Outline[] = [];
  private drawing: Outlines | null = null;
  private land = { x0: 0, y0: 0, x1: 1, y1: 1 };
  private readonly field: HexField;
  private readonly layout: Layout;

  constructor(field: HexField, layout: Layout) {
    this.field = field;
    this.layout = layout;
  }

  async load(base: string) {
    const response = await fetch(`${base}data/outlines.json`);
    if (!response.ok) throw new Error(`outlines.json: ${response.status}`);
    this.outlines = parseOutlines(await response.json());
    this.land = mainland(this.outlines);
    this.places = new Places(this.layout, this.outlines);
    // Now rather than at the first switch, which would start with a jolt.
    this.drawing = new Outlines(this.outlines, this.field);
    this.group.add(this.drawing.group);
  }

  get on() {
    return this.wanted || this.morph > 0;
  }
  get travel() {
    return phases(this.morph).travel;
  }

  /** Go on for `dt` seconds. Returns whether anything changed. */
  move(dt: number): boolean {
    const goal = this.held ?? Number(this.wanted);
    if (!this.places || this.morph === goal) return false;
    this.morph = this.morph < goal ? Math.min(goal, this.morph + dt / SECONDS) : Math.max(goal, this.morph - dt / SECONDS);
    return true;
  }

  /**
   * Lays the outlines over the hexagons, which are framed by `box` in a free area of this `aspect`, so that they have the
   * least way to go. The camera need not move.
   */
  place(box: Box, aspect: number) {
    this.group.visible = this.morph > 0;
    this.field.mesh.visible = this.morph < 1;
    const { uPlace, uPhase } = this.field.uniforms;
    const { travel, close, fill, sink } = phases(this.morph);
    uPhase.value.set(travel, close, fill, sink);
    if (!this.group.visible) return;
    const high = Math.max(box.h, box.w / aspect);
    const wide = high * aspect;
    const { x0, x1, y0, y1 } = this.land;
    const scale = Math.min(high / (y1 - y0), wide / (x1 - x0));
    const west = Math.min(wide / 2 - scale * x1, Math.max(-wide / 2 - scale * x0, WEST * high));
    uPlace.value.set(box.x + west, box.y - (scale * (y0 + y1)) / 2, scale);
  }

  setTop(from: Step, to: Step, t: number) {
    if (this.morph > 0) this.drawing!.setTop(from.top, to.top, t);
  }

  /** Where a country's label goes, and half the width of the country, were it round. `x`, `y` and `radius` are those among the hexagons. */
  label(country: number, x: number, y: number, radius: number): [x: number, y: number, radius: number] {
    if (this.morph === 0) return [x, y, radius];
    const { x: left, y: low, z: scale } = this.field.uniforms.uPlace.value;
    const [mx, my] = this.places!.middle(country);
    const real = Math.sqrt(this.outlines[country].area / Math.PI) * scale;
    return [lerp(x, left + scale * mx, this.travel), lerp(y, low + scale * my, this.travel), lerp(radius, real, this.travel)];
  }

  countryAt(x: number, y: number): number {
    const { x: left, y: low, z: scale } = this.field.uniforms.uPlace.value;
    return countryAt(this.outlines, (x - left) / scale, (y - low) / scale);
  }
}
