import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import * as THREE from 'three';
import { Countries } from '../../model/countries.ts';
import { load } from '../../model/data.ts';
import { people as words, yearLabel } from '../../model/format.ts';
import type { Batch, Lane, Region } from '../../model/marks.ts';
import { People, TEN, type Id, type PeopleFile } from '../../model/people.ts';
import { Stream } from '../../model/stream.ts';
import { GROUND, INK } from '../../render/palette.ts';
import { BEND, BEND_SPAN, Threads } from '../../render/threads.ts';
import { ContinentBar } from '../hexmap/continents.ts';
import { SmallMap } from './map.ts';

/** Most marks drawn at once. */
const MOST = matchMedia('(pointer: coarse)').matches ? 28_000 : 90_000;
/** Half the width of the river in 2100, in scene units, with everything in view. Time runs from -1 to 1. */
const WIDEST = 0.33;
/** Person-widths per scene unit, zoomed in all the way. */
const CLOSEST = 4;
/** Years on either side of the middle, zoomed in all the way. */
const LIFETIME = 55;
/** How far one sees, in scene units: along time, across and down. A batch reaches further, so that one can move. */
const SIGHT = [1.35, 1.15, 0.5] as const;
const MARGIN = 1.25;
const TODAY = 2024;
/** Seconds to fly from everyone to one person. */
const DIVE = 13;

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const stillness = matchMedia('(prefers-reduced-motion: reduce)');

const DATA = `${import.meta.env.BASE_URL}../`;
const [{ population, layout }, file] = await Promise.all([
  load(DATA),
  fetch(`${DATA}data/people.json`).then((r) => {
    if (!r.ok) throw new Error(`people.json: ${r.status}`);
    return r.json() as Promise<PeopleFile>;
  }),
]);
const people = new People(file);
const stream = new Stream(people);

// Within a continent, countries lie side by side from west to east, as on the hexagon map.
const middles = population.countries.map(() => [0, 0]);
{
  const { slot, q, r } = layout.at[layout.steps.indexOf(2020)];
  slot.forEach((s, h) => {
    const m = middles[layout.slotCountry[s]];
    m[0] += q[h] + r[h] / 2;
    m[1]++;
  });
}
const order = middles.map((_, i) => i).sort((a, b) => middles[a][0] / (middles[a][1] || 1) - middles[b][0] / (middles[b][1] || 1));
const countries = new Countries(population, order);

const worker = new Worker(new URL('./marks.worker.ts', import.meta.url), { type: 'module' });
const { years, countries: list, continents } = population;
worker.postMessage({ people: file, population: { years, countries: list, continents }, order });

// ---- Where we are ----

const last = people.end - 0.01;
const focus: { year: number; lane: Lane } = { year: 1, lane: { c: 0, across: 0.5, below: 0 } };
/** 0: all of history. 1: one person. */
let zoom = 0;
/** 0: equal lengths hold equal births. 1: equal years. */
let axis = 0;
let axisGoal = 0;
let chosen: Id | null = null;
let dirty = true;

