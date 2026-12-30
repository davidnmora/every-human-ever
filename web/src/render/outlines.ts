import * as THREE from 'three';
import { bySize, type Outline } from '../model/outlines.ts';
import { facing, lying } from './globe.ts';
import type { HexField } from './hexes.ts';

const common = /* glsl */ `
  ${lying}
  uniform vec3 uPlace;     // where the outlines' origin is, and how large they are
  uniform vec4 uPhase;
  uniform float uPixel;
  uniform sampler2D uFocus;
  uniform vec3 uGround;
  varying vec3 vColour;
  float focus(float country) {
    return 0.38 + 0.62 * texture2D(uFocus, vec2((country + 0.5) / 256.0, 0.5)).r;
  }
`;
const fillShader = /* glsl */ `
  attribute vec4 aLook;    // colour, country
  ${common}
  void main() {
    vColour = mix(uGround, aLook.rgb, focus(aLook.w));
    gl_Position = lay(uPlace.xy + uPlace.z * position.xy);
  }
`;
const lineShader = /* glsl */ `
  attribute vec4 aEnds;    // from x, y, to x, y
  attribute vec4 aOut;     // which way is out of the country, at either end
  attribute vec2 aOf;      // country, size of its piece of land
  ${common}
  uniform sampler2D uTop;  // one texel per country: 1 for the largest five
  uniform vec3 uInk;
  void main() {
    float zoom = uPlace.z / uPixel;
    float width = clamp(zoom * 0.006, 1.2, 3.0) * texture2D(uTop, vec2((aOf.x + 0.5) / 256.0, 0.5)).r;
    // Small islands would be nothing but line.
    width *= smoothstep(2.0, 16.0, aOf.y * zoom);
    float side = position.y * width * uPixel;
    vColour = mix(uGround, uInk, focus(aOf.x));
    vec2 at = uPlace.xy + uPlace.z * mix(aEnds.xy, aEnds.zw, position.x) + mix(aOut.xy, aOut.zw, position.x) * side;
    gl_Position = lay(at);
  }
`;
const fragmentShader = /* glsl */ `
  ${facing}
  uniform vec4 uPhase;
  uniform float uStrength;
  varying vec3 vColour;
  void main() {
    gl_FragColor = vec4(shaded(vColour), uPhase.z * uStrength);
  }
`;

/** The longest side of a triangle, in units of the projection: longer ones would cut through the globe. */
const LONGEST = 0.15;
/** Halves the sides of triangles until all are short. Both triangles at a side halve it in the same place, so no gaps open. */
function cut(triangles: number[][], points: number[], halve: (a: number, b: number) => number, into: number[]) {
  const halves = new Map<string, number>();
  const long = (a: number, b: number) => Math.hypot(points[3 * a] - points[3 * b], points[3 * a + 1] - points[3 * b + 1]);
  while (triangles.length) {
    const [a, b, c] = triangles.pop()!;
    const sides = [long(a, b), long(b, c), long(c, a)];
    const most = Math.max(...sides);
    if (most <= LONGEST) {
      into.push(a, b, c);
      continue;
    }
    // The longest side first.
    const [p, q, r] = most === sides[0] ? [a, b, c] : most === sides[1] ? [b, c, a] : [c, a, b];
    const key = p < q ? `${p} ${q}` : `${q} ${p}`;
    const middle = halves.get(key) ?? halve(p, q);
    halves.set(key, middle);
    triangles.push([p, middle, r], [middle, q, r]);
  }
}

/** The countries as they are on a world map, in the colours of the hexagons and over them. */
export class Outlines {
  readonly group = new THREE.Group();
  private readonly top = new Uint8Array(256 * 4);
  private readonly topTexture = new THREE.DataTexture(this.top, 256, 1);

  constructor(outlines: Outline[], field: HexField) {
    const uniforms = { ...field.uniforms, uTop: { value: this.topTexture } };
    const add = (geometry: THREE.BufferGeometry, vertexShader: string) => {
      const material = new THREE.ShaderMaterial({
        vertexShader, fragmentShader, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
        uniforms,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2 + this.group.children.length;
      this.group.add(mesh);
    };

    const [points, looks, corners, ends, out, of]: number[][] = [[], [], [], [], [], []];
    for (const country of bySize(outlines)) {
      const { r, g, b: b_ } = field.colours[country];
      for (const ring of outlines[country].rings) {
        const first = points.length / 3;
        const contour = Array.from({ length: ring.length / 2 }, (_, i) => new THREE.Vector2(ring[2 * i], ring[2 * i + 1]));
        const size = Math.sqrt(THREE.ShapeUtils.area(contour));
        const n = contour.length;
        // At a corner the line follows the middle of both edges, so that it has no gaps.
        const normals = contour.map((p, i) => {
          const [a, c] = [contour[(i + n - 1) % n], contour[(i + 1) % n]];
          const [before, after] = [new THREE.Vector2(p.y - a.y, a.x - p.x).normalize(), new THREE.Vector2(c.y - p.y, p.x - c.x).normalize()];
          const middle = before.clone().add(after).normalize();
          return middle.divideScalar(Math.max(0.5, middle.dot(after)));
        });
        contour.forEach((p, i) => {
          const j = (i + 1) % n;
          points.push(p.x, p.y, 0);
          looks.push(r, g, b_, country);
          ends.push(p.x, p.y, contour[j].x, contour[j].y);
          out.push(normals[i].x, normals[i].y, normals[j].x, normals[j].y);
          of.push(country, size);
        });
        cut(THREE.ShapeUtils.triangulateShape(contour, []).map((t) => t.map((corner) => first + corner)), points, (a, b) => {
          points.push((points[3 * a] + points[3 * b]) / 2, (points[3 * a + 1] + points[3 * b + 1]) / 2, 0);
          looks.push(r, g, b_, country);
          return points.length / 3 - 1;
        }, corners);
      }
    }
    const fill = new THREE.BufferGeometry();
    fill.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    fill.setAttribute('aLook', new THREE.Float32BufferAttribute(looks, 4));
    fill.setIndex(corners);
    const line = new THREE.InstancedBufferGeometry();
    line.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
    line.setIndex([0, 1, 2, 0, 2, 3]);
    line.setAttribute('aEnds', new THREE.InstancedBufferAttribute(new Float32Array(ends), 4));
    line.setAttribute('aOut', new THREE.InstancedBufferAttribute(new Float32Array(out), 4));
    line.setAttribute('aOf', new THREE.InstancedBufferAttribute(new Float32Array(of), 2));
    add(fill, fillShader);
    add(line, lineShader);
  }

  /** The countries with a dark outline, `t` of the way from one set to the next. */
  setTop(from: { country: number }[], to: { country: number }[], t: number) {
    this.top.fill(0);
    for (const { country } of from) this.top[4 * country] += 255 * (1 - t);
    for (const { country } of to) this.top[4 * country] += 255 * t;
    this.topTexture.needsUpdate = true;
  }
}
