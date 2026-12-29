import * as THREE from 'three';
import type { Batch } from '../model/marks.ts';
import { countryColour, continentColour, GROUND, INK } from './palette.ts';

/** Samples of where the lane runs, sideways and downwards, over the visible stretch of time and a margin on both sides. */
export const BEND = 1024;
export const BEND_SPAN = 4;

const place = /* glsl */ `
  attribute vec4 aX;      // distance from the lane at four moments from birth to death
  attribute vec4 aY;      // depth below the lane
  attribute vec4 aT;      // people born since the batch's origin
  attribute vec4 aPX;     // the same for the mark this one splits off from
  attribute vec4 aPY;
  attribute vec4 aPT;
  attribute vec4 aYears;  // birth and age in years, then the parent's
  attribute vec4 aLook;   // colour, parent's colour, fullness, parent's fullness
  uniform float uSplit;   // 0: all ten children lie on their parent, 1: they are apart
  uniform float uScale;   // units across per person-width
  uniform vec3 uTime;     // offset, scale of births, scale of years
  uniform float uRadius;  // of a full mark, in scene units
  uniform float uParentRadius;
  uniform sampler2D uBend;
  uniform sampler2D uColours;

  /** The curve through four points, at 0 to 3. */
  float curve(vec4 v, float u) {
    vec4 w = vec4(-(u - 1.0) * (u - 2.0) * (u - 3.0) / 6.0, u * (u - 2.0) * (u - 3.0) / 2.0,
                  -u * (u - 1.0) * (u - 3.0) / 2.0, u * (u - 1.0) * (u - 2.0) / 6.0);
    return dot(v, w);
  }
  float along(vec4 births, vec2 years, float s) {
    return uTime.x + curve(births, s) * uTime.y + (years.x + years.y * s / 3.0) * uTime.z;
  }
  vec2 bend(float time) {
    float at = clamp((time / ${BEND_SPAN.toFixed(1)} * 0.5 + 0.5), 0.0, 1.0) * ${(BEND - 1).toFixed(1)};
    float low = floor(at);
    vec2 a = texelFetch(uBend, ivec2(int(low), 0), 0).rg;
    vec2 b = texelFetch(uBend, ivec2(min(int(low) + 1, ${BEND - 1}), 0), 0).rg;
    return mix(a, b, at - low);
  }
  /** Point s (0 to 3) of a life, in scene units: time to the right, depth down, across towards the viewer. */
  vec3 point(float s) {
    vec3 own = vec3(along(aT, aYears.xy, s), -curve(aY, s) * uScale, curve(aX, s) * uScale);
    vec3 parent = vec3(along(aPT, aYears.zw, s), -curve(aPY, s) * uScale, curve(aPX, s) * uScale);
    vec3 p = mix(parent, own, uSplit);
    p.zy += bend(p.x);
    return p;
  }
  float thickness() {
    return mix(uParentRadius * aLook.w, uRadius * aLook.z, uSplit);
  }
  vec3 tint() {
    vec3 own = texelFetch(uColours, ivec2(int(aLook.x * 255.0 + 0.5), 0), 0).rgb;
    vec3 parent = texelFetch(uColours, ivec2(int(aLook.y * 255.0 + 0.5), 0), 0).rgb;
    return mix(parent, own, uSplit);
  }
  uniform vec4 uSight;    // how far one sees: along time, across, down, up
  /** 1 in the middle of the view, 0 out of sight. */
  float sight(vec3 p) {
    float t = 1.0 - smoothstep(0.8, 1.0, abs(p.x) / uSight.x);
    float a = 1.0 - smoothstep(0.55, 1.0, abs(p.z) / uSight.y);
    return t * a * (1.0 - smoothstep(0.35, 1.0, -p.y / uSight.z));
  }
  /** What lies above the lane shrinks away, or it would hide what we came for. */
  float cut(vec3 p) {
    return 1.0 - smoothstep(0.4, 1.0, p.y / uSight.w);
  }
`;

