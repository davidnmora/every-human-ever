import * as THREE from 'three';
import { apply, place, uniforms, type Frame } from './strokes.ts';

/** `size` is the radius of the circle that stands for someone too small to be seen; a figure is `TALL` times as high. */
export type Figure = {
  at: [number, number, number]; colour: THREE.Color; female: boolean; size: number;
  /** 0: full colour, 1: gone. */
  pale?: number;
  /** One of the three people of the story: dark clothes, and a sash (1), two stripes (2) or a broad hem (3) in their colour. */
  own?: number;
};

export const TALL = 3.2;
/** How far a figure reaches above and below the place where it stands, in sizes. Lines end behind its body. */
export const [OVER, UNDER] = [TALL - 1, 1];
/** Below this many pixels nobody can be recognised, and a figure is a circle or a square, as in any family tree. */
const [MARK, WHOLE] = [6, 10];

const n = (v: number) => v.toFixed(4);

/** Draws one person: the colour at a place, measured in heights from the feet, and the distance from the outline. */
export const person = /* glsl */ `
  /** Height in pixels; cosine and sine of the turn and of the tilt. */
  float high;
  vec4 seenAs;
  /** A place on the axis of the figure, or in front of it, as seen. */
  vec2 seen(float y, float front) {
    return vec2(-front * seenAs.y, y * seenAs.z - front * seenAs.x * seenAs.w);
  }
  /** Two balls and the cone around them: distance from the outline, and the direction of the surface. */
  float cone(vec2 p, vec2 a, vec2 b, float ra, float rb, out vec3 normal) {
    vec2 q0 = p - a;
    vec2 ab = b - a;
    float h = dot(ab, ab);
    vec2 q = vec2(abs(q0.x * ab.y - q0.y * ab.x), dot(q0, ab)) / h;
    float d = ra - rb;
    vec2 c = vec2(sqrt(max(1e-6, h - d * d)), d);
    float k = c.x * q.y - c.y * q.x;
    float t = clamp(k / c.x, 0.0, 1.0);
    vec2 out2 = (q0 - ab * t) / mix(ra, rb, t);
    normal = vec3(out2, sqrt(max(0.0, 1.0 - dot(out2, out2))));
    float m = dot(q, q);
    if (k < 0.0) return sqrt(h * m) - ra;
    if (k > c.x) return sqrt(h * (m + 1.0 - 2.0 * q.y)) - rb;
    return dot(c, q) - ra;
  }
  float ball(vec2 p, vec2 a, float r, out vec3 normal) {
    vec2 q = (p - a) / r;
    normal = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q))));
    return length(p - a) - r;
  }
  /** The direction (up, to the front) that a seen one has on the figure itself. */
  vec2 local(vec3 v) {
    float toward = v.z * seenAs.z - v.y * seenAs.w;
    return vec2(v.y * seenAs.z + v.z * seenAs.w, toward * seenAs.x - v.x * seenAs.y);
  }
  float inside(float d) { return clamp(0.5 - d * high, 0.0, 1.0); }

  vec3 person(vec2 at, float tall, vec4 angles, bool female, float own, vec3 tone, out float whole) {
    high = tall;
    seenAs = angles;
    vec3 nBody, nHead, nHair;
    float body = female
      ? cone(at, seen(0.235, 0.0), seen(0.60, 0.0), 0.235, 0.105, nBody)
      : cone(at, seen(0.140, 0.0), seen(0.53, 0.0), 0.140, 0.215, nBody);
    vec2 crown = seen(0.83, 0.0);
    float head = ball(at, crown, 0.155, nHead);
    float hair = female ? cone(at, seen(0.835, -0.045), seen(0.63, -0.07), 0.195, 0.165, nHair) : 1.0;
    whole = min(min(body, head), hair);

    // One colour from head to foot, like a piece in a game: it is no one's skin.
    vec3 plain = own > 0.0 ? mix(uInk, vec3(1.0), 0.09) : tone;
    vec3 clothes = plain;
    vec3 dark = own > 0.0 ? uInk * 0.55 : mix(tone * 0.45, uInk, 0.45);
    if (own > 0.0) {
      // On the surface, so that it goes around the figure.
      float up = (at.y + nBody.z * 0.2 * seenAs.w) / seenAs.z;
      float band = own < 1.5 ? abs(up - 0.42 - 0.75 * nBody.x * 0.2) - 0.055
        : own < 2.5 ? abs(abs(up - 0.37) - 0.085) - 0.04
        : up - 0.2;
      clothes = mix(clothes, mix(tone, vec3(1.0), 0.3), inside(band));
    }
    // Shapes are flat when small: light needs room to be seen.
    float round = smoothstep(16.0, 60.0, high);
    vec3 sun = normalize(vec3(-0.45, 0.65, 0.62));
    vec3 lit = 1.0 + round * 0.42 * (vec3(dot(nBody, sun), dot(nHead, sun), dot(nHair, sun)) - 0.55);
    // The head throws a little shade on the shoulders.
    lit.x -= round * 0.16 * smoothstep(0.09, 0.0, head);
    vec2 facing = local(nHead);
    // A line for the edge of the hair: up and to the back.
    float cap = (female ? -0.16 : -0.05) - dot(facing, vec2(0.80, -0.60));
    vec3 face = mix(plain * lit.y, dark * lit.y, clamp(0.5 - cap * 0.155 * high, 0.0, 1.0));

    bool behind = seenAs.x >= 0.0;
    vec3 colour = dark * lit.z;
    colour = mix(colour, clothes * lit.x, inside(body));
    // A fine line sets the head off from the body.
    colour = mix(colour, dark, inside(head - 0.9 / high - 0.008) * smoothstep(12.0, 24.0, high) * 0.7);
    colour = mix(colour, face, inside(head));
    if (!behind) colour = mix(colour, dark * lit.z, inside(hair));
    return colour;
  }
`;

