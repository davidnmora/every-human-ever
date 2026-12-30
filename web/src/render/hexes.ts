import * as THREE from 'three';
import { isPooled, type Layout, type Population } from '../model/data.ts';
import { SQRT3 } from '../model/hexgrid.ts';
import { moves, type Hex as Stand } from '../model/moves.ts';
import type { Places } from '../model/outlines.ts';
import type { Step } from '../model/steps.ts';
import { crowd, crowdUniforms } from './crowd.ts';
import { facing, globeUniforms, lying } from './globe.ts';
import { continentColour, countryColour, GROUND, INK } from './palette.ts';

const HEXAGON = 0;
const RIM = 1;
const BACKING = 2;

const vertexShader = /* glsl */ `
  ${lying}
  attribute vec4 aMove;    // from x, y, to x, y
  attribute vec4 aState;   // from size, to size, from outline, to outline
  attribute vec4 aLook;    // colour, country
  attribute vec4 aLayer;    // layer, how high it is filled from, to, how far it strays from its country
  uniform float uT;
  uniform float uPixel;    // world units per CSS pixel
  uniform sampler2D uFocus;  // one texel per country: 1 keeps its colour, 0 fades
  uniform vec3 uGround;
  uniform vec3 uInk;
  // Only where the hexagons can turn into the countries' real outlines (phases in model/outlines.ts).
  #ifdef EARTH
  attribute vec4 aGoal;    // place inside the outline: from x, y, to x, y
  attribute vec2 aGoalSize;  // from, to
  uniform vec3 uPlace;     // where the outlines' origin is, and how large they are
  uniform vec4 uPhase;     // travel, close, fill, sink
  #endif
  // Only where one can come so close that people are seen (crowd.ts).
  #ifdef CROWD
  uniform vec2 uNear;
  uniform vec2 uOwn[3];
  flat varying vec3 vFrom;
  flat varying vec2 vWho;
  #endif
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
    vec2 centre = mix(aMove.xy, aMove.zw, uT);
    float radius = 1.0;
    float full = mix(aLayer.y, aLayer.z, uT);
    float loose = 0.0;                              // apart from its country, without outline
    #ifdef EARTH
    centre = mix(centre, uPlace.xy + uPlace.z * mix(aGoal.xy, aGoal.zw, uT), uPhase.x);
    radius = mix(1.0, uPlace.z * mix(aGoalSize.x, aGoalSize.y, uT), uPhase.x);
    full = mix(full, 2.0, uPhase.x);
    loose = smoothstep(0.0, 0.3, uPhase.x);
    outline *= 1.0 - loose;
    #endif
    float pixel = uPixel / radius;
    float big = 1.0 / pixel;                        // hexagon radius in pixels
    float gap = clamp((big - 2.5) * 0.12, 0.0, 1.2) * pixel;
    vec3 colour = aLook.rgb;
    float focus = texture2D(uFocus, vec2((aLook.w + 0.5) / 256.0, 0.5)).r;
    colour = mix(uGround, colour, 0.38 + 0.62 * focus);
    // Gaps open between hexagons on the move, so what lies behind them swells to keep the country whole.
    float swell = mix(1.03 + (0.08 + 0.32 * aLayer.w) * sin(3.14159 * uT), 1.0 - 2.0 * gap, loose);
    if (aLayer.x < 0.5) {
      size *= 1.0 - gap;
    } else if (aLayer.x < 1.5) {
      size *= swell + outline * clamp(big * 0.5, 1.2, 3.2) * pixel;
      colour = mix(uGround, uInk, 0.38 + 0.62 * focus);
    } else {
      size *= swell;
      colour *= mix(1.0, 0.72, outline);
    }
    vColour = colour;
    vEmpty = mix(uGround, colour, 0.16);
    vAt = position.xy;
    #ifdef EARTH
    size *= mix(1.0, 1.2, uPhase.y) * (1.0 - uPhase.w);
    #endif
    size *= radius;
    vLevel = aLayer.x < 0.5 ? full : 2.0;
    #ifdef CROWD
    vFrom = vec3(centre - uNear, radius);
    vWho = vec2(floor(aMove.z * 4.0 + 0.5) * 2048.0 + floor(aMove.w * 2.0 + 0.5), 0.0);
    for (int i = 0; i < 3; i++) if (distance(aMove.zw, uOwn[i]) < 0.1) vWho.y = 1.0;
    #endif
    vEdge = 1.0 - clamp(2.0 * pixel, 0.07, 0.3);
    gl_Position = lay(centre + position.xy * size);
  }
`;

