import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import * as THREE from 'three';
import { Countries, westToEast } from '../../model/countries.ts';
import { gunzip, load } from '../../model/data.ts';
import { people as words, yearLabel } from '../../model/format.ts';
import { hexX, hexY } from '../../model/hexgrid.ts';
import { parseLines, type LinesHead } from '../../model/lines.ts';
import { People, same, type Id, type PeopleFile } from '../../model/people.ts';
import { MAP_YEAR } from '../../model/places.ts';
import { buildSteps } from '../../model/steps.ts';
import { HexField } from '../../render/hexes.ts';
import { continentColour, GROUND, INK } from '../../render/palette.ts';
import { Dots, Strokes, type Dot, type Frame, type Stroke } from '../../render/strokes.ts';
import { ContinentBar } from '../hexmap/continents.ts';
import type { Answer, Question, Row, Someone, Start } from './family.worker.ts';

const COARSE = matchMedia('(pointer: coarse)').matches;
/** The largest generation of ancestors worked out person by person. */
const MOST = COARSE ? 5000 : 17_000;
/** Years from the person in the middle to the top of the view, zoomed in all the way. */
const NEAREST = 112;
/** The same with all ancestors in view, back to where they outnumber the living. */
const OVERLAP = 1080;
/** Average years between a child and its parents. */
const GENERATION = 28.1;
/** Seconds to climb to Eve. */
const CLIMB = 24;
/** Years of empty space above Eve. */
const ABOVE = 6000;

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const stillness = matchMedia('(prefers-reduced-motion: reduce)');
const ICONS = {
  play: '<svg width="20" height="22" viewBox="0 0 20 22"><path d="M4 2 19 11 4 20z"/></svg>',
  pause: '<svg width="20" height="22" viewBox="0 0 20 22"><path d="M3 3h5v16H3zM12 3h5v16h-5z"/></svg>',
};

const DATA = `${import.meta.env.BASE_URL}../`;
const get = async (name: string) => {
  const response = await fetch(`${DATA}data/${name}`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response;
};
const [{ population, layout }, file, lines] = await Promise.all([
  load(DATA),
  get('people.json').then((r) => r.json() as Promise<PeopleFile>),
  Promise.all([get('lines.json').then((r) => r.json() as Promise<LinesHead>), get('lines.bin').then((r) => gunzip(r.body!))]).then(
    ([head, bytes]) => parseLines(head, bytes),
  ),
]);
const people = new People(file);
const countries = new Countries(population, westToEast(layout));
const steps = buildSteps(population, layout);
const { continents } = population;
const eve = people.person(lines.eve);

const worker = new Worker(new URL('./family.worker.ts', import.meta.url), { type: 'module' });
worker.postMessage({ file, population: { years: population.years, countries: population.countries, continents }, layout } satisfies Start);
const ask = (question: Question) => worker.postMessage(question);

// ---- Where we are ----

type Family = {
  id: Id;
  /** Their mother, her mother and so on; up to Eve if the line leads there. */
  line: Someone[];
  toEve: boolean;
  places: [number, number][];
  rows: Row[];
  /** All rows that will come are there. */
  whole: boolean;
  siblings: Someone[] | null;
  children: Someone[] | null;
  partner: Someone | null;
  shared: boolean[];
};
let family: Family | null = null;
/** The one being worked out, shown once its first few generations are there. */
let coming: Family | null = null;
/** 0: one family. 1: everyone. */
let zoom = 0;
let zoomGoal: number | null = null;
/** How many mothers up the climb has come, or null when all are shown. */
let climb: number | null = null;
let playing = false;
let clock = 0;
let turn = 0;
let tilt = 0.36;
let dirty = true;
/** Another line, compared with that of the person in the middle, or a mother on that line. */
type Other = { line: Someone[]; places: [number, number][]; at: number; ofRoot: number };
let other: Other | null = null;
let chosen: Someone | null = null;

const WHOLE = MAP_YEAR - eve.born + ABOVE;
const spanOf = (z: number) => NEAREST * (WHOLE / NEAREST) ** z;
const zoomOf = (span: number) => clamp(Math.log(span / NEAREST) / Math.log(WHOLE / NEAREST), 0, 1);
const SCENES: Record<string, number> = { family: 0, overlap: zoomOf(OVERLAP), eve: 1 };

// ---- Scene ----

const canvas = $<HTMLCanvasElement>('#family');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(GROUND, 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);

const world = new Strokes();
const own = new Strokes(true);
const theirs = new Strokes(true);
const links = new Strokes();
const outline = new Strokes(true);
const repeats = new Strokes(true);
const dots = new Dots();
const marks = new Dots();
marks.mesh.renderOrder = 6;
const field = new HexField(layout, steps, population);
const face = new THREE.Group();
face.rotation.x = -Math.PI / 2;
face.add(field.mesh);
const mapStep = layout.steps.indexOf(MAP_YEAR);
const mapBox = steps[mapStep].box;

/** Everyone alive, as wide as the row of ancestors would be if they were all in it. */
const crowd = new THREE.Mesh(
  new THREE.BufferGeometry(),
  new THREE.MeshBasicMaterial({ color: GROUND, depthTest: false, depthWrite: false, side: THREE.DoubleSide }),
);
const CROWD = 60;
crowd.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CROWD * 6), 3));
crowd.geometry.setIndex(Array.from({ length: CROWD - 1 }, (_, i) => [0, 1, 2, 1, 3, 2].map((v) => v + 2 * i)).flat());
crowd.frustumCulled = false;
crowd.renderOrder = -1;
scene.add(crowd, face, world.mesh, links.mesh, outline.mesh, repeats.mesh, own.mesh, theirs.mesh, dots.mesh, marks.mesh);