const vertexShader = /* glsl */ `
  ${place}
  uniform float uPixel;   // scene units per pixel at distance 1
  uniform int uChosen;
  varying vec3 vColour;
  varying vec2 vAt;       // across the thread, and past its end, in radii
  varying float vRim;
  varying float vFade;
  varying float vTime;

  void main() {
    float s = position.x;
    float cap = position.z;
    vec3 p = point(s);
    vec3 direction = point(min(s + 0.4, 3.0)) - point(max(s - 0.4, 0.0));
    vec4 view = viewMatrix * vec4(p, 1.0);
    vec3 forward = mat3(viewMatrix) * direction;
    // A life too short to have a direction becomes a dot.
    float size = length(forward);
    vec2 flow = size > 1e-6 ? forward.xy - view.xy / view.z * forward.z : vec2(0.0);
    flow = length(flow) > 1e-7 ? normalize(flow) : normalize(mat3(viewMatrix)[0].xy);

    vTime = p.x;
    float fade = sight(p);
    float r = thickness();
    bool chosen = gl_InstanceID == uChosen;
    if (chosen) fade = max(fade, 0.9);
    float least = uPixel * -view.z * (chosen ? 2.2 : 0.55);
    float drawn = max(r, least) * smoothstep(0.0, 0.25, fade) * (chosen ? 1.0 : cut(p));
    vRim = clamp(1.6 * uPixel * -view.z / max(drawn, 1e-9), 0.0, 1.0);
    vRim *= smoothstep(3.0, 7.0, drawn / (uPixel * -view.z));
    vAt = vec2(position.y, cap);
    vFade = fade;
    vColour = chosen ? vec3(0.08, 0.145, 0.173) : tint();
    view.xy += (vec2(-flow.y, flow.x) * position.y + flow * cap) * drawn;
    gl_Position = projectionMatrix * view;
    if (chosen) gl_Position.z = mix(gl_Position.z, -gl_Position.w, 0.9);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uGround;
  uniform vec3 uInk;
  varying vec3 vColour;
  varying vec2 vAt;
  varying float vRim;
  varying float vFade;
  varying float vTime;
  uniform float uToday;
  void main() {
    float d = length(vAt);
    if (d > 1.0) discard;
    // Lit from above, like a cord.
    float light = 0.84 + 0.24 * sqrt(1.0 - d * d) + 0.10 * vAt.x;
    vec3 colour = vColour * light;
    colour = mix(colour, uInk, 0.75 * step(1.0 - vRim, d));
    // The future is paler.
    float known = vTime > uToday ? 0.42 : 1.0;
    gl_FragColor = vec4(mix(uGround, colour, vFade * known), 1.0);
  }
`;

const figureShader = /* glsl */ `
  ${place}
  attribute vec3 normal0;
  uniform float uPresent;  // 0 to 1, as figures appear
  uniform int uChosen;
  varying vec3 vColour;
  varying float vFade;
  varying vec3 vNormal;

  void main() {
    // Everyone alive at the moment in focus stands where their thread crosses it.
    // Time in scene units runs evenly enough over one life to look the crossing up by its four points.
    vec3 a = point(0.0);
    vec3 b = a;
    vec3 spot = a;
    float share = -1.0;
    for (int s = 0; s < 6; s++) {
      a = point(float(s) * 0.5);
      b = point(float(s) * 0.5 + 0.5);
      if (a.x <= uNow && b.x >= uNow) {
        float t = (uNow - a.x) / max(b.x - a.x, 1e-9);
        spot = mix(a, b, t);
        share = (float(s) + t) / 6.0;
      }
    }
    float age = share * mix(aYears.w, aYears.y, uSplit);
    float grown = mix(0.34, 1.0, smoothstep(0.0, 1.0, clamp(age / 17.0, 0.0, 1.0)));
    bool chosen = gl_InstanceID == uChosen;
    float fade = sight(spot) * (1.0 - smoothstep(0.7, 1.3, -spot.y / uScale));
    if (chosen) fade = 1.0;
    float size = share < 0.0 || fade < 0.05 ? 0.0 : uScale * grown * uPresent * (chosen ? 1.0 : cut(spot));
    // Children have large heads.
    vec3 body = position;
    if (body.y > 0.78) body = (body - vec3(0.0, 0.9, 0.0)) * mix(1.45, 1.0, (grown - 0.34) / 0.66) + vec3(0.0, 0.9, 0.0);
    vColour = chosen ? vec3(0.08, 0.145, 0.173) : tint() * 0.8;
    vFade = fade;
    vNormal = normal0;
    gl_Position = projectionMatrix * viewMatrix * vec4(spot + body * size, 1.0);
    if (chosen) gl_Position.z = mix(gl_Position.z, -gl_Position.w, 0.95);
  }
`.replace('uniform float uPresent;', 'uniform float uNow;\n  uniform float uPresent;');

const figureFragment = /* glsl */ `
  uniform vec3 uGround;
  varying vec3 vColour;
  varying float vFade;
  varying vec3 vNormal;
  void main() {
    vec3 n = normalize(vNormal);
    float light = 0.72 + 0.34 * max(0.0, dot(n, normalize(vec3(-0.4, 0.8, 0.5))));
    gl_FragColor = vec4(mix(uGround, vColour * light, vFade), 1.0);
  }
`;

/** A person as plain as a game piece: a tapering body and a head. One unit tall. */
function figure(): THREE.BufferGeometry {
  const profile = [[0, 0], [0.15, 0], [0.15, 0.03], [0.1, 0.4], [0.135, 0.62], [0.11, 0.7], [0.045, 0.76]];
  const body = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 10).toNonIndexed();
  const head = new THREE.SphereGeometry(0.1, 10, 8).translate(0, 0.9, 0).toNonIndexed();
  const join = (name: 'position' | 'normal') =>
    new THREE.BufferAttribute(new Float32Array([...body.attributes[name].array, ...head.attributes[name].array]), 3);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', join('position'));
  out.setAttribute('normal0', join('normal'));
  return out;
}