/** Place along the river, 0 to 1. */
function along(year: number): number {
  return (1 - axis) * (people.bornBy(year) / people.total) + axis * ((year - people.start) / (people.end - people.start));
}
function yearAt(place: number): number {
  if (axis === 0) return people.yearOf(place * people.total);
  if (axis === 1) return people.start + place * (people.end - people.start);
  let [low, high] = [people.start - 5e4, people.end + 5e3];
  for (let i = 0; i < 44; i++) {
    const middle = (low + high) / 2;
    if (along(middle) < place) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

const WIDE = Math.max(...people.periods.map((y) => stream.halfWidth(y))) / WIDEST;

type Look = {
  /** Person-widths per scene unit. */
  across: number;
  /** Lengths of the river per scene unit, and the place in the middle. */
  length: number;
  middle: number;
  /** How far the view is from following the lane in focus: 1 with everything in view, 0 close by. */
  loose: number;
};

function lookFrom(z: number): Look {
  const across = WIDE ** (1 - z) * CLOSEST ** z;
  const near = (along(focus.year + LIFETIME) - along(focus.year - LIFETIME)) / 2;
  const length = 0.53 ** (1 - z) * near ** z;
  // The ends of the river stay at the edges of the view, unless we are close.
  const keep = Math.min(0.5, 0.94 * length * (1 - smooth(0.6, 0.95, z)));
  return { across, length, middle: clamp(along(focus.year), keep, 1 - keep), loose: (across / WIDE) ** 1.6 };
}

/** A gentle bend, for looks. It fades as we come closer. */
const meander = (place: number, look: Look) => 0.035 * Math.sin(place * 11 + 0.6) * (look.across / WIDE) ** 0.7;

// ---- Which marks to draw ----

/** `level` need not be whole. Threads hide what lies more than a few of them down, so that is left out. */
const regionDepth = (look: Look, margin: number, level: number) =>
  margin * Math.min(SIGHT[2] * look.across, 5 * Math.sqrt(10 ** level));
/** What lies above the lane is cut away, or nothing would be seen of it. */
const regionAbove = (margin: number, level: number) => margin * 1.4 * Math.sqrt(10 ** level);
const laneX = (year: number, lane: Lane) => stream.x(year, lane.c, lane.across);
const laneDepth = (year: number, lane: Lane) => lane.below * stream.depth(year, laneX(year, lane));

function regionFor(look: Look, margin: number, level: number): Region {
  const half = SIGHT[0] * margin * look.length;
  return {
    level,
    from: Math.max(people.start, yearAt(look.middle - half)),
    to: Math.min(people.end, yearAt(look.middle + half)),
    lane: { ...focus.lane },
    reach: SIGHT[1] * margin * look.across + look.loose * WIDE * WIDEST * 2.2,
    above: regionAbove(margin, level) + look.loose * 0.4 * WIDE,
    depth: regionDepth(look, margin, level) + look.loose * 0.4 * WIDE,
  };
}

/** Roughly how many people have lives within a region. */
function crowd({ from, to, reach }: Region, thick: number): number {
  const [a, b] = [people.bornBy(from), people.bornBy(to)];
  const share = (year: number) => {
    const half = stream.halfWidth(year);
    return Math.min(1, reach / half) * Math.min(1, (thick / half) * 3);
  };
  const SAMPLES = 40;
  let sum = 0.6 * people.worldIn(from) * share(from);
  for (let i = 0; i < SAMPLES; i++) sum += (share(people.yearOf(lerp(a, b, (i + 0.5) / SAMPLES))) * (b - a)) / SAMPLES;
  return sum;
}

/** The level of zoom to draw, and how far its marks have split off from the level above. */
function detail(look: Look): { level: number; split: number } {
  const region = regionFor(look, MARGIN, 0);
  let [low, exact] = [-3, 9];
  for (let i = 0; i < 16; i++) {
    const middle = (low + exact) / 2;
    const thick = regionDepth(look, MARGIN, middle) + regionAbove(MARGIN, middle) * (1 - look.loose);
    if (crowd(region, thick) / 10 ** middle > MOST) low = middle;
    else exact = middle;
  }
  const level = clamp(Math.ceil(exact), 0, 9);
  return { level, split: clamp((level - exact) / 0.7, 0, 1) };
}

const threads = new Threads(
  list.map((c, i) => ({ continent: c.continent, shade: layout.shades[i] })),
  continents.length,
);
let split = 1;
let waiting = false;

function covers(batch: Batch, level: number, look: Look): boolean {
  const { region } = batch;
  if (region.level !== level) return false;
  const need = regionFor(look, 1, level);
  const year = clamp(focus.year, people.start, last);
  const shift = Math.abs(laneX(year, region.lane) - laneX(year, focus.lane));
  const sunk = Math.abs(laneDepth(year, region.lane) - laneDepth(year, focus.lane));
  return (
    region.from <= need.from && region.to >= need.to && region.depth >= need.depth + sunk && region.above >= need.above + sunk && region.reach >= need.reach + shift &&
    // Far too wide a batch would hold more marks than needed, too few of them in sight.
    region.reach < need.reach * 6
  );
}

function request(look: Look, level: number) {
  if (waiting || (threads.batch && covers(threads.batch, level, look))) return;
  waiting = true;
  worker.postMessage(regionFor(look, MARGIN, level));
}
worker.addEventListener('message', ({ data }: MessageEvent<Batch>) => {
  const before = threads.batch?.region.level;
  waiting = false;
  // A finer batch starts out looking like the one it replaces, and the other way round.
  if (before === undefined) split = detail(lookFrom(zoom)).split;
  else if (data.region.level < before) split = 0;
  else if (data.region.level > before) split = 1;
  threads.show(data);
  findChosen();
  $('#wait').hidden = true;
  dirty = true;
});
worker.addEventListener('error', () => ($('#wait').textContent = 'Something went wrong. Please reload the page.'));

let chosenAt = -1;
function findChosen() {
  const { batch } = threads;
  chosenAt = -1;
  if (!batch || !chosen) return;
  for (let m = 0; m < batch.count; m++) {
    if (batch.who[m] === chosen.i && batch.cell[2 * m] === chosen.c && batch.cell[2 * m + 1] === chosen.k) chosenAt = m;
  }
}

// ---- Scene ----

const canvas = $<HTMLCanvasElement>('#river');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(GROUND, 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 40);
const cut = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: INK, depthTest: false }));
cut.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
cut.frustumCulled = false;
cut.renderOrder = 2;
scene.add(threads.group, cut);
/** Phones held upright: time runs up the screen. */
let upright = false;
let stance = { tilt: 1, distance: 1, turn: 0 };

