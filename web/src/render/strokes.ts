import * as THREE from 'three';
import { MAP_YEAR } from '../model/places.ts';
import { behind, curl, globeUniforms } from './globe.ts';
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
  /** Figures are never larger than so many pixels, if given. */
  most?: number;
  /** Nothing further back than this is drawn. */
  until?: number;
  /** Nothing more recent than this is drawn. */
  since?: number;
  /** How far lines are light instead of in their own colour, for the night. */
  lit?: number;
  /** How far lines get paler and softer the longer ago they are, because less is known: 0 to 1. */
  vague?: number;
  /** How far the pieces that are not marked fade behind those that are, 0 to 1. */
  single?: number;
  /** How much of the globe's bend it follows, 0 to 1 (1 if not given), and how far it is moved after that, in scene units. */
  curl?: number;
  shift?: [number, number, number];
};

/** Years ago until which lines are clear, and from which on they are as vague as they get. */
const [CLEAR, VAGUEST] = [500, 60_000];

/** The same as in the shader below. */
export const vagueness = (year: number) => Math.min(1, Math.log(Math.max(1, (MAP_YEAR - year) / CLEAR)) / Math.log(VAGUEST / CLEAR));

/** How round the map is while lines change over to the way they take on a globe. */
export const REROUTE = [0.35, 0.9] as const;

export const place = /* glsl */ `
  ${curl}
  uniform vec4 uSheet;
  uniform float uCurl;
  uniform vec3 uShift;
  ${behind}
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
    vec3 spot = vec3((at.x - uCentre.x) * uScale, height * uYears.y, (at.z - uCentre.y) * uScale);
    float bent = uGlobe.w * uCurl;
    if (bent > 0.0) {
      vec3 up2;
      vec3 there = curl(vec3(uSheet.xy + vec2(spot.x, -spot.z) / uSheet.z, (spot.y - uSheet.w) / uSheet.z), bent, up2);
      spot = vec3((there.x - uSheet.x) * uSheet.z, uSheet.w + there.z * uSheet.z, (uSheet.y - there.y) * uSheet.z);
    }
    return spot + uShift;
  }
  /** The middle of the globe, as seen by the camera, and which way is up from there. */
  vec3 globeMiddle() {
    vec2 top = (uSummit.xy - uSheet.xy) * uSheet.z;
    return (viewMatrix * vec4(top.x, uSheet.w - uGlobe.z * uSheet.z / max(uGlobe.w, 0.001), -top.y, 1.0)).xyz;
  }
`;
export const uniforms = () => ({
  ...globeUniforms,
  uCurl: { value: 1 },
  uShift: { value: new THREE.Vector3() },
  uCentre: { value: new THREE.Vector2() },
  uScale: { value: 1 },
  uYears: { value: new THREE.Vector2() },
  uBend: { value: 0 },
  uPixel: { value: 0 },
  uWidth: { value: 1 },
  uLeast: { value: 1 },
  uMost: { value: 1e9 },
  uStrength: { value: 1 },
  uUntil: { value: -1e9 },
  uSingle: { value: 0 },
  uSince: { value: 1e9 },
  uLit: { value: 0 },
  uVague: { value: 0 },
  uGround: { value: GROUND },
  uInk: { value: INK },
  uSize: { value: new THREE.Vector2(1, 1) },
});

export function apply(mesh: THREE.Mesh, frame: Frame) {
  const { uniforms: u } = mesh.material as THREE.ShaderMaterial;
  u.uCurl.value = frame.curl ?? 1;
  u.uShift.value.set(...(frame.shift ?? [0, 0, 0]));
  u.uCentre.value.set(...frame.centre);
  u.uScale.value = frame.scale;
  u.uYears.value.set(frame.year, frame.tall);
  u.uBend.value = frame.bend ?? 0;
  u.uPixel.value = frame.pixel;
  u.uWidth.value = frame.width;
  u.uLeast.value = frame.least;
  u.uMost.value = frame.most ?? 1e9;
  u.uStrength.value = frame.strength;
  u.uUntil.value = Math.max(-1e9, frame.until ?? -1e9);
  u.uSingle.value = frame.single ?? 0;
  u.uSince.value = frame.since ?? 1e9;
  u.uLit.value = frame.lit ?? 0;
  u.uVague.value = frame.vague ?? 0;
  mesh.visible = frame.strength > 0.004;
}

