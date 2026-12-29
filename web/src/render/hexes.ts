import * as THREE from 'three';
import { isPooled, type Layout, type Population } from '../model/data.ts';
import { hexX, hexY, SQRT3 } from '../model/hexgrid.ts';
import type { Step } from '../model/steps.ts';
import { continentColour, countryColour, GROUND, INK } from './palette.ts';

const HEXAGON = 0;
const RIM = 1;
const BACKING = 2;

const vertexShader = /* glsl */ `
  attribute vec4 aMove;    // from x, y, to x, y
  attribute vec4 aState;   // from size, to size, from outline, to outline
  attribute vec4 aLook;    // colour, country
  attribute vec4 aLayer;    // layer, how high it is filled from, to, how far it strays from its country
  uniform float uT;
  uniform float uPixel;    // world units per CSS pixel
  uniform sampler2D uFocus;  // one texel per country: 1 keeps its colour, 0 fades
  uniform vec3 uGround;
  uniform vec3 uInk;
  varying vec3 vColour;
  varying vec3 vEmpty;
  varying vec2 vAt;
  varying float vLevel;
  varying float vEdge;

  void main() {
    // New hexagons wait for the others to make room; leaving ones go first.
    float appear = smoothstep(0.1, 0.9, uT);
    float leave = 1.0 - smoothstep(0.0, 0.6, uT);
    // Below zero: another mesh shows this one falling.
    float size = aState.y < -0.5 ? 0.0 : aState.x > 0.5 ? (aState.y > 0.5 ? 1.0 : leave) : appear;
    float outline = mix(aState.z, aState.w, uT);
    float big = 1.0 / uPixel;                       // hexagon radius in pixels
    float gap = clamp((big - 2.5) * 0.12, 0.0, 1.2) * uPixel;
    vec3 colour = aLook.rgb;
    float focus = texture2D(uFocus, vec2((aLook.w + 0.5) / 256.0, 0.5)).r;
    colour = mix(uGround, colour, 0.38 + 0.62 * focus);
    // Gaps open between hexagons on the move, so what lies behind them swells to keep the country whole.
    float swell = 1.03 + (0.08 + 0.32 * aLayer.w) * sin(3.14159 * uT);
    if (aLayer.x < 0.5) {
      size *= 1.0 - gap;
    } else if (aLayer.x < 1.5) {
      size *= swell + outline * clamp(big * 0.5, 1.2, 3.2) * uPixel;
      colour = mix(uGround, uInk, 0.38 + 0.62 * focus);
    } else {
      size *= swell;
      colour *= mix(1.0, 0.72, outline);
    }
    vColour = colour;
    vEmpty = mix(uGround, colour, 0.16);
    vAt = position.xy;
    vLevel = aLayer.x < 0.5 ? mix(aLayer.y, aLayer.z, uT) : 2.0;
    vEdge = 1.0 - clamp(2.0 * uPixel, 0.07, 0.3);
    vec2 centre = mix(aMove.xy, aMove.zw, uT);
    gl_Position = projectionMatrix * viewMatrix * vec4(centre + position.xy * size, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColour;
  varying vec3 vEmpty;
  varying vec2 vAt;
  varying float vLevel;
  varying float vEdge;
  void main() {
    // Distance from the centre, 1 at the edge. The part above the level is pale, inside a thin wall.
    vec2 p = abs(vAt);
    float out1 = max(p.x, 0.5 * p.x + 0.8660254 * p.y) / 0.8660254;
    bool empty = vAt.y > vLevel && out1 < vEdge;
    gl_FragColor = vec4(empty ? vEmpty : vColour, 1.0);
  }
`;

/** Height (from -1 to 1) up to which a hexagon must be filled for a share of its area. */
function level(share: number): number {
  if (share >= 1) return 2;
  // Area below y, over the whole: a triangle, a band, a triangle.
  const below = (y: number) => (y < -0.5 ? (y + 1) ** 2 / 1.5 : y < 0.5 ? 1 / 6 + (y + 0.5) / 1.5 : 1 - (1 - y) ** 2 / 1.5);
  let [low, high] = [-1, 1];
  for (let i = 0; i < 16; i++) {
    const middle = (low + high) / 2;
    if (below(middle) < share) low = middle;
    else high = middle;
  }
  return low;
}
const LEVELS = Array.from({ length: 101 }, (_, percent) => level(percent / 100));