// The lines of the world never change: they are built once.
{
  const weight = new Float64Array(lines.count).fill(1);
  /** For each line, those that join it, earliest birth last. */
  const joined: number[][] = Array.from({ length: lines.count }, () => []);
  for (let l = lines.count - 1; l > 0; l--) joined[lines.into[l]].push(l);
  for (let l = lines.count - 1; l > 0; l--) weight[lines.into[l]] += weight[l];
  const placeAt = (l: number, year: number): [number, number] => {
    // Between two of the years, in proportion.
    let s = 0;
    const n = lines.first[l + 1] - lines.first[l];
    while (s < n - 1 && lines.years[s + 1] >= year) s++;
    const at = lines.first[l] + s;
    const next = Math.min(at + 1, lines.first[l] + n - 1);
    const t = next > at ? (lines.years[s] - year) / (lines.years[s] - lines.years[s + 1]) : 0;
    return [lerp(lines.x[at], lines.x[next], t), lerp(lines.y[at], lines.y[next], t)];
  };
  const strokes: Stroke[] = [];
  const hexes = layout.at[mapStep];
  for (let l = 0; l < lines.count; l++) {
    // How many lines have come together, as it goes back.
    let carried = weight[l] - joined[l].reduce((sum, j) => sum + weight[j], 0);
    const joining = [...joined[l]].sort((a, b) => lines.joins[b] - lines.joins[a]);
    let j = 0;
    const h = lines.hexagon[l];
    let [x, y, year] = [hexX(hexes.q[h], hexes.r[h]), hexY(hexes.r[h]), lines.years[0]];
    const go = (nx: number, ny: number, until: number, continent: number) => {
      const before = Math.sqrt(carried);
      while (j < joining.length && lines.joins[joining[j]] >= until) carried += weight[joining[j++]];
      strokes.push({ a: [x, year, -y, before], b: [nx, until, -ny, Math.sqrt(carried)], colour: continentColour(continent) });
      [x, y, year] = [nx, ny, until];
    };
    const n = lines.first[l + 1] - lines.first[l];
    for (let s = 1; s < n; s++) go(lines.x[lines.first[l] + s], lines.y[lines.first[l] + s], lines.years[s], lines.continent[lines.first[l] + s]);
    const end = l ? placeAt(lines.into[l], lines.joins[l]) : ([x, y] as [number, number]);
    go(...end, lines.joins[l], lines.continent[lines.first[l] + n - 1]);
  }
  world.set(strokes);
}

// ---- The chart: widths ----

/** Half of the row in which `n` people stand. Each step outwards doubles their number; the unit is one doubling. */
const halfRow = (n: number) => Math.log2(Math.max(1, n)) / 2;
const placeIn = (i: number, n: number) => ((i + 0.5) / n - 0.5) * 2 * halfRow(n);
/** Children hang from a point this many years before their birth. */
const STEM = 9;
const tint = (c: number, pale: number) => continentColour(c).lerp(GROUND, pale);

/** Pixels per doubling, zoomed in, and the space between brothers and sisters. */
let doubling = 300;
const SIDE = COARSE ? 74 : 92;

type Label = { x: number; year: number; title: string; who: Someone };
let labels: Label[] = [];
/** Whether some children in the chart have another father or mother than the first. */
let starred = false;
let more: { x: number; year: number; text: string }[] = [];
type Spot = { x: number; who: Someone; row: number };
let spots: Spot[] = [];

const RELATION = [['', ''], ['Mother', 'Father'], ['Grandmother', 'Grandfather'], ['Great-grandmother', 'Great-grandfather']];

/** The family as lines and dots. Called when more of it is known. */
function chart() {
  if (!family) return;
  const strokes: Stroke[] = [];
  const list: Dot[] = [];
  labels = [];
  starred = false;
  more = [];
  spots = [];
  const line = (x0: number, y0: number, x1: number, y1: number, colour: THREE.Color, width = 1) =>
    strokes.push({ a: [x0, y0, 0, width], b: [x1, y1, 0, width], colour });
  const dot = (x: number, who: Someone, size: number, row: number) => {
    list.push({ at: [x, who.born, 0], colour: continentColour(who.c), female: who.female, size });
    spots.push({ x, who, row });
  };
  const { rows, siblings, children, partner, shared } = family;
  const root = rows[0]?.members[0];
  if (!root) return;

  const around = (siblings ?? []).slice().sort((a, b) => Math.abs(a.born - root.born) - Math.abs(b.born - root.born));
  const room = Math.max(1, Math.floor((innerWidth / 2 - (innerWidth > 760 ? 90 : 20)) / SIDE));
  const shown = around.slice(0, around.length > room ? room - 1 : room).sort((a, b) => a.born - b.born);
  const stem = Math.min(root.born, ...shown.map((p) => p.born)) - STEM;

  rows.forEach(({ members, mothers, fathers }, r) => {
    const n = members.length;
    const up = rows[r + 1]?.members;
    const size = Math.min(11, 0.36 * ((2 * halfRow(n)) / n) * doubling || 11);
    members.forEach((who, i) => {
      const x = placeIn(i, n);
      dot(x, who, r ? size : 13, r);
      if (r > 0 && r < 4) labels.push({ x, year: who.born, who, title: RELATION[r][who.female ? 0 : 1] });
      const pale = clamp(0.35 + r * 0.025, 0, 0.6);
      const top = r ? who.born - STEM : stem;
      const parents = [mothers[i], fathers[i]].filter((p) => p >= 0 && up);
      if (!parents.length) return;
      if (r < 6) line(x, who.born, x, top, tint(who.c, pale));
      for (const p of parents) line(x, r < 6 ? top : who.born, placeIn(p, up.length), up[p].born, tint(up[p].c, pale));
    });
  });
  labels.push({ x: 0, year: root.born, who: root, title: '' });

  shown.forEach((who, i) => {
    const x = ((i + 1) * SIDE) / doubling;
    line(x, who.born, x, stem, tint(who.c, 0.35));
    dot(x, who, 8, -1);
    labels.push({ x, year: who.born, who, title: who.female ? 'Sister' : 'Brother' });
  });
  if (shown.length) line(0, stem, (shown.length * SIDE) / doubling, stem, tint(root.c, 0.35));
  if (around.length > shown.length) more.push({ x: ((shown.length + 1) * SIDE) / doubling, year: root.born, text: `and ${around.length - shown.length} more` });

  if (children?.length) {
    const fit = Math.max(2, Math.floor((innerWidth - 60) / SIDE));
    const own = children.slice(0, children.length > fit ? fit - 1 : fit);
    starred = own.some((_, i) => !shared[i]);
    const knot = own[0].born - 4;
    // Someone much older would stand on top of the mother.
    const beside = ((partner && partner.born < root.born - 12 ? -1.8 : -1) * SIDE) / doubling;
    if (partner) {
      line(0, root.born, beside / 2, knot, tint(root.c, 0.35));
      line(beside, partner.born, beside / 2, knot, tint(partner.c, 0.35));
      dot(beside, partner, 11, -1);
      labels.push({ x: beside, year: partner.born, who: partner, title: partner.female ? 'Their mother' : 'Their father' });
    }
    const middle = partner ? beside / 2 : 0;
    const from = middle - ((own.length - 1) * SIDE) / doubling / 2;
    own.forEach((who, i) => {
      const x = from + (i * SIDE) / doubling;
      line(x, who.born, x, knot, tint(who.c, 0.35));
      dot(x, who, 8, -1);
      labels.push({ x, year: who.born, who, title: `${who.female ? 'Daughter' : 'Son'}${shared[i] ? '' : '*'}` });
    });
    line(from, knot, from + ((own.length - 1) * SIDE) / doubling, knot, tint(root.c, 0.35));
    if (children.length > own.length) more.push({ x: from + (own.length * SIDE) / doubling, year: own.at(-1)!.born, text: `and ${children.length - own.length} more` });
  }
  links.set(strokes);
  dots.set(list);
  repeated();
  route();
}