const fragmentShader = /* glsl */ `
  ${facing}
  uniform vec3 uGround;
  uniform vec3 uInk;
  uniform float uStrength;
  varying vec3 vColour;
  varying vec3 vEmpty;
  varying vec2 vAt;
  varying float vLevel;
  varying float vEdge;
  #ifdef CROWD
  ${crowd}
  #endif
  void main() {
    // Distance from the centre, 1 at the edge. The part above the level is pale, inside a thin wall.
    vec2 p = abs(vAt);
    float out1 = max(p.x, 0.5 * p.x + 0.8660254 * p.y) / 0.8660254;
    bool empty = vAt.y > vLevel && out1 < vEdge;
    vec3 colour = empty ? vEmpty : vColour;
    #ifdef CROWD
    if (uPeople > 0.0 && vAt.y <= vLevel) colour = withPeople(vColour, vLevel);
    #endif
    gl_FragColor = vec4(mix(uGround, shaded(colour), uStrength), 1.0);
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
  readonly colours: THREE.Color[];
  /** Shared with what is drawn over the hexagons. */
  readonly uniforms;
  private readonly continents: THREE.Color[];
  private readonly move: THREE.InstancedBufferAttribute;
  private readonly state: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly layer: THREE.InstancedBufferAttribute;
  private readonly goal: THREE.InstancedBufferAttribute | null;
  private readonly goalSize: THREE.InstancedBufferAttribute | null;
  private readonly focus = new Uint8Array(256 * 4).fill(255);
  private readonly focusTexture = new THREE.DataTexture(this.focus, 256, 1);
  private pair = -1;
  private falling: Falling = 'none';
  private places: Places | null = null;
  /** The hexagons that fall in the current step. */
  leaving: Leaving[] = [];
  private readonly layout: Layout;
  private readonly steps: Step[];
  private readonly population: Population;

  /** With `earth`, the hexagons can also travel to places inside the countries' real outlines; with `people`, their million people can be seen. */
  constructor(layout: Layout, steps: Step[], population: Population, earth = false, people = false) {
    this.population = population;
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
    this.goal = earth ? attribute('aGoal', 4) : null;
    this.goalSize = earth ? attribute('aGoalSize', 2) : null;
    this.uniforms = {
      ...globeUniforms,
      uT: { value: 0 },
      uPixel: { value: 1 },
      uFocus: { value: this.focusTexture },
      uGround: { value: GROUND },
      uInk: { value: INK },
      uStrength: { value: 1 },
      uPlace: { value: new THREE.Vector3(0, 0, 1) },
      uPhase: { value: new THREE.Vector4(0, 0, 0, 0) },
      ...crowdUniforms(),
    };
    this.material = new THREE.ShaderMaterial({
      defines: { ...(earth && { EARTH: '' }), ...(people && { CROWD: '' }) },
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: this.uniforms,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.setFocus(null);
  }

  /** 0: gone, 1: at full strength. */
  set strength(value: number) {
    this.material.uniforms.uStrength.value = value;
  }

  /** Fade every country that is not in the set, all the way or in part. Null brings all of them back. */
  setFocus(countries: ReadonlySet<number> | null, amount = 1) {
    for (let c = 0; c < 256; c++) this.focus.fill(!countries || countries.has(c) ? 255 : Math.round(255 * (1 - amount)), c * 4, c * 4 + 4);
    this.focusTexture.needsUpdate = true;
  }

  /** Show the map `t` of the way from step `k` to the next one. `places` is needed once `uPhase` is above 0. Returns whether `leaving` is new. */
  show(k: number, t: number, unitsPerPixel: number, falling: Falling, places: Places | null = null): boolean {
    const fresh = k !== this.pair || falling !== this.falling || places !== this.places;
    this.falling = falling;
    this.places = places;
    if (fresh) this.fill(k);
    this.material.uniforms.uT.value = t;
    this.material.uniforms.uPixel.value = unitsPerPixel;
    return fresh;
  }

  /** How many hexagons each country loses to a fall in its population. Those that merely change place are not losses. */
  private losses(k: number, next: number) {
    const [a, b] = [this.layout.at[k], this.layout.at[next]];
    const net = new Map<number, number>();
    const tally = (step: Layout['at'][number], sign: number) =>
      step.slot.forEach((slot, h) => {
        const country = this.layout.slotCountry[slot];
        net.set(country, (net.get(country) ?? 0) + sign * Number(!isPooled(step.fill[h])));
      });
    tally(a, 1);
    tally(b, -1);
    const falls = (c: number) =>
      (this.falling === 'all' || (this.falling !== 'none' && this.falling.has(c))) && this.steps[next].pop[c] < this.steps[k].pop[c];
    return new Map([...net].filter(([c, n]) => n > 0 && falls(c)));
  }

  private fill(k: number) {
    this.pair = k;
    const next = Math.min(k + 1, this.steps.length - 1);
    const topA = this.steps[k].top.map((t) => t.country);
    const topB = this.steps[next].top.map((t) => t.country);
    // Lowest rank first, so the largest country's outline ends up uppermost.
    const top = [...new Set([...topB, ...topA])].reverse();

    type Hex = [country: number, ax: number, ay: number, bx: number, by: number, inA: number, inB: number, fillA: number, fillB: number, stray: number, goal: number[]];
    const rest: Hex[] = [];
    const groups = new Map<number, Hex[]>(top.map((c) => [c, []]));
    const add = (h: Hex) => (groups.get(h[0]) ?? rest).push(h);
    const losses = this.losses(k, next);
    this.leaving = [];
    const goals = this.places && [this.places.at(k), this.places.at(next)];
    const none = [0, 0, 0, 0, 0, 0];
    /** Goals of a hexagon at either end. A fill of 0 marks an end that is no hexagon of that step: it stays with the other. */
    const goalOf = (a: Stand | null, b: Stand | null, from: Stand, to: Stand) => {
      if (!goals) return none;
      const [ax, ay, sizeA] = !a && !from.fill ? goals[1].subarray(3 * b!.h) : goals[0].subarray(3 * from.h);
      const [bx, by, sizeB] = !b && !to.fill ? goals[0].subarray(3 * a!.h) : goals[1].subarray(3 * to.h);
      return [ax, ay, bx, by, sizeA, sizeB];
    };
    for (const { a, b, from, to, block } of moves(this.layout, this.population, k, next)) {
      const { country, fill } = (b ?? a)!;
      const left = losses.get(country) ?? 0;
      const falls = !b && left > 0 && !isPooled(fill);
      if (falls) {
        losses.set(country, left - 1);
        // It rides along with its country until it lets go.
        const [dx, dy] = block ?? [to.x - from.x, to.y - from.y];
        this.leaving.push({ step: k, ax: from.x, ay: from.y, bx: from.x + dx, by: from.y + dy, colour: this.colours[country] });
      }
      const stray = a && b && block ? Math.min(1, Math.hypot(to.x - from.x - block[0], to.y - from.y - block[1]) / SQRT3) : 0;
      add([country, from.x, from.y, to.x, to.y, Number(!!a), b ? 1 : falls ? -1 : 0, (a ?? b)!.fill, fill, stray, goalOf(a, b, from, to)]);
    }

    let n = 0;
    const put = (hexes: Hex[], layer: number, outlineA: number, outlineB: number) => {
      for (const [country, ax, ay, bx, by, inA, inB, fillA, fillB, stray, goal] of hexes) {
        const c = (isPooled(fillB) ? this.continents : this.colours)[country];
        this.move.setXYZW(n, ax, ay, bx, by);
        this.state.setXYZW(n, inA, inB, outlineA, outlineB);
        this.look.setXYZW(n, c.r, c.g, c.b, country);
        this.layer.setXYZW(n, layer, LEVELS[fillA & 127], LEVELS[fillB & 127], stray);
        if (this.places) {
          this.goal!.setXYZW(n, goal[0], goal[1], goal[2], goal[3]);
          this.goalSize!.setXY(n, goal[4], goal[5]);
        }
        n++;
      }
    };
    put(rest, HEXAGON, 0, 0);
    for (const country of top) {
      const [oa, ob] = [Number(topA.includes(country)), Number(topB.includes(country))];
      for (const layer of [RIM, BACKING, HEXAGON]) put(groups.get(country)!, layer, oa, ob);
    }
    this.geometry.instanceCount = n;
    for (const attribute of [this.move, this.state, this.look, this.layer, ...(this.places ? [this.goal!, this.goalSize!] : [])]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, n * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }
}
