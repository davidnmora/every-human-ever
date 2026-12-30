import * as THREE from 'three';
import { HEIGHT, RINGS, SPACE } from '../model/crowd.ts';
import { person, UNDER, TALL } from './figures.ts';

const n = (v: number) => v.toFixed(6);

/**
 * The million people of every hexagon, as a shader on the hexagons: it works out who stands around the place under a pixel,
 * and draws them. Nothing is stored, so all hexagons are full at any time, and there is no seam between near and far.
 * The colours of people and ground are chosen so that their average is the colour of the hexagon. Once people are too small to
 * be seen, that colour takes over, and nothing changes.
 */
export const crowdUniforms = () => ({
  /** From a pixel to a direction: the lens, and the axes of the camera. */
  uLens: { value: new THREE.Vector4() },
  uScreen: { value: new THREE.Vector3(1, 1, 1) },
  uAxes: { value: new THREE.Matrix3() },
  /** The camera above the ground, the ground below the middle of the picture as seen from the reference hexagon, and scale. */
  uEye: { value: new THREE.Vector3() },
  uFrom: { value: new THREE.Vector2() },
  uMap: { value: 1 },
  /** All places are relative to a hexagon close to the middle of the picture; otherwise they would be too coarse. */
  uNear: { value: new THREE.Vector2() },
  /** Hexagons whose one in the middle is drawn as a figure of its own. */
  uOwn: { value: [0, 1, 2].map(() => new THREE.Vector2(1e6, 1e6)) },
  uPeople: { value: 0 },
});
export type CrowdUniforms = ReturnType<typeof crowdUniforms>;

