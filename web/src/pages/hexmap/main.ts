import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import * as THREE from 'three';
import { load } from '../../model/data.ts';
import { CATASTROPHES, membersOf, type Catastrophe } from '../../model/events.ts';
import { people, yearLabel } from '../../model/format.ts';
import { curl, seenAt, spinTo } from '../../model/globe.ts';
import { cellKey, nearestHex } from '../../model/hexgrid.ts';
import { buildSteps, type Box, type Hexagon } from '../../model/steps.ts';
import { Fallers } from '../../render/fallers.ts';
import { globe, roll, sea } from '../../render/globe.ts';
import { HexField, type Falling } from '../../render/hexes.ts';
import { GROUND } from '../../render/palette.ts';
import { View, type Insets } from '../../render/view.ts';
import { EventCard } from './card.ts';
import { ContinentBar } from './continents.ts';
import { Earth } from './earth.ts';
import { Markers } from './markers.ts';
import { Timeline, type Axis, type Reach } from './timeline.ts';

const STEPS_PER_SECOND = 2.6;
/** Steps in which a marked event shows on the map play at this speed, so that the loss can be seen. */
const EVENT_STEPS_PER_SECOND = 0.7;
/** 0 always fills the space with the map; 0.5 would show its growth at full strength. */
const GROWTH = { wide: 0.12, narrow: 0.08 };

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, ...children: (Node | string)[]) => {
  const node = document.createElement(tag);
  node.append(...children);
  return node;
};
/** Phones held upright: labels are numbers, explained by a list below the map. The same rule is in style.css. */
const isNarrow = () => innerWidth <= 760 && innerHeight > 520;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ICONS = {
  play: '<svg width="20" height="22" viewBox="0 0 20 22"><path d="M4 2 19 11 4 20z"/></svg>',
  pause: '<svg width="20" height="22" viewBox="0 0 20 22"><path d="M3 3h5v16H3zM12 3h5v16h-5z"/></svg>',
};

const { population, layout } = await load(import.meta.env.BASE_URL);
const steps = buildSteps(population, layout);
const last = steps.length - 1;

// Where we are, in steps. `goal` is where a released slider or key press is heading.
let at = 0;
let goal: number | null = null;
let playing = false;
let hover = -1;
let speed = STEPS_PER_SECOND;
/** The event being replayed, and seconds before it starts moving. */
let replay: Catastrophe | null = null;
let lead = 0;
/** Seconds since the last frame, for what falls. */
let elapsed = 0;
let pointer: [number, number] | null = null;
let dirty = true;

const canvas = $<HTMLCanvasElement>('#map');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(GROUND, 1);
const scene = new THREE.Scene();
const field = new HexField(layout, steps, population, true);
const fallers = new Fallers();
const earth = new Earth(field, layout);
const ocean = sea({ value: 1 });
scene.add(ocean, field.mesh, fallers.mesh, earth.group);
const view = new View();
const timeline = new Timeline($('#timeline'), steps, population);

const yearText = $('#year');
const totalNumber = $('#total strong');
const totalWord = $('#total span');
const spread = $('#spread');
const ranking = $('#ranking');
const tip = $('#tip');
const play = $<HTMLButtonElement>('#play');
const reset = $<HTMLButtonElement>('#reset');

const bar = new ContinentBar($('#legend'), population.continents);

// One label per country that is ever in the top five, and per continent that ever stands alone.
const labels = new Map<number, { root: HTMLElement; amount: Text; width: number; height: number }>();
const standsAlone = (continent: number) => -1 - continent;
for (const country of new Set(steps.flatMap((s) => [...s.top.map((t) => t.country), ...s.alone.map((a) => standsAlone(a.continent))]))) {
  const amount = document.createTextNode('');
  const name = country < 0 ? population.continents[-1 - country] : population.countries[country].name;
  const root = el('div', el('b', name), amount);
  root.className = 'label';
  $('#labels').append(root);
  labels.set(country, { root, amount, width: 0, height: 0 });
}

