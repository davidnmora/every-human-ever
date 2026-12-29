import * as THREE from 'three';
import type { Layout, Population } from '../model/data.ts';
import { hexX, hexY } from '../model/hexgrid.ts';
import type { Step } from '../model/steps.ts';
import { countryColour, GROUND, INK } from './palette.ts';

const HEXAGON = 0;
const RIM = 1;
const BACKING = 2;

const vertexShader = /* glsl */ `
  attribute vec4 aMove;    // from x, y, to x, y
  attribute vec4 aState;   // from size, to size, from outline, to outline
  attribute vec4 aLook;    // colour, country
  attribute float aLayer;
  uniform float uT;
  uniform float uPixel;    // world units per CSS pixel
  uniform sampler2D uFocus;  // one texel per country: 1 keeps its colour, 0 fades
  uniform vec3 uGround;
  uniform vec3 uInk;
  varying vec3 vColour;

  void main() {
    // New hexagons wait for the others to make room; leaving ones go first.
    float appear = smoothstep(0.1, 0.9, uT);
    float leave = 1.0 - smoothstep(0.0, 0.6, uT);
    float size = aState.x > 0.5 ? (aState.y > 0.5 ? 1.0 : leave) : appear;
    float outline = mix(aState.z, aState.w, uT);
    float big = 1.0 / uPixel;                       // hexagon radius in pixels
    float gap = clamp((big - 2.5) * 0.12, 0.0, 1.2) * uPixel;
    vec3 colour = aLook.rgb;
    float focus = texture2D(uFocus, vec2((aLook.w + 0.5) / 256.0, 0.5)).r;
    colour = mix(uGround, colour, 0.38 + 0.62 * focus);
    // Gaps open between hexagons on the move, so what lies behind them swells to keep the country whole.
    float swell = 1.03 + 0.4 * sin(3.14159 * uT);
    if (aLayer < 0.5) {
      size *= 1.0 - gap;
    } else if (aLayer < 1.5) {
      size *= swell + outline * clamp(big * 0.5, 1.2, 3.2) * uPixel;
      colour = mix(uGround, uInk, 0.38 + 0.62 * focus);
    } else {
      size *= swell;
      colour *= mix(1.0, 0.72, outline);
    }
    vColour = colour;
    vec2 centre = mix(aMove.xy, aMove.zw, uT);
    gl_Position = projectionMatrix * viewMatrix * vec4(centre + position.xy * size, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColour;
  void main() { gl_FragColor = vec4(vColour, 1.0); }
`;

/**
 * All hexagons of the map between two time steps, in one draw call. Instances are in painter's order: the rest of the
 * world, then each top-five country as outline, backing and hexagons, so that outlines lie over their neighbours.
 */
export class HexField {
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly colours: THREE.Color[];
  private readonly move: THREE.InstancedBufferAttribute;
  private readonly state: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly layer: THREE.InstancedBufferAttribute;
  private readonly focus = new Uint8Array(256 * 4).fill(255);
  private readonly focusTexture = new THREE.DataTexture(this.focus, 256, 1);
  private pair = -1;
  private readonly layout: Layout;
  private readonly steps: Step[];

  constructor(layout: Layout, steps: Step[], population: Population) {
    this.layout = layout;
    this.steps = steps;
    this.colours = population.countries.map((c, i) => countryColour(c.continent, layout.shades[i]));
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
    this.layer = attribute('aLayer', 1);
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

  /** Show the map `t` of the way from step `k` to the next one. */
  show(k: number, t: number, unitsPerPixel: number) {
    if (k !== this.pair) this.fill(k);
    this.material.uniforms.uT.value = t;
    this.material.uniforms.uPixel.value = unitsPerPixel;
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

    type Hex = [country: number, ax: number, ay: number, bx: number, by: number, inA: number, inB: number];
    const rest: Hex[] = [];
    const groups = new Map<number, Hex[]>(top.map((c) => [c, []]));
    const add = (h: Hex) => (groups.get(h[0]) ?? rest).push(h);
    // How much the whole map grows, so that hexagons without a counterpart still move with their surroundings.
    const grow = Math.sqrt(b.slot.length / a.slot.length);
    for (let i = 0, j = 0; i < a.slot.length || j < b.slot.length; ) {
      const sa = i < a.slot.length ? a.slot[i] : Infinity;
      const sb = j < b.slot.length ? b.slot[j] : Infinity;
      const country = this.layout.slotCountry[Math.min(sa, sb)];
      if (sa === sb) {
        add([country, hexX(a.q[i], a.r[i]), hexY(a.r[i]), hexX(b.q[j], b.r[j]), hexY(b.r[j]), 1, 1]);
        i++;
        j++;
      } else if (sa < sb) {
        const [x, y] = [hexX(a.q[i], a.r[i]), hexY(a.r[i])];
        add([country, x, y, x * grow, y * grow, 1, 0]);
        i++;
      } else {
        const [x, y] = [hexX(b.q[j], b.r[j]), hexY(b.r[j])];
        add([country, x / grow, y / grow, x, y, 0, 1]);
        j++;
      }
    }

    let n = 0;
    const put = (hexes: Hex[], layer: number, outlineA: number, outlineB: number) => {
      for (const [country, ax, ay, bx, by, inA, inB] of hexes) {
        const c = this.colours[country];
        this.move.setXYZW(n, ax, ay, bx, by);
        this.state.setXYZW(n, inA, inB, outlineA, outlineB);
        this.look.setXYZW(n, c.r, c.g, c.b, country);
        this.layer.setX(n, layer);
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
