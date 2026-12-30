import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import * as THREE from 'three';
import { BEND, EVEN, heightAt, share, yearAt, yearHeight } from '../../model/axis.ts';
import { Countries, westToEast } from '../../model/countries.ts';
import { gunzip, load } from '../../model/data.ts';
import type { DescentFile } from '../../model/descent.ts';
import { people as words, yearLabel } from '../../model/format.ts';
import { HEIGHT, peopleOn, SPACE } from '../../model/crowd.ts';
import { curl, project, topAt, unproject } from '../../model/globe.ts';
import { hexX, hexY, nearestHex } from '../../model/hexgrid.ts';
import { lineYears, OTHERS, overStrait, parseLines, type Lines, type LinesHead } from '../../model/lines.ts';
import { ADAM_SPOT } from '../../model/adam.ts';
import { People, same, type Id, type PeopleFile } from '../../model/people.ts';
import { inParts, layOver, mainland, parseOutlines, Places, type OutlinesFile } from '../../model/outlines.ts';
import { MAP_YEAR } from '../../model/places.ts';
import { buildSteps } from '../../model/steps.ts';
import { build, cast, COUPLES, GENERATIONS } from '../../model/village.ts';
import { globe, globeUniforms, roll, sea } from '../../render/globe.ts';
import { HexField } from '../../render/hexes.ts';
import { look } from '../../render/crowd.ts';
import { Outlines } from '../../render/outlines.ts';
import { continentColour, darken, DAY, GROUND, INK } from '../../render/palette.ts';
import { Figures, OVER, TALL, UNDER, type Figure } from '../../render/figures.ts';
import { REROUTE, Strokes, vagueness, type Frame, type Stroke } from '../../render/strokes.ts';
import { ContinentBar } from '../hexmap/continents.ts';
import { follow as followed, neighbours, strokesOf } from './neighbours.ts';
import { JOAO, PRIYANKA, ROSA } from './people.ts';
import { BASIS, BLANK, CHAPTERS,
  ADAM, ADAM_BORN, AFRICA, AGAIN, AMONG, BESIDE, blend, BRIDGE, CLIMB as CLIMBING, COUPLE, COUSINS, CROSSINGS, DOUBLING, ENDING, EVERYONE, FATHERS, GRANDMOTHER, JOAO_STEP, LAND, LAST,
  MEETING, MERGING, MOTHERS, NARROWING, OCEANS, ORDER, onTheWay, PARENTS, PRIYANKA_STEP, prologue, ROSA_STEP, rough, SACRED, SAMPLE, script, SIDES, sofar, SIZED, SONS, TALLY, TREE,
  type Camera, type Facts, type Shot, type Step,
} from './story.ts';
import * as views from './view.ts';
import { VillagePicture } from './village.ts';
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
const [{ population, layout }, file, descent, shapes, lines] = await Promise.all([
  load(DATA),
  get('people.json').then((r) => r.json() as Promise<PeopleFile>),
  get('descent.json').then((r) => r.json() as Promise<DescentFile>),
  get('outlines.json').then((r) => r.json() as Promise<OutlinesFile>).then(parseOutlines),
  Promise.all([get('lines.json').then((r) => r.json() as Promise<LinesHead>), get('lines.bin').then((r) => gunzip(r.body!))]).then(
    ([head, bytes]) => parseLines(head, bytes),
  ),
]);
const people = new People(file);
const countries = new Countries(population, descent.regions, westToEast(layout));
const steps = buildSteps(population, layout);
const { continents } = population;
const colourOf = (region: number) => continentColour(people.continentOf(region));
const eve = people.person(lines.eve);

const worker = new Worker(new URL('./family.worker.ts', import.meta.url), { type: 'module' });
worker.postMessage({ file, descent, population: { years: population.years, countries: population.countries }, layout } satisfies Start);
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
/** How the reader has moved the camera away from where the picture was taken, or null; and whether it is on its way back. */
let view: views.View | null = null;
let returning = false;
let dirty = true;
/** Another line, compared with that of the person in the middle, or a mother on that line. */
type Other = { line: Someone[]; places: [number, number][]; at: number; ofRoot: number };
let other: Other | null = null;
let chosen: Someone | null = null;

/** The guided story, or null when the tree is explored freely. `t` runs from 0 to 1 on the way to a step. */
let story: { at: number; t: number; /** Null at the very start. */ from: Shot | null; /** A picture on the way. */ via?: Shot } | null = null;
let shot: Shot = BLANK;
/** The other two lines of the story, and Eve's own family. */
let rosa: Other | null = null;
let joao: Other | null = null;
let eveFamily: { mother: Someone | null; daughters: Someone[] } | null = null;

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
const third = new Strokes(true);
const links = new Strokes();
const outline = new Strokes(true);
const repeats = new Strokes(true);
const dots = new Figures();
/** Generations after those that the story counts. */
const COUNTED = 10;
const higherLinks = new Strokes();
const higherDots = new Figures();
const marks = new Figures();
marks.mesh.renderOrder = 6;
/** Priyanka, Rosa and João: the same three figures throughout the story. */
const three = new Figures();
three.mesh.renderOrder = 7;
const field = new HexField(layout, steps, population, true, true);
const earthly = new Places(layout, shapes);
const lands = new Outlines(shapes, field);
const face = new THREE.Group();
face.rotation.x = -Math.PI / 2;
const seaStrength = { value: 0 };
const ocean = sea(seaStrength);
face.add(ocean, field.mesh, lands.group);
const mapStep = layout.steps.indexOf(MAP_YEAR);
lands.setTop(steps[mapStep].top, steps[mapStep].top, 0);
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
const eveLinks = new Strokes(true);
const eveDots = new Figures();
eveDots.mesh.renderOrder = 7;
const village = build();
const roles = cast(village)!;
const picture = new VillagePicture(village, roles, colourOf(lines.eve.c));
const adamBand = new Strokes(true, true);
/** Paternal lines are hollow: Priyanka's, Rosa's and João's, and everyone's. Before our simulated people begin they are a dashed sketch. */
const dads = [0, 1, 2].map(() => new Strokes(true, false, true));
const men = new Strokes(false, false, true);
const sketched = new Strokes(true);
/** Eve and Adam above the map. */
const firstTwo = new Figures();
firstTwo.mesh.renderOrder = 10;
/** The three people's lines as thick as what has merged in them, without their neighbours and with them. */
const [trio, few] = [new Strokes(true), new Strokes(true)];
const fewDots = new Figures();
fewDots.mesh.renderOrder = 6;
const coupleLinks = new Strokes(true);
const coupleSons = new Strokes(true, false, true);
const coupleDots = new Figures();
coupleDots.mesh.renderOrder = 9;
scene.add(
  picture.strokes.mesh, picture.dots.mesh, adamBand.mesh, sketched.mesh, men.mesh, ...dads.map((d) => d.mesh), firstTwo.mesh, coupleLinks.mesh, coupleSons.mesh, coupleDots.mesh,
  crowd, face, world.mesh, few.mesh, trio.mesh, fewDots.mesh, links.mesh, higherLinks.mesh, higherDots.mesh, outline.mesh, repeats.mesh, own.mesh, theirs.mesh, third.mesh, dots.mesh, marks.mesh, three.mesh, eveLinks.mesh, eveDots.mesh,
);

/** The country of the story, and how much the others are faded now. */
const named = (...names: string[]) => new Set(names.map((name) => population.countries.findIndex((c) => c.name === name)));
const INDIANS = named('India');
const PAIR = named('India', 'Peru');
const BRAZIL = named('Brazil');
const AMERICANS = new Set(population.countries.flatMap((c, i) => (continents[c.continent].endsWith('America') ? [i] : [])));
const ABOUT = { India: INDIANS, pair: PAIR, Brazil: BRAZIL, Americas: AMERICANS };
let focused = 0;
let focusedOn: ReadonlySet<number> = INDIANS;
/** Hexagons of the map, as places. */
const hexagons = Array.from(layout.at[mapStep].slot, (s, h) => ({
  country: layout.slotCountry[s], x: hexX(layout.at[mapStep].q[h], layout.at[mapStep].r[h]), y: hexY(layout.at[mapStep].r[h]),
}));
const lineOf = (id: Id) => {
  for (let l = 0; l < lines.count; l++) if (lines.i[l] === id.i && lines.k[l] === id.k && lines.c[l] === id.c) return l;
  return -1;
};
/** Those who stand for a hexagon live on it. */
const hexagonOf = (id: Id): [number, number] | null => {
  const l = lineOf(id);
  return l < 0 ? null : [hexagons[lines.hexagon[l]].x, hexagons[lines.hexagon[l]].y];
};
// ---- The map with real outlines, for the start of the story ----

const { uPlace, uPhase } = field.uniforms;
const mainlands = mainland(shapes);
/** From the map to the projection. The globe can only be laid out once, for lines are built only once; the size of the window hardly changes it. */
const toProjection = (([x0, y0, scale]) => ({ 0: x, 1: y }: ArrayLike<number>): [number, number] => [(x - x0) / scale, (y - y0) / scale])(layOver(mainlands, mapBox, 1.4));
/** See `overs`: kept, because three pictures need them. */
const elsewheres = new WeakMap<Lines, ([number, number] | null)[]>();
/** From the projection to the map of hexagons. */
const onEarth = ([x, y]: [number, number]): [number, number] => [uPlace.value.x + uPlace.value.z * x, uPlace.value.y + uPlace.value.z * y];
const boxOnEarth = ({ x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number }) => {
  const [[left, low], [right, high]] = [onEarth([x0, y0]), onEarth([x1, y1])];
  return { x: (left + right) / 2, y: (low + high) / 2, w: right - left, h: high - low };
};
/** Where the hexagon of the person in the middle is now, and its size, on its way from one map to the other. */
function homeNow(): { x: number; y: number; size: number } {
  const [x, y] = family?.places[0] ?? [mapBox.x, mapBox.y];
  const l = pose.earth && family ? lineOf(family.id) : -1;
  if (l < 0) return { x, y, size: 1 };
  const [gx, gy, radius] = earthly.at(mapStep).subarray(3 * lines.hexagon[l]);
  const [ex, ey] = onEarth([gx, gy]);
  return { x: lerp(x, ex, pose.earth), y: lerp(y, ey, pose.earth), size: lerp(1, radius * uPlace.value.z, pose.earth) };
}
/** The outline of the hexagon where someone lives. */
function outlineOf(id: Id): Strokes {
  const [x, y] = hexagonOf(id)!;
  const corner = (i: number): [number, number, number, number] => [x + Math.sin((i * Math.PI) / 3) * 1.15, MAP_YEAR, -y - Math.cos((i * Math.PI) / 3) * 1.15, 1];
  const outline = new Strokes(true);
  outline.set(Array.from({ length: 6 }, (_, i) => ({ a: corner(i), b: corner(i + 1), colour: new THREE.Color(1, 1, 1) })));
  scene.add(outline.mesh);
  return outline;
}
const [ring, secondRing, thirdRing] = [PRIYANKA, ROSA, JOAO].map(outlineOf);
const middles = continents.map((_, c) => {
  const own = hexagons.filter((h) => population.countries[h.country].continent === c);
  const mean = (of: 'x' | 'y') => own.reduce((sum, h) => sum + h[of], 0) / own.length;
  return [mean('x'), mean('y')] as [number, number];
});
const isAmerican = (region: number) => continents[people.continentOf(region)].endsWith('America');
const follow = (l: number, year: number) => followed(lines, l, year);
function regionAt(lines: Lines, l: number, year: number): number {
  l = followed(lines, l, year);
  let at = lines.first[l];
  while (at + 1 < lines.first[l + 1] && lines.years[at + 1 - lines.first[l]] >= year) at++;
  return lines.region[at];
}
// ---- A few lines that show how all of them merge ----

const spotOf = (l: number): [number, number] => [hexagons[lines.hexagon[l]].x, hexagons[lines.hexagon[l]].y];
const threeLines = [PRIYANKA, ROSA, JOAO].map(lineOf);
const nearby = neighbours(lines, threeLines, 3, spotOf);
const detourAt = (l: number, year: number) => overAt(lines, overs(lines), l, year);
trio.set(strokesOf(lines, threeLines, 3, spotOf, detourAt));
few.set(strokesOf(lines, [...threeLines, ...nearby], 3, spotOf, detourAt));
let women = nearby.map(() => true);
const idOf = (l: number): Id => ({ c: lines.c[l], k: lines.k[l], i: lines.i[l] });
/** The part of the step in which the three lines get thicker; after it come the neighbours'. */
const THICKEN = 0.3;
/** How far up the neighbours' lines have come. */
const upTo = () => yearAt(heightAt(pose.tip) * clamp((shot.merge - THICKEN) / (1 - THICKEN), 0, 1));
/** Lines drawn that have become one with Priyanka's by a year. */
function merged(year: number): number {
  const hers = followed(lines, threeLines[0], year);
  return [...threeLines, ...(upTo() <= year ? nearby : [])].filter((l) => followed(lines, l, year) === hers).length;
}
function drawMerging(frame: (strength: number, width: number, least: number, more?: Partial<Frame>) => Frame) {
  const shown = story ? shot.merge : 0;
  const width = lerp(0.8, 2.7, smooth(0, THICKEN, shown)) / room.height;
  trio.frame(frame(shown > 0 ? 1 : 0, width, 1.5, { until: shown > 0 ? pose.tip : 0, vague: 1 }));
  const come = smooth(THICKEN - 0.05, THICKEN + 0.05, shown);
  few.frame(frame(come > 0 ? 1 : 0, width, 1.5, { until: come > 0 ? upTo() : 0, vague: 1 }));
  if (come > 0) {
    fewDots.set(nearby.map((l, i) => {
      const [x, y] = spotOf(l);
      return { at: [x, MAP_YEAR, -y], colour: colourOf(lines.c[l]), female: women[i], size: 0.7, pale: 1 - come };
    }));
  }
  fewDots.frame(frame(come, MARKED / room.height, 4));
}

/** The last two lines, which meet in Eve; the second is that of Priyanka's ancestors. */
const sides = follow(lineOf(PRIYANKA), eve.born + 1) ? [0, 1] : [1, 0];
/** How many of the lines go through each of Eve's two daughters. */
let leadsTo = [0, 0];
/** Lines that start in the Americas, those that had left by 1500, and the women from whom the others come in Beringia. */
const americansOf = (lines: Lines) => {
  const all = Array.from(lines.hexagon, (_, l) => l).filter((l) => AMERICANS.has(hexagons[lines.hexagon[l]].country));
  return { all, stayed: all.filter((l) => isAmerican(regionAt(lines, l, 1500))) };
};
const inAmericas = (() => {
  const { all, stayed } = americansOf(lines);
  return { all: all.length, left: all.length - stayed.length, founders: new Set(stayed.map((l) => follow(l, -15_000))).size };
})();

/** How far lines have changed over to the way they take on a globe. */
const rerouted = () => smooth(REROUTE[0], REROUTE[1], globe.round);
/** For each place of everyone's lines, the one on a globe if that is another. */
function overs(lines: Lines): ([number, number] | null)[] {
  const known = elsewheres.get(lines);
  if (known) return known;
  const years = Array.from(lines.years);
  const found: ([number, number] | null)[] = new Array(lines.x.length).fill(null);
  for (let l = 0; l < lines.count; l++) {
    for (let s = 0; s < lines.first[l + 1] - lines.first[l]; s++) {
      found[lines.first[l] + s] = overStrait(years, s, (n) => {
        const at = lines.first[followed(lines, l, years[n])] + n;
        return [lines.x[at], lines.y[at]];
      }, toProjection);
    }
  }
  elsewheres.set(lines, found);
  return found;
}

