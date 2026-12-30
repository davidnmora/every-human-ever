import * as THREE from 'three';
import { EQUAL_EARTH, flat, POLE, project, type Globe } from '../model/globe.ts';
import { GROUND } from './palette.ts';

/** One globe per page. Everything that lies or stands on the map shares it, so that it all rolls up together. */
export const globe: Globe = flat();
export const globeUniforms = {
  /** Origin of the projection, radius, and how round. */
  uGlobe: { value: new THREE.Vector4(0, 0, 1, 0) },
  /** The place on top: on the map, and its longitude and latitude. */
  uSummit: { value: new THREE.Vector4() },
  uRise: { value: 1 },
  /** For what stands on a map that lies in the scene: the place at its origin, scene units per unit of map, and the height of the map. */
  uSheet: { value: new THREE.Vector4(0, 0, 1, 0) },
};
/** Hands the globe to the shaders. Call it once per picture, when it has changed. */
export function roll() {
  const { origin, radius, round, top, spin, rise } = globe;
  globeUniforms.uGlobe.value.set(...origin, radius, round);
  globeUniforms.uSummit.value.set(...top, ...spin);
  globeUniforms.uRise.value = rise;
}

const n = (v: number) => v.toFixed(8);
const [A1, A2, A3, A4] = EQUAL_EARTH.map(n);

/** The same as `curl` in model/globe.ts. */
export const curl = /* glsl */ `
  uniform vec4 uGlobe;
  uniform vec4 uSummit;
  uniform float uRise;
  float slopeAt(float t) {
    float t2 = t * t;
    return ${A1} + 3.0 * (${A2}) * t2 + t2 * t2 * t2 * (7.0 * ${A3} + 9.0 * ${A4} * t2);
  }
  vec2 lonLat(vec2 p) {
    p.y = clamp(p.y, -${n(POLE)}, ${n(POLE)});
    float t = p.y / 1.25;
    for (int i = 0; i < 4; i++) {
      float t2 = t * t;
      t -= (t * (${A1} + (${A2}) * t2 + t2 * t2 * t2 * (${A3} + ${A4} * t2)) - p.y) / slopeAt(t);
    }
    return vec2(p.x * 1.7320508 * slopeAt(t) / (2.0 * cos(t)), asin(clamp(1.1547005 * sin(t), -1.0, 1.0)));
  }
  vec3 curl(vec3 m, float bent, out vec3 up) {
    up = vec3(0.0, 0.0, 1.0);
    if (bent <= 0.0) return m;
    vec2 at = lonLat((m.xy - uGlobe.xy) / uGlobe.z);
    float a = bent * (at.x - uSummit.z);
    float b = bent * at.y;
    float c = bent * uSummit.w;
    float north = sin(b);
    float outward = cos(a) * cos(b);
    up = vec3(sin(a) * cos(b), cos(c) * north - sin(c) * outward, sin(c) * north + cos(c) * outward);
    vec2 rest = (1.0 - bent) * (m.xy - uSummit.xy - uGlobe.z * (at - uSummit.zw));
    float r = uGlobe.z / bent;
    return vec3(uSummit.xy + rest, -r) + up * (r + m.z * mix(1.0, uRise, bent));
  }
`;

/** For what lies on the map, in its own coordinates. `lay` gives the position on the screen. */
export const lying = /* glsl */ `
  ${curl}
  varying float vFacing;   // cosine of the angle at which the ground is seen; below 0 it is the far side
  vec4 lay(vec2 at) {
    vec3 up;
    vec4 view = modelViewMatrix * vec4(curl(vec3(at, 0.0), uGlobe.w, up), 1.0);
    vec3 normal = normalize((modelViewMatrix * vec4(up, 0.0)).xyz);
    vFacing = uGlobe.w <= 0.0 ? 1.0 : isOrthographic ? normal.z : dot(normal, normalize(-view.xyz));
    return projectionMatrix * view;
  }
`;
/** In the fragment shader: leaves out the far side, and makes the edge of the globe a little darker. */
export const facing = /* glsl */ `
  uniform vec4 uGlobe;
  varying float vFacing;
  vec3 shaded(vec3 colour) {
    if (vFacing < 0.0) discard;
    float edge = 1.0 - clamp(vFacing, 0.0, 1.0);
    return colour * (1.0 - 0.3 * uGlobe.w * edge * edge * edge);
  }
`;

/** Whether the globe is between the camera and a place, as seen by the camera. Needs uSheet and curl. */
export const behind = /* glsl */ `
  bool behindGlobe(vec3 seen, float bent, vec3 middle, vec3 up) {
    if (bent < 0.02) return false;
    float r = uGlobe.z * uSheet.z / bent;
    vec3 ray = normalize(seen);
    float along = dot(ray, middle);
    // A little smaller than it is, so that what stands on it does not sink in.
    float inner = r * (0.985 - 0.1 * (1.0 - bent));
    float under = along * along - dot(middle, middle) + inner * inner;
    if (under <= 0.0) return false;
    float hit = along - sqrt(under);
    if (hit < 0.0 || hit > length(seen)) return false;
    // Half rolled up, the sheet does not go all the way round.
    return bent > 0.999 || dot(ray * hit - middle, up) / inner > cos(3.14159 * bent);
  }
`;

/** The sea, which is only there when the map is a globe. */
export function sea(strength: { value: number }): THREE.Mesh {
  const [WIDE, HIGH] = [120, 60];
  const [places, corners]: number[][] = [[], []];
  for (let j = 0; j <= HIGH; j++) {
    for (let i = 0; i <= WIDE; i++) {
      places.push(...project((i / WIDE - 0.5) * 2 * Math.PI, (j / HIGH - 0.5) * Math.PI), 0);
      if (i === WIDE || j === HIGH) continue;
      const a = j * (WIDE + 1) + i;
      corners.push(a, a + 1, a + WIDE + 2, a, a + WIDE + 2, a + WIDE + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  geometry.setIndex(corners);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { ...globeUniforms, uGround: { value: GROUND }, uStrength: strength },
    depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${lying}
      void main() { gl_Position = lay(uGlobe.xy + uGlobe.z * position.xy); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uGround;
      uniform float uStrength;
      ${facing}
      void main() {
        // Paler than the page by day, and a little lighter than it by night.
        vec3 water = mix(uGround, vec3(0.93, 0.97, 1.0), mix(0.16, 0.6, smoothstep(0.1, 0.8, uGround.r)));
        gl_FragColor = vec4(mix(uGround, shaded(water), uStrength * smoothstep(0.0, 0.7, uGlobe.w)), 1.0);
      }
    `,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -0.5;
  return mesh;
}