const ranges = new Map(population.range.years.map((y, i) => [y, [population.range.low95[i], population.range.high95[i]]]));

function setPlaying(on: boolean) {
  playing = on;
  play.innerHTML = on ? ICONS.pause : ICONS.play;
  play.ariaLabel = on ? 'Pause' : 'Play';
  if (!on && goal === null) goal = Math.ceil(at);
  dirty = true;
}

function seek(to: number, done: boolean) {
  endReplay();
  card.hide();
  if (playing) setPlaying(false);
  if (done) goal = Math.round(to);
  else [at, goal] = [to, null];
  dirty = true;
}
timeline.onSeek = seek;

// ---- Events ----

const stillness = matchMedia('(prefers-reduced-motion: reduce)');
const members = new Map(CATASTROPHES.map((e) => [e, membersOf(e, population)]));
const stepOf = (year: number) => steps.findIndex((s) => s.year === year);
const card = new EventCard((e, year) => {
  const { pop } = steps[stepOf(year)];
  return [...members.get(e)!].reduce((sum, c) => sum + pop[c], 0);
});
const markers = new Markers($('#markers'), timeline, CATASTROPHES, {
  enter: (e) => card.show(e, markers.place(e)),
  leave: () => card.leave(),
  pick(e, touch) {
    // With a mouse the card has been read by now, and would cover the map. A tap has to do both.
    if (touch) card.show(e, markers.place(e));
    else card.hide();
    startReplay(e);
  },
});
timeline.onLayout = () => markers.layout();
/** The marked event that shows on the map between step k and the next, if any. */
const eventIn = steps.map((s) => CATASTROPHES.find((e) => e.visible && e.from <= s.year && s.year < e.to) ?? null);

/** Play the steps an event covers, with its countries in full colour, and stop. */
function startReplay(e: Catastrophe) {
  if (playing) setPlaying(false);
  fallers.clear();
  fallingIn = -1;
  replay = e;
  goal = stepOf(e.to);
  if (stillness.matches) at = goal;
  else [at, lead] = [stepOf(e.from), 0.7];
  dirty = true;
}
function endReplay() {
  replay = null;
  lead = 0;
  fallers.clear();
  fallingIn = -1;
  dirty = true;
}
for (const [id, by] of [['#event-before', -1], ['#event-after', 1]] as const) {
  $(id).addEventListener('click', () => {
    const n = CATASTROPHES.length;
    const e = CATASTROPHES[(CATASTROPHES.indexOf(card.event!) + by + n) % n];
    card.show(e, markers.place(e));
    startReplay(e);
  });
}

play.addEventListener('click', () => {
  if (!playing && at > last - 0.5) at = 0;
  goal = null;
  card.hide();
  if (!playing) endReplay();
  speed = STEPS_PER_SECOND;
  setPlaying(!playing);
});

// ---- Text that depends only on the nearest step ----

let shown = -1;
function showStep(k: number) {
  if (k === shown) return;
  shown = k;
  const s = steps[k];
  yearText.textContent = yearLabel(s.year);
  totalNumber.textContent = people(s.world);
  totalWord.textContent = s.projected ? 'people, projected' : 'people alive';
  const range = s.projected && ranges.get(s.year);
  spread.textContent = range
    ? `UN 95% range: ${(range[0] / 1e9).toFixed(2)} to ${(range[1] / 1e9).toFixed(2)} billion`
    : '';
  timeline.set(at, `${yearLabel(s.year)}, ${people(s.world)} people`);
  ranking.replaceChildren(
    ...s.top.map(({ country }, i) =>
      el('li', el('b', String(i + 1)), population.countries[country].name, el('span', people(s.pop[country]))),
    ),
  );
  const top = new Map(s.top.map((t, i) => [t.country, i + 1]));
  for (const [country, label] of labels) {
    const { root, amount } = label;
    const rank = top.get(country);
    const alone = s.alone.find((a) => standsAlone(a.continent) === country);
    root.hidden = !rank && !alone;
    root.dataset.rank = String(rank ?? '');
    amount.data = people(alone ? alone.people : s.pop[country]);
    if (!root.hidden) [label.width, label.height] = [root.offsetWidth, root.offsetHeight];
  }
}