/** Everyone's lines as strokes, and how many have come together in each. They never change, so they are built once. */
function strokesOfAll(lines: Lines): { strokes: Stroke[]; weight: Float64Array } {
  const weight = new Float64Array(lines.count).fill(1);
  /** For each line, those that join it, earliest birth last. */
  const joined: number[][] = Array.from({ length: lines.count }, () => []);
  for (let l = lines.count - 1; l > 0; l--) joined[lines.into[l]].push(l);
  for (let l = lines.count - 1; l > 0; l--) weight[lines.into[l]] += weight[l];
  const placeAt = (l: number, year: number): [number, number] => {
    // Between two of the years, by height, because pieces of line are straight.
    let s = 0;
    const n = lines.first[l + 1] - lines.first[l];
    while (s < n - 1 && lines.years[s + 1] >= year) s++;
    const at = lines.first[l] + s;
    const next = Math.min(at + 1, lines.first[l] + n - 1);
    const t = next > at ? share(lines.years[s], lines.years[s + 1], year) : 0;
    return [lerp(lines.x[at], lines.x[next], t), lerp(lines.y[at], lines.y[next], t)];
  };
  const elsewhere = overs(lines);
  const strokes: Stroke[] = [];
  const hexes = layout.at[mapStep];
  for (let l = 0; l < lines.count; l++) {
    // How many lines have come together, as it goes back.
    let carried = weight[l] - joined[l].reduce((sum, j) => sum + weight[j], 0);
    const joining = [...joined[l]].sort((a, b) => lines.joins[b] - lines.joins[a]);
    let j = 0;
    const h = lines.hexagon[l];
    let [x, y, year] = [hexX(hexes.q[h], hexes.r[h]), hexY(hexes.r[h]), lines.years[0]];
    let first = false;
    let over: [number, number] | null = null;
    const go = (nx: number, ny: number, until: number, region: number, next: [number, number] | null) => {
      // What the steps about the Americas point out: life there, the crossings of the last centuries, and the way back to Asia.
      first ||= until < -5000 && isAmerican(region);
      const marked = isAmerican(region) || (until >= 1500 && isAmerican(lines.c[l])) || (until < -12_000 && first);
      const before = Math.sqrt(carried);
      while (j < joining.length && lines.joins[joining[j]] >= until) carried += weight[joining[j++]];
      strokes.push({ a: [x, year, -y, before], b: [nx, until, -ny, Math.sqrt(carried)], colour: colourOf(region), marked, over: over || next ? [over, next] : undefined });
      over = next;
      [x, y, year] = [nx, ny, until];
    };
    const n = lines.first[l + 1] - lines.first[l];
    // What is only a sketch is drawn apart.
    const sketch = lines.sketch ?? -Infinity;
    for (let s = 1; s < n && lines.years[s] >= sketch; s++) go(lines.x[lines.first[l] + s], lines.y[lines.first[l] + s], lines.years[s], lines.region[lines.first[l] + s], elsewhere[lines.first[l] + s]);
    if (lines.joins[l] < sketch) continue;
    const end = l ? placeAt(lines.into[l], lines.joins[l]) : ([x, y] as [number, number]);
    // Where it joins another on the way, that one is somewhere between two of its places, too.
    const there = l ? overAt(lines, elsewhere, lines.into[l], lines.joins[l]) : null;
    go(...end, lines.joins[l], lines.region[lines.first[l] + n - 1], there);
  }
  return { strokes, weight };
}
/** The place on a globe of a line in a year between two of its places, or null if that is the one on the map. */
function overAt(lines: Lines, elsewhere: ([number, number] | null)[], l: number, year: number): [number, number] | null {
  let s = 0;
  const n = lines.first[l + 1] - lines.first[l];
  while (s < n - 1 && lines.years[s + 1] >= year) s++;
  const at = lines.first[l] + s;
  const next = Math.min(at + 1, lines.first[l] + n - 1);
  const spot = (at: number): [number, number] => [lines.x[at], lines.y[at]];
  return between(spot(at), spot(next), elsewhere[at], elsewhere[next], next > at ? share(lines.years[s], lines.years[s + 1], year) : 0);
}
// ---- Other possible histories: the same rules, drawn again ----

/** What one draw of everyone's maternal lines looks like, and the few numbers that the page compares. */
type Telling = { strokes: Stroke[]; eve: { born: number; c: number; place: [number, number] }; left: number; smaller: number };
/** The one the page tells of, and then OTHERS, once they are loaded. */
const tellings: (Telling | undefined)[] = [];
/** Which is shown, and which is coming. Lines fade out, change, and fade in. */
let telling = 0;
let nextTelling = 0;
let fresh = 1;
let loadingTelling: 'no' | 'yes' | 'failed' = 'no';
const LONG_AGO = MAP_YEAR - 60_000;
function tellingOf(lines: Lines, strokes: Stroke[], weight: Float64Array): Telling {
  const last = lines.first[1] - 1;
  return {
    strokes, eve: { born: people.person(lines.eve).born, c: lines.eve.c, place: [lines.x[last], lines.y[last]] },
    left: linesLeft(LONG_AGO, Float32Array.from(lines.joins).sort()),
    // The last two lines are the first two in the file.
    smaller: Math.min(weight[1], weight[0] - weight[1]),
  };
}
/** Whether everyone's lines are all that there is to see, so that they can be drawn in another way. */
const canChange = () => (story ? (story.at === AFRICA || story.at === CLIMBING) && story.t >= 1 : zoom > 0.86 && zoomGoal === null && climb === null && !coming);
async function another() {
  const n = (nextTelling + 1) % (OTHERS.length + 1);
  if (loadingTelling === 'yes') return;
  if (!tellings[n]) {
    loadingTelling = 'yes';
    dirty = true;
    try {
      const name = `lines-${OTHERS[n - 1]}`;
      const [head, bytes] = await Promise.all([get(`${name}.json`).then((r) => r.json() as Promise<LinesHead>), get(`${name}.bin`).then((r) => gunzip(r.body!))]);
      const lines = parseLines(head, bytes);
      const { strokes, weight } = strokesOfAll(lines);
      tellings[n] = tellingOf(lines, strokes, weight);
      loadingTelling = 'no';
    } catch (error) {
      console.error(error);
      loadingTelling = 'failed';
    }
    dirty = true;
  }
  // The reader may have gone on in the meantime.
  if (!tellings[n] || !canChange()) return;
  if (!story) choose(null);
  nextTelling = n;
  dirty = true;
}
/** Back to the one that the story tells, at once. */
function usual() {
  if (telling) world.set(tellings[0]!.strokes);
  telling = nextTelling = 0;
  fresh = 1;
}
/** The way from one to the next, in seconds each way. */
const FADE = 0.45;
function change(seconds: number) {
  if ((telling || nextTelling) && !canChange()) usual();
  if (telling === nextTelling && fresh >= 1) return;
  const step = stillness.matches ? 1 : seconds / FADE;
  if (telling !== nextTelling) {
    fresh = Math.max(0, fresh - step);
    if (!fresh) world.set(tellings[(telling = nextTelling)]!.strokes);
  } else fresh = Math.min(1, fresh + step);
  dirty = true;
}
let whichSaid = '';
function writeTelling() {
  const shown = canChange();
  $('#histories').hidden = !shown;
  if (!shown) return;
  $<HTMLButtonElement>('#another').disabled = loadingTelling === 'yes';
  const { eve, left, smaller } = tellings[nextTelling]!;
  const branch = words(smaller * 1e6).replace('.0 ', ' ');
  const which = `<b>History ${nextTelling + 1} of ${OTHERS.length + 1}.</b>`;
  const text = loadingTelling === 'yes' ? 'Drawing lots again…'
    : `${loadingTelling === 'failed' ? 'It could not be loaded. Try again. ' : ''}${which} ` + (innerWidth <= 760 ? `Eve: ${about(eve.born)}. Her smaller branch: ${branch}.` : `Eve: ${about(eve.born)}. Lines left 60,000 years ago: ${left}. Her smaller branch: ${branch} people today.`)
      + (innerWidth > 760 && nextTelling ? ' Same rules, other luck. Nobody knows which is closest to the truth.' : '');
  if (!story && nextTelling) {
    $('#year').textContent = yearLabel(roundly(eve.born));
    $('#who strong').textContent = `Eve, in history ${nextTelling + 1}`;
    $('#life').textContent = 'Everyone’s maternal lines, drawn again';
  }
  if (text !== whichSaid) $('#which').innerHTML = whichSaid = text;
}
$('#another').addEventListener('click', another);
{
  const { strokes, weight } = strokesOfAll(lines);
  world.set(strokes);
  tellings[0] = tellingOf(lines, strokes, weight);
  // The last two lines meet in Eve herself.
  const ends = [weight[0] - weight[1], weight[1]];
  leadsTo = sides.map((l) => ends[l]);
}

// ---- Paternal lines, loaded when the story gets near them ----

type Paternal = {
  /** Those of Priyanka, Rosa and João, with every father on them. */
  three: { line: Someone[]; places: [number, number][] }[];
  /** Lines that start in the Americas and were there in 1500. */
  stayed: number;
  /** The man in whom the three have all met. */
  met: Someone;
};
let paternal: Paternal | null = null;
/** 'failed' until the reader turns to another step, which tries again. */
let fetching: 'no' | 'yes' | 'failed' = 'no';
let fathersFound: (lines: Paternal['three']) => void;
async function loadFathers() {
  if (paternal || fetching !== 'no') return;
  fetching = 'yes';
  const found = new Promise<Paternal['three']>((done) => (fathersFound = done));
  ask({ ask: 'fathers', ids: [PRIYANKA, ROSA, JOAO] });
  try {
    const [head, bytes, three] = await Promise.all([
      get('fathers.json').then((r) => r.json() as Promise<LinesHead>), get('fathers.bin').then((r) => gunzip(r.body!)), found,
    ]);
    const theirs = parseLines(head, bytes);
    const sketch = theirs.sketch!;
    men.set(strokesOfAll(theirs).strokes);
    [PRIYANKA, ROSA, JOAO].forEach((id, i) => (three[i].places = atHome(id, three[i].places)));
    three.forEach(({ line, places }, i) => dads[i].set(routeOf(line, places, line.length - 1)));
    // Dashes as long as each other on the axis.
    const dashes: Stroke[] = [];
    const placeAt = (l: number, year: number): [number, number] => {
      const s = Math.min(theirs.first[l + 1] - theirs.first[l] - 1, theirs.years.findIndex((y) => y <= year));
      return [theirs.x[theirs.first[l] + s], theirs.y[theirs.first[l] + s]];
    };
    for (let l = 0; l < theirs.count && theirs.joins[l] < sketch; l++) {
      const end = heightAt(theirs.joins[l]);
      for (let height = heightAt(sketch); height < end; height += DASH) {
        const [from, to] = [yearAt(height), yearAt(Math.min(end, height + DASH * 0.25))];
        const [a, b] = [placeAt(l, from), placeAt(l, to)];
        dashes.push({ a: [a[0], from, -a[1], 1], b: [b[0], to, -b[1], 1], colour: INK });
      }
    }
    sketched.set(dashes);
    const on = (line: Someone[]) => new Set(line.map((p) => [p.c, p.k, p.i].join()));
    const [rosas, joaos] = [on(three[1].line), on(three[2].line)];
    const met = three[0].line.find((p) => [rosas, joaos].every((all) => all.has([p.c, p.k, p.i].join())))!;
    paternal = { three, stayed: americansOf(theirs).stayed.length, met };
    leftOfFathers = Float32Array.from(theirs.joins).sort();
  } catch (error) {
    console.error(error);
    fetching = 'failed';
  }
  dirty = true;
}
/** Length of a dash and the gap after it, in years of today. */
const DASH = 17;

// ---- The chart: widths ----

/** Half of the row in which `n` people stand. Each step outwards doubles their number; the unit is one doubling. */
const halfRow = (n: number) => Math.log2(Math.max(1, n)) / 2;
const placeIn = (i: number, n: number) => ((i + 0.5) / n - 0.5) * 2 * halfRow(n);
/** Children hang from a point this many years before their birth. */
const STEM = 9;
const tint = (c: number, pale: number) => colourOf(c).lerp(DAY, pale);

/** Pixels per doubling, zoomed in, and the space between brothers and sisters. */
let doubling = 300;
const SIDE = COARSE ? 74 : 92;
/** The story comes closer to the first family than the free view does. */
const CLOSER = 1.3;

type Label = { x: number; year: number; title: string; who: Someone; size: number };
let labels: Label[] = [];
/** Whether some children in the chart have another father or mother than the first. */
let starred = false;
let more: { x: number; year: number; text: string }[] = [];
type Spot = { x: number; who: Someone; row: number; size: number };
let spots: Spot[] = [];

/** Size of the person in the middle, in pixels when zoomed in, and of those marked on the map and on lines. */
const ROOT = 13;
const MARKED = 9;
const LARGEST = 30;
const RELATION = [['', ''], ['Mother', 'Father'], ['Grandmother', 'Grandfather'], ['Great-grandmother', 'Great-grandfather']];

/** The story shows only as many generations as it talks about. */
let upToRow = Infinity;
const rowsIn = (at: number) => (at < PARENTS ? 1 : at === PARENTS ? 3 : at === DOUBLING ? COUNTED : Infinity);
function limitRows(row: number) {
  if (row === upToRow) return;
  upToRow = row;
  chart();
}