/** Needs uInk and uGround, and `vFrom`: the middle of the hexagon from the reference one, and its size; `vWho`: a number of its own, and whether the one in the middle is left out. */
export const crowd = /* glsl */ `
  uniform vec4 uLens;
  uniform vec3 uScreen;    // pixels of the picture, and of the screen per CSS pixel
  uniform mat3 uAxes;
  uniform vec3 uEye;
  uniform vec2 uFrom;
  uniform float uMap;
  uniform float uPeople;
  flat varying vec3 vFrom;
  flat varying vec2 vWho;
  ${person}

  vec4 chance(vec2 place, float hexagon) {
    uvec3 v = uvec3(ivec3(ivec2(place), int(hexagon)));
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    uint w = (v.x ^ (v.y >> 7u)) * 747796405u;
    return vec4(uvec4(v, w ^ (w >> 15u)) >> 8u) / 16777216.0;
  }
  /** The same as in model/crowd.ts. */
  bool stands(vec2 g) {
    vec3 p = vec3(g, -g.x - g.y);
    vec3 q = abs(p);
    float ring = max(q.x, max(q.y, q.z));
    if (ring < ${n(RINGS)} - 0.5) return true;
    if (ring > ${n(RINGS)} + 0.5) return false;
    if (min(q.x, min(q.y, q.z)) > 43.5) return true;
    return any(lessThan(abs(p - ${n(RINGS)}) + abs(p.yzx + 43.0), vec3(0.5)));
  }
  /** What is seen of a hexagon with the given colour, filled up to a level. */
  vec3 withPeople(vec3 colour, float level) {
    float space = ${n(SPACE)} * uMap * vFrom.z;
    // The ray through this pixel, one long along the axis of the camera, and the ground it meets.
    vec2 across = (gl_FragCoord.xy / uScreen.xy * 2.0 - 1.0 + uLens.yw) * uLens.xz;
    vec3 ray = uAxes * vec3(across, -1.0);
    float slope = -ray.y;
    if (slope < 0.05) return colour;
    float depth = uEye.y / slope;
    float unit = depth * 2.0 * uLens.z / (uScreen.y / uScreen.z);
    float tall = ${n(HEIGHT)} * space / unit;
    float seenThem = uPeople * smoothstep(2.0, 6.0, tall) * smoothstep(0.2, 0.32, slope);
    if (seenThem <= 0.0) return colour;

    // In spaces, on the ground: x to the east and y to the north.
    vec2 at = ((uFrom + vec2(uEye.x + ray.x * depth, -uEye.z - ray.z * depth) / uMap - vFrom.xy) / vFrom.z) / ${n(SPACE)};
    vec2 toward = -normalize(vec2(uAxes[2].x, -uAxes[2].z) + 1e-9);
    // Someone whose body is here stands between the viewer and the ground that is seen.
    vec2 middle = at - toward * (0.5 - ${n(UNDER / TALL)}) * ${n(HEIGHT)} / slope;
    float b0 = floor(middle.x / 0.8660254 + 0.5);
    float a0 = floor(middle.y - 0.5 * b0 + 0.5);

    float lean = 0.4 * clamp(uAxes[2].y, 0.0, 1.0);
    vec2 turn = normalize(vec2(uAxes[0].x, -uAxes[2].x) + 1e-9);
    vec4 angles = vec4(turn, sqrt(1.0 - lean * lean), lean);

    // The two in front, and how much of the pixel they cover.
    vec4 first = vec4(0.0);
    vec4 second = vec4(0.0);
    vec2 nearest = vec2(1e9);
    for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
      vec2 g = vec2(a0 + float(i), b0 + float(j));
      vec4 luck = chance(g, vWho.x);
      vec2 stand = vec2(g.y * 0.8660254, g.x + 0.5 * g.y);
      bool own = g == vec2(0.0) && vWho.y > 0.5;
      stand += (luck.xy - 0.5) * 0.26;
      vec2 way = (stand - at) * space;
      // Where they stand, as seen from the camera.
      vec3 foot = vec3(across, -1.0) * depth + vec3(way.x, 0.0, -way.y) * uAxes;
      float height = ${n(HEIGHT)} * space * (0.88 + 0.14 * luck.z);
      vec2 off = (across * -foot.z - foot.xy) / height;
      off.y += ${n(UNDER / TALL)};
      if (own || abs(off.x) > 0.34 || off.y < -0.06 || off.y > 1.08 || !stands(g) || stand.y * ${n(SPACE)} > level) continue;
      float size = height / unit * depth / -foot.z;
      float whole;
      vec3 tone = colour * (0.8 + 0.16 * luck.z) * (1.0 + 0.3 * smoothstep(24.0, 200.0, tall));
      vec3 looks = person(off, size, angles, luck.w < 0.5, 0.0, tone, whole);
      float rim = 1.2 * smoothstep(9.0, 24.0, size) + 0.003 * size;
      looks = mix(looks, uInk, clamp(0.5 + whole * size + rim, 0.0, 1.0) * min(1.0, rim));
      vec4 one = vec4(looks, inside(whole));
      if (one.a <= 0.0) continue;
      if (-foot.z < nearest.x) { second = first; nearest.y = nearest.x; first = one; nearest.x = -foot.z; }
      else if (-foot.z < nearest.y) { second = one; nearest.y = -foot.z; }
    }
    // The share of the ground they cover, and their average colour, with the hair: measured on the figures.
    float covered = min(0.7, 0.329 * ${n(HEIGHT * HEIGHT / Math.sqrt(0.75))} * 0.904 / slope);
    vec3 average = colour * 0.88 * 0.861 + uInk * 0.083;
    // Outlines, once there is room for them, are dark, too.
    float line = smoothstep(9.0, 24.0, tall);
    average = mix(average, uInk, min(0.5, 9.5 * line * line / tall));
    vec3 ground = (colour - covered * average) / (1.0 - covered);
    // Up close there is nothing to average, and people stand out better on pale ground.
    float close = smoothstep(24.0, 200.0, tall);
    ground = mix(ground, mix(uGround, colour, 0.25), 0.85 * close);
    vec3 seenHere = mix(mix(ground, second.rgb, second.a), first.rgb, first.a);
    return mix(colour, seenHere, seenThem);
  }
`;

const [target, offset] = [new THREE.Vector3(), new THREE.Vector3()];
/**
 * Tells the shader where the camera is. `middle` is what it looks at, in the scene, and `spot` the same on the map; `ground` is
 * the height of the map, `reference` the middle of a hexagon near `spot`.
 */
export function look(
  u: CrowdUniforms, camera: THREE.PerspectiveCamera, screen: [width: number, height: number, ratio: number],
  middle: THREE.Vector3, spot: [number, number], ground: number, map: number, reference: [number, number], own: [number, number][],
) {
  const p = camera.projectionMatrix.elements;
  u.uLens.value.set(1 / p[0], p[8], 1 / p[5], p[9]);
  u.uScreen.value.set(...screen);
  u.uAxes.value.setFromMatrix4(camera.matrixWorld);
  target.copy(middle).setY(ground);
  offset.subVectors(camera.position, target);
  u.uEye.value.copy(offset);
  u.uFrom.value.set(spot[0] - reference[0], spot[1] - reference[1]);
  u.uMap.value = map;
  u.uNear.value.set(...reference);
  u.uOwn.value.forEach((at, i) => (own[i] ? at.set(...own[i]) : at.set(1e6, 1e6)));
}