// ---- Drawing ----

function boxAt(k: number, t: number): Box {
  const a = steps[k].box;
  const b = steps[Math.min(last, k + 1)].box;
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) };
}
let falling: Falling = 'none';
/** The step `falling` was decided for; -1 to decide again. */
let fallingIn = -1;
function fallsIn(k: number): Falling {
  // They fall off the hexagon map only.
  if (stillness.matches || earth.on) return 'none';
  if (replay) return k < stepOf(replay.to) ? members.get(replay)! : 'none';
  return playing ? 'all' : 'none';
}
let focused: ReadonlySet<number> | null = null;
const widest = Math.max(...steps.map((s) => s.box.w));

// ---- The globe ----

/** Seconds from the flat map to the globe. */
const ROLL = 1.8;
/** What faces the reader at first, from the middle of the projection: Africa and Asia, where most people have always lived. */
const FACE = [0.62, 0.32] as const;
let spin: [lon: number, lat: number] = [...FACE];
/** How far the map has rolled up, at an even pace, and whether it should be a globe. */
let rolled = 0;
let wantsGlobe = false;
const eased = (t: number) => t * t * (3 - 2 * t);
/** Go on rolling for `dt` seconds. Returns whether anything changed. */
function rollOn(dt: number): boolean {
  const goal = Number(wantsGlobe);
  // The globe needs to know where the map lies in the projection.
  if (!earth.places || rolled === goal) return false;
  rolled = rolled < goal ? Math.min(goal, rolled + dt / ROLL) : Math.max(goal, rolled - dt / ROLL);
  return true;
}
/** Lays the globe where the map is. Returns what the camera frames, and which part of the way from the map to the globe that is. */
function shape(box: Box): Box {
  globe.round = eased(rolled);
  ocean.visible = rolled > 0;
  if (rolled > 0) {
    // On its way to the flat map the globe turns back first, because the far side would unroll out of sight.
    const turned = eased(Math.min(1, Math.max(0, (rolled - 0.35) / 0.65)));
    spinTo(globe, lerp(FACE[0], spin[0], turned), lerp(FACE[1], spin[1], turned));
  }
  roll();
  const { round, top: [x, y], radius } = globe;
  return { x: lerp(box.x, x, round), y: lerp(box.y, y, round), w: lerp(box.w, 2.08 * radius, round), h: lerp(box.h, 2.08 * radius, round) };
}
const isSpun = () => rolled > 0 && Math.hypot(spin[0] - FACE[0], spin[1] - FACE[1]) > 0.01;
/** Where a place on the map is now, and whether it is on the side that can be seen. */
function onMap(x: number, y: number): [number, number, boolean] {
  if (!rolled) return [x, y, true];
  const { at, up } = curl(globe, [x, y, 0]);
  return [at[0], at[1], up[2] > 0.08];
}

