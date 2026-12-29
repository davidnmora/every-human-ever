import * as THREE from 'three';
import type { Layout, Population } from '../model/data.ts';
import type { Tree } from '../model/tree.ts';
import { continentColour, countryColour, GROUND, INK } from './palette.ts';

const vertexShader = /* glsl */ `
  attribute vec3 aSide;    // direction in which this side of the column faces; z is 1 for the lid
  attribute vec4 aPlace;   // x, y at the bottom, x, y at the top
  attribute vec2 aYears;
  attribute vec2 aSize;
  attribute vec2 aOut;
  attribute vec3 aColour;
  uniform vec2 uYears;     // the part of time in view: its first year, and the cut
  uniform float uTall;     // scene units per year
  uniform float uWide;     // scene units per map unit
  uniform vec2 uMiddle;    // the point of the map in the middle of the scene
  uniform float uLeast;    // smallest radius that can be seen, in map units
  varying vec3 vColour;
  varying float vYear;
  varying float vLight;
  varying float vLid;

  void main() {
    vLid = aSide.z;
    bool hidden = aYears.x >= uYears.y || aYears.y <= uYears.x || (aSide.z > 0.5 && aYears.y < uYears.y);
    float year = clamp(mix(aYears.x, aYears.y, position.z), uYears.x, uYears.y);
    float t = (year - aYears.x) / (aYears.y - aYears.x);
    float size = mix(max(aSize.x, step(1e-4, aSize.x) * uLeast), max(aSize.y, step(1e-4, aSize.y) * uLeast), t);
    vec2 at = mix(aPlace.xy, aPlace.zw, t) + position.xy * size;
    vec3 spot = vec3((at.x - uMiddle.x) * uWide, (year - uYears.y) * uTall, -(at.y - uMiddle.y) * uWide);
    // The sides of one column catch the light a little; the side of the continent it is on matters more.
    vec3 lamp = (vec4(-0.62, 0.0, 0.78, 0.0) * viewMatrix).xyz;
    vec3 flat_ = normalize(vec3(lamp.x, 0.0, lamp.z));
    float own = dot(vec3(aSide.x, 0.0, -aSide.y), flat_);
    float coast = dot(vec3(aOut.x, 0.0, -aOut.y), flat_);
    vLight = aSide.z > 0.5 ? 1.0 : 0.76 + 0.13 * own + 0.17 * coast;
    vColour = aColour;
    vYear = year;
    gl_Position = hidden ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(spot, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec2 uYears;
  uniform float uFade;     // years over which the lower end disappears; 0 for none
  uniform float uRing;     // years between rings
  uniform float uToday;
  uniform float uPale;     // how far everything fades, so that the cut face stands out
  uniform vec3 uGround;
  uniform vec3 uInk;
  varying vec3 vColour;
  varying float vYear;
  varying float vLight;
  varying float vLid;
  void main() {
    vec3 colour = vColour * vLight;
    float each = vYear / uRing;
    float width = fwidth(each);
    float ring = 1.0 - smoothstep(0.5, 1.4, abs(fract(each + 0.5) - 0.5) / max(width, 1e-6));
    colour = mix(colour, uInk, 0.38 * ring * (1.0 - vLid) * (1.0 - smoothstep(0.08, 0.2, width)));
    // What has not happened yet is paler.
    colour = mix(colour, uGround, 0.42 * step(uToday, vYear));
    if (uFade > 0.0) colour = mix(uGround, colour, smoothstep(0.0, uFade, vYear - uYears.x));
    colour = mix(colour, uGround, uPale * (1.0 - vLid));
    gl_FragColor = vec4(colour, 1.0);
  }
`;

export type Stand = {
  from: number;
  cut: number;
  tall: number;
  wide: number;
  middle: [number, number];
  /** Map units per pixel. */
  pixel: number;
  fade: number;
  ring: number;
  pale: number;
};

/** The tree below the cut: every column in one draw call. */
export class Trunk {
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly years: Float32Array;

  constructor(tree: Tree, layout: Layout, population: Population, today: number) {
    this.years = tree.years;
    const corner = (i: number) => [Math.sin((i * Math.PI) / 3), Math.cos((i * Math.PI) / 3)];
    const [position, side, index]: number[][] = [[], [], []];
    for (let i = 0; i < 6; i++) {
      const [a, b] = [corner(i), corner(i + 1)];
      const n = position.length / 3;
      position.push(...a, 0, ...b, 0, ...b, 1, ...a, 1);
      const facing = [Math.sin(((i + 0.5) * Math.PI) / 3), Math.cos(((i + 0.5) * Math.PI) / 3), 0];
      for (let v = 0; v < 4; v++) side.push(...facing);
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    const lid = position.length / 3;
    for (let i = 0; i < 6; i++) {
      position.push(...corner(i), 1);
      side.push(0, 0, 1);
    }
    for (let i = 1; i < 5; i++) index.push(lid, lid + i, lid + i + 1);
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    this.geometry.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 3));
    this.geometry.setIndex(index);

    const countries = population.countries.map((c, i) => countryColour(c.continent, layout.shades[i]));
    const continents = population.continents.map((_, c) => continentColour(c));
    const colour = new Uint8Array(tree.count * 3);
    tree.who.forEach((w, i) => colour.set((w < 0 ? continents[-1 - w] : countries[w]).toArray().map((v) => v * 255), i * 3));
    const attribute = (name: string, array: Float32Array | Uint8Array, size: number, normalised = false) =>
      this.geometry.setAttribute(name, new THREE.InstancedBufferAttribute(array, size, normalised));
    attribute('aPlace', tree.place, 4);
    attribute('aYears', tree.years, 2);
    attribute('aSize', tree.size, 2);
    attribute('aOut', tree.out, 2);
    attribute('aColour', colour, 3, true);

    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
      uniforms: {
        uYears: { value: new THREE.Vector2() },
        uTall: { value: 1 },
        uWide: { value: 1 },
        uMiddle: { value: new THREE.Vector2() },
        uLeast: { value: 0 },
        uFade: { value: 0 },
        uRing: { value: 1000 },
        uToday: { value: today },
        uPale: { value: 0 },
        uGround: { value: GROUND },
        uInk: { value: INK },
      },
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
  }

  frame({ from, cut, tall, wide, middle, pixel, fade, ring, pale }: Stand) {
    const { uniforms: u } = this.material;
    u.uYears.value.set(from, cut);
    u.uTall.value = tall;
    u.uWide.value = wide;
    u.uMiddle.value.set(...middle);
    u.uLeast.value = 1.1 * pixel;
    u.uFade.value = fade;
    u.uRing.value = ring;
    u.uPale.value = pale;
    // Pieces are in order of time, so those above the cut can be left out.
    let [low, high] = [0, this.years.length / 2];
    while (low < high) {
      const half = (low + high) >> 1;
      if (this.years[2 * half] < cut) low = half + 1;
      else high = half;
    }
    this.geometry.instanceCount = low;
  }
}