/** The family as lines and dots. Called when more of it is known. */
function chart() {
  if (!family) return;
  const [strokes, above] = [[], []] as Stroke[][];
  const [list, listAbove] = [[], []] as Figure[][];
  labels = [];
  starred = false;
  more = [];
  spots = [];
  const line = (x0: number, y0: number, x1: number, y1: number, colour: THREE.Color, width = 1, into = strokes) =>
    into.push({ a: [x0, y0, 0, width], b: [x1, y1, 0, width], colour });
  const dot = (x: number, who: Someone, size: number, row: number) => {
    // In the story Priyanka is drawn with the other two; see `drawThree`.
    if (!story || row) (row > COUNTED ? listAbove : list).push({ at: [x, who.born, 0], colour: colourOf(who.c), female: who.female, size, own: same(who, PRIYANKA) ? 1 : 0 });
    spots.push({ x, who, row, size });
  };
  const { rows, siblings, children, partner, shared } = family;
  const root = rows[0]?.members[0];
  if (!root) return;

  const around = (siblings ?? []).slice().sort((a, b) => Math.abs(a.born - root.born) - Math.abs(b.born - root.born));
  const half = (story ? room.width : innerWidth) / 2;
  const fits = Math.max(1, Math.floor((half - (story ? 40 : innerWidth > 760 ? 90 : 20)) / (story ? SIDE * CLOSER : SIDE)));
  const shown = around.slice(0, around.length > fits ? fits - 1 : fits).sort((a, b) => a.born - b.born);
  const stem = Math.min(root.born, ...shown.map((p) => p.born)) - STEM;

  rows.forEach(({ members, mothers, fathers }, r) => {
    if (r > upToRow) return;
    const n = members.length;
    const up = r < upToRow ? rows[r + 1]?.members : undefined;
    const size = Math.min(11, 0.36 * ((2 * halfRow(n)) / n) * doubling || 11);
    members.forEach((who, i) => {
      const x = placeIn(i, n);
      dot(x, who, r ? size : ROOT, r);
      if (r > 0 && r < 4) labels.push({ x, year: who.born, who, title: RELATION[r][who.female ? 0 : 1], size });
      const pale = clamp(0.35 + r * 0.025, 0, 0.6);
      const top = r ? who.born - STEM : stem;
      const parents = [mothers[i], fathers[i]].filter((p) => p >= 0 && up);
      if (!up || !parents.length) return;
      const into = r < COUNTED ? strokes : above;
      if (r < 6) line(x, who.born, x, top, tint(who.c, pale), 1, into);
      for (const p of parents) line(x, r < 6 ? top : who.born, placeIn(p, up.length), up[p].born, tint(up[p].c, pale), 1, into);
    });
  });
  labels.push({ x: 0, year: root.born, who: root, title: '', size: ROOT });

  shown.forEach((who, i) => {
    const x = ((i + 1) * SIDE) / doubling;
    line(x, who.born, x, stem, tint(who.c, 0.35));
    dot(x, who, 8, -1);
    labels.push({ x, year: who.born, who, title: who.female ? 'Sister' : 'Brother', size: 8 });
  });
  if (shown.length) line(0, stem, (shown.length * SIDE) / doubling, stem, tint(root.c, 0.35));
  if (around.length > shown.length) more.push({ x: ((shown.length + 1) * SIDE) / doubling, year: root.born, text: shown.length ? `and ${around.length - shown.length} more` : `${around.length} siblings` });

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
      labels.push({ x: beside, year: partner.born, who: partner, title: partner.female ? 'Their mother' : 'Their father', size: 11 });
    }
    const middle = partner ? beside / 2 : 0;
    const from = middle - ((own.length - 1) * SIDE) / doubling / 2;
    own.forEach((who, i) => {
      const x = from + (i * SIDE) / doubling;
      line(x, who.born, x, knot, tint(who.c, 0.35));
      dot(x, who, 8, -1);
      labels.push({ x, year: who.born, who, title: `${who.female ? 'Daughter' : 'Son'}${shared[i] ? '' : '*'}`, size: 8 });
    });
    line(from, knot, from + ((own.length - 1) * SIDE) / doubling, knot, tint(root.c, 0.35));
    if (children.length > own.length) more.push({ x: from + (own.length * SIDE) / doubling, year: own.at(-1)!.born, text: `and ${children.length - own.length} more` });
  }
  rowYears = rows.map(({ members }) => ({
    oldest: members.reduce((least, p) => Math.min(least, p.born), Infinity),
    youngest: members.reduce((most, p) => Math.max(most, p.born), -Infinity),
    middle: members.reduce((sum, p) => sum + p.born, 0) / members.length,
  }));
  links.set(strokes);
  dots.set(list);
  higherLinks.set(above);
  higherDots.set(listAbove);
  repeated();
  route();
}

/** For each generation in the chart: the oldest year of birth, and the average. */
let rowYears: { oldest: number; youngest: number; middle: number }[] = [];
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

/** The years at which the places of a maternal line are given. */
const known = new WeakMap<Someone[], number[]>();
function yearsOf(line: Someone[]): number[] {
  let years = known.get(line);
  if (!years) known.set(line, (years = [line[0].born, ...lineYears(line.at(-1)!.born).filter((year) => year < line[0].born && year > line.at(-1)!.born)]));
  return years;
}

/** The places of someone's line on a globe, where they are others. */
const detours = new WeakMap<[number, number][], ([number, number] | null)[]>();
function detourOf(line: Someone[], places: [number, number][]): ([number, number] | null)[] {
  let found = detours.get(places);
  if (!found) {
    const years = yearsOf(line);
    detours.set(places, (found = places.map((_, n) => overStrait(years, n, (n) => places[n], toProjection))));
  }
  return found;
}
/** Between two places, one or both of which are others on a globe. */
function between(a: [number, number], b: [number, number], overA: [number, number] | null, overB: [number, number] | null, t: number): [number, number] | null {
  if (!overA && !overB) return null;
  // Past the western edge of the projection, where the way over the strait leads.
  const west = (p: [number, number]): [number, number] => {
    const [lon, lat] = unproject(...toProjection(p));
    return lon > 0 ? project(lon - 2 * Math.PI, lat) : project(lon, lat);
  };
  const [from, to] = [overA ?? west(a), overB ?? west(b)];
  return [lerp(from[0], to[0], t), lerp(from[1], to[1], t)];
}

/** A maternal line as it runs over the map, up to someone on it. */
function routeOf(line: Someone[], places: [number, number][], until: number): Stroke[] {
  const strokes: Stroke[] = [];
  const end = line[until].born;
  // In the story lines start on their hexagon, today.
  if (story) strokes.push({ a: [places[0][0], MAP_YEAR, -places[0][1], 1], b: [places[0][0], line[0].born, -places[0][1], 1], colour: INK });
  const years = yearsOf(line);
  const detour = detourOf(line, places);
  let [x, y, year] = [...places[0], line[0].born];
  let over: [number, number] | null = null;
  for (let s = 1; year > end; s++) {
    const at = years[s] ?? end;
    const last = Math.min(s, places.length - 1);
    const [nx, ny] = places[last];
    const t = at < end ? share(year, at, end) : 1;
    const next: [number, number, number] = [lerp(x, nx, t), lerp(y, ny, t), Math.max(at, end)];
    const there = t < 1 ? between(places[s - 1], [nx, ny], detour[s - 1], detour[last], t) : detour[last];
    strokes.push({ a: [x, year, -y, 1], b: [next[0], next[2], -next[1], 1], colour: INK, over: over || there ? [over, there] : undefined });
    [x, y, year] = next;
    over = there;
  }
  return strokes;
}
function route() {
  const all = (o: Other | null) => (o ? routeOf(o.line, o.places, o.at < 0 ? o.line.length - 1 : o.at) : []);
  theirs.set(all(story ? rosa : other));
  third.set(all(story ? joao : null));
}
/** Where a line runs at a year, on the map. */
function onRoute(line: Someone[], places: [number, number][], year: number): [number, number] {
  const years = yearsOf(line);
  let [low, high] = [0, Math.min(years.length, places.length) - 1];
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (years[middle] >= year) low = middle;
    else high = middle - 1;
  }
  const next = Math.min(low + 1, places.length - 1, years.length - 1);
  const t = next > low ? clamp(share(years[low], years[next], year), 0, 1) : 0;
  const detour = detourOf(line, places);
  return placeNow([lerp(places[low][0], places[next][0], t), lerp(places[low][1], places[next][1], t)], between(places[low], places[next], detour[low], detour[next], t));
}

// ---- Drawing ----

let room = { left: 0, top: 0, bottom: 1, width: 1, height: 1 };
type Pose = {
  /** How much is in view, as the picture was taken: what is shown does not depend on where the reader goes. */
  span: number;
  /** The height above today at which the scene begins, scene units per year of today, and how the axis bends (model/axis.ts). */
  foot: number;
  tall: number;
  bend: number;
  /** Scene units per doubling in the chart, and per unit of the map. */
  chart: number;
  /** The years that would fill the picture at that scale. */
  years: number;
  map: number;
  centre: [number, number];
  /** How much of the world, of the chart, and of the comparison with everyone alive is shown. */
  world: number;
  family: number;
  /** ... and of the maternal line of the person in the middle. */
  line: number;
  overlap: number;
  /** ... and of the map, the repeated ancestor and the other maternal lines. */
  face: number;
  earth: number;
  land: number;
  single: number;
  fold: number;
  pair: number;
  third: number;
  /** The oldest years shown of the family and of the world's lines, and where the line in the middle ends. */
  reach: number;
  higher: number;
  cursor: number;
  tip: number;
};
let pose: Pose;
/** How dark the page is now. */
let night = -1;
function nightfall(to: number) {
  if (to === night) return;
  night = to;
  renderer.setClearColor(darken(to), 1);
  const mix = (day: number[], dark: number[]) => `rgb(${day.map((v, i) => Math.round(lerp(v, dark[i], to))).join(' ')})`;
  // The words change over quickly, because halfway they could not be read.
  const words = smooth(0.47, 0.53, to);
  const text = (day: number[], dark: number[]) => `rgb(${day.map((v, i) => Math.round(lerp(v, dark[i], words))).join(' ')})`;
  const { style } = document.documentElement;
  style.setProperty('--ground', mix([228, 233, 232], [11, 22, 27]));
  style.setProperty('--ink', text([20, 37, 44], [238, 243, 242]));
  style.setProperty('--quiet', text([77, 95, 102], [160, 178, 184]));
  style.setProperty('--line', text([185, 196, 196], [62, 80, 87]));
}

/** The turn and tilt of the picture before the reader changed them. */
let base: [number, number] = [0, 0];
/** What the camera looks at. */
const target = new THREE.Vector3();
function place() {
  const before = pose;
  const was = base;
  base = story ? storyPose() : freePose();
  // In the story the reader keeps looking at the same place while the picture goes on to its end.
  if (view && !returning && story && before) views.keep(view, before, pose, was, base);
  const { x, y, z, away, turn, tilt } = view ?? views.home();
  const { from, further, turned, tilted, aside } = shape(x, z, away);
  const round = globe.round;
  // Only a globe can be seen from below.
  const [a, b] = [base[0] + turned + turn, Math.max(-1.5 * round, Math.min(1.5, base[1] + tilted + tilt))];
  fitted = further;
  const distance = (away * further * innerHeight) / room.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  target.set(x + aside[0], from + y, z + aside[1]);
  camera.position.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(distance).add(target);
  camera.lookAt(target);
  [camera.near, camera.far] = [distance * 0.04, Math.max(40, distance * 20)];
  camera.setViewOffset(
    innerWidth, innerHeight, innerWidth / 2 - (room.left + room.width / 2), innerHeight / 2 - (room.top + room.bottom) / 2, innerWidth, innerHeight,
  );
  camera.updateMatrixWorld();
}
// ---- The globe ----

/** Seconds from the flat map to the globe. */
const ROLL = 2.2;
/** How far the map has rolled up, at an even pace, and whether it should be a globe. */
let rolled = 0;
let wantsGlobe = false;
/** How much further away the camera is than for the flat map. */
let fitted = 1;
/** Lines stand out on all sides of the globe, so they are shorter than on the flat map: otherwise it would be tiny among them. */
const RISE = 0.45;
function rollOn(dt: number): boolean {
  const goal = Number(wantsGlobe);
  if (rolled === goal) return false;
  rolled = rolled < goal ? Math.min(goal, rolled + dt / ROLL) : Math.max(goal, rolled - dt / ROLL);
  return true;
}
/**
 * Rolls up the map around the place in the middle of the picture, which stays where it is with all that stands on it. So each
 * picture of the story works on the globe, too. Close to the ground, and high above it, the Earth is flat. Returns the height the
 * camera looks at, how much further away it is, and how it is turned, so that the globe fits in the picture.
 */
function shape(x: number, z: number, away: number) {
  const { map, centre } = pose;
  const today = heightOf(MAP_YEAR);
  [globe.origin[0], globe.origin[1], globe.radius] = layOver(mainlands, mapBox, room.width / room.height);
  const radius = globe.radius * map;
  // The family tree stands on the map where its first person lives; it does not roll along with the reader.
  const alone = smooth(0, 0.2, pose.family);
  const look = Math.max(away, Math.abs(0.5 - today + (view?.y ?? 0)) - 0.5);
  const near = smooth(Math.log(2.5), Math.log(7), Math.log(radius / look));
  const high = smooth(0.6, 1.4, -today);
  const ground = Math.max(pose.face, pose.world, story ? shot.men : 0, pose.line * (1 - pose.family));
  globe.round = smooth(0, 1, rolled) * (1 - near) * (1 - high) * smooth(0, 0.2, ground);
  if (globe.round < 0.002) globe.round = 0;
  globe.rise = RISE;
  // Rolled towards someone's home, the place on top is another one, and the camera goes there.
  const { x: homeX, y: homeY } = homeNow();
  const pull = story ? shot.pull * globe.round : 0;
  const aside: [number, number] = [pull * (homeX - centre[0]) * map, -pull * (homeY - centre[1]) * map];
  topAt(globe, centre[0] + ((1 - alone) * x + aside[0]) / map, centre[1] - ((1 - alone) * z + aside[1]) / map);
  roll();
  globeUniforms.uSheet.value.set(...centre, map, today);
  if (!globe.round) return { from: 0.5, further: 1, turned: 0, tilted: 0, aside };

  // The sizes before the reader came closer, which is part of the picture when the story goes on from there.
  const gone = story ? shot.away : 1;
  const tallest = (year: number) => heightAt(clamp(year, eve.born - 9000, MAP_YEAR), pose.bend) * pose.tall * gone;
  const lines = RISE * Math.max(
    pose.world * tallest(pose.cursor), pose.line * (1 - alone) * tallest(pose.tip), story ? shot.men * tallest(shot.menTo) : 0,
    story ? Math.max(Math.min(1, shot.first), eveAlone()) * tallest(eve.born) : 0,
  );
  const whole = radius * gone;
  const tree = smooth(0, 0.2, lines);
  // A picture of one country, and the family tree, are not about the whole globe.
  const all = globe.round * (1 - alone) * (1 - smooth(Math.log(0.7), Math.log(1.6), Math.log(whole)));
  const [tall, wide] = [whole + 0.8 * lines, whole + 0.75 * lines];
  const fit = Math.max(tall / 0.46, wide / (0.46 * (room.width / room.height)));
  return {
    from: lerp(0.5, today + (0.2 * lines - whole) / gone, all),
    further: fit ** all, turned: (0.5 * tree + (story ? shot.around : 0)) * all, tilted: (0.3 * tree - (story ? 0.26 * shot.around : 0)) * all, aside,
  };
}
/** Where something in the scene is once the map is rolled up. `part` is how much of that it follows. */
function rolledUp(x: number, y: number, z: number, part = 1): [number, number, number] {
  if (!globe.round || !part) return [x, y, z];
  const { map, centre } = pose;
  const today = heightOf(MAP_YEAR);
  const { at } = curl(globe, [centre[0] + x / map, centre[1] - z / map, (y - today) / map], globe.round * part);
  return [(at[0] - centre[0]) * map, today + at[2] * map, (centre[1] - at[1]) * map];
}
/** What is flat itself, like a family tree, moves with the place on which it stands. */
function carried(x: number, y: number, z: number): [number, number, number] {
  const [a, b, c] = rolledUp(x, y, z);
  return [a - x, b - y, c - z];
}
const carriedAt = ([x, y]: [number, number], year: number) => carried((x - pose.centre[0]) * pose.map, heightOf(year), -(y - pose.centre[1]) * pose.map);
const chartCarried = () => (globe.round ? carried(chartAt()[0], heightOf(MAP_YEAR), chartAt()[1]) : ([0, 0, 0] as [number, number, number]));
/** A place on a line as it is now: on the globe some take another way. */
function placeNow([x, y]: [number, number], over: [number, number] | null): [number, number] {
  const t = over ? rerouted() : 0;
  if (!t) return [x, y];
  return [lerp(x, globe.origin[0] + over![0] * globe.radius, t), lerp(y, globe.origin[1] + over![1] * globe.radius, t)];
}
/** How much of the bend the line of the person in the middle follows: none where it is part of their family tree. */
const ownPart = () => 1 - smooth(0, 0.2, pose.family);
/** Whether the globe hides a place in the scene. */
const ball = new THREE.Vector3();
const ray = new THREE.Vector3();
function isBehind(x: number, y: number, z: number): boolean {
  if (globe.round < 0.98) return false;
  const { map, centre } = pose;
  const radius = (globe.radius * map) / globe.round;
  ball.set((globe.top[0] - centre[0]) * map, heightOf(MAP_YEAR) - radius, (centre[1] - globe.top[1]) * map).sub(camera.position);
  ray.set(x, y, z).sub(camera.position);
  const far = ray.length();
  const along = ray.divideScalar(far).dot(ball);
  const under = along ** 2 - ball.lengthSq() + (0.985 * radius) ** 2;
  return under > 0 && along - Math.sqrt(under) > 0 && along - Math.sqrt(under) < far;
}