function draw() {
  const k = Math.min(last, Math.floor(at));
  // No easing between steps: that would make playback stop and start at each of them.
  const t = at - k;
  const box = boxAt(k, t);
  earth.place(box, view.aspect);
  view.frame(shape(box), lerp((box.w / widest) ** (isNarrow() ? GROWTH.narrow : GROWTH.wide), 1, earth.travel), 1 - globe.round);
  earth.setTop(steps[k], steps[Math.min(last, k + 1)], t);
  const near = Math.round(at);
  showStep(near);
  const next = steps[Math.min(last, k + 1)].continents;
  bar.set(steps[k].continents.map((n, c) => lerp(n, next[c], t)), steps[near].continents);
  timeline.set(at, `${yearLabel(steps[near].year)}, ${people(steps[near].world)} people`);
  pick();
  const focus = hover >= 0 ? new Set([hover]) : replay ? members.get(replay)! : null;
  if (focus !== focused && !(hover >= 0 && focused?.size === 1 && focused.has(hover))) field.setFocus((focused = focus));
  // Settled once per step, so that what has begun to fall does so even if playback is paused.
  if (k !== fallingIn) falling = fallsIn(k);
  fallingIn = k;
  if (earth.morph === 1) field.uniforms.uPixel.value = view.unitsPerPixel;
  else if (field.show(k, t, view.unitsPerPixel, falling, earth.morph > 0 ? earth.places : null)) fallers.add(field.leaving);
  fallers.update(k, t, elapsed, view, innerHeight - insets.bottom + 14, onMap);
  markers.select(replay ?? (playing ? eventIn[k] : null));
  renderer.render(scene, view.camera);
  placeLabels(k, t, near);
  reset.hidden = !view.moved && !isSpun();
  reset.textContent = rolled > 0.5 ? 'Whole globe' : 'Whole map';
  document.body.classList.toggle('zoomed', view.moved);
}

function placeLabels(k: number, t: number, near: number) {
  const a = new Map(steps[k].top.map((p) => [p.country, p]));
  const b = new Map(steps[Math.min(last, k + 1)].top.map((p) => [p.country, p]));
  const narrow = isNarrow();
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  const alone = steps[near].alone.map((c) => ({ ...c, country: standsAlone(c.continent), hexagons: 1 }));
  for (const spot of [...steps[near].top, ...alone]) {
    const { country, hexagons } = spot;
    const from = a.get(country) ?? b.get(country) ?? spot;
    const to = b.get(country) ?? from;
    const { root, width, height } = labels.get(country)!;
    const w = narrow ? 14 : width;
    const h = narrow ? 18 : height;
    // Half the width of the country, were it round. A label that does not fit goes underneath, or above.
    const home = (spot as { home?: number }).home ?? country;
    const [wx, wy, half] = earth.label(home, lerp(from.x, to.x, t), lerp(from.y, to.y, t), Math.sqrt(hexagons * 0.83));
    const [mx, my, seen] = onMap(wx, wy);
    root.style.visibility = seen ? '' : 'hidden';
    if (!seen) continue;
    const [x, middle] = view.toScreen(mx, my);
    const radius = half / view.unitsPerPixel;
    const outside = radius + h / 2 + 4;
    const spots = narrow || radius > 28 ? [0, outside, -outside] : [outside, -outside, outside + h];
    const free = (dy: number) =>
      placed.every((p) => Math.abs(p.x - x) > (p.w + w) / 2 + 3 || Math.abs(p.y - middle - dy) > (p.h + h) / 2);
    const y = middle + (spots.find(free) ?? spots[0]);
    placed.push({ x, y, w, h });
    root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
  }
}

function hexagonAt(k: number, x: number, y: number): Hexagon | undefined {
  if (earth.morph === 0) return steps[k].cells.get(cellKey(...nearestHex(x, y)));
  const country = earth.morph === 1 ? earth.countryAt(x, y) : -1;
  return country < 0 ? undefined : { country, pooled: false, full: 1 };
}