/** The ancestor who fills the most places in the last row that is known, and all the ways that lead there. */
let folded: { who: Someone; x: number; row: number; places: number } | null = null;
function repeated() {
  folded = null;
  const strokes: Stroke[] = [];
  if (family?.whole && family.rows.length > 8) {
    const { rows } = family;
    const top = rows.length - 1;
    const { places, members } = rows[top];
    // Of those with the most places, the one nearest the middle.
    let best = 0;
    members.forEach((_, i) => {
      const [a, b] = [places[i], places[best]];
      if (a > b || (a === b && Math.abs(i / members.length - 0.5) < Math.abs(best / members.length - 0.5))) best = i;
    });
    if (places[best] > 1) {
      folded = { who: members[best], x: placeIn(best, members.length), row: top, places: places[best] };
      let on = new Set([best]);
      for (let r = top; r > 0; r--) {
        const below = rows[r - 1];
        const next = new Set<number>();
        below.members.forEach((who, i) => {
          for (const p of [below.mothers[i], below.fathers[i]]) {
            if (!on.has(p)) continue;
            next.add(i);
            const parent = rows[r].members[p];
            const x = placeIn(i, below.members.length);
            const foot = r - 1 < 6 && r > 1 ? who.born - STEM : who.born;
            if (foot !== who.born) strokes.push({ a: [x, who.born, 0, 2], b: [x, foot, 0, 2], colour: INK });
            strokes.push({ a: [x, foot, 0, 2], b: [placeIn(p, rows[r].members.length), parent.born, 0, 2], colour: INK });
          }
        });
        on = next;
      }
    }
  }
  repeats.set(strokes);
}

/** A mother line as it runs over the map, up to someone on it. */
function routeOf(line: Someone[], places: [number, number][], until: number): Stroke[] {
  const strokes: Stroke[] = [];
  const end = line[until].born;
  let [x, y, year] = [...places[0], line[0].born];
  const first = line[0].born > 1000 ? 1000 : Math.ceil(line[0].born / 1000) * 1000 - 1000;
  for (let s = 1; year > end; s++) {
    const at = first - (s - 1) * 1000;
    const [nx, ny] = places[Math.min(s, places.length - 1)];
    const t = at < end ? (year - end) / (year - at) : 1;
    const next: [number, number, number] = [lerp(x, nx, t), lerp(y, ny, t), Math.max(at, end)];
    strokes.push({ a: [x, year, -y, 1], b: [next[0], next[2], -next[1], 1], colour: INK });
    [x, y, year] = next;
  }
  return strokes;
}
function route() {
  theirs.set(other ? routeOf(other.line, other.places, other.at < 0 ? other.line.length - 1 : other.at) : []);
}
/** Where a line runs at a year, on the map. */
function onRoute(line: Someone[], places: [number, number][], year: number): [number, number] {
  const first = line[0].born > 1000 ? 1000 : Math.ceil(line[0].born / 1000) * 1000 - 1000;
  const at = year >= first ? (line[0].born - year) / Math.max(1, line[0].born - first) : 1 + (first - year) / 1000;
  const low = clamp(Math.floor(at), 0, places.length - 1);
  const next = Math.min(low + 1, places.length - 1);
  const t = clamp(at - low, 0, 1);
  return [lerp(places[low][0], places[next][0], t), lerp(places[low][1], places[next][1], t)];
}

// ---- Drawing ----

let room = { top: 0, bottom: 1, width: 1, height: 1 };
type Pose = {
  span: number;
  /** The year at height 0, and scene units per year. */
  year: number;
  tall: number;
  /** Scene units per doubling in the chart, and per unit of the map. */
  chart: number;
  map: number;
  centre: [number, number];
  /** How much of the world, of the chart, and of the comparison with everyone alive is shown. */
  world: number;
  family: number;
  /** ... and of the mother line of the person in the middle. */
  line: number;
  overlap: number;
};
let pose: Pose;

function place() {
  const span = spanOf(zoom);
  const root = family?.rows[0]?.members[0];
  const born = root?.born ?? 1985;
  // The person in the middle stands at the bottom, above their children, unless that would leave space above Eve.
  const foot = lerp(0.3, 0.07, smooth(0, 0.3, zoom));
  const tall = (0.95 - foot) / span;
  const base = Math.max(born, eve.born - ABOVE + span);
  const wide = smooth(0.5, 0.8, zoom);
  const fit = Math.min(0.92 * (room.width / room.height), 1.75) / mapBox.w;
  const home = family ? family.places[0] : [mapBox.x, mapBox.y];
  const near = 1 - smooth(0.7, 0.97, zoom);
  pose = {
    span, tall,
    year: base + foot / tall,
    chart: ((doubling / room.height) * NEAREST) / span,
    map: fit * (WHOLE / span) ** 0.3,
    centre: [lerp(mapBox.x, home[0], near), lerp(mapBox.y, home[1], near)],
    world: smooth(0.64, 0.86, zoom),
    family: 1 - smooth(0.46, 0.66, zoom),
    line: climb === null ? smooth(0.36, 0.5, zoom) : 1,
    overlap: climb === null ? smooth(0.12, 0.27, zoom) * (1 - smooth(0.38, 0.5, zoom)) : 0,
  };
  const [a, b] = [turn * wide, tilt * wide];
  const distance = innerHeight / room.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  camera.position.set(Math.sin(a) * Math.cos(b) * distance, 0.5 + Math.sin(b) * distance, Math.cos(a) * Math.cos(b) * distance);
  camera.lookAt(0, 0.5, 0);
  camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight / 2 - (room.top + room.bottom) / 2, innerWidth, innerHeight);
  camera.updateMatrixWorld();
}
const point = new THREE.Vector3();
function toScreen(x: number, y: number, z: number): [number, number] {
  point.set(x, y, z).project(camera);
  return [((point.x + 1) / 2) * innerWidth, ((1 - point.y) / 2) * innerHeight];
}
const heightOf = (year: number) => (pose.year - year) * pose.tall;
const chartSpot = (x: number, year: number) => toScreen(x * pose.chart, heightOf(year), 0);
const mapSpot = ([x, y]: [number, number], year: number) =>
  toScreen((x - pose.centre[0]) * pose.map, heightOf(year), -(y - pose.centre[1]) * pose.map);

