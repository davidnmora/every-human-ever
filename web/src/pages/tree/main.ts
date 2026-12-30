import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import * as THREE from 'three';
import { ADAM_BORN } from '../../model/adam.ts';
import { load } from '../../model/data.ts';
import { people as words, yearLabel } from '../../model/format.ts';
import { cellKey, nearestHex } from '../../model/hexgrid.ts';
import type { LinesHead } from '../../model/lines.ts';
import { People, type PeopleFile } from '../../model/people.ts';
import { buildSteps } from '../../model/steps.ts';
import { buildTree } from '../../model/tree.ts';
import { HexField } from '../../render/hexes.ts';
import { continentColour, GROUND, INK } from '../../render/palette.ts';
import { Figures } from '../../render/figures.ts';
import { Strokes, type Frame, type Stroke } from '../../render/strokes.ts';
import { Trunk } from '../../render/trunk.ts';
import { ContinentBar } from '../hexmap/continents.ts';

const TODAY = 2025;
/** Notches of the cut played per second: before the first map, and from it on. */
const PACE = { early: 5, maps: 2.6 };
/** The fewest years in view. */
const SHORTEST = 200;
/** Where the picture ends. The tree starts later; what is below it is a sketch that leads to Adam. */
const FLOOR = -300_000;
/** As on the hexagon map: 0 always fills the space, 0.5 would show its growth at full strength. */
const GROWTH = 0.12;
const TILT = { side: innerWidth < innerHeight ? 0.45 : 0.34, above: Math.PI / 2, least: 0.06 };

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const stillness = matchMedia('(prefers-reduced-motion: reduce)');
const ICONS = {
  play: '<svg width="20" height="22" viewBox="0 0 20 22"><path d="M4 2 19 11 4 20z"/></svg>',
  pause: '<svg width="20" height="22" viewBox="0 0 20 22"><path d="M3 3h5v16H3zM12 3h5v16h-5z"/></svg>',
};

const DATA = `${import.meta.env.BASE_URL}../`;
const get = async <T>(name: string): Promise<T> => {
  const r = await fetch(`${DATA}data/${name}`);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.json();
};
const [{ population, layout }, file, lines] = await Promise.all([load(DATA), get<PeopleFile>('people.json'), get<LinesHead>('lines.json')]);
const people = new People(file);
const steps = buildSteps(population, layout);
const tree = buildTree(population, layout, people);

// ---- Where we are ----

/** Where the cut can rest: every 5,000 years before the first map, then every map. */
const early = people.periods.filter((y) => y < layout.steps[0]);
const notches = [...early, ...layout.steps];
const last = notches.length - 1;
const EVERYTHING = notches[last] - FLOOR;
/** The cut, in notches. `goal` is where it is heading. */
let at = notches.indexOf(TODAY);
let goal: number | null = null;
let playing = false;
let speed = 0;
/** Years in view, as the position of its slider: 0 is all of them. */
let near = 0;
let turn = 0;
let tilt = TILT.side;
let tiltGoal: number | null = null;
let turnGoal: number | null = null;
let pointer: [number, number] | null = null;
let dirty = true;

const spanOf = (v: number) => EVERYTHING * (SHORTEST / EVERYTHING) ** v;
const nearOf = (span: number) => clamp(Math.log(span / EVERYTHING) / Math.log(SHORTEST / EVERYTHING), 0, 1);
const yearAt = (notch: number) => {
  const k = Math.min(last - 1, Math.floor(notch));
  return lerp(notches[k], notches[k + 1], notch - k);
};
const notchOf = (year: number) => notches.reduce((best, y, i) => (Math.abs(y - year) < Math.abs(notches[best] - year) ? i : best), 0);

// ---- Scene ----