function storyPose(): [number, number] {
  shot = currentShot();
  const { foot, bend, map, x, y, away } = shot;
  const span = shot.span / away;
  const deep = (from: number, to: number) => smooth(Math.log(from), Math.log(to), Math.log(span));
  pose = {
    span, tall: 1 / shot.span, foot, bend, map, centre: [x, y],
    chart: ((doubling / room.height) * NEAREST) / shot.years, years: shot.years / away,
    // A family is far too small to be seen among thousands of years.
    family: shot.family * (1 - deep(520, 880)),
    world: shot.world * deep(1.2, 10),
    line: shot.line, overlap: 0, face: shot.face, earth: shot.earth, land: shot.land, single: shot.single, fold: shot.fold, pair: shot.pair, third: shot.third,
    reach: shot.reach, higher: shot.higher, cursor: shot.cursor, tip: shot.tip,
  };
  return [shot.turn, shot.tilt];
}
function freePose(): [number, number] {
  const span = spanOf(zoom);
  const root = family?.rows[0]?.members[0];
  const born = root?.born ?? 1985;
  // The person in the middle stands at the bottom, above their children, unless that would leave space above Eve.
  const foot = lerp(0.3, 0.12, smooth(0, 0.3, zoom));
  const base = Math.max(born, eve.born - ABOVE + span);
  // A family needs even years, all of time the axis of the story.
  const bend = EVEN * (BEND / EVEN) ** smooth(0.34, 0.66, zoom);
  const tall = (0.95 - foot) / (heightAt(base - span, bend) - heightAt(base, bend));
  const wide = smooth(0.5, 0.8, zoom);
  const fit = Math.min(0.92 * (room.width / room.height), 1.75) / mapBox.w;
  const home = family ? family.places[0] : [mapBox.x, mapBox.y];
  const near = 1 - smooth(0.7, 0.97, zoom);
  pose = {
    span, tall, bend,
    foot: heightAt(base, bend) - foot / tall,
    chart: ((doubling / room.height) * NEAREST) / span, years: span,
    // From the size of the map in which the story ends, so that its lines have the same shape.
    map: fit * lerp(1, 0.45, smooth(0.6, 1, zoom)) * (WHOLE / span) ** 0.3,
    centre: [lerp(mapBox.x, home[0], near), lerp(mapBox.y, home[1], near)],
    world: smooth(0.64, 0.86, zoom),
    family: 1 - smooth(0.46, 0.66, zoom),
    line: climb === null ? smooth(0.36, 0.5, zoom) : 1,
    overlap: climb === null ? smooth(0.12, 0.27, zoom) * (1 - smooth(0.38, 0.5, zoom)) : 0,
    face: smooth(0.64, 0.86, zoom), earth: 0, land: 0, single: 0, fold: 0, pair: 0, third: 0, reach: -Infinity, higher: -Infinity, cursor: -Infinity, tip: -Infinity,
  };
  pose.fold = pose.overlap;
  pose.pair = other ? pose.world : 0;
  return [0.12 * wide, 0.36 * wide];
}
const point = new THREE.Vector3();
function toScreen(x: number, y: number, z: number, part = 1): [number, number] {
  const at = rolledUp(x, y, z, part);
  if (part && isBehind(...at)) return [-1e5, -1e5];
  return seen(...at);
}
/** The same for a place that does not follow the globe, or already has. */
function seen(x: number, y: number, z: number): [number, number] {
  point.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  // Behind the camera, once the reader has moved it.
  if (point.z > -camera.near) return [-1e5, -1e5];
  point.applyMatrix4(camera.projectionMatrix);
  return [((point.x + 1) / 2) * innerWidth, ((1 - point.y) / 2) * innerHeight];
}
const heightOf = (year: number) => (heightAt(year, pose.bend) - pose.foot) * pose.tall;
/** Close to someone long ago years are even again, and as tall as they are there. */
function closeTo(year: number) {
  const tall = pose.tall * yearHeight(year, pose.bend);
  return { year: year + heightOf(year) / tall, tall, bend: 0 };
}
/** The chart stands on the place where the person in the middle lives. */
function chartAt(): [number, number] {
  const { x, y } = homeNow();
  return story ? [(x - pose.centre[0]) * pose.map, -(y - pose.centre[1]) * pose.map] : [0, 0];
}
const chartSpot = (x: number, year: number) => {
  const [dx, dy, dz] = chartCarried();
  return seen(chartAt()[0] + x * pose.chart + dx, heightOf(year) + dy, chartAt()[1] + dz);
};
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
  const flat = story ? smooth(0, 0.2, pose.family) : pose.family;
  const free = lerp(1, smooth(last * (story ? 1 : 0.6), last + 16, i), flat);
  const [baseX, baseZ] = chartAt();
  const [x, y] = onRoute(line, places, line[i].born);
  return [
    aside * pose.chart * flat + (1 - free) * baseX + free * (x - pose.centre[0]) * pose.map,
    heightOf(line[i].born),
    (1 - free) * baseZ - free * (y - pose.centre[1]) * pose.map,
  ];
}
/** The same, on the screen. */
const onLineSeen = (i: number) => {
  const [x, y, z] = onLine(i);
  const part = ownPart();
  const [dx, dy, dz] = lineCarried();
  return part === 1 ? toScreen(x, y, z) : seen(...(rolledUp(x, y, z, part).map((v, k) => v + [dx, dy, dz][k]) as [number, number, number]));
};
/** As far as the line belongs to the family tree, it goes where that goes. */
const lineCarried = () => chartCarried().map((v) => v * (1 - ownPart())) as [number, number, number];
/** The line up to a mother. Built for every picture, because it goes from the chart to the map. */
function drawLine(until: number, frame: Frame) {
  const strokes: Stroke[] = [];
  let from = onLine(0);
  if (story && pose.family < 0.01) strokes.push({ a: [from[0], -heightOf(MAP_YEAR), from[2], 1], b: [from[0], -from[1], from[2], 1], colour: INK });
  // Every one of the first mothers, then about every 200 years.
  for (let i = 0; i < until; ) {
    i = Math.min(until, i + (i < 60 ? 1 : 7));
    const to = onLine(i);
    // Heights are upside down in a drawing whose years are scene units.
    strokes.push({ a: [from[0], -from[1], from[2], 1], b: [to[0], -to[1], to[2], 1], colour: INK, faint: vagueness(family!.line[i].born) });
    from = to;
  }
  own.set(strokes);
  own.frame({ ...frame, lit: night, centre: [0, 0], scale: 1, year: 0, tall: 1, bend: 0, curl: ownPart(), shift: lineCarried() });
}

/** Before the climb Eve is shown far above the map, on her own: how much of her. */
const eveAlone = () => (story && story.at <= PARENTS ? smooth(930, 1080, pose.span) * shot.ring : 0);

/** Where the climb is, as a place in the line. */
function reached(): number {
  if (!family) return 0;
  const end = family.line.length - 1;
  if (!story) return Math.min(end, climb ?? end);
  let [low, high] = [0, end];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (family.line[middle].born <= pose.tip) high = middle;
    else low = middle + 1;
  }
  return low;
}

/** Half the width of a line for every root of the number of lines that have merged in it. */
const lineWidth = () => ((story ? 0.013 : 0.021) / Math.sqrt(lines.count)) * Math.min(1, room.width / room.height);

function draw() {
  place();
  nightfall(story ? shot.night : 0);
  const { tall, foot, bend, chart: across, map, centre } = pose;
  const pixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight;
  // Coming closer spreads things apart, so lines and people grow less than the distances between them.
  // Where the reader had gone before this step is part of the shot; see `taken`.
  const gone = story ? shot.away : 1;
  const thick = (view?.away ?? 1) ** 0.6 * gone ** -0.4;
  const frame = (strength: number, width: number, least: number, more: Partial<Frame> = {}): Frame => ({
    centre: [centre[0], -centre[1]], scale: map, year: foot, tall, bend, pixel, strength, width: width * thick, least, ...more,
  });
  const [baseX, baseZ] = chartAt();
  const flat = { centre: [-baseX / across, -baseZ / across] as [number, number], scale: across, curl: 0, shift: chartCarried() };
  // Eve's line is as thick as a trunk; a single one is a hair.
  world.frame(frame(pose.world * fresh * (!story && (other || climb !== null) ? 0.75 : 1), lineWidth(), 0.5, { until: telling && pose.cursor <= eve.born ? undefined : pose.cursor, since: story ? shot.since : undefined, single: pose.single, vague: 1 }));
  const line = family?.line;
  const at = reached();
  // In another history the three, and whoever is in the middle, have other mothers.
  const moms = telling || nextTelling ? 0 : story ? shot.moms : 1;
  if (line?.length) drawLine(at, frame(pose.line * moms, 1.5 / room.height, 1.5));
  theirs.frame(frame(pose.pair * moms, 1.5 / room.height, 1.5, { until: pose.tip, lit: night, vague: 1 }));
  third.frame(frame(pose.third * moms, 1.5 / room.height, 1.5, { until: pose.tip, lit: night, vague: 1 }));
  // Dots and lines shrink more slowly than the distances between them.
  const swell = (pose.years / NEAREST) ** 0.35 * gone;
  for (const [part, until] of [[links, pose.reach], [higherLinks, pose.higher]] as const) {
    part.frame(frame(pose.family * (folded && pose.fold > 0.5 ? 0.8 : climb !== null ? 0.5 : 1), (across / doubling) * swell, 0.5, { ...flat, until }));
  }
  repeats.frame(frame(folded ? pose.fold : 0, 0.8 / room.height, 1, flat));
  // Coming closer, people grow with the distances between them, until they are large enough: then even the smallest can be seen.
  const grown = Math.min(1, view?.away ?? 1) ** -0.4;
  figure = ((across / doubling) * swell * grown * thick * room.height) / (view?.away ?? 1);
  for (const [part, until] of [[dots, pose.reach], [higherDots, pose.higher]] as const) {
    part.frame(frame(pose.family, (across / doubling) * swell * grown, 0.7, { ...flat, until, most: LARGEST }));
  }

  face.visible = pose.face > 0.01 && (heightOf(MAP_YEAR) > -0.4 || globe.round > 0);
  ocean.visible = globe.round > 0;
  seaStrength.value = pose.face;
  if (face.visible) {
    face.scale.setScalar(map);
    face.position.set(-centre[0] * map, heightOf(MAP_YEAR), centre[1] * map);
    // Where the reader has come close to the map, what is in the middle counts.
    const away = Math.min(camera.position.distanceTo(new THREE.Vector3(0, heightOf(MAP_YEAR), 0)), camera.position.distanceTo(target));
    field.show(mapStep, 0, (pixel * away) / map, 'none', earthly);
    drawPeople();
    field.strength = pose.face;
    const { travel, close, fill, sink } = inParts(pose.earth, pose.land);
    uPhase.value.set(travel, close, fill, sink);
    field.mesh.visible = pose.land < 1;
    lands.group.visible = pose.land > 0;
    const fade = story ? shot.focus : 0;
    // On the way to a step about nobody, the last ones fade back in.
    const about = story && theSteps()[story.at].about;
    const on = about ? ABOUT[about] : focusedOn;
    if (on !== focusedOn || Math.abs(fade - focused) > 0.003 || (fade !== focused && fade === Math.round(fade))) field.setFocus((focusedOn = on), (focused = fade));
  }
  drawCrowd();
  const here = homeNow();
  // Around a small hexagon, but on the edge of a large one.
  const tight = lerp(1, 1 / 1.15, smooth(15, 90, (map * room.height) / (view?.away ?? 1)));
  const around = ([x, y]: [number, number], now: { x: number; y: number; size: number }): Partial<Frame> => {
    const size = now.size * tight;
    return { centre: [x - (now.x - centre[0]) / size, -(y - (now.y - centre[1]) / size)], scale: map * size };
  };
  ring.frame(frame(story ? shot.ring : 0, 0, 1.8, around(family?.places[0] ?? [0, 0], here)));
  for (const [line, friend, shown] of [[secondRing, rosa, pose.pair], [thirdRing, joao, pose.third]] as const) {
    const [x, y] = friend?.places[0] ?? [0, 0];
    line.frame(frame(story && friend ? shown * shot.ring : 0, 0, 1.8, around([x, y], { x, y, size: 1 })));
  }
  drawMerging(frame);
  drawEve(frame);
  picture.draw(story ? shot : null, room.width / room.height, room.height, framed(story ? theSteps()[BESIDE].shot : null, pixel), thick / room.height, gone);
  drawAdam(frame);
  drawFirst(frame);
  drawCouple(frame);

  const special: Figure[] = [];
  if (line && family) {
    const mark = (list: Someone[], places: [number, number][], i: number) => {
      const [x, y] = onRoute(list, places, list[i].born);
      const spot = list === line ? onLine(i) : null;
      // From the scene back to the map, in which marks are drawn.
      const place: [number, number] = spot ? [spot[0] / map + centre[0], spot[2] / map - centre[1]] : [x, -y];
      special.push({ at: [place[0], list[i].born, place[1]], colour: colourOf(list[i].c), female: true, size: 1 });
    };
    if (story) {
      for (const [friend, shown] of [[rosa, pose.pair], [joao, pose.third]] as const) {
        if (friend && !fatherly() && shown > 0.3 && pose.tip <= friend.line[friend.at].born) mark(line, family.places, friend.ofRoot);
      }
      if (story.at >= CLIMBING && !fatherly() && (at < line.length - 1 || shot.eve < 0.62) && !shot.first) mark(line, family.places, at);
      if (story.at >= CLIMBING && !shot.first && special.length) special.at(-1)!.size = 1.2;
      if (story.at === ADAM && paternal && shot.dadsTo <= paternal.met.born) {
        const { line, places } = paternal.three[0];
        const { born, c } = paternal.met;
        const [x, y] = onRoute(line, places, born);
        special.push({ at: [x, born, -y], colour: colourOf(c), female: false, size: 1 });
      }
      // The first few mothers can be told apart.
      if (pose.family > 0.1) for (let i = 1; i < Math.min(at, family.rows.length); i++) mark(line, family.places, i);
    } else mark(line, family.places, at);
    if (story) {
      // Nothing else is marked.
    } else if (other && other.ofRoot >= 0) mark(line, family.places, other.ofRoot);
    if (!story && other) special.push({ at: [other.places[0][0], other.line[0].born, -other.places[0][1]], colour: colourOf(other.line[0].c), female: other.line[0].female, size: 1 });
    if (!story && chosen && !other) {
      mark(line, family.places, Math.max(0, line.indexOf(chosen)));
    }
  }
  // Before the climb Eve is a figure far above the map, with nothing that leads to her.
  const alone = eveAlone();
  if (alone > 0 && family?.toEve) {
    special.length = 0;
    const [x, y] = evePlace();
    special.push({ at: [x, eve.born, -y], colour: colourOf(lines.eve.c), female: true, size: 1.2 });
  }
  if (telling || nextTelling) {
    const { born, c, place } = tellings[telling]!.eve;
    special.splice(0, special.length, ...(!story || story.at === CLIMBING ? [{ at: [place[0], born, -place[1]] as [number, number, number], colour: colourOf(c), female: true, size: 1.2 }] : []));
  }
  marks.set(special);
  marks.frame(frame(Math.max(pose.line, alone), MARKED / room.height, 6, { curl: ownPart(), shift: lineCarried() }));
  drawThree(frame, (across / doubling) * swell * grown);
  renderer.render(scene, camera);
  $('#to-view').hidden = !view || returning;
  if (story) writeStory();
  else write();
  writeTelling();
}