/** A mother on the line of the person in the middle, in scene units: in the chart at first, then on the map. */
function onLine(i: number): [number, number, number] {
  const { line, places, rows } = family!;
  const last = rows.length - 1;
  const { members } = rows[Math.min(i, last)];
  // Mothers of mothers stand at the left end of their row, unless they fill other places as well.
  const rank = i <= last ? members.findIndex((p) => same(p, line[i])) : 0;
  const aside = placeIn(Math.max(0, rank), members.length) * (1 - smooth(last, last + 16, i));
  const free = lerp(1, smooth(last * 0.6, last + 16, i), pose.family);
  const [x, y] = onRoute(line, places, line[i].born);
  return [
    aside * pose.chart * pose.family + free * (x - pose.centre[0]) * pose.map,
    heightOf(line[i].born),
    -free * (y - pose.centre[1]) * pose.map,
  ];
}
/** The line up to a mother. Built for every picture, because it goes from the chart to the map. */
function drawLine(until: number, frame: Frame) {
  const strokes: Stroke[] = [];
  let from = onLine(0);
  // Every one of the first mothers, then about every 200 years.
  for (let i = 0; i < until; ) {
    i = Math.min(until, i + (i < 60 ? 1 : 7));
    const to = onLine(i);
    // Heights are upside down in a drawing whose years are scene units.
    strokes.push({ a: [from[0], -from[1], from[2], 1], b: [to[0], -to[1], to[2], 1], colour: INK });
    from = to;
  }
  own.set(strokes);
  own.frame({ ...frame, centre: [0, 0], scale: 1, year: 0, tall: 1 });
}

/** Where the climb is, as a place in the line. */
const reached = () => (family ? Math.min(family.line.length - 1, climb ?? family.line.length - 1) : 0);

function draw() {
  place();
  const { span, tall, year, chart: across, map, centre } = pose;
  const pixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight;
  const frame = (strength: number, width: number, least: number, more: Partial<Frame> = {}): Frame => ({
    centre: [centre[0], -centre[1]], scale: map, year, tall, pixel, strength, width, least, ...more,
  });
  const flat = { centre: [0, 0] as [number, number], scale: across };
  // Eve's line is as thick as a trunk; a single one is a hair.
  world.frame(frame(pose.world * (other || climb !== null ? 0.75 : 1), 0.021 / Math.sqrt(lines.count) * Math.min(1, room.width / room.height), 0.5));
  const line = family?.line;
  const at = reached();
  if (line?.length) drawLine(at, frame(pose.line, 1.5 / room.height, 1.5));
  theirs.frame(frame(other ? pose.world : 0, 1.5 / room.height, 1.5));
  // Dots and lines shrink more slowly than the distances between them.
  const swell = (span / NEAREST) ** 0.35;
  links.frame(frame(pose.family * (folded && pose.overlap > 0.5 ? 0.8 : climb !== null ? 0.5 : 1), (across / doubling) * swell, 0.5, flat));
  repeats.frame(frame(folded ? pose.overlap : 0, 0.8 / room.height, 1, flat));
  dots.frame(frame(pose.family, (across / doubling) * swell, 0.7, flat));

  face.visible = pose.world > 0.01 && heightOf(MAP_YEAR) > -0.4;
  if (face.visible) {
    face.scale.setScalar(map);
    face.position.set(-centre[0] * map, heightOf(MAP_YEAR), centre[1] * map);
    field.show(mapStep, 0, (pixel * camera.position.length()) / map, 'none');
  }
  drawCrowd();

  const special: Dot[] = [];
  if (line && family) {
    const mark = (list: Someone[], places: [number, number][], i: number) => {
      const [x, y] = onRoute(list, places, list[i].born);
      const spot = list === line ? onLine(i) : null;
      // From the scene back to the map, in which marks are drawn.
      const place: [number, number] = spot ? [spot[0] / map + centre[0], spot[2] / map - centre[1]] : [x, -y];
      special.push({ at: [place[0], list[i].born, place[1]], colour: continentColour(list[i].c), female: true, size: 1 });
    };
    mark(line, family.places, at);
    if (other && other.ofRoot >= 0) mark(line, family.places, other.ofRoot);
    if (other) special.push({ at: [other.places[0][0], other.line[0].born, -other.places[0][1]], colour: continentColour(other.line[0].c), female: other.line[0].female, size: 1 });
    if (chosen && !other) {
      mark(line, family.places, Math.max(0, line.indexOf(chosen)));
    }
  }
  marks.set(special);
  marks.frame(frame(pose.line, 7 / room.height, 6));
  renderer.render(scene, camera);
  write();
}