const canvas = $<HTMLCanvasElement>('#tree');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(GROUND, 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
const trunk = new Trunk(tree, layout, population, TODAY);
const field = new HexField(layout, steps, population);
const face = new THREE.Group();
face.rotation.x = -Math.PI / 2;
face.add(field.mesh);
// The cut face lies over everything: nothing of the tree stands above it.
face.renderOrder = field.mesh.renderOrder = 1;
/** Holds the tree with its cut at height 0. */
const stand = new THREE.Group();
stand.add(trunk.mesh, face);
scene.add(stand);

/** Eve stands on the trunk, Adam on a dashed line below it: he lived before the first estimate of how many people there were. */
const eveBorn = people.person(lines.eve).born;
const [rootX, rootY] = tree.place;
const [band, root, marks] = [new Strokes(true, true), new Strokes(true), new Figures()];
marks.mesh.renderOrder = 6;
scene.add(band.mesh, root.mesh, marks.mesh);
{
  const piece = (a: number, b: number, colour: THREE.Color): Stroke => ({ a: [rootX, a, -rootY, 1], b: [rootX, b, -rootY, 1], colour });
  const shades = Array.from({ length: 60 }, (_, i) => {
    const year = (t: number) => lerp(ADAM_BORN.from, ADAM_BORN.to, t);
    // Darkest in the middle, because the date is a range without sharp ends.
    const t = clamp(Math.min(i, 59 - i) / 21, 0, 1);
    return piece(year(i / 60), year((i + 1) / 60), INK.clone().lerp(GROUND, 1 - 0.24 * t * t * (3 - 2 * t)));
  });
  band.set(shades);
  const dashes: Stroke[] = [];
  const dash = 6000;
  for (let year = people.start; year > ADAM_BORN.dot; year -= dash) dashes.push(piece(year, Math.max(ADAM_BORN.dot, year - dash * 0.5), INK));
  root.set(dashes);
}

let room = { top: 0, bottom: 1, left: 0, right: 1 };
/** Height of the years in view, in scene units; the map at the cut is about 1 wide. */
let height = 0.75;

const widest = Math.max(...steps.map((s) => s.box.w));
const point = new THREE.Vector3();
function toScreen(x: number, y: number, z: number): [number, number] {
  point.set(x, y, z).project(camera);
  return [((point.x + 1) / 2) * innerWidth, ((1 - point.y) / 2) * innerHeight];
}

type Pose = { cut: number; from: number; span: number; tall: number; wide: number; middle: [number, number]; level: number };
let pose: Pose;

/** Where everything stands for the cut and the years in view, and a camera that holds it. */
function place() {
  const cut = yearAt(at);
  const span = spanOf(near);
  const from = Math.max(FLOOR, cut - span);
  const s = Math.max(0, at - early.length);
  const k = Math.min(steps.length - 1, Math.floor(s));
  const [a, b] = [steps[k].box, steps[Math.min(steps.length - 1, k + 1)].box];
  const box = { x: lerp(a.x, b.x, s - k), y: lerp(a.y, b.y, s - k), w: lerp(a.w, b.w, s - k), h: lerp(a.h, b.h, s - k) };
  const wide = (box.w / widest) ** GROWTH / box.w;
  const tall = height / span;
  // Until there is enough of it to fill the view, the tree stands on the bottom edge and grows.
  const level = (cut - from) * tall - height;
  pose = { cut, from, span, tall, wide, middle: [box.x, box.y], level };

  const direction = new THREE.Vector3(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt));
  camera.up.set(-Math.sin(turn) * Math.sin(tilt), Math.cos(tilt), -Math.cos(turn) * Math.sin(tilt));
  const corners: [number, number, number][] = [[0, -height, 0]];
  const [rx, rz] = [Math.max(0.42, (box.w * wide) / 2), Math.max(0.12, (box.h * wide) / 2)];
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * 2 * Math.PI;
    corners.push([Math.cos(angle) * rx, 0, Math.sin(angle) * rz]);
  }
  // The middle and size of the view, found by trying: perspective makes a formula messy.
  let distance = 4;
  let [mx, my] = [0, 0];
  const [w, h] = [room.right - room.left, room.bottom - room.top];
  camera.clearViewOffset();
  for (let i = 0; i < 4; i++) {
    camera.position.copy(direction).multiplyScalar(distance);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const c of corners) {
      const [x, y] = toScreen(...c);
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    }
    [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    if (i < 3) distance *= Math.max((x1 - x0) / w, (y1 - y0) / h);
  }
  camera.setViewOffset(innerWidth, innerHeight, mx - (room.left + room.right) / 2, my - (room.top + room.bottom) / 2, innerWidth, innerHeight);
  camera.updateMatrixWorld();
  stand.position.y = level;
}

