import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import * as THREE from 'three';
import { load } from '../../model/data.ts';
import { CATASTROPHES, membersOf, type Catastrophe } from '../../model/events.ts';
import { people, yearLabel } from '../../model/format.ts';
import { cellKey, nearestHex } from '../../model/hexgrid.ts';
import { buildSteps, type Box } from '../../model/steps.ts';
import { HexField } from '../../render/hexes.ts';
import { CONTINENTS, GROUND } from '../../render/palette.ts';
import { View, type Insets } from '../../render/view.ts';
import { Markers } from './markers.ts';
import { Timeline, type Axis } from './timeline.ts';

const STEPS_PER_SECOND = 2.6;
/** After picking an event, the steps it covers play at this speed, so that the loss can be seen. */
const EVENT_STEPS_PER_SECOND = 0.7;
/** How long playback rests on an event that shows on the map. */
const EVENT_REST = 4;
/** 0 always fills the space with the map; 0.5 would show its growth at full strength. */
const GROWTH = { wide: 0.19, narrow: 0.08 };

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
let event: Catastrophe | null = null;
// Seconds playback still waits, and seconds before a picked event starts moving.
let rest = 0;
let lead = 0;
let slow = false;
let pointer: [number, number] | null = null;
let dirty = true;

const canvas = $<HTMLCanvasElement>('#map');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(GROUND, 1);
const scene = new THREE.Scene();
const field = new HexField(layout, steps, population);
scene.add(field.mesh);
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

const legend = population.continents.map((name, c) => {
  const swatch = el('i');
  swatch.style.setProperty('--c', CONTINENTS[c]);
  const amount = el('span');
  $('#legend').append(el('li', swatch, name, amount));
  return amount;
});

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
  if (!on && goal === null) goal = Math.round(at);
  dirty = true;
}

function seek(to: number, done: boolean) {
  showEvent(null);
  if (playing) setPlaying(false);
  if (done) goal = Math.round(to);
  else [at, goal] = [to, null];
  dirty = true;
}
timeline.onSeek = seek;

// ---- Events ----

const caption = $('#event');
const members = new Map(CATASTROPHES.map((e) => [e, membersOf(e, population)]));
const stepOf = (year: number) => steps.findIndex((s) => s.year === year);
const markers = new Markers($('#markers'), timeline, CATASTROPHES, (e) => (event === e ? showEvent(null) : visit(e)));
function visit(e: Catastrophe) {
  if (playing) setPlaying(false);
  showEvent(e);
  const [from, to] = [stepOf(e.from), stepOf(e.to)];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) at = to;
  else [at, lead, slow] = [from, 0.7, true];
  goal = to;
}
for (const [id, by] of [['#event-before', -1], ['#event-after', 1]] as const) {
  $(id).addEventListener('click', () => {
    const n = CATASTROPHES.length;
    visit(CATASTROPHES[(CATASTROPHES.indexOf(event!) + by + n) % n]);
  });
}
timeline.onLayout = () => markers.layout();

function showEvent(e: Catastrophe | null) {
  if (e === event) return;
  event = e;
  [rest, lead, slow] = [0, 0, false];
  markers.select(e);
  caption.hidden = !e;
  document.body.classList.toggle('has-event', !!e);
  dirty = true;
  if (!e) return;
  const within = (year: number) => {
    const { pop } = steps[stepOf(year)];
    return [...members.get(e)!].reduce((sum, c) => sum + pop[c], 0);
  };
  const [before, after] = [within(e.from), within(e.to)];
  $('#event h2').textContent = e.name;
  $('#event-when').textContent = e.when;
  $('#event-toll').textContent = e.toll;
  $('#event-data').textContent = e.visible
    ? `On this map, the population of ${e.region} falls from ${people(before)} in ${yearLabel(e.from)} to ${people(after)} in ${yearLabel(e.to)}.`
    : e.why!;
  $('#event-sources').replaceChildren(
    ...e.sources.flatMap(({ label, url }, i) => {
      const link = el('a', label);
      link.href = url;
      return i ? [', ', link] : ['Source: ', link];
    }),
  );
  // One small hexagon per million, hollow for those gone.
  const [total, left] = [Math.round(before / 1e6), Math.round(after / 1e6)];
  const tally = $('#event-tally');
  tally.hidden = !e.visible || total > 110;
  if (!tally.hidden) tally.replaceChildren(...Array.from({ length: total }, (_, i) => el(i < left ? 'b' : 'i')));
}
$('#event-close').addEventListener('click', () => showEvent(null));