/** The number of people alive, in the same measure as the rows of ancestors, and the edge of the tree if nobody filled two places. */
function drawCrowd() {
  crowd.visible = pose.overlap > 0.01;
  const strength = pose.overlap;
  const root = family?.rows[0]?.members[0];
  if (!crowd.visible || !root) return outline.frame({ centre: [0, 0], scale: 1, year: 0, tall: 1, pixel: 0, strength: 0, width: 0, least: 0 });
  const at = crowd.geometry.attributes.position as THREE.BufferAttribute;
  const oldest = root.born - pose.span * 1.2;
  for (let i = 0; i < CROWD; i++) {
    const year = lerp(root.born, oldest, i / (CROWD - 1));
    const half = halfRow(people.worldIn(clamp(year, people.start, people.end))) * pose.chart;
    at.setXYZ(2 * i, -half, heightOf(year), 0);
    at.setXYZ(2 * i + 1, half, heightOf(year), 0);
  }
  at.needsUpdate = true;
  (crowd.material as THREE.MeshBasicMaterial).color.copy(GROUND).lerp(new THREE.Color(0.97, 0.985, 0.98), strength);
  const strokes: Stroke[] = [];
  const rows = Math.ceil((root.born - oldest) / GENERATION);
  for (const side of [-1, 1]) {
    // Dashed: these are places, not people.
    for (let g = 0; g < rows; g += 0.5) {
      const [a, b] = [g, g + 0.28];
      strokes.push({
        a: [(side * a) / 2, root.born - a * GENERATION, 0, 1], b: [(side * b) / 2, root.born - b * GENERATION, 0, 1], colour: INK,
      });
    }
  }
  outline.set(strokes);
  outline.frame({
    centre: [0, 0], scale: pose.chart, year: pose.year, tall: pose.tall, pixel: (2 * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight,
    strength, width: 0, least: 0.9,
  });
}

/** The first generation back for which the tree has more places than there were people. */
function crossing(born: number): { back: number; year: number } | null {
  for (let g = 1; g < 60; g++) {
    const year = born - g * GENERATION;
    if (year < people.start) return null;
    if (2 ** g > people.worldIn(year)) return { back: g, year };
  }
  return null;
}

// ---- Words ----

const bar = new ContinentBar($('#legend'), continents);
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

/** Anything finer than this would claim too much. */
const grain = (year: number) => (year < people.firstEstimate ? 1000 : year < 1700 ? 10 : 1);
const roundly = (year: number) => Math.round(year / grain(year)) * grain(year);
const about = (year: number) => `${year < 1700 ? 'about ' : ''}${yearLabel(roundly(year))}`;
const isAlive = (p: Someone) => p.born <= MAP_YEAR && p.born + p.age > MAP_YEAR;
const placeName = (p: Someone) => {
  const country = countries.of(p.c, p.across, p.born);
  return country < 0 ? continents[p.c] : `present-day ${population.countries[country].name}`;
};
function lifeOf(p: Someone): string {
  if (p.born > MAP_YEAR) return 'not born yet';
  if (isAlive(p)) return 'alive today';
  return p.age < 1 ? 'died before the first birthday' : `died aged ${Math.floor(p.age)}`;
}
/** Two short lines are all there is room for. */
function lifeShort(p: Someone): string {
  if (p.born > MAP_YEAR) return `${Math.round(p.born)}, projected`;
  if (isAlive(p)) return `born ${Math.round(p.born)}`;
  return p.born < 1000 ? p.age < 1 ? 'died as a baby' : `lived ${Math.floor(p.age)} years` : `${roundly(p.born)}, lived ${p.age < 1 ? 'under 1' : Math.floor(p.age)}`;
}
const count = (n: number) => Math.round(n).toLocaleString('en-US');

const RULES = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000];