/** Scene units per pixel at the cut. */
const pixel = () => (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.length()) / innerHeight;

function drawRoots() {
  const { cut, from, tall, wide, middle, level } = pose;
  const unit = (2 * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight;
  // From above they would shine through the map. They fade with the lower end of the tree.
  const shown = clamp((1.15 - tilt) / 0.15, 0, 1);
  const at = pixel();
  const frame = (width: number, least: number): Frame => ({
    centre: [middle[0], -middle[1]], scale: wide, year: cut - level / tall, tall: -tall, pixel: unit, strength: shown, width: width * at, least, until: from,
  });
  band.frame(frame(13, 0));
  root.frame(frame(1.5, 1.5));
  const colour = continentColour(people.continentOf(lines.eve.c));
  marks.set([
    ...(cut > eveBorn ? [{ at: [rootX, eveBorn, -rootY] as [number, number, number], colour, female: true, size: 1 }] : []),
    { at: [rootX, ADAM_BORN.dot, -rootY], colour, female: false, size: 1 },
  ]);
  marks.frame(frame(8, 6));
}

function draw() {
  place();
  const { cut, from, span, tall, wide, middle, level } = pose;
  trunk.frame({
    from, cut, tall, wide, middle, pixel: pixel() / wide,
    fade: from > FLOOR ? span * 0.16 : 0,
    ring: RINGS.find((r) => span / r <= 16)!,
    // From above, what lies below would fill the seas.
    pale: 0.86 * clamp((tilt - 1) / 0.5, 0, 1),
  });
  drawRoots();
  const s = at - early.length;
  field.mesh.visible = s >= 0;
  if (s >= 0) {
    const k = Math.min(steps.length - 1, Math.floor(s));
    face.scale.setScalar(wide);
    face.position.set(-middle[0] * wide, 0, middle[1] * wide);
    field.show(k, s - k, pixel() / wide, 'none');
  }
  pick();
  renderer.render(scene, camera);
  write(level);
}

// ---- Words ----

const RINGS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 20_000];
const bar = new ContinentBar($('#legend'), population.continents);
const cutSlider = $<HTMLInputElement>('#cut');
const spanSlider = $<HTMLInputElement>('#span');
cutSlider.max = String(last);
const ruler = $('#ruler').appendChild(document.createElement('i'));

/** Elements that are made when needed and hidden when not. */
function pool(root: HTMLElement) {
  const nodes: HTMLElement[] = [];
  let used = 0;
  return {
    next(): HTMLElement {
      const node = (nodes[used] ??= root.appendChild(document.createElement('div')));
      used++;
      node.hidden = false;
      return node;
    },
    done() {
      for (let i = used; i < nodes.length; i++) nodes[i].hidden = true;
      used = 0;
    },
  };
}
const ticks = pool($('#ruler'));
const names = pool($('#names'));

/** Years before the first estimate are rounded; anything else would claim too much. */
const roundly = (year: number) => (year < people.firstEstimate ? Math.round(year / 1000) * 1000 : Math.round(year));