/** Close by, the view turns and sinks, so that people in a row do not hide each other. */
function aim() {
  const near = smooth(0.72, 1, zoom);
  const turn = stance.turn + (upright ? 0.35 : -0.62) * near;
  const tilt = lerp(stance.tilt, 0.5, near);
  const d = stance.distance;
  camera.position.set(Math.sin(turn) * Math.cos(tilt) * d, Math.sin(tilt) * d, Math.cos(turn) * Math.cos(tilt) * d);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
}

function resize() {
  document.body.classList.remove('near');
  upright = innerWidth < innerHeight * 0.8;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  const top = $('header').getBoundingClientRect().bottom;
  const bottom = $('footer').getBoundingClientRect().top;
  const room = (bottom - top) / innerHeight;
  if (upright) {
    const tilt = 1.02;
    const distance = Math.max((1.12 * Math.sin(tilt)) / (tan * room), 0.42 / (tan * camera.aspect));
    stance = { tilt, distance, turn: -Math.PI / 2 };
  } else {
    const tilt = 0.72;
    const distance = Math.max(1.12 / (tan * camera.aspect), 0.42 / (tan * room));
    stance = { tilt, distance, turn: 0 };
  }
  // The middle of the river belongs in the middle of the free space.
  camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight / 2 - (top + bottom) / 2, innerWidth, innerHeight);
  aim();
  bar.resize();
  $('#card').style.bottom = upright ? `${innerHeight - bottom + 10}px` : '';
  $('#map').style.bottom = upright ? '' : `${innerHeight - bottom + 12}px`;
  dirty = true;
}

const point = new THREE.Vector3();
function toScreen(time: number, down: number, across: number): [number, number] {
  point.set(time, down, across).project(camera);
  return [((point.x + 1) / 2) * innerWidth, ((1 - point.y) / 2) * innerHeight];
}
const caster = new THREE.Raycaster();
const surface = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
/** The point of the river's surface under the pointer, in scene units. */
function under(px: number, py: number): { time: number; across: number } | null {
  caster.setFromCamera(new THREE.Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), camera);
  const hit = caster.ray.intersectPlane(surface, point);
  return hit && { time: hit.x, across: hit.z };
}