function write() {
  const { span } = pose;
  const root = family?.rows[0]?.members[0];
  if (!family || !root) return;
  const line = family.line;
  const at = reached();
  const far = zoom > 0.8 || climb !== null;
  const who = chosen && !other ? chosen : far ? line[at] : root;
  $('#year').textContent = yearLabel(roundly(who.born));
  const index = line.indexOf(who);
  $('#who strong').textContent =
    index > 0 ? (index === line.length - 1 && family.toEve ? 'Eve, ' : '') + (index === 1 ? 'the mother' : `${count(index)} mothers back`)
    : root.born > MAP_YEAR ? 'One person to be born' : isAlive(root) ? 'One person alive today' : 'One person';
  $('#life').textContent = `Born in ${placeName(who)}, ${lifeOf(who)}`;
  const alive = continents.map((_, c) => people.aliveIn(clamp(who.born, people.start, people.end - 0.01), c));
  bar.set(alive, alive);
  document.body.classList.toggle('eve', zoom > 0.66);
  const shown = zoomGoal ?? zoom;
  if (document.activeElement !== slider || playing || zoomGoal !== null) slider.value = String(zoom);
  slider.setAttribute('aria-valuetext', `${count(Number(span.toPrecision(2)))} years in view`);
  for (const button of document.querySelectorAll<HTMLButtonElement>('#scenes button')) {
    const goal = SCENES[button.value];
    button.setAttribute('aria-pressed', String(Math.abs(shown - goal) < 0.08));
  }

  const rows = family.rows;
  const deep = rows.length - 1;
  const caption = $('#caption');
  let text = '';
  if (climb !== null) {
    $('#scale').textContent = 'Only mothers, one after another';
  } else if (zoom > 0.66) {
    $('#scale').textContent = '1 line = 1 million people today';
    text = '<b>Everyone’s mothers.</b> Each line leads from someone alive today to their mother, her mother and so on. Lines join where two people had the same one. In the end there is one woman.';
    if (!family.toEve) text = '<b>Everyone’s mothers.</b> The dark line is this person’s own. They lived too early, or too far from Eve’s family, to be sure to descend from her.';
  } else if (zoom > 0.13) {
    const n = rows[deep].members.length;
    $('#scale').textContent = `${deep} generations worked out`;
    if (family.whole && deep > 3) {
      text = `<b>${deep} generations back</b> the tree has ${count(2 ** deep)} places, but only ${count(n)} different people to fill them.`;
      if (folded) text += ` One ${folded.who.female ? 'woman' : 'man'} fills ${folded.places}: the dark lines all lead to ${folded.who.female ? 'her' : 'him'}.`;
    }
  } else {
    $('#scale').textContent = `${COARSE ? 'Tap' : 'Click'} anyone to see their family`;
    if (family.children === null) text = 'Looking for children…';
    else if (starred) text = `* with another ${root.female ? 'father' : 'mother'}`;
  }
  if (caption.innerHTML !== text) caption.innerHTML = text;

  const taken: { x: number; y: number; w: number; h: number }[] = [];
  const free = (x: number, y: number, w: number, h: number) => !taken.some((t) => Math.abs(t.x - x) < (t.w + w) / 2 && Math.abs(t.y - y) < (t.h + h) / 2);
  const name = (x: number, y: number, title: string, below: string, kind = '', force = false) => {
    const width = kind.includes('wide') ? 236 : Math.max(title.length * 7.3, below.length * 6.7) + 6;
    const height = kind.includes('wide') ? 60 : title && below ? 33 : 17;
    x = force ? clamp(x, width / 2 + 6, innerWidth - width / 2 - 6) : x;
    if (x - width / 2 < 2 || x + width / 2 > innerWidth - 2 || y < room.top - 30 || y + height > room.bottom + 4) return;
    if (!force && !free(x, y + height / 2, width, height)) return;
    taken.push({ x, y: y + height / 2, w: width, h: height });
    const node = names.next();
    node.className = `name ${kind}`;
    const label = document.createElement('b');
    label.textContent = title;
    node.replaceChildren(...(title ? [label] : []), below);
    node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 0)`;
  };

  if (zoom < 0.13 && climb === null) {
    // People's marks need their room too.
    for (const { x, year } of labels) {
      const [px, py] = chartSpot(x, year);
      taken.push({ x: px, y: py, w: 18, h: 18 });
    }
    for (const l of labels.slice().sort((a, b) => Math.abs(a.year - root.born) - Math.abs(b.year - root.born))) {
      const [px, py] = chartSpot(l.x, l.year);
      if (l.who === root) name(px, py + 15, isAlive(root) ? `Born ${Math.round(root.born)}` : `Born ${about(root.born)}`, lifeOf(root), 'main', true);
      else name(px, py + 11, l.title, lifeShort(l.who));
    }
    for (const m of more) {
      const [px, py] = chartSpot(m.x, m.year);
      name(px, py - 8, '', m.text);
    }
  }
  if (pose.overlap > 0.6) {
    const cross = crossing(root.born);
    if (cross && heightOf(cross.year) < 1.02) {
      const [px, py] = chartSpot(0, cross.year);
      name(px, py - 10, `${cross.back} generations back, ${about(Math.round(cross.year / 10) * 10)}`, `${words(2 ** cross.back)} places in the tree, ${words(people.worldIn(cross.year))} people alive`, 'main light', true);
      const half = halfRow(people.worldIn(cross.year - 80));
      const [ex, ey] = chartSpot(half * 0.8, cross.year + 260);
      if (innerWidth > 760) name(ex, ey, '', 'everyone alive', 'light');
    }
    const [px, py] = chartSpot(0, root.born);
    name(px, py + 9, '', isAlive(root) ? `born ${Math.round(root.born)}` : `born ${about(root.born)}`);
    if (folded && innerWidth > 760) {
      const [fx, fy] = chartSpot(folded.x, folded.who.born);
      name(fx, fy - 26, `The same ${folded.who.female ? 'woman' : 'man'}, ${folded.places} times`, '', 'light');
    }
  }
  if (pose.world > 0.5 || climb !== null) {
    const mark = (i: number, title: string, below: string) => {
      const [px, py] = toScreen(...onLine(i));
      name(px, Math.max(room.top - 26, py - 44), title, below, 'main', true);
    };
    if (climb !== null) mark(at, at === line.length - 1 && family.toEve ? 'Eve' : at === 0 ? 'One person' : at < 4 ? RELATION[at][0] : `${count(at)} mothers back`, about(line[at].born));
    else {
      if (other && other.ofRoot >= 0 && other.ofRoot < line.length - 1) mark(other.ofRoot, 'Here they meet', about(line[other.ofRoot].born));
      // The place where they meet matters more, if there is no room for both.
      const crowded = other && other.ofRoot >= 0 && other.ofRoot < line.length - 1 && Math.abs(toScreen(...onLine(other.ofRoot))[1] - toScreen(...onLine(line.length - 1))[1]) < 44;
      if (family.toEve && !crowded) mark(line.length - 1, 'Eve', about(eve.born));
      if (!other && root.born < MAP_YEAR - 3000) {
        const [px, py] = toScreen(...onLine(0));
        name(px, py + 9, `Born ${about(root.born)}`, '');
      }
    }
  }
  names.done();

  // Years, along the right edge.
  const right = innerWidth - (innerWidth > 760 ? 34 : 8);
  const placed: number[] = [];
  const tick = (year: number, label: string) => {
    const y = toScreen(0, heightOf(year), 0)[1];
    if (y < room.top - 12 || y > room.bottom || placed.some((o) => Math.abs(o - y) < 22)) return;
    placed.push(y);
    const node = ticks.next();
    node.className = 'tick';
    node.textContent = label;
    node.style.transform = `translate(${right}px, ${y.toFixed(1)}px) translate(-100%, -50%)`;
  };
  if (chosen === null || innerWidth <= 760) {
    if (pose.year > MAP_YEAR) tick(MAP_YEAR, 'Today');
    const [low, high] = [pose.year - 1 / pose.tall, Math.min(pose.year, MAP_YEAR)];
    const every = RULES.find((r) => (high - low) / r <= 8) ?? 50_000;
    for (let y = Math.floor(high / every) * every; y >= low; y -= every) tick(y, yearLabel(y));
  }
  ticks.done();
}

// ---- The card ----

function describe() {
  const card = $('#card');
  card.hidden = !chosen;
  if (!chosen || !family) return;
  $('#card h2').textContent = `Born ${about(chosen.born)}`;
  $('#card-life').textContent = `In ${placeName(chosen)}, ${lifeOf(chosen)}.`;
  let meet = '';
  if (!other && !family.line.includes(chosen)) meet = 'Looking for the place where the lines meet…';
  else if (other) {
    if (other.at < 0) meet = 'The two mother lines do not meet in the time shown here.';
    else {
      const mother = other.line[other.at];
      meet = `Their mother line meets the first one in a woman born ${about(mother.born)} in ${placeName(mother)}, ${count(other.at)} mothers back.`;
    }
  } else {
    const at = family.line.indexOf(chosen);
    if (at === family.line.length - 1 && family.toEve) meet = 'She is Eve: the most recent woman from whom everyone alive today descends through mothers only. She was not the only woman then, and she had a mother, too.';
    else if (at > 0) meet = `One of the ${count(family.line.length - 1)} mothers on this line.`;
  }
  $('#card-meet').textContent = meet;
  $('#card-go').textContent = chosen.female ? 'See her family' : 'See his family';
}
function choose(who: Someone | null, line: Other | null = null) {
  chosen = who;
  other = line;
  route();
  describe();
  dirty = true;
}

// ---- Someone in the middle ----

function centre(id: Id, keepZoom = false) {
  stop();
  coming = { id, line: [], toEve: false, places: [], rows: [], whole: false, siblings: null, children: null, partner: null, shared: [] };
  waiting = true;
  ask({ ask: 'root', id, most: MOST });
  if (!keepZoom) leaving = true;
  const name = `person=${id.c}.${id.k}.${id.i}`;
  history.replaceState(null, '', `#${name}`);
  $<HTMLAnchorElement>('#to-river').href = `../river/#${name}`;
}
let waiting = true;
/** Whether to zoom in on the family that is coming. */
let leaving = false;
function arrive() {
  family = coming;
  coming = climb = null;
  waiting = false;
  $('#wait').hidden = true;
  choose(null);
  if (leaving) zoomTo(0);
  leaving = false;
}
worker.addEventListener('message', ({ data }: MessageEvent<Answer>) => {
  const target = coming ?? family;
  if (!target || !same(data.root, target.id)) return;
  if (data.got === 'line') {
    const end = data.line.findIndex((p) => same(p, lines.eve));
    target.toEve = end >= 0;
    target.line = end >= 0 ? data.line.slice(0, end + 1) : data.line;
    target.places = data.places;
  } else if (data.got === 'row') {
    target.rows[data.row] = data.data;
    target.whole = data.last;
    if (coming && (data.row === 4 || data.last)) arrive();
    // The chart changes most in the first few rows; after that it is redrawn now and then.
    else if (data.row < 5 || (!data.last && data.row % 3)) return;
    chart();
  } else if (data.got === 'siblings') {
    target.siblings = data.siblings;
    if (!coming) chart();
  } else if (data.got === 'children') {
    target.children = data.children;
    target.partner = data.partner;
    target.shared = data.shared;
    if (!coming) chart();
  } else {
    const [who] = data.line;
    if (chosen && same(chosen, data.id)) choose(who, { line: data.line, places: data.places, at: data.at, ofRoot: data.ofRoot });
  }
  dirty = true;
});
worker.addEventListener('error', () => {
  $('#wait').textContent = 'Something went wrong. Please reload the page.';
  $('#wait').hidden = false;
});

