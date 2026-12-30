import * as THREE from 'three';
import type { Leaving } from './hexes.ts';
import { GROUND, INK } from './palette.ts';
import type { View } from './view.ts';

const MOST = 1500;
/** Screen pixels per second, and per second squared, so that a fall looks the same at every zoom. */
const GRAVITY = 1000;
const HOP = 190;
/** Drawn a little larger than on the map, and never smaller than this many pixels. */
const GROW = 1.25;
const SMALLEST = 4.5;

const vertexShader = /* glsl */ `
  attribute vec4 aPlace;   // x, y, size, angle
  attribute vec4 aTint;    // colour, how dark it has turned
  uniform vec3 uInk;
  varying vec3 vColour;
  varying vec2 vAt;
  void main() {
    float c = cos(aPlace.w);
    float s = sin(aPlace.w);
    vColour = mix(aTint.rgb, uInk, aTint.a);
    vAt = position.xy;
    gl_Position = projectionMatrix * viewMatrix * vec4(aPlace.xy + mat2(c, s, -s, c) * position.xy * aPlace.z, 0.0, 1.0);
  }
`;
const fragmentShader = /* glsl */ `
  uniform vec3 uGround;
  varying vec3 vColour;
  varying vec2 vAt;
  void main() {
    vec2 p = abs(vAt);
    float out1 = max(p.x, 0.5 * p.x + 0.8660254 * p.y) / 0.8660254;
    gl_FragColor = vec4(out1 > 0.8 ? uGround : vColour, 1.0);
  }
`;

/** Until it lets go a hexagon rides on the map. After that it lives in screen pixels. */
type Faller = Leaving & { go: number; loose: boolean; px: number; py: number; vx: number; vy: number; angle: number; spin: number; size: number };

/** Hexagons of people lost: they darken, let go in a sweep from west to east, and drop off the screen. */
export class Fallers {
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly tint: THREE.InstancedBufferAttribute;
  private all: Faller[] = [];

  constructor() {
    const corners = Array.from({ length: 6 }, (_, i) => [Math.sin((i * Math.PI) / 3), Math.cos((i * Math.PI) / 3), 0]);
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
    this.geometry.setIndex([0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 5, 4]);
    const attribute = (name: string) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, a);
      return a;
    };
    this.place = attribute('aPlace');
    this.tint = attribute('aTint');
    this.geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, depthTest: false, depthWrite: false,
      uniforms: { uInk: { value: INK }, uGround: { value: GROUND } },
    });
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  get busy() {
    return this.all.length > 0;
  }

  clear() {
    this.all = [];
  }

  /** Take over the hexagons that the map loses in the step now beginning. */
  add(leaving: Leaving[]) {
    const order = [...leaving].sort((a, b) => a.ax - b.ax);
    order.forEach((hexagon, i) => {
      if (this.all.length >= MOST) return;
      this.all.push({
        ...hexagon,
        go: 0.15 + 0.6 * ((i + Math.random()) / order.length),
        loose: false, px: 0, py: 0, vx: (Math.random() - 0.5) * 130, vy: -HOP * (0.6 + 0.6 * Math.random()),
        angle: 0, spin: (Math.random() - 0.5) * 9, size: 0,
      });
    });
  }

  /** `step` and `t` say where the map is, `dt` how many seconds have passed, `floor` where a hexagon is out of sight, and
   * `onMap` where a place of the map is now and whether it can be seen: it may be on the far side of the globe. */
  update(step: number, t: number, dt: number, view: View, floor: number, onMap: (x: number, y: number) => [x: number, y: number, seen: boolean]) {
    const unit = view.unitsPerPixel;
    let n = 0;
    this.all = this.all.filter((f) => {
      const here = f.step === step ? t : 1;
      const [x, y, seen] = f.loose ? [0, 0, true] : onMap(f.ax + (f.bx - f.ax) * here, f.ay + (f.by - f.ay) * here);
      if (!seen) return here < f.go;
      if (!f.loose && here >= f.go) {
        f.loose = true;
        [f.px, f.py] = view.toScreen(x, y);
        f.size = Math.max(SMALLEST, GROW / unit);
      }
      if (f.loose) {
        f.vy += GRAVITY * dt;
        f.px += f.vx * dt;
        f.py += f.vy * dt;
        f.angle += f.spin * dt;
        if (f.py > floor + f.size) return false;
        this.place.setXYZW(n, ...view.toWorld(f.px, f.py), f.size * unit, f.angle);
      } else {
        const ready = here / f.go;
        const size = 1 + ready * (Math.max(GROW, SMALLEST * unit) - 1);
        this.place.setXYZW(n, x, y, size, 0);
      }
      this.tint.setXYZW(n, f.colour.r, f.colour.g, f.colour.b, f.loose ? 1 : Math.min(1, (1.6 * here) / f.go));
      n++;
      return true;
    });
    this.geometry.instanceCount = n;
    for (const a of [this.place, this.tint]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * 4);
      a.needsUpdate = true;
    }
  }
}