/** One piece of a line: x, year, depth, width at both ends, and its colour. */
export type Stroke = { a: [number, number, number, number]; b: [number, number, number, number]; colour: THREE.Color; marked?: boolean; /** How vague it is, 0 to 1, where that cannot be told from its years. */ faint?: number; /** Where its ends are on a globe instead, as x and y in the projection, if not where they are on the flat map. */ over?: [[number, number] | null, [number, number] | null] };

/** Many straight pieces of line, with round ends so that they join up. */
export class Strokes {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** The pale inside of hollow lines: the same pieces again, a little thinner and nearer. */
  private readonly core: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null = null;

  /** Lines are round like a thread, unless they are flat. Hollow ones have two edges and a pale inside, where they are wide enough. */
  constructor(onTop = false, flat = false, hollow = false) {
    const geometry = new THREE.InstancedBufferGeometry();
    // Along the piece (0 or 1), across it, and past its end.
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, -1, 0, 1, -1, 1, -1, 1, 1, 1, 1]), 3));
    geometry.setIndex([0, 2, 1, 1, 2, 3]);
    geometry.instanceCount = 0;
    const material = (core: boolean) => new THREE.ShaderMaterial({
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
        attribute float aFaint;
        attribute vec4 aOver;    // the ends on a globe, or far away for none
        uniform float uUntil;
        uniform float uSingle;
        uniform float uSince;
        uniform float uLit;
        uniform float uVague;
        varying float vVague;
        varying float vDown;
        varying vec3 vColour;
        varying vec3 vAt;       // along in radii, across, length in radii
        varying float vUp;
        varying float vSolid;
        varying vec3 vSeen;
        flat varying vec3 vMiddle;
        flat varying vec3 vUpward;
        vec3 rerouted(vec3 at, vec2 over) {
          if (over.x > 99.0) return at;
          vec2 there = uGlobe.xy + uGlobe.z * over;
          return vec3(mix(at.xz, vec2(there.x, -there.y), smoothstep(${REROUTE[0].toFixed(2)}, ${REROUTE[1].toFixed(2)}, uGlobe.w)), at.y).xzy;
        }
        void main() {
          vec4 a = viewMatrix * vec4(stand(rerouted(aFrom.xyz, aOver.xy)), 1.0);
          vec4 b = viewMatrix * vec4(stand(rerouted(aTo.xyz, aOver.zw)), 1.0);
          vec4 view = mix(a, b, position.x);
          float unit = uPixel * -view.z;
          float wanted = mix(aFrom.w, aTo.w, position.x) * uWidth;
          float r = max(wanted, uLeast * unit);
          float front = 0.0;
          ${core ? `// The edges are at least so many pixels wide.
          front = r;
          r = max(1e-9, r - max(1.15 * unit, 0.3 * r));` : ''}
          vec2 flow = b.xy / b.z - a.xy / a.z;
          flow = length(flow) > 1e-7 ? -normalize(flow) : vec2(0.0, 1.0);
          flow *= -sign(a.z);
          if (dot(b.xy / -b.z - a.xy / -a.z, flow) < 0.0) flow = -flow;
          view.xy += (vec2(-flow.y, flow.x) * position.y + flow * position.z) * r;
          float far = length(b.xy / -b.z - a.xy / -a.z) * -view.z / r;
          vAt = vec3(position.x * far + position.z, position.y, far);
          vSeen = view.xyz;
          vMiddle = globeMiddle();
          vUpward = viewMatrix[1].xyz;
          vUp = mix(up(aFrom.y), up(aTo.y), position.x) - up(uUntil);
          vDown = uSince > 1e8 ? 1.0 : mix(up(aFrom.y), up(aTo.y), position.x) - up(uSince);
          vColour = mix(aColour, vec3(0.95, 0.97, 0.96), uLit);
          // The last centuries are known best; from about 60,000 years ago on nothing gets much vaguer.
          vVague = aFaint + uVague * clamp(log(max(1.0, (${MAP_YEAR.toFixed(1)} - mix(aFrom.y, aTo.y, position.x)) / ${CLEAR.toFixed(1)})) / log(${(VAGUEST / CLEAR).toFixed(1)}), 0.0, 1.0);
          // Lines thinner than the least width are paler instead.
          vSolid = clamp(0.45 + 0.55 * wanted / (uLeast * unit), 0.0, 1.0);
          vSolid *= mix(1.0 - 0.86 * uSingle, 1.0, aMark);
          gl_Position = projectionMatrix * view;
          if (front > 0.0) {
            // In front of its own edges, but not of lines that pass before it.
            vec4 nearer = projectionMatrix * vec4(view.xy, view.z + front, 1.0);
            gl_Position.z = nearer.z / nearer.w * gl_Position.w;
          }
          // Marked pieces come before the others, and keep their order among themselves.
          if (uSingle > 0.01) gl_Position.z = mix(gl_Position.z, -gl_Position.w, 0.5 * aMark);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec4 uGlobe;
        uniform vec4 uSheet;
        varying vec3 vSeen;
        flat varying vec3 vMiddle;
        flat varying vec3 vUpward;
        ${behind}
        uniform vec3 uGround;
        uniform float uStrength;
        varying vec3 vColour;
        varying vec3 vAt;
        varying float vUp;
        varying float vDown;
        varying float vSolid;
        varying float vVague;
        void main() {
          if (vUp > 0.0 || vDown < 0.0) discard;
          float past = vAt.x < 0.0 ? vAt.x : max(0.0, vAt.x - vAt.z);
          float d = length(vec2(past, vAt.y));
          if (d > 1.0 || behindGlobe(vSeen, uGlobe.w, vMiddle, vUpward)) discard;
          vec3 colour = vColour${flat ? '' : ' * (0.86 + 0.2 * sqrt(1.0 - vAt.y * vAt.y) + 0.06 * vAt.y)'};
          float sure = (1.0 - 0.4 * vVague)${core ? '' : ' * mix(1.0, 1.0 - smoothstep(0.4, 1.0, abs(vAt.y)), 0.7 * vVague)'};
          gl_FragColor = vec4(mix(uGround, colour, uStrength * vSolid * sure${core ? ' * 0.16' : ''}), 1.0);
        }
      `,
    });
    this.mesh = new THREE.Mesh(geometry, material(false));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = onTop ? 5 : 1;
    if (hollow) {
      this.core = new THREE.Mesh(geometry, material(true));
      this.core.frustumCulled = false;
      this.core.renderOrder = this.mesh.renderOrder + 0.5;
      this.mesh.add(this.core);
    }
  }

  set(strokes: Stroke[]) {
    const { geometry } = this.mesh;
    const [from, to, colour] = [new Float32Array(strokes.length * 4), new Float32Array(strokes.length * 4), new Uint8Array(strokes.length * 3)];
    const marks = Uint8Array.from(strokes, (stroke) => Number(!!stroke.marked));
    const faint = Float32Array.from(strokes, (stroke) => stroke.faint ?? 0);
    const over = new Float32Array(strokes.length * 4).fill(1e3);
    strokes.forEach(({ a, b, colour: c, over: other }, i) => {
      if (other?.[0]) over.set(other[0], 4 * i);
      if (other?.[1]) over.set(other[1], 4 * i + 2);
      from.set(a, 4 * i);
      to.set(b, 4 * i);
      colour.set([c.r * 255, c.g * 255, c.b * 255], 3 * i);
    });
    geometry.dispose();
    geometry.setAttribute('aFrom', new THREE.InstancedBufferAttribute(from, 4));
    geometry.setAttribute('aTo', new THREE.InstancedBufferAttribute(to, 4));
    geometry.setAttribute('aOver', new THREE.InstancedBufferAttribute(over, 4));
    geometry.setAttribute('aMark', new THREE.InstancedBufferAttribute(marks, 1));
    geometry.setAttribute('aFaint', new THREE.InstancedBufferAttribute(faint, 1));
    geometry.setAttribute('aColour', new THREE.InstancedBufferAttribute(colour, 3, true));
    geometry.instanceCount = strokes.length;
  }

  frame(frame: Frame) {
    apply(this.mesh, frame);
    if (this.core) apply(this.core, frame);
  }
}