// ---- Controls ----

const slider = $<HTMLInputElement>('#zoom input');
const play = $<HTMLButtonElement>('#play');
function setPlaying(on: boolean) {
  playing = on;
  play.innerHTML = on ? ICONS.pause : ICONS.play;
  play.ariaLabel = on ? 'Pause' : 'Climb from mother to mother';
  play.title = play.ariaLabel;
  dirty = true;
}
/** Ends the climb where it is, and shows the whole line again. */
function stop() {
  if (playing) setPlaying(false);
}
function zoomTo(goal: number) {
  if (stillness.matches) {
    zoom = goal;
    zoomGoal = null;
  } else zoomGoal = goal;
  dirty = true;
}
function zoomBy(amount: number) {
  stop();
  climb = null;
  zoomGoal = null;
  zoom = clamp(zoom + amount, 0, 1);
  dirty = true;
}
/** Mothers climbed after a time: slowly at first, then faster and faster. */
function climbed(t: number, all: number): number {
  let [low, high] = [0.01, 2];
  // One mother in the first 1.2 seconds, all of them at the end.
  const first = 1.2;
  for (let i = 0; i < 40; i++) {
    const rate = (low + high) / 2;
    if ((Math.exp(rate * CLIMB) - 1) / (Math.exp(rate * first) - 1) > all) high = rate;
    else low = rate;
  }
  return (Math.exp(low * t) - 1) / (Math.exp(low * first) - 1);
}
play.addEventListener('click', () => {
  if (playing) return setPlaying(false);
  if (!family?.line.length) return;
  choose(null);
  zoomGoal = null;
  if (climb === null) [climb, clock] = [0, 0];
  if (stillness.matches) {
    climb = null;
    zoom = 1;
    dirty = true;
    return;
  }
  setPlaying(true);
});
for (const button of document.querySelectorAll<HTMLButtonElement>('#scenes button')) {
  button.addEventListener('click', () => {
    stop();
    climb = null;
    if (button.value !== 'eve') choose(null);
    zoomTo(SCENES[button.value]);
  });
}
slider.addEventListener('input', () => {
  stop();
  climb = null;
  zoomGoal = null;
  zoom = Number(slider.value);
  dirty = true;
});
$('#card-close').addEventListener('click', () => choose(null));
$('#card-go').addEventListener('click', () => chosen && centre(chosen));
const dialog = $<HTMLDialogElement>('#about');
$('#about-eve').textContent = `${yearLabel(roundly(eve.born))}, ${count(Math.round((MAP_YEAR - eve.born) / 1000) * 1000)} years ago`;
$('#about-open').addEventListener('click', () => dialog.showModal());
dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
addEventListener('keydown', (e) => {
  if (dialog.open || e.target === slider) return;
  if (e.key === '+' || e.key === '=' || e.key === 'ArrowDown') zoomBy(-0.03);
  else if (e.key === '-' || e.key === 'ArrowUp') zoomBy(0.03);
  else if (e.key === 'Escape') choose(null);
});

/** The person under the pointer in the chart. */
function personAt(px: number, py: number): Spot | null {
  if (pose.family < 0.5 || climb !== null) return null;
  let [best, least] = [null as Spot | null, COARSE ? 26 : 16];
  for (const spot of spots) {
    const [x, y] = chartSpot(spot.x, spot.who.born);
    // Words belong to the person above them.
    const away = Math.hypot(x - px, zoom < 0.13 && py > y ? Math.max(0, py - y - 34) : y - py);
    if (away < least) [best, least] = [spot, away];
  }
  return best;
}
/** The mother line under the pointer: a mother of the one in the middle, or someone else today. */
function lineAt(px: number, py: number): { mother: Someone } | { id: Id } | null {
  if (pose.line < 0.5 || !family?.line.length) return null;
  const { line } = family;
  let [mother, least] = [-1, 9];
  const hop = Math.max(1, Math.floor(line.length / 1500));
  for (let i = 0; i < line.length; i += hop) {
    const [x, y] = toScreen(...onLine(i));
    const away = Math.hypot(x - px, y - py);
    if (away < least) [mother, least] = [i, away];
  }
  const [ex, ey] = toScreen(...onLine(line.length - 1));
  if (Math.hypot(ex - px, ey - py) < 18) return { mother: line.at(-1)! };
  if (mother > 0) return { mother: line[mother] };
  if (pose.world < 0.5) return null;
  let [found, near] = [-1, 12];
  for (let l = 0; l < lines.count; l++) {
    for (let s = lines.first[l]; s < lines.first[l + 1]; s++) {
      const [x, y] = mapSpot([lines.x[s], lines.y[s]], lines.years[s - lines.first[l]]);
      const away = Math.hypot(x - px, y - py);
      if (away < near) [found, near] = [l, away];
    }
  }
  return found < 0 ? null : { id: { c: lines.c[found], k: lines.k[found], i: lines.i[found] } };
}