/** The million people of each hexagon, who come into view close to the map. */
function drawPeople() {
  const { map, centre } = pose;
  const spot: [number, number] = [centre[0] + target.x / map, centre[1] - target.z / map];
  const [q, r] = nearestHex(...spot);
  const shown = story ? [family?.places[0], pose.pair > 0.01 && rosa?.places[0], pose.third > 0.01 && joao?.places[0]].flatMap((p) => (p ? [p] : [])) : [];
  look(field.uniforms, camera, [canvas.width, canvas.height, renderer.getPixelRatio()], target, spot, heightOf(MAP_YEAR), map, [hexX(q, r), hexY(r)], shown);
  field.uniforms.uPeople.value = (1 - smooth(0, 0.1, pose.earth)) * (1 - smooth(0, 0.03, globe.round));
}
/** Height of a person on the map, in scene units. */
const lifeSize = () => HEIGHT * SPACE * pose.map;
/** How many people of the crowd are in the picture, as it was taken. */
function inPicture(): number {
  return Math.min(1e6, peopleOn(room.width / room.height / pose.map ** 2 / Math.max(0.2, Math.sin(base[1]))));
}

/** The three people of the story, each on their hexagon. Priyanka is one figure from the first picture on: in her family, on both maps and at the end of her line. */
function drawThree(frame: (strength: number, width: number, least: number, more?: Partial<Frame>) => Frame, inFamily: number) {
  const list: Figure[] = [];
  let real = 0;
  const add = (id: Id, own: number, [x, y]: [number, number], height: number, size: number, shown: number) => {
    // Heights are upside down in a drawing whose years are scene units.
    if (shown > 0.01) list.push({ at: [(x - pose.centre[0]) * pose.map, -height, -(y - pose.centre[1]) * pose.map], colour: colourOf(id.c), female: id !== JOAO, own, size, pale: 1 - shown });
  };
  if (story && family) {
    const today = heightOf(MAP_YEAR);
    const { x, y } = homeNow();
    const near = smooth(0, 0.2, pose.family);
    // Among the others they are as large as anyone; far away they stay large enough to be found.
    const thick = (view?.away ?? 1) ** 0.6 * shot.away ** -0.4;
    real = lifeSize() / TALL / thick;
    const size = Math.max(MARKED / room.height, real);
    const here = Math.max(near, pose.line, pose.face * (1 - Math.max(pose.world, shot.men)));
    // Rosa and João live so close to each other that they have to step aside.
    const aside = (0.95 * size * (view?.away ?? 1) ** 0.6 * Math.min(pose.pair, pose.third)) / pose.map;
    const [rosas, joaos] = [rosa?.places[0] ?? [0, 0], joao?.places[0] ?? [0, 0]];
    add(ROSA, 2, [rosas[0] - aside, rosas[1]], today, size, rosa ? pose.pair : 0);
    add(JOAO, 3, [joaos[0] + aside, joaos[1]], today, size, joao ? pose.third : 0);
    add(PRIYANKA, 1, [x, y], lerp(today, heightOf(people.person(PRIYANKA).born), near), lerp(size, Math.max(size, ROOT * inFamily), near), here);
  }
  // The ancestor to whom several branches of the tree lead.
  if (folded && pose.fold > 0.01) {
    const [x, z] = chartAt();
    list.push({ at: [x + folded.x * pose.chart, -heightOf(folded.who.born), z], colour: colourOf(folded.who.c), female: folded.who.female, size: MARKED / room.height, pale: 1 - pose.fold });
  }
  three.set(list);
  const largest = ((lifeSize() / TALL) * room.height * 2) / (view?.away ?? 1);
  three.frame(frame(1, 1, 3, { centre: [0, 0], scale: 1, year: 0, tall: 1, bend: 0, most: Math.max(LARGEST, largest), curl: ownPart(), shift: lineCarried() }));
}

/** A picture made for one step, with the height of the page as its unit, stands in the scene where that step is taken. */
function framed(from: Camera | null, pixel: number): Omit<Frame, 'strength' | 'width' | 'least'> {
  if (!from) return { centre: [0, 0], scale: 1, year: 0, tall: 1, pixel };
  const scale = from.span * pose.tall;
  return {
    curl: 0, shift: carried((from.x - pose.centre[0]) * pose.map, (from.foot - pose.foot) * pose.tall, -(from.y - pose.centre[1]) * pose.map),
    centre: [-((from.x - pose.centre[0]) * pose.map) / scale, ((from.y - pose.centre[1]) * pose.map) / scale], scale,
    year: (from.foot - pose.foot) / from.span, tall: scale, pixel,
  };
}
/** A place in such a picture, on the screen. */
function framedSpot(from: Camera, x: number, y: number): [number, number] {
  const { centre, scale, year, shift = [0, 0, 0] } = framed(from, 0);
  return seen((x - centre[0]) * scale + shift[0], (year + y) * scale + shift[1], -centre[1] * scale + shift[2]);
}

/** Where Eve lived, on the map. */
function evePlace(): [number, number] {
  return family?.line.length ? onRoute(family.line, family.places, eve.born) : [mapBox.x, mapBox.y];
}
/** Where the paternal lines end. Nobody knows where in Africa he lived. */
const ADAM_PLACE = ADAM_SPOT;
/** The steps in which paternal lines are told. Maternal lines may still be there, but nobody on them is marked. */
const fatherly = () => !!story && story.at >= FATHERS;
{
  // Darkest in the middle, because the date is a range without sharp ends.
  const strokes: Stroke[] = [];
  const pieces = 60;
  for (let i = 0; i < pieces; i++) {
    const [a, b] = [i / pieces, (i + 1) / pieces];
    const year = (t: number) => lerp(ADAM_BORN.to, ADAM_BORN.from, t);
    const pale = 1 - 0.24 * smooth(0, 0.35, Math.min(a, 1 - a));
    const at = (t: number): [number, number, number, number] => [ADAM_PLACE[0], year(t), -ADAM_PLACE[1], 1];
    strokes.push({ a: at(a), b: at(b), colour: INK.clone().lerp(GROUND, pale) });
  }
  adamBand.set(strokes);
}
function drawAdam(frame: (strength: number, width: number, least: number, more?: Partial<Frame>) => Frame) {
  const on = story && paternal ? 1 : 0;
  // Close to him, his family takes the place of the lines.
  const far = on * smooth(Math.log(1.2), Math.log(10), Math.log(pose.span));
  men.frame(frame(on * shot.men * far, lineWidth(), 0.5, { until: shot.menTo, single: shot.single, vague: 1 }));
  const top = heightAt(shot.dadsTo);
  // Beside the maternal lines where those are shown, because both start from the same person.
  const aside = (6 * shot.moms) / room.height / pose.map;
  dads.forEach((line, i) => {
    const grown = i ? shot.dads : shot.dad;
    line.frame(frame(grown > 0 ? far : 0, 2.7 / room.height, 2.7, { until: yearAt(top * grown), lit: night, vague: 1, centre: [pose.centre[0] - aside, -pose.centre[1]] }));
  });
  sketched.frame(frame(on * shot.men * far, 1.6 / room.height, 1.5, { until: shot.menTo, lit: night }));
  adamBand.frame(frame(on * smooth(0.8, 1, shot.adam) * far * (1 - night), 13 / room.height, 0));
}
/** How much larger than on the map Eve and Adam are when only the two of them are in the picture. */
const NEARBY = 5;
/** Eve and Adam above the map: in the dark at the start, when the village is left behind, and at the end. */
function drawFirst(frame: (strength: number, width: number, least: number, more?: Partial<Frame>) => Frame) {
  const list: Figure[] = [];
  if (story && family && (shot.first > 0 || shot.back > 0)) {
    const colour = colourOf(lines.eve.c);
    const near = 1 - smooth(Math.log(300), Math.log(1000), Math.log(pose.span));
    const size = (MARKED / room.height) * lerp(1.1, NEARBY, near * Math.min(1, shot.first));
    // Heights are upside down in a drawing whose years are scene units.
    const above = ([x, y]: [number, number], year: number): [number, number, number] => [(x - pose.centre[0]) * pose.map, -heightOf(year), -(y - pose.centre[1]) * pose.map];
    const add = (at: [number, number, number], female: boolean, shown: number, size: number) => shown > 0.01 && list.push({ at, colour, female, size, pale: 1 - shown });
    // Close to Adam, his family takes the place of both.
    const far = shot.couple > 0.02 ? smooth(Math.log(0.4), Math.log(10), Math.log(pose.span)) : 1;
    let at = above(evePlace(), eve.born);
    let own = size;
    const left = shot.back > 0 ? smooth(0, 1, shot.village) : 0;
    const founder = left > 0 && picture.founder(roles.eve);
    if (founder) {
      // From her place in the village.
      const { centre, scale, year } = framed(theSteps()[BESIDE].shot, 0);
      const there = [(founder.x - centre[0]) * scale, -(year + founder.y) * scale, -centre[1] * scale];
      at = at.map((v, i) => lerp(v, there[i], left)) as [number, number, number];
      own = lerp(size, founder.size / room.height, left);
    }
    add(at, true, Math.max(smooth(0, 0.8, shot.first), shot.back > 0 ? 1 : 0) * far, own);
    add(above(ADAM_PLACE, ADAM_BORN.dot), false, Math.max(smooth(1.1, 1.9, shot.first), smooth(0.94, 1, shot.adam)) * far, size);
  }
  firstTwo.set(list);
  firstTwo.frame(frame(list.length ? 1 : 0, 1, 6, { centre: [0, 0], scale: 1, year: 0, tall: 1, bend: 0 }));
}