/**
 * People: a head and a body, without faces. A woman is wide at the bottom and has long hair; a man is wide at the shoulders.
 * They are round bodies made of balls and cones, which look the same worked out per pixel as built of triangles, but stay
 * smooth at any size and cost one square each. They stand upright, turn with the scene, and lean back when seen from above.
 */
export class Figures {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

  constructor() {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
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
        attribute vec2 aMore;   // how pale, and which of the three
        uniform float uUntil;
        uniform float uMost;
        varying vec2 vAt;       // from the feet, in heights of the figure
        varying vec3 vColour;
        varying float vFemale;
        varying vec2 vMore;
        varying float vHigh;    // pixels
        varying vec4 vSeen;     // cosine and sine of the turn and of the tilt
        void main() {
          vec4 view = viewMatrix * vec4(stand(aAt.xyz), 1.0);
          float unit = uPixel * -view.z;
          float r = clamp(aAt.w * uWidth, uLeast * unit, uMost * unit);
          float high = r * ${n(TALL)};
          vHigh = high / unit;
          // Room for the smoothed edge.
          float edge = 3.0 / vHigh;
          vAt = vec2(position.x * (0.34 + edge), mix(-0.03 - edge, 1.04 + edge, position.y));
          view.xy += vec2(vAt.x, vAt.y - ${n(UNDER / TALL)}) * high;
          float lean = 0.4 * clamp(viewMatrix[1][2], 0.0, 1.0);
          vec2 turn = vec2(viewMatrix[0][0], -viewMatrix[2][0]);
          vSeen = vec4(turn / max(1e-4, length(turn)), sqrt(1.0 - lean * lean), lean);
          vColour = aLook.rgb;
          vFemale = aLook.w;
          vMore = aMore;
          vec3 foot = (viewMatrix * vec4(stand(aAt.xyz), 1.0)).xyz;
          gl_Position = behindGlobe(foot, uGlobe.w, globeMiddle(), viewMatrix[1].xyz) || aAt.y < uUntil || aMore.x > 0.996 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uGround;
        uniform vec3 uInk;
        uniform float uStrength;
        varying vec2 vAt;
        varying vec3 vColour;
        varying float vFemale;
        varying vec2 vMore;
        varying float vHigh;
        varying vec4 vSeen;

        ${person}
        void main() {
          bool female = vFemale > 0.5;
          float own = floor(vMore.y + 0.5);
          float whole;
          vec3 plain = own > 0.0 ? mix(uInk, vec3(1.0), 0.09) : vColour;
          vec3 colour = person(vAt, vHigh, vSeen, female, own, vColour, whole);

          // Too small to be recognised: the marks of a family tree.
          float known = smoothstep(${n(MARK)}, ${n(WHOLE)}, vHigh);
          vec2 q = vAt - vec2(0.0, ${n(UNDER / TALL)});
          float mark = female ? length(q) - ${n(1 / TALL)} : max(abs(q.x), abs(q.y)) - ${n(0.886 / TALL)};
          whole = mix(mark, whole, known);
          colour = mix(plain, colour, known);

          // The outline, and for the three a pale one, which sets them off from lines and hexagons.
          float rim = 1.2 * smoothstep(9.0, 24.0, vHigh) + 0.003 * vHigh;
          float edge = clamp(0.5 + whole * vHigh + rim, 0.0, 1.0);
          colour = mix(colour, own > 0.0 ? vec3(0.97, 0.985, 0.98) : uInk, edge * min(1.0, rim));
          float there = uStrength * (1.0 - vMore.x);
          float cover = inside(whole - (own > 0.0 ? rim * 0.7 / vHigh : 0.0)) * min(1.0, there * 5.0);
          if (cover < 0.004) discard;
          gl_FragColor = vec4(mix(uGround, colour, there), cover);
        }
      `,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  set(figures: Figure[]) {
    const { geometry } = this.mesh;
    const [at, look, more] = [new Float32Array(figures.length * 4), new Uint8Array(figures.length * 4), new Float32Array(figures.length * 2)];
    figures.forEach(({ at: spot, size, colour, female, pale = 0, own = 0 }, i) => {
      at.set([...spot, size], 4 * i);
      look.set([colour.r * 255, colour.g * 255, colour.b * 255, female ? 255 : 0], 4 * i);
      more.set([pale, own], 2 * i);
    });
    geometry.dispose();
    geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
    geometry.setAttribute('aMore', new THREE.InstancedBufferAttribute(more, 2));
    geometry.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4, true));
    geometry.instanceCount = figures.length;
  }

  frame(frame: Frame) {
    apply(this.mesh, frame);
  }
}