const pointers = new Map<number, [number, number]>();
let travelled = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size === 1) travelled = 0;
});
const tip = $('#tip');
canvas.addEventListener('pointermove', (e) => {
  const before = pointers.get(e.pointerId);
  if (!before) {
    hover(e.clientX, e.clientY, e.pointerType);
    return;
  }
  tip.hidden = true;
  travelled += Math.hypot(e.clientX - before[0], e.clientY - before[1]);
  if (pointers.size === 2) {
    const [away] = [...pointers].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    const reach = (x: number, y: number) => Math.hypot(x - away[0], y - away[1]) || 1;
    zoomBy(-Math.log(reach(e.clientX, e.clientY) / reach(...before)) * 0.2);
  } else if (travelled > 4) {
    if (pose.world > 0.3) {
      turn -= (e.clientX - before[0]) * 0.006;
      tilt = clamp(tilt + (e.clientY - before[1]) * 0.004, 0.02, 1.2);
      dirty = true;
    } else zoomBy((e.clientY - before[1]) * 0.0012);
  }
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
});
canvas.addEventListener('pointerup', (e) => {
  if (pointers.size === 1 && travelled <= 4) click(e.clientX, e.clientY);
  pointers.delete(e.pointerId);
});
canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
canvas.addEventListener('pointerleave', () => (tip.hidden = true));
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    zoomBy(e.deltaY * (e.ctrlKey ? 0.004 : 0.0005));
  },
  { passive: false },
);
function click(x: number, y: number) {
  if (!family) return;
  const spot = personAt(x, y);
  if (spot) {
    if (spot.row !== 0) centre(spot.who);
    return;
  }
  const hit = lineAt(x, y);
  if (!hit) return choose(null);
  climb = null;
  stop();
  if ('mother' in hit) return choose(hit.mother);
  // Shown at once; the rest follows when the worker has found where the lines meet.
  choose({ ...hit.id, ...people.person(hit.id), female: true });
  ask({ ask: 'meet', id: hit.id, root: family.id });
}
function hover(x: number, y: number, kind: string) {
  if (kind === 'touch' || !pose) return;
  const spot = zoom >= 0.13 || climb !== null ? personAt(x, y) : null;
  canvas.style.cursor = spot || personAt(x, y) ? 'pointer' : '';
  tip.hidden = !spot;
  if (!spot || !family) return;
  const title = document.createElement('b');
  title.textContent = `${spot.who.female ? 'Woman' : 'Man'}, born ${about(spot.who.born)}`;
  const { row } = spot;
  const at = row > 0 ? family.rows[row].members.indexOf(spot.who) : -1;
  const places = at >= 0 ? family.rows[row].places[at] : 1;
  tip.replaceChildren(title, `In ${placeName(spot.who)}, ${lifeOf(spot.who)}`);
  if (row > 0) {
    const small = document.createElement('small');
    small.textContent = `${row} ${row === 1 ? 'generation' : 'generations'} back${places > 1 ? `, in ${places} places of the tree` : ''}`;
    tip.append(small);
  }
  tip.style.transform = `translate(${clamp(x + 16, 8, innerWidth - tip.offsetWidth - 8)}px, ${Math.max(8, y - tip.offsetHeight - 14)}px)`;
}

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  const top = $('header').getBoundingClientRect().bottom + 6;
  let bottom = $('footer').getBoundingClientRect().top - 4;
  // On phones the caption needs a strip of its own.
  const caption = $('#caption');
  caption.style.bottom = innerWidth > 760 ? '' : `${innerHeight - bottom + 4}px`;
  if (innerWidth <= 760) bottom -= 62;
  $('#veil').style.height = `${top + 14}px`;
  room = { top, bottom, width: innerWidth, height: bottom - top };
  doubling = Math.min(315, innerWidth * (innerWidth < 760 ? 0.3 : 0.23));
  bar.resize();
  chart();
  dirty = true;
}

// ---- Start ----

/** For checks from outside the page. */
Object.assign(window, {
  tree: {
    state: () => ({
      zoom, climb, playing, waiting, rows: family?.rows.map((r) => r.members.length), whole: family?.whole, mothers: family?.line.length,
      siblings: family?.siblings?.length, children: family?.children?.length, chosen: chosen && [chosen.c, chosen.k, chosen.i], meets: other?.ofRoot,
    }),
    spots: () => spots.filter((s) => s.row < 4).map((s) => ({ row: s.row, at: chartSpot(s.x, s.who.born) })),
  },
});

/** Someone to start with: alive today, grown up, with a family. */
const OPENING: Id = { c: 1, k: 156, i: 194_035_637 };
{
  const asked = new URLSearchParams(location.hash.slice(1));
  const [c, k, i] = (asked.get('person') ?? '').split('.').map(Number);
  const there = i >= 0 && i < (people.births[c]?.[k] ?? 0);
  zoom = SCENES[asked.get('view') ?? ''] ?? 0;
  centre(there ? { c, k, i } : OPENING, true);
}
setPlaying(false);
await document.fonts.load("780 40px 'Archivo Variable'").catch(() => {});
addEventListener('resize', resize);
$('#year').textContent = yearLabel(MAP_YEAR);
$('#life').textContent = $('#scale').textContent = '\u00a0';
$('#who strong').textContent = '\u00a0';
resize();

let before = performance.now();
function tick(time: number) {
  const dt = Math.min(0.1, (time - before) / 1000);
  before = time;
  if (playing && family) {
    clock += dt;
    const all = family.line.length - 1;
    climb = Math.min(all, climbed(clock, all));
    const i = Math.floor(climb);
    // Everything from the first person to the one reached stays in view.
    const born = lerp(family.line[i].born, family.line[Math.min(all, i + 1)].born, climb - i);
    zoom = Math.max(clock < 1 ? zoom * (1 - 4 * dt) : 0, zoomOf((family.line[0].born - born) * 1.12));
    climb = i;
    if (i >= all) {
      setPlaying(false);
      climb = null;
    }
    dirty = true;
  } else if (zoomGoal !== null) {
    const left = zoomGoal - zoom;
    zoom += clamp(left * Math.min(1, dt * 3.2), -0.6 * dt, 0.6 * dt);
    if (Math.abs(left) < 0.001) [zoom, zoomGoal] = [zoomGoal, null];
    dirty = true;
  }
  if (dirty) {
    dirty = false;
    draw();
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