function pick() {
  hover = -1;
  const under = pointer && (rolled === 1 ? seenAt(globe, ...view.toWorld(...pointer)) : rolled ? null : view.toWorld(...pointer));
  if (pointer && under && !playing && Math.abs(at - Math.round(at)) < 0.02) {
    const s = steps[Math.round(at)];
    const hexagon = hexagonAt(Math.round(at), ...under);
    if (hexagon) {
      const { country, pooled, full } = hexagon;
      const { name, continent } = population.countries[country];
      hover = pooled ? -1 : country;
      if (pooled) {
        const together = [...s.cells.values()]
          .filter((h) => h.pooled && population.countries[h.country].continent === continent)
          .reduce((sum, h) => sum + h.full, 0);
        tip.replaceChildren(
          el('b', population.continents[continent]),
          `${people(together * layout.peoplePerHex)} people`,
          el('small', 'Everyone in countries here with under 200,000 people.'),
        );
      } else {
        tip.replaceChildren(el('b', name), s.pop[country] ? `${people(s.pop[country])} people` : 'No people counted here');
      }
      if (full < 1) tip.append(el('small', `Hexagon ${Math.round(full * 100)}% full`));
      tip.hidden = false;
      const w = tip.offsetWidth;
      const h = tip.offsetHeight;
      const x = Math.min(innerWidth - w - 8, Math.max(8, pointer[0] + 16));
      const y = pointer[1] - h - 14 < 8 ? pointer[1] + 20 : pointer[1] - h - 14;
      tip.style.transform = `translate(${x}px, ${y}px)`;
      return;
    }
  }
  tip.hidden = true;
}

let insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

function resize() {
  const narrow = isNarrow();
  const short = innerHeight <= 520;
  const edge = $('header').offsetLeft;
  const head = $('header').getBoundingClientRect();
  const foot = $('footer').getBoundingClientRect();
  if (narrow) ranking.style.bottom = `${innerHeight - foot.top + 14}px`;
  const floor = narrow ? ranking.getBoundingClientRect().top : foot.top;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  const top = short ? 16 : head.bottom + (narrow ? 8 : 0);
  insets = { top, right: edge, bottom: innerHeight - floor + 14, left: short ? head.right + 12 : edge };
  view.resize(innerWidth, innerHeight, insets);
  timeline.resize();
  bar.resize();
  card.hide();
  dirty = true;
}
addEventListener('resize', resize);

// ---- Pan, zoom and hover ----

/** Drags the map, or turns the globe. */
function drag(dx: number, dy: number) {
  if (!wantsGlobe) return view.pan(dx, dy);
  const by = view.unitsPerPixel / globe.radius;
  const lon = spin[0] - (dx * by) / Math.max(0.35, Math.cos(spin[1]));
  spin = [lon - 2 * Math.PI * Math.round(lon / (2 * Math.PI)), Math.min(1.5, Math.max(-1.5, spin[1] + dy * by))];
}
const zoomAt = (x: number, y: number, factor: number) => (wantsGlobe ? view.zoomBy(factor) : view.zoomAt(x, y, factor));
const pointers = new Map<number, [number, number]>();
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  card.hide();
  if (e.pointerType !== 'mouse') pointer = [e.clientX, e.clientY];
  dirty = true;
});
canvas.addEventListener('pointermove', (e) => {
  const before = pointers.get(e.pointerId);
  if (before) {
    if (pointers.size === 1) {
      drag(e.clientX - before[0], e.clientY - before[1]);
    } else {
      const [other] = [...pointers].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
      const span = (p: [number, number]) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
      zoomAt((e.clientX + other[0]) / 2, (e.clientY + other[1]) / 2, span([e.clientX, e.clientY]) / span(before));
      drag((e.clientX - before[0]) / 2, (e.clientY - before[1]) / 2);
    }
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
  }
  if (e.pointerType === 'mouse') pointer = [e.clientX, e.clientY];
  else if (before && Math.hypot(e.movementX, e.movementY) > 3) pointer = null;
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
    zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022)));
    dirty = true;
  },
  { passive: false },
);
reset.addEventListener('click', () => {
  view.reset();
  spin = [...FACE];
  dirty = true;
});