/** Where the lane in focus runs in the scene, at a place along the river. */
function laneShift(place: number, year: number, look: Look): number {
  return look.loose * (laneX(year, focus.lane) / look.across) + meander(place, look);
}

/** Where the near bank is at a year. */
function laneBank(year: number, look: Look): number {
  const y = clamp(year, people.start, last);
  return laneShift(along(y), y, look) + (stream.halfWidth(y) - laneX(y, focus.lane)) / look.across;
}

let shown: Look = lookFrom(0);

function draw() {
  const look = (shown = lookFrom(zoom));
  aim();
  const year = focus.year;
  const now = (along(year) - look.middle) / look.length;
  const { batch } = threads;
  if (batch) {
    const { lane } = batch.region;
    for (let i = 0; i < BEND; i++) {
      const place = look.middle + ((i / (BEND - 1)) * 2 - 1) * BEND_SPAN * look.length;
      const y = clamp(yearAt(place), people.start, last);
      threads.bend[2 * i] = (laneX(y, lane) - laneX(y, focus.lane)) / look.across + laneShift(place, y, look);
      // From afar we see the surface; coming closer, we sink to the depth of the lane.
      threads.bend[2 * i + 1] = ((1 - look.loose) * laneDepth(y, focus.lane) - laneDepth(y, lane)) / look.across;
    }
    threads.frame({
      split: split * split * (3 - 2 * split),
      scale: 1 / look.across,
      time: [
        (along(batch.origin) - look.middle) / look.length,
        (1 - axis) / (people.total * look.length),
        axis / ((people.end - people.start) * look.length),
      ],
      fill: lerp(0.42, 0.13, smooth(0.75, 0.97, zoom)),
      sight: [SIGHT[0], SIGHT[1], Math.min(SIGHT[2], batch.region.depth / MARGIN / look.across), regionAbove(1, batch.region.level) / look.across],
      pixel: (2 * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight,
      now,
      today: (along(TODAY) - look.middle) / look.length,
      figures: batch.region.level === 0 ? smooth(0.84, 0.93, zoom) * split : 0,
      chosen: chosenAt,
    });
  }

  // A line across the river at the year in focus.
  const y = clamp(year, people.start, last);
  const shift = laneShift(along(year), y, look) - laneX(y, focus.lane) / look.across;
  const half = stream.halfWidth(y) / look.across;
  const reach = lerp(0.36, 0.62, smooth(0, 0.5, zoom));
  const ends = [Math.max(-reach, shift - half - 0.03), Math.min(reach, shift + half + 0.03)];
  const line = cut.geometry.attributes.position as THREE.BufferAttribute;
  line.setXYZ(0, now, 0, ends[0]);
  line.setXYZ(1, now, 0, ends[1]);
  line.needsUpdate = true;
  renderer.render(scene, camera);
  write(look, reach);
}

// ---- Words ----

const bar = new ContinentBar($('#legend'), continents);
const map = new SmallMap($<HTMLCanvasElement>('#map canvas'), layout, population);
const ticks: HTMLElement[] = [];
const STEPS = [50_000, 10_000, 5000, 1000, 500, 100, 50, 10];
/** Years before the first estimate are rounded; anything else would claim too much. */
const roundly = (year: number) => {
  const to = year >= people.firstEstimate ? 1 : zoom < 0.6 ? 1000 : 10;
  return Math.round(year / to) * to;
};
const count = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} billion` : words(n));

function write(look: Look, reach: number) {
  const year = clamp(focus.year, people.start, last);
  $('#year').textContent = yearLabel(roundly(year));
  $('#alive strong').textContent = `${year < people.firstEstimate ? 'Perhaps ' : ''}${words(people.worldIn(year))}`;
  $('#born').textContent = `${count(people.bornBy(year))} born before then`;
  const each = TEN[(threads.batch?.region.level ?? 7) + (split < 0.5 ? 1 : 0)];
  $('#scale').textContent = each === 1 ? 'Each thread is one person' : `Each thread stands for ${each.toLocaleString('en-US')} people`;
  const alive = continents.map((_, c) => people.aliveIn(year, c));
  bar.set(alive, alive);
  document.body.classList.toggle('near', zoom > 0.06);
  slider.value = String(Math.round(zoom * 1000));

  const person = chosen && people.person(chosen);
  const country = person ? countries.of(chosen!.c, person.across, person.born) : -1;
  map.draw(alive.map((n) => n > 0), country, chosen ? chosen.c : -1);
  const step = layout.steps.reduce((a, b) => (Math.abs(b - year) < Math.abs(a - year) ? b : a));
  $('#map span').textContent = upright || year < people.firstEstimate ? 'Hexagon map' : `Hexagon map of ${yearLabel(step)}`;
  $<HTMLAnchorElement>('#map').href = `../#year=${step}`;

  // Round years along the near bank, the roundest first, as many as fit.
  const placed: [number, number][] = [];
  let used = 0;
  const gap = upright ? 30 : 92;
  const tick = (y: number, text: string, key = false) => {
    const time = (along(y) - look.middle) / look.length;
    if (Math.abs(time) > 1.3) return;
    const bank = Math.min(reach, laneBank(y, look));
    const [px, py] = toScreen(time, 0, bank + 0.03);
    if (px < 40 || px > innerWidth - 40) return;
    if (placed.some(([x, y0]) => Math.hypot(x - px, y0 - py) < gap)) return;
    placed.push([px, py]);
    const node = (ticks[used] ??= $('#ticks').appendChild(document.createElement('span')));
    used++;
    node.className = key ? 'tick key' : 'tick';
    node.textContent = text;
    node.hidden = false;
    node.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(${upright ? '0, -50%' : '-50%, 0'})`;
  };
  tick(year, yearLabel(roundly(year)), true);
  tick(people.start, 'Eve');
  tick(TODAY, 'Today');
  const [from, to] = [Math.max(people.start, yearAt(look.middle - 1.2 * look.length)), Math.min(people.end, yearAt(look.middle + 1.2 * look.length))];
  for (const every of STEPS) {
    if ((to - from) / every > 40) break;
    for (let y = Math.ceil(from / every) * every; y <= to; y += every) tick(y, yearLabel(y));
  }
  for (let i = used; i < ticks.length; i++) ticks[i].hidden = true;
}

function describe() {
  const card = $('#card');
  card.hidden = !chosen;
  if (!chosen) return;
  const { born, age, across } = people.person(chosen);
  const country = countries.of(chosen.c, across, born);
  const place = country < 0 ? continents[chosen.c] : `present-day ${population.countries[country].name}`;
  const sure = born >= people.firstEstimate;
  const about = sure ? yearLabel(Math.round(born / (born < 1700 ? 10 : 1)) * (born < 1700 ? 10 : 1)) : yearLabel(roundly(born));
  const future = born > TODAY;
  $('#card h2').textContent = future ? `To be born about ${about}` : `Born about ${about}`;
  const life =
    born + age > TODAY + 3 ? (future ? '' : ', and alive today')
    : age < 1 ? ', and died before their first birthday'
    : `, and died aged ${Math.floor(age)}`;
  $('#card-life').textContent = `In ${place}${life}.`;
  $('#card-order').textContent = `About ${count(people.bornBy(born))} people were born before them.`;
  $('#card-note').textContent = 'A simulated person, typical of their time and place.';
  $('#card-zoom').hidden = zoom > 0.9 || !!flight;
}

// ---- Moving ----

/** A flight to one person: out first if they are far away, then across, then in. */
let flight: { phase: 'out' | 'across' | 'in'; t: number; from: typeof focus; to: typeof focus; end: number } | null = null;

function choose(id: Id | null) {
  chosen = id;
  findChosen();
  describe();
  history.replaceState(null, '', id ? `#person=${id.c}.${id.k}.${id.i}` : location.pathname);
  dirty = true;
}
/** Someone is in focus halfway through their life. */
function stand(id: Id): typeof focus {
  const { born, age, across, below } = people.person(id);
  return { year: Math.min(last, born + age / 2), lane: { c: id.c, across, below } };
}
function flyTo(id: Id) {
  const to = stand(id);
  if (stillness.matches) {
    Object.assign(focus, to);
    zoom = 1;
    dirty = true;
    return;
  }
  flight = { phase: zoom > 0.12 ? 'out' : 'across', t: 0, from: { ...focus }, to, end: 1 };
  if (Math.abs(along(to.year) - along(focus.year)) < lookFrom(zoom).length * 0.9) {
    const [a, b] = [focus, to].map((f) => stream.x(clamp(focus.year, people.start, last), f.lane.c, f.lane.across));
    if (Math.abs(a - b) < lookFrom(zoom).across * 0.9) flight.phase = 'across';
  }
}
function flyOut() {
  flight = { phase: 'out', t: 0, from: { ...focus }, to: { ...focus }, end: 0 };
}

