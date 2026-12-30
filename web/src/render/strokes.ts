import * as THREE from 'three';
import { MAP_YEAR } from '../model/places.ts';
import { GROUND, INK } from './palette.ts';

/** Where a drawing stands in the scene: years become heights, going up into the past. */
export type Frame = {
  /** The place (x and depth) that is in the middle, and scene units per unit of place. */
  centre: [number, number];
  scale: number;
  /** The year at height 0, and scene units per year. With a bend (see model/axis.ts), the height above today at height 0,
   * and scene units per year near today. */
  year: number;
  tall: number;
  bend?: number;
  /** Scene units per pixel at distance 1. */
  pixel: number;
  /** 0: gone, 1: at full strength. */
  strength: number;
  /** Widths are in scene units times this, but never less than so many pixels. */
  width: number;
  least: number;
  /** Nothing further back than this is drawn. */
  until?: number;
  /** How far the pieces that are not marked fade behind those that are, 0 to 1. */
  single?: number;
};

const place = /* glsl */ `
  uniform vec2 uCentre;
  uniform float uScale;
  uniform vec2 uYears;    // year at height 0, height of a year
  uniform float uBend;    // 0 for an even axis
  uniform float uPixel;
  uniform float uWidth;
  uniform float uLeast;
  // The same as heightAt in model/axis.ts, or the years themselves, upside down.
  float up(float year) {
    if (uBend == 0.0) return -year;
    float ago = ${MAP_YEAR.toFixed(1)} - year;
    float x = ago / uBend;
    // Close to 1 a logarithm is too coarse.
    return x <= 0.0 ? ago : uBend * (x < 0.05 ? x * (1.0 - x * (0.5 - x * (1.0 / 3.0 - x * 0.25))) : log(1.0 + x));
  }
  vec3 stand(vec3 at) {
    float height = uBend == 0.0 ? uYears.x - at.y : up(at.y) - uYears.x;
    return vec3((at.x - uCentre.x) * uScale, height * uYears.y, (at.z - uCentre.y) * uScale);
  }
`;
const uniforms = () => ({
  uCentre: { value: new THREE.Vector2() },
  uScale: { value: 1 },
  uYears: { value: new THREE.Vector2() },
  uBend: { value: 0 },
  uPixel: { value: 0 },
  uWidth: { value: 1 },
  uLeast: { value: 1 },
  uStrength: { value: 1 },
  uUntil: { value: -1e9 },
  uSingle: { value: 0 },
  uGround: { value: GROUND },
  uInk: { value: INK },
  uSize: { value: new THREE.Vector2(1, 1) },
});

function apply(mesh: THREE.Mesh, frame: Frame) {
  const { uniforms: u } = mesh.material as THREE.ShaderMaterial;
  u.uCentre.value.set(...frame.centre);
  u.uScale.value = frame.scale;
  u.uYears.value.set(frame.year, frame.tall);
  u.uBend.value = frame.bend ?? 0;
  u.uPixel.value = frame.pixel;
  u.uWidth.value = frame.width;
  u.uLeast.value = frame.least;
  u.uStrength.value = frame.strength;
  u.uUntil.value = Math.max(-1e9, frame.until ?? -1e9);
  u.uSingle.value = frame.single ?? 0;
  mesh.visible = frame.strength > 0.004;
}

/** One piece of a line: x, year, depth, width at both ends, and its colour. */
export type Stroke = { a: [number, number, number, number]; b: [number, number, number, number]; colour: THREE.Color; marked?: boolean };

/** Many straight pieces of line, with round ends so that they join up. */
export class Strokes {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