function write(level: number) {
  const { cut, from, span, tall, wide, middle } = pose;
  const k = Math.round(at);
  const year = playing || goal !== null ? notches[k] : roundly(cut);
  const s = k - early.length;
  const sketch = s < 0;
  const alive = population.continents.map((_, c) => (sketch ? people.aliveOn(cut, c) : steps[s].continents[c]));
  $('#year').textContent = yearLabel(year);
  $('#alive strong').textContent = `${sketch ? 'Perhaps ' : ''}${words(sketch ? people.worldIn(cut) : steps[s].world)}`;
  $('#alive span').textContent = year > TODAY ? 'people, projected' : 'people alive';
  $('#reach').textContent = near < 0.005 ? 'All of history in view' : `${Number(span.toPrecision(2)).toLocaleString('en-US')} years in view`;
  bar.set(alive, alive);
  if (document.activeElement !== cutSlider || playing || goal !== null) cutSlider.value = String(at);
  cutSlider.setAttribute('aria-valuetext', yearLabel(year));
  spanSlider.value = String(near);
  spanSlider.setAttribute('aria-valuetext', $('#reach').textContent!);
  $<HTMLAnchorElement>('#flat').href = `../#year=${sketch ? layout.steps[0] : layout.steps[s]}`;
  for (const button of document.querySelectorAll<HTMLButtonElement>('#view button')) {
    const above = (tiltGoal ?? tilt) > 1.2;
    button.setAttribute('aria-pressed', String((button.value === 'above') === above));
  }

  /** Room already used by words. */
  const taken: { x: number; y: number; w: number; h: number }[] = [];
  // The ruler stands to the left of the tree, whichever way that is turned. From above there is no height to measure.
  const upright = tilt < 1.15;
  ruler.hidden = !upright;
  if (upright) {
    const aside = room.right - room.left < 700 ? 0.31 : 0.5;
    const at3 = (y: number) => toScreen(-Math.cos(turn) * aside, (y - cut) * tall + level, Math.sin(turn) * aside);
    const [x0, y0] = at3(cut);
    const [x1, y1] = at3(from);
    ruler.style.height = `${Math.hypot(x1 - x0, y1 - y0)}px`;
    ruler.style.transform = `translate(${x0}px, ${y0}px) rotate(${Math.atan2(x0 - x1, y1 - y0)}rad)`;
    const placed: number[] = [];
    const tick = (y: number, text: string, key = false) => {
      const [px, py] = at3(y);
      if (placed.some((other) => Math.abs(other - py) < 22)) return;
      placed.push(py);
      if (key) taken.push({ x: px - 40, y: py, w: 80, h: 18 });
      const node = ticks.next();
      node.className = key ? 'tick key' : 'tick';
      node.textContent = text;
      node.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-100%, -50%)`;
    };
    tick(cut, yearLabel(year), true);
    if (cut > TODAY && from < TODAY) tick(TODAY, 'Today');
    const every = RINGS.find((r) => span / r <= 8) ?? 50_000;
    for (let y = Math.ceil(from / every) * every; y < cut; y += every) if (y !== from) tick(y, yearLabel(y));
  }
  ticks.done();

  // Names: the largest countries on the cut face, or the continents before there are countries, then the branches.
  const name = (x: number, y: number, title: string, more: string, below = 0) => {
    const w = Math.max(title.length, more.length) * 7.6 + 8;
    const h = more ? 34 : 18;
    // Labels stay clear of the heading.
    y = Math.max(y, room.top - 14 + h / 2);
    if (x - w / 2 < 4 || x + w / 2 > innerWidth - 4) return;
    if (taken.some((t) => Math.abs(t.x - x) < (t.w + w) / 2 && Math.abs(t.y - y - below) < (t.h + h) / 2)) return;
    taken.push({ x, y: y + below, w, h });
    const node = names.next();
    node.className = 'name';
    const label = document.createElement('b');
    label.textContent = title;
    node.replaceChildren(label, more);
    node.style.transform = `translate(${x.toFixed(1)}px, ${(y + below).toFixed(1)}px) translate(-50%, -50%)`;
  };
  const spot = (x: number, y: number, when: number) => toScreen((x - middle[0]) * wide, (when - cut) * tall + level, -(y - middle[1]) * wide);
  if (!sketch && !playing) {
    for (const { country, x, y } of steps[s].top) name(...spot(x, y, cut), population.countries[country].name, words(steps[s].pop[country]));
    for (const { continent, x, y } of steps[s].alone) name(...spot(x, y, cut), population.continents[continent], '', -16);
  }
  if (upright) {
    const root = (year: number, title: string, more: string) => {
      if (year < from || year > cut) return;
      const [px, py] = spot(rootX, rootY, year);
      name(px + 26 + (Math.max(title.length, more.length) * 7.6) / 2, py, title, more);
    };
    root(eveBorn, 'Eve', `about ${yearLabel(roundly(eveBorn))}`);
    root(ADAM_BORN.dot, 'Adam', `perhaps ${yearLabel(Math.round(ADAM_BORN.dot / 50_000) * 50_000)}`);
  }
  const axis = toScreen(0, 0, 0)[0] - 1;
  for (const { continent, x, y, year: reached } of tree.arrivals) {
    if (reached > cut || reached < from + 0.05 * span || !upright) continue;
    const [px, py] = spot(x, y, reached);
    const text = `${population.continents[continent]}, from about ${yearLabel(reached)}`;
    // On the side of the trunk that the branch is on.
    const side = px < axis ? -1 : 1;
    name(px + side * ((text.length * 7.6) / 2 + 20), py, text, '');
  }
  names.done();
}

const tip = $('#tip');
const ray = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
/** Names the country under the pointer, on the cut face. */
function pick() {
  tip.hidden = true;
  const s = at - early.length;
  if (!pointer || playing || goal !== null || s < 0 || s % 1) return;
  const { wide, middle, level } = pose;
  plane.constant = -level;
  ray.setFromCamera(new THREE.Vector2((pointer[0] / innerWidth) * 2 - 1, 1 - (pointer[1] / innerHeight) * 2), camera);
  const hit = ray.ray.intersectPlane(plane, point);
  if (!hit) return;
  const hexagon = steps[s].cells.get(cellKey(...nearestHex(hit.x / wide + middle[0], -hit.z / wide + middle[1])));
  if (!hexagon) return;
  const { name, continent } = population.countries[hexagon.country];
  const title = document.createElement('b');
  title.textContent = hexagon.pooled ? population.continents[continent] : name;
  tip.replaceChildren(title, hexagon.pooled ? 'Countries with under 200,000 people, counted together' : `${words(steps[s].pop[hexagon.country])} people`);
  tip.hidden = false;
  const x = clamp(pointer[0] + 16, 8, innerWidth - tip.offsetWidth - 8);
  const y = pointer[1] - tip.offsetHeight - 14;
  tip.style.transform = `translate(${x}px, ${y < 8 ? pointer[1] + 20 : y}px)`;
}

// ---- Controls ----

const play = $<HTMLButtonElement>('#play');
function setPlaying(on: boolean) {
  playing = on;
  play.innerHTML = on ? ICONS.pause : ICONS.play;
  play.ariaLabel = on ? 'Pause' : 'Grow the tree';
  if (!on) goal = Math.min(last, Math.ceil(at));
  dirty = true;
}
play.addEventListener('click', () => {
  if (!playing && at >= notches.indexOf(TODAY)) at = 0;
  goal = null;
  speed = 0;
  setPlaying(!playing);
});
function moveCut(to: number, done: boolean) {
  if (playing) setPlaying(false);
  if (done) goal = Math.round(to);
  else [at, goal] = [clamp(to, 0, last), null];
  dirty = true;
}
cutSlider.addEventListener('input', () => moveCut(Number(cutSlider.value), false));
cutSlider.addEventListener('change', () => moveCut(Number(cutSlider.value), true));
cutSlider.addEventListener('keydown', (e) => {
  const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key];
  if (!by) return;
  e.preventDefault();
  moveCut(clamp(Math.round(goal ?? at) + by, 0, last), true);
});
spanSlider.addEventListener('input', () => {
  near = Number(spanSlider.value);
  dirty = true;
});
for (const button of document.querySelectorAll<HTMLButtonElement>('#view button')) {
  button.addEventListener('click', () => {
    tiltGoal = button.value === 'above' ? TILT.above : TILT.side;
    // The short way round to facing north.
    turn = ((((turn + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
    turnGoal = 0;
    if (stillness.matches) [tilt, turn, tiltGoal, turnGoal] = [tiltGoal, 0, null, null];
    dirty = true;
  });
}
function zoom(by: number) {
  near = clamp(near + by, 0, 1);
  dirty = true;
}

const pointers = new Map<number, [number, number]>();
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  pointer = [e.clientX, e.clientY];
  dirty = true;
});
canvas.addEventListener('pointermove', (e) => {
  const before = pointers.get(e.pointerId);
  if (before && pointers.size === 1) {
    turn -= ((e.clientX - before[0]) / innerWidth) * 4.5;
    tilt = clamp(tilt + ((e.clientY - before[1]) / innerHeight) * 3, TILT.least, TILT.above);
    tiltGoal = turnGoal = null;
  } else if (before) {
    const [other] = [...pointers].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    const apart = (x: number, y: number) => Math.hypot(x - other[0], y - other[1]) || 1;
    zoom(Math.log(apart(e.clientX, e.clientY) / apart(...before)) * 0.2);
  }
  if (before) pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (e.pointerType === 'mouse') pointer = before ? null : [e.clientX, e.clientY];
  else if (Math.hypot(e.movementX, e.movementY) > 3) pointer = null;
  dirty = true;
});
const release = (e: PointerEvent) => pointers.delete(e.pointerId);
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', (e) => {
  if (e.pointerType === 'mouse') pointer = null;
  dirty = true;
});
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    zoom(-e.deltaY * (e.ctrlKey ? 0.006 : 0.0006));
  },
  { passive: false },
);

const about = $<HTMLDialogElement>('#about');
$('#about-open').addEventListener('click', () => about.showModal());
about.addEventListener('click', (e) => e.target === about && about.close());
addEventListener('keydown', (e) => {
  if (about.open || e.target !== document.body) return;
  const by = { ArrowDown: -1, ArrowUp: 1 }[e.key];
  if (by) moveCut(clamp(Math.round(goal ?? at) + by, 0, last), true);
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    turn += e.key === 'ArrowLeft' ? 0.12 : -0.12;
    turnGoal = null;
    dirty = true;
  } else if (e.key === '+' || e.key === '=') zoom(0.04);
  else if (e.key === '-') zoom(-0.04);
  else if (e.key === ' ') {
    e.preventDefault();
    play.click();
  }
});

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  const head = $('header').getBoundingClientRect();
  const foot = $('footer').getBoundingClientRect();
  const short = innerHeight <= 520;
  const edge = $('header').offsetLeft;
  room = { top: short ? 56 : head.bottom + 22, bottom: foot.top - 18, left: short ? head.right + 12 : edge, right: innerWidth - edge };
  height = clamp((room.bottom - room.top) / (room.right - room.left), 0.75, 1.7);
  bar.resize();
  dirty = true;
}
addEventListener('resize', resize);

// ---- Start ----

/** For checks from outside the page. */
Object.assign(window, {
  tree: {
    pieces: tree.count,
    state: () => ({ year: yearAt(at), at, near, tilt, turn, playing }),
    set: (to: { year?: number; near?: number; tilt?: number; turn?: number }) => {
      if (to.year !== undefined) at = notchOf(to.year);
      near = to.near ?? near;
      tilt = to.tilt ?? tilt;
      turn = to.turn ?? turn;
      dirty = true;
    },
    time: (n: number) => {
      const gl = renderer.getContext();
      const start = performance.now();
      for (let i = 0; i < n; i++) draw();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      return (performance.now() - start) / n;
    },
  },
});

await document.fonts.load("780 40px 'Archivo Variable'").catch(() => {});
{
  const asked = new URLSearchParams(location.hash.slice(1));
  const year = Number(asked.get('year') ?? NaN);
  if (year >= notches[0] && year <= notches[last]) at = notchOf(year);
  const span = Number(asked.get('span') ?? NaN);
  near = nearOf(span > 0 ? span : EVERYTHING);
  if (asked.get('view') === 'above') tilt = TILT.above;
}
place();
setPlaying(false);
goal = null;
write(pose!.level);
resize();

/** Moves a value towards a goal, fast at first. */
const approach = (value: number, to: number, dt: number) => (Math.abs(to - value) < 1e-3 ? to : value + (to - value) * Math.min(1, dt * 7));

let before = performance.now();
function tick(now: number) {
  const dt = Math.min(0.1, (now - before) / 1000);
  before = now;
  if (playing) {
    const wanted = at < early.length ? PACE.early : PACE.maps;
    speed += (wanted - speed) * Math.min(1, dt * 4);
    at = Math.min(last, at + dt * speed);
    if (at === last) setPlaying(false);
    dirty = true;
  } else if (goal !== null) {
    const move = goal - at;
    const pace = Math.max(2, Math.abs(move) * 6) * dt;
    at = Math.abs(move) <= pace ? goal : at + Math.sign(move) * pace;
    if (at === goal) goal = null;
    dirty = true;
  }
  if (tiltGoal !== null) {
    tilt = approach(tilt, tiltGoal, dt);
    if (tilt === tiltGoal) tiltGoal = null;
    dirty = true;
  }
  if (turnGoal !== null) {
    turn = approach(turn, turnGoal, dt);
    if (turn === turnGoal) turnGoal = null;
    dirty = true;
  }
  if (dirty) {
    dirty = false;
    draw();
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