/** Moves the focus a share of the way between two places. */
function between(a: typeof focus, b: typeof focus, t: number) {
  const place = lerp(along(a.year), along(b.year), t);
  focus.year = clamp(yearAt(place), people.start, last);
  const side = (f: typeof focus) => stream.x(f.year, f.lane.c, f.lane.across) / stream.halfWidth(f.year);
  if (t >= 1) focus.lane = { ...b.lane };
  else focus.lane = { ...stream.who(focus.year, lerp(side(a), side(b), t) * stream.halfWidth(focus.year)), below: lerp(a.lane.below, b.lane.below, t) };
}

let speed = 0;
function fly(dt: number) {
  if (!flight) return;
  dirty = true;
  if (flight.phase === 'across') {
    flight.t = Math.min(1, flight.t + dt / 1.3);
    between(flight.from, flight.to, smooth(0, 1, flight.t));
    if (flight.t < 1) return;
    flight.phase = 'in';
    speed = 0;
    return;
  }
  // Wait for the next level of detail rather than fly into threads that cannot split.
  const { level } = detail(lookFrom(zoom));
  const behind = flight.phase === 'in' && threads.batch && threads.batch.region.level > level;
  const goal = flight.phase === 'in' ? 1 : flight.end === 1 ? 0.08 : 0;
  const cruise = behind ? 0.02 : (flight.phase === 'in' ? 1 : 2.4) / DIVE;
  speed += (cruise - speed) * Math.min(1, dt * 3);
  const left = Math.abs(goal - zoom);
  const step = Math.min(left, Math.min(speed, left * 2.5 + 0.004) * dt);
  zoom += Math.sign(goal - zoom) * step;
  if (left - step > 1e-4) return;
  zoom = goal;
  if (flight.phase === 'out' && flight.end === 1) Object.assign(flight, { phase: 'across', t: 0, from: { ...focus } });
  else flight = null;
  describe();
  speed = 0;
}