play.addEventListener('click', () => {
  if (!playing && at > last - 0.5) at = 0;
  goal = null;
  showEvent(null);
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
  legend.forEach((amount, c) => (amount.textContent = people(s.continents[c])));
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
let focused: ReadonlySet<number> | null = null;
const widest = Math.max(...steps.map((s) => s.box.w));

function draw() {
  const k = Math.min(last, Math.floor(at));
  const share = at - k;
  const t = share * share * (3 - 2 * share);
  const box = boxAt(k, t);
  view.frame(box, (box.w / widest) ** (isNarrow() ? GROWTH.narrow : GROWTH.wide));
  const near = Math.round(at);
  showStep(near);
  timeline.set(at, `${yearLabel(steps[near].year)}, ${people(steps[near].world)} people`);
  pick();
  const focus = hover >= 0 ? new Set([hover]) : event ? members.get(event)! : null;
  if (focus !== focused && !(hover >= 0 && focused?.size === 1 && focused.has(hover))) field.setFocus((focused = focus));
  field.show(k, t, view.unitsPerPixel);
  renderer.render(scene, view.camera);
  placeLabels(k, t, near);
  reset.hidden = !view.moved;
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
    const [x, middle] = view.toScreen(lerp(from.x, to.x, t), lerp(from.y, to.y, t));
    const { root, width, height } = labels.get(country)!;
    const w = narrow ? 14 : width;
    const h = narrow ? 18 : height;
    // Half the width of the country, were it round. A label that does not fit goes underneath, or above.
    const radius = Math.sqrt(hexagons * 0.83) / view.unitsPerPixel;
    const outside = radius + h / 2 + 4;
    const spots = narrow || radius > 28 ? [0, outside, -outside] : [outside, -outside, outside + h];
    const free = (dy: number) =>
      placed.every((p) => Math.abs(p.x - x) > (p.w + w) / 2 + 3 || Math.abs(p.y - middle - dy) > (p.h + h) / 2);
    const y = middle + (spots.find(free) ?? spots[0]);
    placed.push({ x, y, w, h });
    root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
  }
}

function pick() {
  hover = -1;
  if (pointer && !playing && Math.abs(at - Math.round(at)) < 0.02) {
    const s = steps[Math.round(at)];
    const hexagon = s.cells.get(cellKey(...nearestHex(...view.toWorld(...pointer))));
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
        tip.replaceChildren(el('b', name), `${people(s.pop[country])} people`);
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

/** The map moves aside while a caption is open. `room` goes from 0 to 1. */
let room = 0;
let insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
let captionBox = { width: 0, height: 0 };
function makeRoom(to: number) {
  room = to;
  if (event) captionBox = { width: caption.offsetWidth, height: caption.offsetHeight };
  const t = to * to * (3 - 2 * to);
  const { top, right, bottom, left } = insets;
  const under = Math.max(bottom, innerHeight - $('footer').offsetTop + captionBox.height + 20);
  if (isNarrow()) view.resize(innerWidth, innerHeight, { top, right, bottom: lerp(bottom, under, t), left });
  else view.resize(innerWidth, innerHeight, { top, right: right + t * (captionBox.width + 12), bottom, left });
  dirty = true;
}

function resize() {
  const narrow = isNarrow();
  const short = innerHeight <= 520;
  const edge = $('header').offsetLeft;
  const head = $('header').getBoundingClientRect();
  const foot = $('footer').getBoundingClientRect();
  document.body.style.setProperty('--foot', `${innerHeight - foot.top}px`);
  if (narrow) ranking.style.bottom = `${innerHeight - foot.top + 14}px`;
  const floor = narrow ? ranking.getBoundingClientRect().top : foot.top;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  // On wide screens the map may rise beside the year, where there is only the Arctic.
  const top = short ? 16 : narrow ? head.bottom + 8 : head.top + head.height * 0.72;
  insets = { top, right: edge, bottom: innerHeight - floor + 14, left: short ? head.right + 12 : edge };
  makeRoom(room);
  timeline.draw();
  dirty = true;
}
addEventListener('resize', resize);

// ---- Pan, zoom and hover ----

const pointers = new Map<number, [number, number]>();
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (e.pointerType !== 'mouse') pointer = [e.clientX, e.clientY];
  dirty = true;
});
canvas.addEventListener('pointermove', (e) => {
  const before = pointers.get(e.pointerId);
  if (before) {
    if (pointers.size === 1) {
      view.pan(e.clientX - before[0], e.clientY - before[1]);
    } else {
      const [other] = [...pointers].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
      const span = (p: [number, number]) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
      view.zoomAt((e.clientX + other[0]) / 2, (e.clientY + other[1]) / 2, span([e.clientX, e.clientY]) / span(before));
      view.pan((e.clientX - before[0]) / 2, (e.clientY - before[1]) / 2);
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
    view.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022)));
    dirty = true;
  },
  { passive: false },
);
reset.addEventListener('click', () => {
  view.reset();
  dirty = true;
});