/** Adam's family as a sketch: his line runs through sons, hers through daughters, and hers ends. */
const COUPLE_AT = {
  adam: [0, 0], partner: [0.8, 0], sons: [[-0.5, 27], [0.12, 33]], daughter: [0.88, 30], granddaughter: [1.08, 53], last: [[0.9, 74], [1.26, 78]],
} as const;
{
  const [red, blue] = [colourOf(lines.eve.c), continentColour(2)];
  const pale = INK.clone().lerp(GROUND, 0.72);
  const strokes: Stroke[] = [];
  const list: Figure[] = [];
  type Spot = readonly [number, number];
  const sonsLines: Stroke[] = [];
  const line = (a: Spot, b: Spot, width: number, colour: THREE.Color, into = strokes) =>
    into.push({ a: [a[0], ADAM_BORN.dot + a[1], 0, width], b: [b[0], ADAM_BORN.dot + b[1], 0, width], colour });
  const dot = ([x, year]: Spot, female: boolean, size: number, colour: THREE.Color, gone = 0) =>
    list.push({ at: [x, ADAM_BORN.dot + year, 0], female, size, colour, pale: gone });
  const { adam, partner, sons, daughter, granddaughter, last } = COUPLE_AT;
  line(adam, partner, 1.3, pale);
  for (const son of sons) line(partner, son, 1.3, pale);
  line(adam, daughter, 1.3, pale);
  for (const son of last) line(granddaughter, son, 1.3, pale), dot(son, false, 9, INK, 0.6);
  line(adam, [0, -400], 5, red, sonsLines);
  for (const son of sons) {
    line(adam, son, 5, red, sonsLines);
    line(son, [son[0], 400], 5, red, sonsLines);
    dot(son, false, 14, red);
  }
  line(partner, [partner[0], -400], 2, blue);
  line(partner, daughter, 3, blue);
  line(daughter, granddaughter, 3, blue);
  dot(daughter, true, 14, blue);
  dot(granddaughter, true, 14, blue);
  dot(partner, true, 22, blue);
  dot(adam, false, 26, red);
  coupleLinks.set(strokes);
  coupleSons.set(sonsLines);
  coupleDots.set(list);
}
function drawCouple(frame: (strength: number, width: number, least: number, more?: Partial<Frame>) => Frame) {
  const strength = story && shot.couple > 0 ? shot.couple * (1 - smooth(Math.log(0.4), Math.log(10), Math.log(pose.span))) : 0;
  const [x, y] = ADAM_PLACE;
  const { chart } = pose;
  const place = { ...closeTo(ADAM_BORN.dot), curl: 0, shift: carriedAt(ADAM_PLACE, ADAM_BORN.dot), centre: [-((x - pose.centre[0]) * pose.map) / chart, ((y - pose.centre[1]) * pose.map) / chart] as [number, number], scale: chart };
  coupleLinks.frame(frame(strength, 1 / room.height, 1, place));
  coupleSons.frame(frame(strength, 1 / room.height, 1, place));
  coupleDots.frame(frame(strength, 1 / room.height, 3, place));
}
/** Eve as we first saw Priyanka: a person with a family. */
const EVE_SIDE = 0.62;
function drawEve(frame: (strength: number, width: number, least: number, more?: Partial<Frame>) => Frame) {
  const strength = story ? shot.eve * (1 - smooth(Math.log(0.4), Math.log(10), Math.log(pose.span))) * (1 - smooth(0, 0.6, shot.village)) : 0;
  if (eveFamily && strength > 0.004) {
    const colour = tint(lines.eve.c, 0.2);
    const strokes: Stroke[] = [];
    const line = (x0: number, y0: number, x1: number, y1: number, width: number, c = colour) =>
      strokes.push({ a: [x0, y0, 0, width], b: [x1, y1, 0, width], colour: c });
    // In the village she is drawn there, on her way to her place among the others.
    const list: Figure[] = shot.village > 0 ? [] : [{ at: [0, eve.born, 0], colour: colourOf(lines.eve.c), female: true, size: 26 }];
    const { mother, daughters } = eveFamily;
    if (mother) {
      line(0, eve.born, 0, mother.born, 1.2);
      line(0, mother.born, 0, mother.born - 400, 1.2);
      list.push({ at: [0, mother.born, 0], colour: colourOf(mother.c), female: true, size: 11 });
    }
    daughters.forEach((who, i) => {
      const x = i ? EVE_SIDE : -EVE_SIDE;
      // As thick as the number of people they lead to.
      const width = Math.max(1, 3.4 * Math.sqrt(leadsTo[i] / 1000));
      line(0, eve.born, x, who.born, width);
      line(x, who.born, x, who.born + 400, width);
      // Priyanka's own line is black, here too.
      if (i) line(x, who.born + 400, x, who.born, 1.2, INK), line(0, eve.born, x, who.born, 1.2, INK);
      list.push({ at: [x, who.born, 0], colour: colourOf(who.c), female: true, size: 14 });
    });
    eveLinks.set(strokes);
    eveDots.set(list);
  }
  const [x, y] = evePlace();
  const { chart } = pose;
  const place = { ...closeTo(eve.born), curl: 0, shift: carriedAt([x, y], eve.born), centre: [-((x - pose.centre[0]) * pose.map) / chart, ((y - pose.centre[1]) * pose.map) / chart] as [number, number], scale: chart };
  const shown = eveFamily ? strength : 0;
  eveLinks.frame(frame(shown, 1 / room.height, 1, place));
  eveDots.frame(frame(shown, 1 / room.height, 3, place));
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
    centre: [0, 0], scale: pose.chart, year: pose.foot, tall: pose.tall, bend: pose.bend, pixel: (2 * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight,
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
  return country < 0 ? continents[people.continentOf(p.c)] : `present-day ${population.countries[country].name}`;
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

/** Room on the screen that names have taken in this picture. */
let used: { x: number; y: number; w: number; h: number }[] = [];
const free = (x: number, y: number, w: number, h: number) => !used.some((t) => Math.abs(t.x - x) < (t.w + w) / 2 && Math.abs(t.y - y) < (t.h + h) / 2);
const name = (x: number, y: number, title: string, below: string, kind = '', force = false) => {
  const width = kind.includes('wide') ? 236 : Math.max(title.length * 7.3, below.length * 6.7) + 6;
  const height = kind.includes('wide') ? 60 : title && below ? 33 : 17;
  // Those that have to be seen stay in the picture, unless the reader has moved away from them.
  if (force && (x < room.left - 60 || x > innerWidth + 60)) return;
  x = force ? clamp(x, room.left + width / 2 + 6, innerWidth - width / 2 - 6) : x;
  if (x - width / 2 < room.left + 2 || x + width / 2 > innerWidth - 2 || y < room.top - 30 || y + height > room.bottom + 4) return;
  if (!force && !free(x, y + height / 2, width, height)) return;
  used.push({ x, y: y + height / 2, w: width, h: height });
  const node = names.next();
  node.className = `name ${kind}`;
  const label = document.createElement('b');
  label.textContent = title;
  node.replaceChildren(...(title ? [label] : []), below);
  node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 0)`;
};


/** Pixels per unit of size in the family tree, as it is drawn now. */
let figure = 1;
const radiusOf = (size: number) => Math.min(LARGEST, size * figure);
/** Names for the relatives, nearest first, back to a year. */
function nameFamily(root: Someone, reach: number) {
  // People's marks need their room too.
  for (const { x, year, size } of labels) {
    const [px, py] = chartSpot(x, year);
    const r = radiusOf(size);
    if (year >= reach) used.push({ x: px, y: py - ((OVER - UNDER) / 2) * r, w: 1.6 * r, h: (OVER + UNDER) * r });
  }
  for (const l of labels.slice().sort((a, b) => Math.abs(a.year - root.born) - Math.abs(b.year - root.born))) {
    if (l.year < reach) continue;
    const [px, py] = chartSpot(l.x, l.year);
    const under = py + UNDER * radiusOf(l.size);
    const born = isAlive(root) ? `Born ${Math.round(root.born)}` : `Born ${about(root.born)}`;
    if (l.who !== root) name(px, under + 2, l.title, lifeShort(l.who));
    else if (same(root, PRIYANKA)) name(px, under + 3, 'Priyanka', born.toLowerCase(), 'main', true);
    else name(px, under + 3, born, lifeOf(root), 'main', true);
  }
  for (const m of more) {
    const [px, py] = chartSpot(m.x, m.year);
    name(px, py - 8, '', m.text);
  }
}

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
    : same(root, PRIYANKA) ? 'Priyanka' : root.born > MAP_YEAR ? 'One person to be born' : isAlive(root) ? 'One person alive today' : 'One person';
  $('#life').textContent = `Born in ${placeName(who)}, ${lifeOf(who)}`;
  const alive = continents.map((_, c) => people.aliveOn(clamp(who.born, people.start, people.end - 0.01), c));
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
    $('#scale').textContent = '1 line = 1 person out of every million today';
    text = '<b>Everyone’s maternal lines.</b> Each leads from someone alive today to their mother, her mother and so on. Lines merge where two people had the same one, and get thicker. In the end there is one woman.';
    if (!family.toEve) text = '<b>Everyone’s maternal lines.</b> The dark line is this person’s own. They lived too early, or too far from Eve’s family, to be sure to descend from her.';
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

  used = [];
  if (zoom < 0.13 && climb === null) nameFamily(root, -Infinity);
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
      name(fx, fy - 42, `The same ${folded.who.female ? 'woman' : 'man'}, ${folded.places} times`, '', 'light');
    }
  }
  if (pose.world > 0.5 || climb !== null) {
    const mark = (i: number, title: string, below: string) => {
      const [px, py] = onLineSeen(i);
      // Beside the mark if the heading is in the way.
      if (py - 58 < room.top) name(px + 78, py - 22, title, below, 'main', true);
      else name(px, py - 58, title, below, 'main', true);
    };
    if (nextTelling) {
      const { born, place } = tellings[nextTelling]!.eve;
      const [px, py] = mapSpot(place, born);
      name(px + 78, py - 22, 'Eve', about(born), 'main', true);
    } else if (climb !== null) mark(at, at === line.length - 1 && family.toEve ? 'Eve' : at === 0 ? (same(root, PRIYANKA) ? 'Priyanka' : 'One person') : at < 4 ? RELATION[at][0] : `${count(at)} mothers back`, about(line[at].born));
    else {
      if (other && other.ofRoot >= 0 && other.ofRoot < line.length - 1) mark(other.ofRoot, 'Here they meet', about(line[other.ofRoot].born));
      // The place where they meet matters more, if there is no room for both.
      const crowded = other && other.ofRoot >= 0 && other.ofRoot < line.length - 1 && Math.abs(onLineSeen(other.ofRoot)[1] - onLineSeen(line.length - 1)[1]) < 44;
      if (family.toEve && !crowded) mark(line.length - 1, 'Eve', about(eve.born));
      if (!other && root.born < MAP_YEAR - 3000) {
        const [px, py] = onLineSeen(0);
        name(px, py + 9, `Born ${about(root.born)}`, '');
      }
    }
  }
  names.done();
  rule(chosen === null || innerWidth <= 760);
}

/** Years, along the right edge: evenly spaced ones for a family, and rounder and rounder ones on the axis for all of time. */
function rule(shown: boolean) {
  const right = innerWidth - (innerWidth > 760 ? 34 : 8);
  const placed: number[] = [];
  const [x, z] = [view?.x ?? 0, view?.z ?? 0];
  // The family tree stands upright where it is; all else rises from the globe.
  const at = (year: number) => (pose.family > 0.2 ? seen : toScreen)(x, heightOf(year), z)[1];
  const tick = (year: number, label: string, gap: number) => {
    const y = at(year);
    // Below the choice of map, at the upper right.
    if (y < Math.max(room.top - 12, innerWidth > 760 ? 84 : 0) || y > room.bottom || placed.some((o) => Math.abs(o - y) < gap)) return;
    placed.push(y);
    const node = ticks.next();
    node.className = 'tick';
    node.textContent = label;
    node.style.transform = `translate(${right}px, ${y.toFixed(1)}px) translate(-100%, -50%)`;
  };
  if (shown) {
    tick(MAP_YEAR, 'Today', 22);
    // What is in view now, also when the reader has moved.
    const inView = (year: number) => at(year) >= room.top - 12;
    let [low, high] = [MAP_YEAR + 100, MAP_YEAR - 400_000];
    const reach = (step: (back: number) => boolean) => {
      let [near, far] = [-100, 400_000];
      for (let i = 0; i < 30; i++) {
        const middle = near < 0 || far < 1 ? (near + far) / 2 : Math.sqrt(Math.max(near, 0.5) * far);
        if (step(middle)) near = middle;
        else far = middle;
      }
      return MAP_YEAR - near;
    };
    low = reach((back) => inView(MAP_YEAR - back));
    high = Math.min(MAP_YEAR, reach((back) => at(MAP_YEAR - back) > room.bottom));
    if (pose.bend > 1e5) {
      const every = RULES.find((r) => (high - low) / r <= 8) ?? 50_000;
      for (let y = Math.floor(high / every) * every; y >= low; y -= every) tick(y, yearLabel(y), 22);
    } else {
      const gap = room.height / 17;
      for (const every of [100_000, ...RULES.slice().reverse()]) {
        if ((high - low) / every > 60) break;
        for (let y = Math.floor(high / every) * every; y >= low; y -= every) tick(y, yearLabel(y), gap);
      }
    }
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
    if (other.at < 0) meet = 'The two maternal lines do not meet in the time shown here.';
    else {
      const mother = other.line[other.at];
      meet = `Their maternal line meets the first one in a woman born ${about(mother.born)} in ${placeName(mother)}, ${count(other.at)} mothers back.`;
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
  if (!story) goHome();
  if (!story) address(`person=${id.c}.${id.k}.${id.i}`);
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
  if (leaving && !story) zoomTo(0);
  leaving = false;
}
const atHome = (id: Id, places: [number, number][]) => [hexagonOf(id) ?? places[0], ...places.slice(1)];
worker.addEventListener('message', ({ data }: MessageEvent<Answer>) => {
  if (data.got === 'women') {
    ({ women } = data);
    dirty = true;
    return;
  }
  if (data.got === 'fathers') return fathersFound(data.lines);
  if (data.got === 'eve') {
    eveFamily = data;
    dirty = true;
    return;
  }
  const friend = data.got === 'meet' && same(data.root, PRIYANKA) && [ROSA, JOAO].find((id) => same(data.id, id));
  if (friend && !(friend === ROSA ? rosa : joao)) {
    const { line, places, at, ofRoot } = data;
    const found = { line, places: atHome(friend, places), at, ofRoot };
    if (friend === ROSA) rosa = found;
    else joao = found;
    route();
    dirty = true;
    return;
  }
  const target = coming ?? family;
  if (!target || !same(data.root, target.id)) return;
  if (data.got === 'line') {
    const end = data.line.findIndex((p) => same(p, lines.eve));
    target.toEve = end >= 0;
    target.line = end >= 0 ? data.line.slice(0, end + 1) : data.line;
    target.places = atHome(data.root, data.places);
  } else if (data.got === 'row') {
    target.rows[data.row] = data.data;
    target.whole = data.last;
    // Only now, so that the first family does not have to wait.
    if (data.last && story) prepare();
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
  goHome();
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
    goHome();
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
const forms = document.querySelectorAll<HTMLButtonElement>('#form button');
function setGlobe(on: boolean) {
  wantsGlobe = on;
  for (const button of forms) button.setAttribute('aria-pressed', String((button.value === 'globe') === on));
  const hash = new URLSearchParams(location.hash.slice(1));
  if (on) hash.set('globe', '1');
  else hash.delete('globe');
  history.replaceState(null, '', `#${hash}`);
  dirty = true;
}
for (const button of forms) button.addEventListener('click', () => setGlobe(button.value === 'globe'));
/** Keeps the address up to date with what is seen. */
const address = (hash: string) => history.replaceState(null, '', `#${hash}${wantsGlobe ? '&globe=1' : ''}`);
const dialog = $<HTMLDialogElement>('#about');
$('#about-eve').textContent = `${yearLabel(roundly(eve.born))}, ${count(Math.round((MAP_YEAR - eve.born) / 1000) * 1000)} years ago`;
$('#about-open').addEventListener('click', () => dialog.showModal());
dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
addEventListener('keydown', (e) => {
  // With Alt, Ctrl or Cmd the keys are the browser's; in a slider or a field, that control's.
  if (dialog.open || e.altKey || e.ctrlKey || e.metaKey || (e.target as Element).closest?.('input, select, textarea')) return;
  if (story) {
    if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key)) tell(story.at + 1);
    else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) tell(story.at - 1);
    return;
  }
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
    const r = radiusOf(spot.size);
    // Anywhere on the figure, and the words below it.
    const [head, feet] = [y - (OVER - 0.6) * r, y + UNDER * r + (zoom < 0.13 ? 34 : 0)];
    const away = Math.hypot(Math.max(0, Math.abs(x - px) - 0.5 * r), py - clamp(py, head, feet));
    if (away < least) [best, least] = [spot, away];
  }
  return best;
}
/** The maternal line under the pointer: a mother of the one in the middle, or someone else today. */
function lineAt(px: number, py: number): { mother: Someone } | { id: Id } | null {
  // Those of another history lead elsewhere than the people the page knows.
  if (telling || nextTelling) return null;
  if (pose.line < 0.5 || !family?.line.length) return null;
  const { line } = family;
  let [mother, least] = [-1, 9];
  const hop = Math.max(1, Math.floor(line.length / 1500));
  for (let i = 0; i < line.length; i += hop) {
    const [x, y] = onLineSeen(i);
    const away = Math.hypot(x - px, y - py);
    if (away < least) [mother, least] = [i, away];
  }
  const [ex, ey] = onLineSeen(line.length - 1);
  if (Math.hypot(ex - px, py - clamp(py, ey - (OVER - 0.6) * MARKED, ey)) < 18) return { mother: line.at(-1)! };
  if (mother > 0) return { mother: line[mother] };
  if (pose.world < 0.5) return null;
  let [found, near] = [-1, 12];
  const elsewhere = globe.round > 0 ? overs(lines) : null;
  for (let l = 0; l < lines.count; l++) {
    for (let s = lines.first[l]; s < lines.first[l + 1]; s++) {
      const [x, y] = mapSpot(placeNow([lines.x[s], lines.y[s]], elsewhere?.[s] ?? null), lines.years[s - lines.first[l]]);
      const away = Math.hypot(x - px, y - py);
      if (away < near) [found, near] = [l, away];
    }
  }
  return found < 0 ? null : { id: { c: lines.c[found], k: lines.k[found], i: lines.i[found] } };
}

// ---- The reader's camera ----

/** How far it can go: anywhere over what there is to see, but not away from it. */
function bounds(): views.Bounds {
  const half = 0.6 * Math.max(1, room.width / room.height);
  const [x, z, y] = [[-half, half], [-half, half], [-0.6, 0.6]] as [number, number][];
  if (Math.max(pose.face, pose.world, pose.line, pose.pair) > 0.1) {
    const [left, far] = [(mapBox.x - mapBox.w / 2 - pose.centre[0]) * pose.map, -(mapBox.y + mapBox.h / 2 - pose.centre[1]) * pose.map];
    [x[0], x[1]] = [Math.min(x[0], left), Math.max(x[1], left + mapBox.w * pose.map)];
    [z[0], z[1]] = [Math.min(z[0], far), Math.max(z[1], far + mapBox.h * pose.map)];
    [y[0], y[1]] = [Math.min(y[0], heightOf(MAP_YEAR) - 0.5), Math.max(y[1], heightOf(Math.max(eve.born, pose.cursor, -1e9)) - 0.5)];
  }
  // Close enough to the map to see the people of a hexagon.
  return { x, y, z, away: [Math.min(1 / 60, 3 * lifeSize()), Math.max(3, (1.5 * (x[1] - x[0]) * room.height) / room.width, 1.5 * (y[1] - y[0]))] };
}
/** Hands the camera to the reader for a movement. The story goes on behind it. */
function move(how: (view: views.View, limits: views.Bounds) => void) {
  if (!pose || !family) return;
  returning = false;
  view ??= views.home();
  const limits = bounds();
  how(view, limits);
  views.limit(view, limits);
  dirty = true;
}
/** Pixels from the middle of the picture. */
const fromMiddle = (x: number, y: number): [number, number] => [x - room.left - room.width / 2, y - (room.top + room.bottom) / 2];
function goHome() {
  if (!view) return;
  if (stillness.matches) view = null;
  else returning = true;
  dirty = true;
}
/** The shot as the reader sees it now, from which the next step sets off. */
function taken(): Shot {
  if (!view) return shot;
  const { x, y, height } = views.middleOf(view, pose);
  const span = shot.span * view.away;
  return {
    ...shot, x, y, span, foot: height - span / 2, map: shot.map / view.away, years: shot.years * view.away, away: shot.away * view.away,
    turn: views.shortest(shot.turn + view.turn), tilt: shot.tilt + view.tilt,
  };
}
$('#to-view').addEventListener('click', goHome);