/** Zoom, keeping the point under the pointer where it is. */
function zoomAt(px: number, py: number, by: number) {
  const before = under(px, py);
  const was = shown;
  flight = null;
  zoom = clamp(zoom + by, 0, 1);
  if (zoom < 0.05) focus.lane.below = 0;
  if (before && by > 0) {
    const look = lookFrom(zoom);
    const place = was.middle + before.time * was.length;
    move(place - (look.middle + before.time * look.length), before.across * (was.across - look.across));
  }
  shown = lookFrom(zoom);
  describe();
  dirty = true;
}

/** Moves the focus along the river, and across it by a number of people. */
function move(place: number, across: number) {
  const { c, across: at } = focus.lane;
  const offset = stream.x(focus.year, c, at) / stream.halfWidth(focus.year);
  focus.year = clamp(yearAt(along(focus.year) + place), people.start, last);
  if (across !== 0) {
    const half = stream.halfWidth(focus.year);
    // Close by, stay on the same lane; only sideways moves leave it.
    const x = zoom > 0.4 ? stream.x(focus.year, c, at) : offset * half;
    focus.lane = { ...stream.who(focus.year, clamp(x + across, -0.985 * half, 0.985 * half)), below: focus.lane.below };
  }
  dirty = true;
}

const pointers = new Map<number, [number, number]>();
let travelled = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size === 1) travelled = 0;
});
canvas.addEventListener('pointermove', (e) => {
  const before = pointers.get(e.pointerId);
  if (!before) return;
  travelled += Math.hypot(e.clientX - before[0], e.clientY - before[1]);
  if (pointers.size === 2) {
    const [other] = [...pointers].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    const span = (x: number, y: number) => Math.hypot(x - other[0], y - other[1]) || 1;
    const ratio = span(e.clientX, e.clientY) / span(...before);
    zoomAt((e.clientX + other[0]) / 2, (e.clientY + other[1]) / 2, Math.log(ratio) * 0.12);
  } else if (travelled > 4) {
    flight = null;
    const [a, b] = [under(...before), under(e.clientX, e.clientY)];
    if (a && b) {
      if (shown.length > 0.35) {
        // All in view: there is nowhere to pan to, so the line follows the pointer.
        focus.year = clamp(yearAt(shown.middle + b.time * shown.length), people.start, last);
        dirty = true;
      } else {
        move((a.time - b.time) * shown.length, (a.across - b.across) * shown.across);
      }
    }
  }
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
});
canvas.addEventListener('pointerup', (e) => {
  if (pointers.size === 1 && travelled <= 4) {
    const id = pick(e.clientX, e.clientY);
    if (id) {
      choose(id);
      if (zoom > 0.9) flyTo(id);
    } else choose(null);
  }
  pointers.delete(e.pointerId);
});
canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, -e.deltaY * (e.ctrlKey ? 0.004 : 0.0004));
  },
  { passive: false },
);