const choice = (group: string, choose: (value: string) => void) => {
  const buttons = document.querySelectorAll<HTMLButtonElement>(`${group} button`);
  for (const button of buttons) {
    button.addEventListener('click', () => {
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
      choose(button.value);
    });
  }
};
choice('#axis', (value) => timeline.setAxis(value as Axis, !stillness.matches));
choice('#reach', (value) => timeline.setReach(value as Reach, !stillness.matches));
choice('#shape', (value) => {
  earth.wanted = value === 'earth';
  earth.held = null;
  document.body.classList.toggle('earth', earth.wanted);
  fallers.clear();
  fallingIn = -1;
  dirty = true;
});

choice('#form', (value) => {
  wantsGlobe = value === 'globe';
  // What was moved on one is not where it was on the other.
  view.reset();
  if (!rolled) spin = [...FACE];
  dirty = true;
});

const about = $<HTMLDialogElement>('#about');
$('#about-open').addEventListener('click', () => about.showModal());
about.addEventListener('click', (e) => e.target === about && about.close());

addEventListener('keydown', (e) => {
  if (e.key === ' ' && e.target === document.body) {
    e.preventDefault();
    play.click();
  }
  if (e.key === 'Escape' && !about.open) {
    card.hide();
    if (replay) seek(at, true);
  }
});

// ---- Start ----

await document.fonts.load("780 40px 'Archivo Variable'").catch(() => {});
showStep(0);
const hash = new URLSearchParams(location.hash.slice(1));
const asked = steps.findIndex((s) => s.year === Number(hash.get('year') ?? NaN));
if (asked >= 0) at = asked;
setPlaying(false);
goal = null;
resize();
if (asked < 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) setTimeout(() => !playing && at === 0 && setPlaying(true), 1400);

// After the first picture, because most visits never need the outlines.
requestAnimationFrame(() =>
  earth.load(import.meta.env.BASE_URL).then(
    () => {
      renderer.compile(scene, view.camera);
      if (hash.has('globe')) {
        $<HTMLButtonElement>('#form [value=globe]').click();
        dirty = rollOn(Infinity);
      }
      if (hash.get('map') !== 'earth') return;
      $<HTMLButtonElement>('#shape [value=earth]').click();
      dirty = earth.move(Infinity);
    },
    () => ($('#shape').hidden = $('#form').hidden = true),
  ),
);

// Any moment between the two maps, for checks and for the recording mode.
Object.assign(window, {
  hexmap: {
    still: (year: number, morph: number) => {
      seek(stepOf(year), false);
      earth.held = morph;
    },
    /** Any moment between the flat map and the globe. */
    roll: (to: number, lonLat: [number, number] = [...FACE]) => {
      [rolled, spin] = [to, lonLat];
      wantsGlobe = to >= 0.5;
      draw();
    },
  },
});

let before = performance.now();
function tick(now: number) {
  const dt = Math.min(0.1, (now - before) / 1000);
  before = now;
  elapsed = dt;
  if (playing) {
    const wanted = eventIn[Math.min(last, Math.floor(at))] && !stillness.matches ? EVENT_STEPS_PER_SECOND : STEPS_PER_SECOND;
    speed += (wanted - speed) * Math.min(1, dt * 8);
    at = Math.min(last, at + dt * speed);
    dirty = true;
    if (at === last) setPlaying(false);
  } else if (lead > 0) {
    lead -= dt;
  } else if (goal !== null) {
    const move = goal - at;
    // Short hops take a moment; long jumps do not take proportionally longer.
    const pace = replay ? EVENT_STEPS_PER_SECOND : Math.max(2, Math.abs(move) * 6);
    at = Math.abs(move) <= pace * dt ? goal : at + Math.sign(move) * pace * dt;
    if (at === goal) goal = null;
    dirty = true;
  } else if (replay && !fallers.busy) {
    endReplay();
  }
  if (fallers.busy) dirty = true;
  if (earth.move(stillness.matches ? Infinity : dt)) dirty = true;
  if (rollOn(stillness.matches ? Infinity : dt)) dirty = true;
  if (dirty) {
    dirty = false;
    draw();
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