/** A hexagon that the map loses, with where it is at the start and end of a step. */
export type Leaving = { step: number; ax: number; ay: number; bx: number; by: number; colour: THREE.Color };
/** Which countries' losses fall off the map instead of shrinking away. */
export type Falling = 'none' | 'all' | ReadonlySet<number>;

/**
 * All hexagons of the map between two time steps, in one draw call. Instances are in painter's order: the rest of the
 * world, then each top-five country as outline, backing and hexagons, so that outlines lie over their neighbours.
 */
export class HexField {
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly colours: THREE.Color[];
  private readonly continents: THREE.Color[];
  private readonly move: THREE.InstancedBufferAttribute;
  private readonly state: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly layer: THREE.InstancedBufferAttribute;
  private readonly focus = new Uint8Array(256 * 4).fill(255);
  private readonly focusTexture = new THREE.DataTexture(this.focus, 256, 1);
  private pair = -1;
  private falling: Falling = 'none';
  /** The hexagons that fall in the current step. */
  leaving: Leaving[] = [];
  private readonly layout: Layout;
  private readonly steps: Step[];

  constructor(layout: Layout, steps: Step[], population: Population) {
    this.layout = layout;
    this.steps = steps;
    this.colours = population.countries.map((c, i) => countryColour(c.continent, layout.shades[i]));
    this.continents = population.countries.map((c) => continentColour(c.continent));
    const corners = Array.from({ length: 6 }, (_, i) => [Math.sin((i * Math.PI) / 3), Math.cos((i * Math.PI) / 3), 0]);
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
    this.geometry.setIndex([0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 5, 4]);
    // Room for every hexagon of two steps, three times over.
    const room = 3 * (Math.max(...layout.counts) + 1000);
    const attribute = (name: string, size: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * size), size).setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, a);
      return a;
    };
    this.move = attribute('aMove', 4);
    this.state = attribute('aState', 4);
    this.look = attribute('aLook', 4);
    this.layer = attribute('aLayer', 4);
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uT: { value: 0 },
        uPixel: { value: 1 },
        uFocus: { value: this.focusTexture },
        uGround: { value: GROUND },
        uInk: { value: INK },
      },
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.setFocus(null);
  }

  /** Fade every country that is not in the set. Null brings all of them back. */
  setFocus(countries: ReadonlySet<number> | null) {
    for (let c = 0; c < 256; c++) this.focus.fill(!countries || countries.has(c) ? 255 : 0, c * 4, c * 4 + 4);
    this.focusTexture.needsUpdate = true;
  }

  /** Show the map `t` of the way from step `k` to the next one. Returns whether `leaving` is new. */
  show(k: number, t: number, unitsPerPixel: number, falling: Falling): boolean {
    const fresh = k !== this.pair || falling !== this.falling;
    this.falling = falling;
    if (fresh) this.fill(k);
    this.material.uniforms.uT.value = t;
    this.material.uniforms.uPixel.value = unitsPerPixel;
    return fresh;
  }

  /**
   * How each country moves between two steps, as the shift that most of its hexagons share, and how many hexagons it
   * loses to a fall in its population. Hexagons that merely change place are not losses.
   */
  private changes(k: number, next: number) {
    const [a, b] = [this.layout.at[k], this.layout.at[next]];
    const counts = new Map<number, Map<string, { n: number; by: [number, number] }>>();
    const net = new Map<number, number>();
    const tally = (step: Layout['at'][number], sign: number) =>
      step.slot.forEach((slot, h) => {
        const country = this.layout.slotCountry[slot];
        net.set(country, (net.get(country) ?? 0) + sign * Number(!isPooled(step.fill[h])));
      });
    tally(a, 1);
    tally(b, -1);
    for (let i = 0, j = 0; i < a.slot.length && j < b.slot.length; ) {
      if (a.slot[i] < b.slot[j]) i++;
      else if (a.slot[i] > b.slot[j]) j++;
      else {
        const [dq, dr] = [b.q[j] - a.q[i], b.r[j] - a.r[i]];
        const country = this.layout.slotCountry[a.slot[i]];
        const shifts = counts.get(country) ?? new Map();
        counts.set(country, shifts);
        const shift = shifts.get(`${dq},${dr}`) ?? { n: 0, by: [hexX(dq, dr), hexY(dr)] };
        shift.n++;
        shifts.set(`${dq},${dr}`, shift);
        i++;
        j++;
      }
    }
    const blocks = new Map([...counts].map(([c, shifts]) => [c, [...shifts.values()].reduce((x, y) => (y.n > x.n ? y : x)).by]));
    const falls = (c: number) =>
      (this.falling === 'all' || (this.falling !== 'none' && this.falling.has(c))) && this.steps[next].pop[c] < this.steps[k].pop[c];
    const losses = new Map([...net].filter(([c, n]) => n > 0 && falls(c)));
    return { blocks, losses };
  }

  private fill(k: number) {
    this.pair = k;
    const next = Math.min(k + 1, this.steps.length - 1);
    const a = this.layout.at[k];
    const b = this.layout.at[next];
    const topA = this.steps[k].top.map((t) => t.country);
    const topB = this.steps[next].top.map((t) => t.country);
    // Lowest rank first, so the largest country's outline ends up uppermost.
    const top = [...new Set([...topB, ...topA])].reverse();

    type Hex = [country: number, ax: number, ay: number, bx: number, by: number, inA: number, inB: number, fillA: number, fillB: number, stray: number];
    const rest: Hex[] = [];
    const groups = new Map<number, Hex[]>(top.map((c) => [c, []]));
    const add = (h: Hex) => (groups.get(h[0]) ?? rest).push(h);
    const { blocks, losses } = this.changes(k, next);
    // Hexagons without a counterpart move with their country, or with the whole map if none of it stays.
    const grow = this.layout.scales[next] / this.layout.scales[k];
    this.leaving = [];
    for (let i = 0, j = 0; i < a.slot.length || j < b.slot.length; ) {
      const sa = i < a.slot.length ? a.slot[i] : Infinity;
      const sb = j < b.slot.length ? b.slot[j] : Infinity;
      const country = this.layout.slotCountry[Math.min(sa, sb)];
      if (sa === sb) {
        const [ax, ay, bx, by] = [hexX(a.q[i], a.r[i]), hexY(a.r[i]), hexX(b.q[j], b.r[j]), hexY(b.r[j])];
        const [dx, dy] = blocks.get(country)!;
        add([country, ax, ay, bx, by, 1, 1, a.fill[i], b.fill[j], Math.min(1, Math.hypot(bx - ax - dx, by - ay - dy) / SQRT3)]);
        i++;
        j++;
      } else if (sa < sb) {
        const [x, y] = [hexX(a.q[i], a.r[i]), hexY(a.r[i])];
        const block = blocks.get(country);
        const [bx, by] = block ? [x + block[0], y + block[1]] : [x * grow, y * grow];
        const left = losses.get(country) ?? 0;
        const falls = left > 0 && !isPooled(a.fill[i]);
        if (falls) {
          losses.set(country, left - 1);
          this.leaving.push({ step: k, ax: x, ay: y, bx, by, colour: this.colours[country] });
        }
        add([country, x, y, bx, by, 1, falls ? -1 : 0, a.fill[i], a.fill[i], 0]);
        i++;
      } else {
        const [x, y] = [hexX(b.q[j], b.r[j]), hexY(b.r[j])];
        const block = blocks.get(country);
        const [ax, ay] = block ? [x - block[0], y - block[1]] : [x / grow, y / grow];
        add([country, ax, ay, x, y, 0, 1, b.fill[j], b.fill[j], 0]);
        j++;
      }
    }

    let n = 0;
    const put = (hexes: Hex[], layer: number, outlineA: number, outlineB: number) => {
      for (const [country, ax, ay, bx, by, inA, inB, fillA, fillB, stray] of hexes) {
        const c = (isPooled(fillB) ? this.continents : this.colours)[country];
        this.move.setXYZW(n, ax, ay, bx, by);
        this.state.setXYZW(n, inA, inB, outlineA, outlineB);
        this.look.setXYZW(n, c.r, c.g, c.b, country);
        this.layer.setXYZW(n, layer, LEVELS[fillA & 127], LEVELS[fillB & 127], stray);
        n++;
      }
    };
    put(rest, HEXAGON, 0, 0);
    for (const country of top) {
      const [oa, ob] = [Number(topA.includes(country)), Number(topB.includes(country))];
      for (const layer of [RIM, BACKING, HEXAGON]) put(groups.get(country)!, layer, oa, ob);
    }
    this.geometry.instanceCount = n;
    for (const attribute of [this.move, this.state, this.look, this.layer]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, n * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }
}