for (const button of document.querySelectorAll<HTMLButtonElement>('#axis button')) {
  button.addEventListener('click', () => {
    for (const b of document.querySelectorAll('#axis button')) b.setAttribute('aria-pressed', String(b === button));
    timeline.setAxis(button.value as Axis, !matchMedia('(prefers-reduced-motion: reduce)').matches);
  });
}

const about = $<HTMLDialogElement>('#about');
$('#about-open').addEventListener('click', () => about.showModal());
about.addEventListener('click', (e) => e.target === about && about.close());

addEventListener('keydown', (e) => {
  if (e.key === ' ' && e.target === document.body) {
    e.preventDefault();
    play.click();
  }
  if (e.key === 'Escape' && !about.open) showEvent(null);
});

// ---- Start ----

await document.fonts.load("780 40px 'Archivo Variable'").catch(() => {});
showStep(0);
const asked = steps.findIndex((s) => s.year === Number(new URLSearchParams(location.hash.slice(1)).get('year') ?? NaN));
if (asked >= 0) at = asked;
setPlaying(false);
goal = null;
resize();
if (asked < 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) setTimeout(() => !playing && at === 0 && setPlaying(true), 1400);

let before = performance.now();
function tick(now: number) {
  const dt = Math.min(0.1, (now - before) / 1000);
  before = now;
  if (playing && rest > 0) {
    rest -= dt;
    if (rest <= 0) showEvent(null);
  } else if (playing) {
    const from = at;
    at = Math.min(last, at + dt * STEPS_PER_SECOND);
    dirty = true;
    const reached = CATASTROPHES.find((e) => e.stop && from < stepOf(e.to) && at >= stepOf(e.to));
    if (reached) {
      at = stepOf(reached.to);
      showEvent(reached);
      rest = EVENT_REST;
    }
    if (at === last) setPlaying(false);
  } else if (lead > 0) {
    lead -= dt;
  } else if (goal !== null) {
    const move = goal - at;
    // Short hops take a moment; long jumps do not take proportionally longer.
    const speed = slow ? EVENT_STEPS_PER_SECOND : Math.max(3, Math.abs(move) * 6);
    at = Math.abs(move) <= speed * dt ? goal : at + Math.sign(move) * speed * dt;
    if (at === goal) goal = null;
    dirty = true;
  }
  const wanted = event ? 1 : 0;
  if (room !== wanted) makeRoom(wanted > room ? Math.min(1, room + dt * 2.5) : Math.max(0, room - dt * 2.5));
  if (dirty) {
    dirty = false;
    draw();
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