const pointers = new Map<number, [number, number]>();
let travelled = 0;
let panning = false;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  // As in most 3D views: dragging turns; with Shift (or Ctrl, Cmd) or another button it pans.
  panning = e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey;
  // Two fingers are never a click.
  travelled = pointers.size === 1 ? 0 : Infinity;
});
const tip = $('#tip');
canvas.addEventListener('pointermove', (e) => {
  const before = pointers.get(e.pointerId);
  if (!before) {
    if (!story) hover(e.clientX, e.clientY, e.pointerType);
    return;
  }
  tip.hidden = true;
  const now: [number, number] = [e.clientX, e.clientY];
  const [dx, dy] = [now[0] - before[0], now[1] - before[1]];
  travelled += Math.hypot(dx, dy);
  pointers.set(e.pointerId, now);
  if (travelled <= 4) return;
  const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
  move((view, limits) => {
    if (other) {
      // Two fingers: what is between them follows them, and grows as they spread.
      const [was, is] = [before, now].map(([x, y]) => Math.hypot(x - other[0], y - other[1]) || 1);
      views.pan(view, base, dx / 2, dy / 2, room.height / fitted);
      views.zoom(view, base, was / is, ...fromMiddle((now[0] + other[0]) / 2, (now[1] + other[1]) / 2), room.height / fitted, limits);
    } else if (panning) views.pan(view, base, dx, dy, room.height / fitted);
    else views.turn(view, base, -dx * 0.006, dy * 0.004, -1.5 * globe.round);
  });
});
const release = (e: PointerEvent) => pointers.delete(e.pointerId);
canvas.addEventListener('pointerup', (e) => {
  if (pointers.size === 1 && travelled <= 4 && e.button === 0) click(e.clientX, e.clientY);
  release(e);
});
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', () => (tip.hidden = true));
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    // Some wheels count in lines. A pinch on a trackpad arrives as a wheel with Ctrl, in much smaller steps.
    const by = clamp(e.deltaY * (e.deltaMode === 1 ? 33 : 1), ...(e.ctrlKey ? [-50, 50] : [-150, 150]) as [number, number]);
    move((view, limits) => views.zoom(view, base, Math.exp(by * (e.ctrlKey ? 0.01 : 0.002)), ...fromMiddle(e.clientX, e.clientY), room.height / fitted, limits));
  },
  { passive: false },
);
function click(x: number, y: number) {
  if (!family || story) return;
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

// ---- The story ----

/** Height on phones of the words above the picture. */
const TALE = 224;
const biggest = (box: { x: number; y: number }[]) => {
  const [xs, ys] = [box.map((h) => h.x), box.map((h) => h.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0 + 2, h: y1 - y0 + 2 };
};
/** Peru and India, and all between them from north to south. */
const pairBox = { ...mapBox, ...(({ x, w }) => ({ x, w }))(biggest(hexagons.filter((h) => PAIR.has(h.country)))) };
const [INDIA, CANADA] = [[...INDIANS][0], population.countries.findIndex((c) => c.name === 'Canada')];
const indiaBox = biggest(hexagons.filter((h) => INDIANS.has(h.country)));
const joinsInOrder = Float32Array.from(lines.joins).sort();
let leftOfFathers = new Float32Array(0);
/** Lines that have not yet joined another one, going back to a year. */
function linesLeft(year: number, joinsInOrder: Float32Array): number {
  let [low, high] = [0, joinsInOrder.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (joinsInOrder[middle] < year) low = middle + 1;
    else high = middle;
  }
  return Math.max(1, low);
}

/** Asks for what only the story needs. */
function prepare() {
  if (rosa) return;
  ask({ ask: 'eve', eve: lines.eve, from: sides.map((l) => ({ c: lines.c[l], k: lines.k[l], i: lines.i[l] })) });
  ask({ ask: 'women', ids: nearby.map(idOf) });
  ask({ ask: 'meet', id: ROSA, root: PRIYANKA });
  ask({ ask: 'meet', id: JOAO, root: PRIYANKA });
}

/** The first mother on a line who lived elsewhere, how many mothers back that is, and the region. */
function awayFrom(o: Pick<Other, 'line'> | null, home: (region: number) => boolean) {
  const at = o?.line.findIndex((p) => !home(p.c)) ?? -1;
  return at < 0 ? { away: -14_000, mothers: 500, from: '' } : { away: o!.line[at].born, mothers: at - 1, from: descent.regions[o!.line[at].c].name };
}
/** Where a line meets Priyanka's. */
function meets(o: Other | null, guess: number) {
  if (!o) return { meet: guess, back: 2000, where: '' };
  const { born, c } = o.line[o.at];
  return { meet: born, back: o.at, where: descent.regions[c].name };
}
function writeSteps(): Step[] {
  const { rows, siblings, children, line } = family!;
  const root = rows[0].members[0];
  const last = rowYears.length - 1;
  const cross = crossing(root.born)!;
  const brothers = (siblings ?? []).filter((p) => !p.female).length;
  const sisters = (siblings ?? []).length - brothers;
  const parents = rows[1].members.length;
  const now = population.years.indexOf(MAP_YEAR);
  const hexagonsOf = (country: number) => hexagons.filter((h) => h.country === country).length;
  uPlace.value.set(...layOver(mainlands, mapBox, room.width / room.height));
  const goal = earthly.at(mapStep).subarray(3 * lines.hexagon[lineOf(family!.id)]);
  const realHome = onEarth([goal[0], goal[1]]);
  const facts: Facts = {
    globe: wantsGlobe, aspect: room.width / room.height, world: mapBox, india: indiaBox, pair: pairBox, home: family!.places[0],
    real: { world: boxOnEarth(mainlands), india: boxOnEarth(shapes[INDIA]), home: realHome },
    shares: { land: shapes[INDIA].area / shapes.reduce((sum, o) => sum + o.area, 0), people: population.countries[INDIA].pop[now] / population.world[now] },
    hexagons: { india: hexagonsOf(INDIA), canada: hexagonsOf(CANADA) },
    left: (year) => linesLeft(year, joinsInOrder), alive: (year) => people.worldIn(year), evePlace: evePlace(), adamPlace: ADAM_PLACE,
    born: root.born, eveBorn: eve.born, rows: rowYears.length,
    youngest: (row) => rowYears[Math.min(row, last)].youngest,
    oldest: (row) => rowYears[Math.min(row, last)].oldest, middle: (row) => rowYears[Math.min(row, last)].middle,
    family: { brothers, sisters, children: children?.length ?? 0, all: 1 + parents + brothers + sisters + (children?.length ?? 0) + (family!.partner ? 1 : 0) },
    indians: population.countries[[...INDIANS][0]].pop[population.years.indexOf(MAP_YEAR)],
    humans: population.world[population.years.indexOf(MAP_YEAR)],
    mothers: line.length - 1,
    rosa: { born: people.person(ROSA).born, ...awayFrom(rosa, isAmerican), ...meets(rosa, -53_000) },
    joao: { born: people.person(JOAO).born, ...awayFrom(joao, isAmerican), ...meets(joao, -116_000) },
    americas: inAmericas,
    fathers: {
      rosa: awayFrom(paternal && paternal.three[1], isAmerican), joao: awayFrom(paternal && paternal.three[2], isAmerican),
      meet: paternal?.met.born ?? -53_000, stayed: paternal?.stayed ?? 0, left: (year) => linesLeft(year, leftOfFathers),
    },
    folded: folded && { places: folded.places, female: folded.who.female }, crossing: { back: cross.back, needed: 2 ** cross.back, alive: people.worldIn(cross.year) },
    lines: lines.count, neighbours: nearby.length,
    village: { women: COUPLES, ofAll: roles.ofAll.filter(Boolean).length, generations: GENERATIONS },
  };
  return script(facts);
}
/** The steps depend on the size of the page and on which relatives are known, so they are written again when those change. */
let written: { of: string; steps: Step[] } | null = null;
function theSteps(): Step[] {
  const of = [wantsGlobe, room.width, room.height, rowYears.length, family!.whole, !!rosa, !!joao, !!paternal, family!.children?.length, family!.siblings?.length].join();
  if (written?.of !== of) written = { of, steps: writeSteps() };
  return written.steps;
}
/** Going back is quicker than the first time. */
let backwards = false;
const seconds = () => (backwards ? Math.min(2.5, theSteps()[story!.at].seconds) : theSteps()[story!.at].seconds);

function currentShot(): Shot {
  const { at, t, from, via } = story!;
  const goal = theSteps()[at].shot;
  if (t >= 1) return goal;
  const gently = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
  if (via && from) return t < 0.5 ? blend(from, via, gently(2 * t)) : blend(via, goal, gently(2 * t - 1));
  // The climb keeps a steady pace.
  const eased = (at === CLIMBING || at === MOTHERS || at === SONS || at === SAMPLE || at === MERGING || at === TREE || at === NARROWING || at === ADAM) && !backwards ? lerp(t, t * t * (3 - 2 * t), 0.5) : gently(t);
  return blend(from ?? prologue(goal), goal, eased);
}

function tell(at: number) {
  if (!story || !family || at < 0 || at > LAST) return;
  held = false;
  if (fetching === 'failed') fetching = 'no';
  backwards = at < story.at;
  // What is about to go stays until the end of the way.
  limitRows(Math.max(upToRow, rowsIn(at)));
  const from = taken();
  // Back again by the same way.
  const via = Math.abs(at - story.at) === 1 ? theSteps()[Math.max(at, story.at)].via : undefined;
  // A turned view goes back the shorter way.
  const { turn } = theSteps()[at].shot;
  story = { at, from: { ...from, turn: turn + views.shortest(from.turn - turn) }, via, t: stillness.matches ? 1 : 0 };
  view = null;
  address(`step=${at + 1}`);
  dirty = true;
}
/** Set from outside the page, to look at one moment. */
let held = false;
function begin() {
  view = null;
  stop();
  climb = zoomGoal = null;
  choose(null);
  story = { at: 0, t: stillness.matches ? 1 : 0, from: null };
  document.body.classList.add('story');
  document.body.classList.remove('eve');
  if (!family || !same(family.id, PRIYANKA)) centre(PRIYANKA, true);
  else if (family.whole) prepare();
  address('step=1');
  route();
  resize();
}
function explore() {
  story = view = null;
  upToRow = Infinity;
  document.body.classList.remove('story');
  // The heading must have its size before the picture is fitted below it.
  $('#year').textContent = yearLabel(roundly(eve.born));
  $('#tale').innerHTML = said = '';
  zoom = 1;
  const { c, k, i } = PRIYANKA;
  address(`person=${c}.${k}.${i}&view=eve`);
  route();
  resize();
}

$('#next').addEventListener('click', () => (story!.at === LAST ? explore() : tell(story!.at + 1)));
$('#back').addEventListener('click', () => tell(story!.at - 1));
$('#skip').addEventListener('click', () => (story!.at === LAST ? tell(0) : explore()));
$('#story-open').addEventListener('click', begin);
/** A bead for each step, by chapter. Of the chapters that are not being told, only the first bead is shown, for all of it. */
const beads: HTMLButtonElement[] = [];
const chapters = CHAPTERS.map(({ title, from }, c) => {
  const to = CHAPTERS[c + 1]?.from ?? LAST + 1;
  const chapter = document.createElement('div');
  chapter.className = 'chapter';
  const button = (kind: string, label: string, step: number) => {
    const made = document.createElement('button');
    made.type = 'button';
    made.className = kind;
    made.ariaLabel = label;
    made.addEventListener('click', () => tell(step));
    chapter.append(made);
    return made;
  };
  const heading = button('title', `Chapter ${c + 1}: ${title}`, from);
  heading.title = title;
  heading.innerHTML = `${c + 1}<span> — ${title}</span>`;
  for (let i = from; i < to; i++) beads.push(button('bead', `Step ${i + 1} of ${LAST + 1}: ${title}`, i));
  $('#beads').append(chapter);
  return { chapter, from, to };
});

/** How many people were alive, which the lines do not show. */
function aliveThen(year: number): string {
  const n = Number(people.worldIn(year).toPrecision(year < people.firstEstimate ? 1 : 2));
  return `${year < people.firstEstimate ? 'very roughly' : 'about'} ${words(n)} people alive`;
}
/** What the widths of the lines mean, as wide as they are in the picture. */
function widthKey(hollow = false): string {
  const wide = (n: number) => Math.max(1, 2 * Math.sqrt(n) * lineWidth() * room.height);
  const parts = [1, 100, 1000, 5000].map((n) => `<span><i${hollow && n > 1 ? ' class="hollow"' : ''} style="width:${wide(n).toFixed(1)}px"></i>${count(n)}</span>`);
  return `<p class="key"><b>Lines merged into one${innerWidth > 760 ? ' (the paler, the less certain)' : ''}:</b>${parts.join('')}</p>`;
}

/** How to tell the two kinds of line apart. */
const SIDES_KEY = '<p class="key"><span><i style="width:3px"></i>through mothers</span><span><i class="hollow" style="width:6px"></i>through fathers</span></p>';

let said = '';
function writeStory() {
  const { at, t } = story!;
  const step = theSteps()[at];
  const climbing = at === CLIMBING && !backwards;
  const year = nextTelling ? tellings[nextTelling]!.eve.born : clamp(pose.cursor, eve.born, MAP_YEAR);
  const ending = at === MOTHERS && !backwards && t < 0.97;
  const counting = at === SAMPLE && !backwards && shot.map > 0.12;
  const rising = (at === NARROWING || at === ADAM) && !backwards && t < 0.97;
  const again = at === SIDES && !backwards && t < 0.6;
  const text = again ? AGAIN : counting ? sofar(inPicture()) : climbing && t < 0.97 ? onTheWay(year) : ending ? ENDING : step.text;
  const left = linesLeft(year, joinsInOrder);
  const back = Math.min(MAP_YEAR, shot.menTo);
  const [ofMen, ofWomen] = [leftOfFathers, joinsInOrder].map((joins) => linesLeft(back, joins));
  const note = at === CLIMBING ? `<strong>${yearLabel(roundly(year))}</strong><br><strong>${rough(left)}</strong> ${left === 1 ? 'line' : 'lines'} left<br>${aliveThen(year)}` : at === MOTHERS ? `<strong>${picture.left(shot.rows)}</strong> of ${COUPLES} maternal lines left` : counting ? `<strong>${count(Number(inPicture().toPrecision(1)))}</strong> people ${inPicture() < 1e6 ? 'in the picture' : 'in her hexagon'}` : rising ? `<strong>${yearLabel(roundly(back))}</strong><br><strong>${rough(ofMen)}</strong> paternal ${ofMen === 1 ? 'line' : 'lines'} left<br>${rough(ofWomen)} maternal ${ofWomen === 1 ? 'line' : 'lines'} left` : again ? '' : (step.note ?? '');
  // On phones there is room for it only where lines get thick.
  const key = at >= (innerWidth > 760 ? EVERYONE : BRIDGE) && at <= CLIMBING && (innerWidth > 760 || at !== AFRICA) ? widthKey() : at === FATHERS || at === OCEANS || at === LAST ? SIDES_KEY : at === NARROWING && !(rising && innerWidth <= 760) ? widthKey(true) : '';
  const tags = step.basis.map((b) => `<i class="basis ${b}">${BASIS[b]}</i>`).join('');
  const numbers = at === CLIMBING || at === MOTHERS || counting || rising;
  const html = `<p>${text}</p>${numbers || !note ? `<p class="note">${tags}</p>` : ''}${note ? `<p class="${numbers ? 'left' : 'note'}">${numbers ? '' : tags}${note}</p>` : ''}${key}`;
  if (html !== said) $('#tale').innerHTML = said = html;
  beads.forEach((bead, i) => bead.setAttribute('aria-current', String(i === at)));
  for (const { chapter, from, to } of chapters) chapter.classList.toggle('told', at >= from && at < to);
  $<HTMLButtonElement>('#back').disabled = at === 0;
  $('#next').textContent = at === LAST ? 'Explore the tree' : 'Next';
  $('#skip').textContent = at === LAST ? 'Start again' : 'Skip the story';

  used = [];
  const { line, rows, places } = family!;
  const root = rows[0].members[0];
  const arrived = t > 0.7;
  if (pose.family > 0.6 && pose.span < 230) nameFamily(root, pose.reach);
  if (shot.counts > 0.5) {
    rowYears.forEach(({ middle, oldest }, r) => {
      if (!r || r > 10 || oldest < pose.reach - 1) return;
      const n = rows[r].members.length;
      const [px, py] = chartSpot(placeIn(n - 1, n), middle);
      const words = `${count(2 ** r)}${['', ' parents', ' grandparents', ' great-grandparents'][r] ?? ''}`;
      name(px + 16 + words.length * 4, py - 8, words, '');
    });
  }
  if (shot.fold > 0.7 && folded) {
    const [px, py] = chartSpot(folded.x, folded.who.born);
    name(px, py - 42, `The same ${folded.who.female ? 'woman' : 'man'}, ${folded.places} times`, '', 'main', true);
  }
  if (pose.family > 0.1 && pose.family < 0.35 && arrived) {
    for (let i = 0; i < rows.length; i++) {
      const [px, py] = onLineSeen(i);
      if (i) name(px - 52, py - 9, i === 1 ? 'Her mother' : 'her mother', '');
      else name(px, py + 14, 'Priyanka', '', 'main', true);
    }
  }
  const pin = (place: [number, number], title: string, below = '', aside = 0) => {
    const [px, py] = mapSpot(place, MAP_YEAR);
    name(px + aside, py + Math.max(12, 3 + (UNDER / TALL) * lifeSize() * room.height / (view?.away ?? 1)), title, below, 'main pin', true);
  };
  if (shot.eve < 0.05 && shot.ring > 0.7 && (at < CLIMBING || arrived) && at >= SIZED) {
    if ((at < CROSSINGS || at > BRIDGE) && at !== SIDES) pin(places[0], 'Priyanka', at === ROSA_STEP ? `born ${Math.round(root.born)}, India` : '');
    const friends = [
      { friend: rosa, shown: pose.pair, called: 'Rosa', from: `born ${Math.round(people.person(ROSA).born)}, Peru`, step: ROSA_STEP, met: at === COUSINS ? 'Priyanka and Rosa' : 'Here they meet', on: at === MEETING || at === COUSINS },
      { friend: joao, shown: pose.third, called: 'João', from: `born ${Math.round(people.person(JOAO).born)}, Brazil`, step: JOAO_STEP, met: 'All three', on: at === COUSINS },
    ];
    for (const { friend, shown, called, from, step, met, on } of friends) {
      if (!friend || shown < 0.7) continue;
      // The two live close to each other.
      pin(friend.places[0], called, at === step ? from : '', pose.pair > 0.7 && pose.third > 0.7 ? (friend === rosa ? -24 : 26) : 0);
      if (!on || pose.tip > friend.line[friend.at].born) continue;
      const [mx, my] = onLineSeen(friend.ofRoot);
      name(mx + (innerWidth > 760 ? 96 : -76), my - 14, met, about(friend.line[friend.at].born), 'main', true);
    }
  }
  if (at === MERGING && shot.merge > 0.1 && line.length && rosa && joao) {
    const aside = innerWidth > 760 ? 52 : 40;
    const tell = (list: Someone[], places: [number, number][], year: number, side = 1, more = 0) => {
      const [px, py] = mapSpot(onRoute(list, places, year), year);
      name(px + side * (aside + more), py - 9, list === line && merged(year) > 1 ? `${merged(year)} lines` : '1 line', '', 'main', true);
    };
    // Below the first place where lines meet, and a little above each.
    const early = yearAt(heightAt(rosa.line[rosa.at].born) * 0.5);
    if (shot.merge < THICKEN + 0.05) {
      tell(line, family!.places, early);
      tell(rosa.line, rosa.places, early, -1);
      tell(joao.line, joao.places, early, -1);
    }
    for (const friend of [rosa, joao]) tell(line, family!.places, yearAt(heightAt(friend.line[friend.at].born) + 0.03 * pose.span), 1, innerWidth > 760 ? 46 : 14);
  }
  if (at === SIZED && arrived) middles.forEach((spot, c) => {
    const [px, py] = mapSpot(spot, MAP_YEAR);
    name(px, py - 10, continents[c], '', 'main');
  });
  const mark = (year: number, place: [number, number, number], title: string) => {
    const [px, py] = toScreen(...place);
    // Beside it if the words of the step are in the way.
    if (py - 62 < room.top - 12) name(px + (innerWidth > 760 ? 92 : 82), py - 17, title, about(year), 'main', true);
    else name(px, py - 62, title, about(year), 'main', true);
  };
  if (at < SIZED && at > PRIYANKA_STEP && arrived) pin([homeNow().x, homeNow().y], 'Priyanka', at === LAND ? 'India' : '');
  if (shot.first > 0) {
    const over = (place: [number, number], year: number, title: string, below: string) => {
      const [px, py] = mapSpot(place, year);
      const size = MARKED * lerp(1.1, NEARBY, 1 - smooth(Math.log(300), Math.log(1000), Math.log(pose.span)));
      name(px + size + 34, py - 0.6 * size - 9, title, below, 'main', true);
    };
    if (shot.first > 0.7) over(evePlace(), eve.born, 'Eve', '');
    if (shot.first > 1.7) over(ADAM_PLACE, ADAM_BORN.dot, 'Adam', '');
  }
  if (at === GRANDMOTHER && t > 0.8) {
    const [x, y] = evePlace();
    mark(eve.born, [(x - pose.centre[0]) * pose.map, heightOf(eve.born), -(y - pose.centre[1]) * pose.map], 'Eve');
  }
  if (at === CLIMBING && nextTelling) {
    const { born, place: [x, y] } = tellings[nextTelling]!.eve;
    mark(born, [(x - pose.centre[0]) * pose.map, heightOf(born), -(y - pose.centre[1]) * pose.map], 'One woman');
  } else if (at === CLIMBING && t >= 0.99) mark(eve.born, onLine(line.length - 1), 'One woman');
  else if (climbing && t > 0.04) {
    const mothers = reached();
    mark(line[mothers].born, onLine(mothers), `${count(mothers)} mothers back`);
  }
  if (shot.eve > 0.8 && eveFamily) {
    const [x, y] = evePlace();
    const spot = (aside: number, year: number) => toScreen((x - pose.centre[0]) * pose.map + aside * pose.chart, heightOf(year), -(y - pose.centre[1]) * pose.map);
    const [ex, ey] = spot(0, eve.born);
    name(ex + 92, ey - 17, 'Eve', about(eve.born), 'main', true);
    if (eveFamily.mother) {
      const [mx, my] = spot(0, eveFamily.mother.born);
      name(mx + 66, my - 9, 'Her mother', '', '', true);
    }
    eveFamily.daughters.forEach((who, i) => {
      const [dx, dy] = spot(i ? EVE_SIDE : -EVE_SIDE, who.born);
      name(dx + (i ? 72 : -72), dy - 9, 'Her daughter', '', '', true);
      const foot = room.bottom - 74;
      name(dx + (i ? 86 : -86), foot, i ? 'to most people' : 'to a smaller group', i ? 'Priyanka is one of them' : 'nearly all in Africa', '', true);
    });
  }
  if (shot.village > 0.8 && at >= BESIDE && at <= TALLY) {
    const spot = (founder: number) => {
      const { x, y, size } = picture.founder(founder);
      return [...framedSpot(theSteps()[BESIDE].shot, x, y), size];
    };
    const over = (founder: number, title: string, below = '', kind = 'main', aside = 0) => {
      const [px, py, size] = spot(founder);
      name(px + aside, py - OVER * size - (title && below ? 37 : 21), title, below, kind, true);
    };
    const wide = room.width > 800;
    if (at === TALLY && t > 0.6 && wide) roles.ofAll.forEach((all, f) => over(f, f === roles.eve ? 'Eve' : '', all ? 'everyone' : 'no one', f === roles.eve ? 'main' : ''));
    else over(roles.eve, 'Eve');
    if (at === SONS && t > 0.1) over(roles.neighbour, 'Neighbour', '', 'main', wide ? 0 : 28);
  }
  if (at === ADAM && t > 0.8) {
    const [ex, ey] = mapSpot(evePlace(), eve.born);
    name(ex + (innerWidth > 760 ? 92 : 46), ey - 17, 'Eve', innerWidth > 760 ? about(eve.born) : '', 'main', true);
    if (t > 0.97) {
      const [ax, ay] = mapSpot(ADAM_PLACE, ADAM_BORN.dot);
      name(ax + (innerWidth > 760 ? 98 : 60), ay - 17, 'Adam', innerWidth > 760 ? 'somewhere in Africa' : 'in Africa', 'main', true);
      if (paternal) {
        const [mx, my] = mapSpot(onRoute(paternal.three[0].line, paternal.three[0].places, paternal.met.born), paternal.met.born);
        name(mx + (innerWidth > 760 ? 96 : 72), my - 14, 'All three meet', innerWidth > 760 ? about(paternal.met.born) : '', 'main', true);
      }
    }
  }
  if (at === COUPLE && shot.couple > 0.8) {
    const spot = ([x, year]: readonly [number, number]) => {
      const [ax, ay] = ADAM_PLACE;
      return toScreen((ax - pose.centre[0]) * pose.map + x * pose.chart, heightOf(ADAM_BORN.dot + year), -(ay - pose.centre[1]) * pose.map);
    };
    const wide = innerWidth > 760;
    const { adam, partner, sons, granddaughter, last } = COUPLE_AT;
    const [ax, ay] = spot(adam);
    name(ax - 62, ay - 9, 'Adam', '', 'main', true);
    const [px, py] = spot(partner);
    if (wide) name(px + 84, py - 17, 'The mother', 'of his children', 'main', true);
    else name(px + 64, py - 38, 'The mother', '', 'main', true);
    const [sx] = spot(sons[0]);
    name(sx - (wide ? 92 : 0), room.bottom - (wide ? 74 : 40), 'Through sons', 'to every man alive today', '', true);
    const [gx, gy] = spot(granddaughter);
    if (wide) name(gx + 88, gy - 9, 'Only sons', 'her line ends', '', true);
    else {
      const [lx, ly] = spot(last[0]);
      name(lx + 14, ly + 22, 'Only sons', 'her line ends', '', true);
    }
  }
  names.done();
  // Seen from above there is no time axis; in the last picture everything happens within a lifetime.
  // On phones the numbers of ancestors need its place.
  rule(shot.tilt + (view?.tilt ?? 0) < 0.8 && shot.eve < 0.05 && shot.village < 0.05 && shot.couple < 0.05 && at !== AMONG && at !== SAMPLE && at !== SACRED && !(at === TREE && t < 0.9) && !(innerWidth <= 760 && shot.counts > 0.5));
}

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  if (story) {
    const narrow = innerWidth <= 760;
    const top = narrow ? $('#tale').getBoundingClientRect().top - 8 + TALE : 58;
    const bottom = innerHeight - (narrow ? 12 : 30);
    const left = narrow ? 0 : Math.max(330, Math.min(470, innerWidth * 0.31));
    room = { left, top, bottom, width: innerWidth - left - (narrow ? 0 : 20), height: bottom - top };
    doubling = Math.min(315, room.width * (narrow ? 0.3 : 0.23));
    chart();
    dirty = true;
    return;
  }
  const top = $('header').getBoundingClientRect().bottom + 6;
  let bottom = $('footer').getBoundingClientRect().top - 4;
  // On phones the caption needs a strip of its own.
  const caption = $('#caption');
  caption.style.bottom = innerWidth > 760 ? '' : `${innerHeight - bottom + 4}px`;
  if (innerWidth <= 760) bottom -= 62;
  $('#veil').style.height = `${top + 14}px`;
  room = { left: 0, top, bottom, width: innerWidth, height: bottom - top };
  doubling = Math.min(315, innerWidth * (innerWidth < 760 ? 0.3 : 0.23));
  bar.resize();
  chart();
  dirty = true;
}

// ---- Start ----

/** For checks from outside the page. */
Object.assign(window, {
  tree: {
    order: ORDER,
    state: () => ({
      fathers: !!paternal,
      story: story && { at: story.at, t: story.t }, rosa: rosa?.ofRoot, joao: joao?.ofRoot, eve: !!eveFamily,
      view: view && { ...view }, zoom, climb, playing, waiting, rows: family?.rows.map((r) => r.members.length), whole: family?.whole, mothers: family?.line.length,
      siblings: family?.siblings?.length, children: family?.children?.length, chosen: chosen && [chosen.c, chosen.k, chosen.i], meets: other?.ofRoot,
    }),
    /** Draws the story part of the way to a step, from the one before it. */
    still: (at: number, t: number) => {
      limitRows(rowsIn(at));
      story = { at, from: at ? theSteps()[at - 1].shot : null, via: theSteps()[at].via, t };
      backwards = dirty = false;
      held = true;
      view = null;
      draw();
    },
    /** Sets off for another step and stops at once, so that what is seen can be compared with the moment before. */
    leave: (at: number) => {
      tell(at);
      held = true;
      draw();
    },
    /** Any moment between the flat map and the globe. */
    roll: (to: number) => {
      rolled = to;
      wantsGlobe = to >= 0.5;
      draw();
    },
    globe: () => ({ ...globe, fitted }),
    /** Draws at once, so that the picture can be read from the canvas. */
    draw: () => draw(),
    /** What is in the middle of the picture now. */
    middle: () => views.middleOf(view ?? views.home(), pose),
    spots: () => spots.filter((s) => s.row < 4).map((s) => ({ row: s.row, at: chartSpot(s.x, s.who.born) })),
  },
});

{
  const asked = new URLSearchParams(location.hash.slice(1));
  const [c, k, i] = (asked.get('person') ?? '').split('.').map(Number);
  const there = i >= 0 && i < (people.births[c]?.[k] ?? 0);
  if (asked.has('globe')) {
    setGlobe(true);
    rolled = 1;
  }
  zoom = SCENES[asked.get('view') ?? ''] ?? 0;
  if (!there && !asked.has('view')) {
    const at = clamp(Math.round(Number(asked.get('step')) || 1) - 1, 0, LAST);
    story = { at, t: at || stillness.matches ? 1 : 0, from: null };
  }
  centre(there ? { c, k, i } : PRIYANKA, true);
}
setPlaying(false);
await document.fonts.load("780 40px 'Archivo Variable'").catch(() => {});
addEventListener('resize', resize);
$('#year').textContent = yearLabel(MAP_YEAR);
$('#life').textContent = $('#scale').textContent = '\u00a0';
$('#who strong').textContent = '\u00a0';
document.body.classList.toggle('story', !!story);
resize();

let before = performance.now();
/** Whether the page says that the paternal lines are on their way. */
let lacked = false;
function tick(time: number) {
  const dt = Math.min(0.1, (time - before) / 1000);
  before = time;
  if (story && story.at >= CLIMBING) void loadFathers();
  // The picture waits for the lines that are about to grow.
  const lacking = !!story && !!family && story.at >= FATHERS && !paternal;
  if (family && !waiting && lacking !== lacked) {
    lacked = lacking;
    $('#wait').hidden = !lacking;
  }
  if (lacked) {
    $('#wait').textContent = fetching === 'failed' ? 'The paternal lines could not be loaded. Go to another step to try again.' : 'Finding everyone’s fathers…';
  }
  if (story && family && story.t < 1 && !held && !lacking) {
    story.t = Math.min(1, story.t + dt / seconds());
    dirty = true;
  }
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
  if (rollOn(stillness.matches ? Infinity : dt)) dirty = true;
  change(dt);
  if (view && returning) {
    views.toward(view, 1 - Math.exp(-6 * dt));
    if (views.isHome(view)) [view, returning] = [null, false];
    dirty = true;
  }
  if (dirty) {
    dirty = false;
    if (story && family && story.t >= 1) limitRows(rowsIn(story.at));
    if (!story || family) draw();
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