  /** Lines are round like a thread, unless they are flat. */
  constructor(onTop = false, flat = false) {
    const geometry = new THREE.InstancedBufferGeometry();
    // Along the piece (0 or 1), across it, and past its end.
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, -1, 0, 1, -1, 1, -1, 1, 1, 1, 1]), 3));
    geometry.setIndex([0, 2, 1, 1, 2, 3]);
    geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      uniforms: uniforms(),
      side: THREE.DoubleSide,
      // Solid all the same, but so it comes after the outlines of the map, which are not.
      transparent: onTop,
      depthTest: !onTop,
      depthWrite: !onTop,
      vertexShader: /* glsl */ `
        ${place}
        attribute vec4 aFrom;
        attribute vec4 aTo;
        attribute vec3 aColour;
        attribute float aMark;
        uniform float uUntil;
        uniform float uSingle;
        varying vec3 vColour;
        varying vec3 vAt;       // along in radii, across, length in radii
        varying float vUp;
        varying float vSolid;
        void main() {
          vec4 a = viewMatrix * vec4(stand(aFrom.xyz), 1.0);
          vec4 b = viewMatrix * vec4(stand(aTo.xyz), 1.0);
          vec4 view = mix(a, b, position.x);
          float unit = uPixel * -view.z;
          float wanted = mix(aFrom.w, aTo.w, position.x) * uWidth;
          float r = max(wanted, uLeast * unit);
          vec2 flow = b.xy / b.z - a.xy / a.z;
          flow = length(flow) > 1e-7 ? -normalize(flow) : vec2(0.0, 1.0);
          flow *= -sign(a.z);
          if (dot(b.xy / -b.z - a.xy / -a.z, flow) < 0.0) flow = -flow;
          view.xy += (vec2(-flow.y, flow.x) * position.y + flow * position.z) * r;
          float far = length(b.xy / -b.z - a.xy / -a.z) * -view.z / r;
          vAt = vec3(position.x * far + position.z, position.y, far);
          vUp = mix(up(aFrom.y), up(aTo.y), position.x) - up(uUntil);
          vColour = aColour;
          // Lines thinner than the least width are paler instead.
          vSolid = clamp(0.45 + 0.55 * wanted / (uLeast * unit), 0.0, 1.0);
          vSolid *= mix(1.0 - 0.86 * uSingle, 1.0, aMark);
          gl_Position = projectionMatrix * view;
          // Marked pieces come before the others, and keep their order among themselves.
          if (uSingle > 0.01) gl_Position.z = mix(gl_Position.z, -gl_Position.w, 0.5 * aMark);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uGround;
        uniform float uStrength;
        varying vec3 vColour;
        varying vec3 vAt;
        varying float vUp;
        varying float vSolid;
        void main() {
          if (vUp > 0.0) discard;
          float past = vAt.x < 0.0 ? vAt.x : max(0.0, vAt.x - vAt.z);
          float d = length(vec2(past, vAt.y));
          if (d > 1.0) discard;
          vec3 colour = vColour${flat ? '' : ' * (0.86 + 0.2 * sqrt(1.0 - vAt.y * vAt.y) + 0.06 * vAt.y)'};
          gl_FragColor = vec4(mix(uGround, colour, uStrength * vSolid), 1.0);
        }
      `,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = onTop ? 5 : 1;
  }

  set(strokes: Stroke[]) {
    const { geometry } = this.mesh;
    const [from, to, colour] = [new Float32Array(strokes.length * 4), new Float32Array(strokes.length * 4), new Uint8Array(strokes.length * 3)];
    const marks = Uint8Array.from(strokes, (stroke) => Number(!!stroke.marked));
    strokes.forEach(({ a, b, colour: c }, i) => {
      from.set(a, 4 * i);
      to.set(b, 4 * i);
      colour.set([c.r * 255, c.g * 255, c.b * 255], 3 * i);
    });
    geometry.dispose();
    geometry.setAttribute('aFrom', new THREE.InstancedBufferAttribute(from, 4));
    geometry.setAttribute('aTo', new THREE.InstancedBufferAttribute(to, 4));
    geometry.setAttribute('aMark', new THREE.InstancedBufferAttribute(marks, 1));
    geometry.setAttribute('aColour', new THREE.InstancedBufferAttribute(colour, 3, true));
    geometry.instanceCount = strokes.length;
  }

  frame(frame: Frame) {
    apply(this.mesh, frame);
  }
}

export type Dot = { at: [number, number, number]; colour: THREE.Color; female: boolean; size: number; /** 0: full colour, 1: gone. */ pale?: number };

/** People, as in any family tree: circles for women, squares for men. */
export class Dots {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

  constructor() {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      uniforms: uniforms(),
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        ${place}
        attribute vec4 aAt;     // place, and size
        attribute vec4 aLook;   // colour, 1 for women
        attribute float aPale;
        varying float vPale;
        varying vec3 vColour;
        varying vec2 vAt;
        varying float vFemale;
        varying float vRim;
        uniform float uUntil;
        void main() {
          vec4 view = viewMatrix * vec4(stand(aAt.xyz), 1.0);
          float unit = uPixel * -view.z;
          float r = max(aAt.w * uWidth, uLeast * unit);
          // A square of the same area as the circle.
          view.xy += position.xy * r * (aLook.w > 0.5 ? 1.0 : 0.886);
          vRim = r > 4.0 * unit ? 1.7 * unit / r : 0.0;
          vColour = aLook.rgb;
          vAt = position.xy;
          vFemale = aLook.w;
          vPale = aPale;
          gl_Position = aAt.y < uUntil ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uGround;
        uniform vec3 uInk;
        uniform float uStrength;
        varying vec3 vColour;
        varying vec2 vAt;
        varying float vFemale;
        varying float vRim;
        varying float vPale;
        void main() {
          float d = vFemale > 0.5 ? length(vAt) : max(abs(vAt.x), abs(vAt.y));
          if (d > 1.0) discard;
          vec3 colour = d > 1.0 - vRim ? uInk : vColour;
          gl_FragColor = vec4(mix(uGround, colour, uStrength * (1.0 - vPale)), 1.0);
        }
      `,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  set(dots: Dot[]) {
    const { geometry } = this.mesh;
    const [at, look] = [new Float32Array(dots.length * 4), new Uint8Array(dots.length * 4)];
    dots.forEach((dot, i) => {
      at.set([...dot.at, dot.size], 4 * i);
      look.set([dot.colour.r * 255, dot.colour.g * 255, dot.colour.b * 255, dot.female ? 255 : 0], 4 * i);
    });
    geometry.dispose();
    geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
    geometry.setAttribute('aPale', new THREE.InstancedBufferAttribute(Float32Array.from(dots, (dot) => dot.pale ?? 0), 1));
    geometry.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4, true));
    geometry.instanceCount = dots.length;
  }

  frame(frame: Frame) {
    apply(this.mesh, frame);
  }
}