/** The mark nearest to a point on the screen. */
function pick(px: number, py: number): Id | null {
  const { batch } = threads;
  if (!batch) return null;
  const look = shown;
  const radius = (0.42 * Math.sqrt(TEN[batch.region.level])) / look.across;
  const offset = (along(batch.origin) - look.middle) / look.length;
  const bendAt = (time: number) => {
    const at = clamp(((time / BEND_SPAN) * 0.5 + 0.5) * (BEND - 1), 0, BEND - 1);
    return [threads.bend[2 * Math.round(at)], threads.bend[2 * Math.round(at) + 1]];
  };
  const spot = (m: number, s: number) => {
    const at = 4 * m + s;
    const years = batch.years[4 * m] + (batch.years[4 * m + 1] * s) / 3;
    const time =
      offset + ((1 - axis) * batch.t[at]) / (people.total * look.length) + (axis * years) / ((people.end - people.start) * look.length);
    const [side, up] = bendAt(time);
    return [time, up - batch.y[at] / look.across, batch.x[at] / look.across + side] as const;
  };
  const unit = innerHeight / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.length());
  const slack = Math.max(9, radius * unit * 1.2);
  let best = -1;
  let least = Infinity;
  for (let m = 0; m < batch.count; m++) {
    let [ax, ay, down] = [0, 0, 0];
    for (let s = 0; s < 4; s++) {
      const [time, y, z] = spot(m, s);
      if (y < -SIGHT[2] * 0.6 || y > 2 * radius || Math.abs(z) > SIGHT[1]) break;
      const [bx, by] = toScreen(time, y, z);
      if (s > 0) {
        const [dx, dy] = [bx - ax, by - ay];
        const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        const away = Math.hypot(px - ax - t * dx, py - ay - t * dy);
        // Of those under the pointer, the one nearest the surface.
        const score = away / slack + 3 * Math.abs(down);
        if (away < slack && score < least) [least, best] = [score, m];
      }
      [ax, ay, down] = [bx, by, y];
    }
  }
  return best < 0 ? null : { c: batch.cell[2 * best], k: batch.cell[2 * best + 1], i: batch.who[best] };
}