export type Frame = {
  split: number;
  /** Radius of a thread, as a share of the space its people have. */
  fill: number;
  /** Scene units per person-width. */
  scale: number;
  time: [offset: number, births: number, years: number];
  sight: [time: number, across: number, down: number, up: number];
  /** Scene units per pixel at distance 1. */
  pixel: number;
  today: number;
  /** Where the moment in focus is, and how present the figures are. */
  now: number;
  figures: number;
  chosen: number;
};


/** The threads in sight at one level of zoom, and figures for the people alive at the moment in focus. */
export class Threads {
  readonly group = new THREE.Group();
  readonly bend = new Float32Array(BEND * 2);
  batch: Batch | null = null;
  private readonly bendTexture = new THREE.DataTexture(this.bend, BEND, 1, THREE.RGFormat, THREE.FloatType);
  private readonly uniforms: Record<string, THREE.IUniform>;
  private readonly threads: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly people: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly thread = new THREE.BufferGeometry();
  private readonly figure = figure();

  constructor(countries: { continent: number; shade: number }[], continents: number) {
    const colours = new Uint8Array(256 * 4).fill(255);
    const put = (at: number, c: THREE.Color) => colours.set([c.r * 255, c.g * 255, c.b * 255], at * 4);
    countries.forEach((c, i) => put(i, countryColour(c.continent, c.shade)));
    for (let c = 0; c < continents; c++) put(250 + c, continentColour(c));
    const colourTexture = new THREE.DataTexture(colours, 256, 1);
    colourTexture.needsUpdate = true;
    this.uniforms = {
      uSplit: { value: 1 }, uScale: { value: 1 }, uTime: { value: new THREE.Vector3() }, uRadius: { value: 1 },
      uParentRadius: { value: 1 }, uBend: { value: this.bendTexture }, uColours: { value: colourTexture },
      uSight: { value: new THREE.Vector4() }, uPixel: { value: 1 }, uChosen: { value: -1 }, uNow: { value: 0 }, uToday: { value: 9 },
      uPresent: { value: 0 }, uGround: { value: GROUND }, uInk: { value: INK },
    };
    // A strip along the curve, with a round cap at each end. x: how far along, y: side, z: how far past the end.
    const rows = [[0, -1], [0, 0], [0.5, 0], [1, 0], [1.5, 0], [2, 0], [2.5, 0], [3, 0], [3, 1]];
    this.thread.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(rows.flatMap(([s, cap]) => [s, -1, cap, s, 1, cap])), 3),
    );
    this.thread.setIndex(rows.slice(1).flatMap((_, i) => [0, 1, 2, 2, 1, 3].map((v) => v + 2 * i)));
    const mesh = (vertex: string, fragment: string) => {
      const material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vertex, fragmentShader: fragment, side: THREE.DoubleSide });
      const out = new THREE.Mesh(new THREE.InstancedBufferGeometry(), material);
      out.frustumCulled = false;
      this.group.add(out);
      return out;
    };
    this.threads = mesh(vertexShader, fragmentShader);
    this.people = mesh(figureShader, figureFragment);
    this.group.visible = false;
  }

  show(batch: Batch) {
    this.batch = batch;
    const shared: [string, Float32Array | Uint8Array, boolean][] = [
      ['aX', batch.x, false], ['aY', batch.y, false], ['aT', batch.t, false],
      ['aPX', batch.px, false], ['aPY', batch.py, false], ['aPT', batch.pt, false],
      ['aYears', batch.years, false], ['aLook', batch.look, true],
    ];
    const attributes = shared.map(([name, data, unit]) => [name, new THREE.InstancedBufferAttribute(data, 4, unit)] as const);
    for (const [mesh, shape] of [[this.threads, this.thread], [this.people, this.figure]] as const) {
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.setIndex(shape.index);
      for (const [name, attribute] of Object.entries(shape.attributes)) geometry.setAttribute(name, attribute);
      for (const [name, attribute] of attributes) geometry.setAttribute(name, attribute);
      geometry.instanceCount = batch.count;
      // Frees the instance data of the batch before; the shape itself is uploaded again, which is tiny.
      mesh.geometry.dispose();
      mesh.geometry = geometry;
    }
    this.group.visible = true;
  }

  frame(f: Frame) {
    const u = this.uniforms;
    const level = this.batch?.region.level ?? 0;
    u.uSplit.value = f.split;
    u.uScale.value = f.scale;
    u.uTime.value.set(...f.time);
    u.uSight.value.set(...f.sight);
    u.uRadius.value = f.fill * Math.sqrt(10 ** level) * f.scale;
    u.uParentRadius.value = f.fill * Math.sqrt(10 ** (level + 1)) * f.scale;
    u.uPixel.value = f.pixel;
    u.uNow.value = f.now;
    u.uToday.value = f.today;
    u.uPresent.value = f.figures;
    u.uChosen.value = f.chosen;
    this.people.visible = f.figures > 0 && level === 0;
    this.bendTexture.needsUpdate = true;
  }
}