/** Anyone born up to today, each as likely as the next. From afar they already have a thread of their own. */
function anyone(): Id {
  for (;;) {
    let left = Math.random() * people.bornBy(TODAY);
    const k = people.periodOf(people.yearOf(left));
    left = Math.random() * (people.bornBefore[k + 1] - people.bornBefore[k]);
    let c = 0;
    while (c < continents.length - 1 && left >= people.births[c][k]) left -= people.births[c++][k];
    const level = 7;
    const id = { c, k, i: people.standsFor(c, k, level, Math.floor(left / TEN[level])) };
    if (people.person(id).born < TODAY) return id;
  }
}

const slider = $<HTMLInputElement>('#zoom input');
slider.addEventListener('input', () => {
  flight = null;
  const goal = Number(slider.value) / 1000;
  zoom = goal;
  describe();
  dirty = true;
});
$('#meet').addEventListener('click', () => {
  choose(anyone());
  flyTo(chosen!);
  describe();
});
$('#card-zoom').addEventListener('click', () => {
  flyTo(chosen!);
  describe();
});
$('#card-close').addEventListener('click', () => choose(null));
for (const button of document.querySelectorAll<HTMLButtonElement>('#axis button')) {
  button.addEventListener('click', () => {
    for (const b of document.querySelectorAll('#axis button')) b.setAttribute('aria-pressed', String(b === button));
    axisGoal = button.value === 'years' ? 1 : 0;
    if (stillness.matches) axis = axisGoal;
    dirty = true;
  });
}
const about = $<HTMLDialogElement>('#about');
$('#about-total').textContent = count(people.bornBy(2025));
$('#about-open').addEventListener('click', () => about.showModal());
about.addEventListener('click', (e) => e.target === about && about.close());
addEventListener('keydown', (e) => {
  if (about.open || e.target === slider) return;
  const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
  if (step) {
    flight = null;
    move(step * 0.04 * shown.length, 0);
  } else if (e.key === '+' || e.key === '=') zoomAt(innerWidth / 2, innerHeight / 2, 0.03);
  else if (e.key === '-') zoomAt(innerWidth / 2, innerHeight / 2, -0.03);
  else if (e.key === 'Escape') flyOut();
});

// ---- Start ----

/** For checks from outside the page. */
Object.assign(window, {
  river: { state: () => ({ zoom, year: focus.year, split, level: threads.batch?.region.level, count: threads.batch?.count, chosenAt, flying: !!flight }) },
});

await document.fonts.load("780 40px 'Archivo Variable'").catch(() => {});
{
  const asked = new URLSearchParams(location.hash.slice(1));
  const [c, k, i] = (asked.get('person') ?? '').split('.').map(Number);
  const year = Number(asked.get('year') ?? NaN);
  if (i >= 0 && i < (people.births[c]?.[k] ?? 0)) {
    chosen = { c, k, i };
    Object.assign(focus, stand(chosen));
    zoom = 1;
  } else if (year >= people.start && year <= people.end) focus.year = Math.min(last, year);
  const wanted = Number(asked.get('zoom') ?? NaN);
  if (wanted >= 0 && wanted <= 1) zoom = wanted;
}
describe();
addEventListener('resize', resize);
write(lookFrom(zoom), 0.36);
resize();

let before = performance.now();
function tick(time: number) {
  const dt = Math.min(0.1, (time - before) / 1000);
  before = time;
  fly(dt);
  if (axis !== axisGoal) {
    const move = dt / 2.2;
    axis = Math.abs(axisGoal - axis) <= move ? axisGoal : axis + Math.sign(axisGoal - axis) * move;
    dirty = true;
  }
  const look = lookFrom(zoom);
  const wanted = detail(look);
  request(look, wanted.level);
  if (threads.batch) {
    const { level } = threads.batch.region;
    const goal = level > wanted.level ? 1 : level < wanted.level ? 0 : wanted.split;
    if (Math.abs(goal - split) > 1e-3) {
      split += clamp(goal - split, -3 * dt, 3 * dt);
      dirty = true;
    }
  }
  if (dirty) {
    dirty = false;
    draw();
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
