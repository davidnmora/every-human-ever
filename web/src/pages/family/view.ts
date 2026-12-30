import * as THREE from 'three';

/**
 * The reader's own camera: how far it has moved from where the picture is taken. The middle of the picture is `x`, `y` and
 * `z` away from the usual one, in scene units; `away` is its distance, where 1 is the usual one; turn and tilt are added.
 */
export type View = { x: number; y: number; z: number; away: number; turn: number; tilt: number };
export const home = (): View => ({ x: 0, y: 0, z: 0, away: 1, turn: 0, tilt: 0 });

/** What a scene shows, as far as the camera needs it: the middle on the map, scales, and what is at height 0. */
export type Scene = { centre: [number, number]; map: number; foot: number; tall: number };
/** Turn and tilt of the picture itself. */
export type Angles = [turn: number, tilt: number];
export type Bounds = { x: [number, number]; y: [number, number]; z: [number, number]; away: [number, number] };

const clamp = (v: number, [a, b]: [number, number]) => Math.min(b, Math.max(a, v));
/** The same direction, by the shorter way round. */
export const shortest = (angle: number) => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));

/** The place in the scene (map x, map y and height) in the middle of the picture. */
export function middleOf(view: View, scene: Scene): { x: number; y: number; height: number } {
  return {
    x: scene.centre[0] + view.x / scene.map,
    y: scene.centre[1] - view.z / scene.map,
    height: scene.foot + (0.5 + view.y) / scene.tall,
  };
}

/** Keeps the camera at the same place, distance and direction while the scene behind it goes on from one moment to the next. */
export function keep(view: View, before: Scene, now: Scene, [turn, tilt]: Angles, [newTurn, newTilt]: Angles) {
  const { x, y, height } = middleOf(view, before);
  view.x = (x - now.centre[0]) * now.map;
  view.z = (now.centre[1] - y) * now.map;
  view.y = (height - now.foot) * now.tall - 0.5;
  view.away *= now.tall / before.tall;
  view.turn += turn - newTurn;
  view.tilt += tilt - newTilt;
}

/** From this tilt on, what is seen is the map more than what stands on it. */
const ABOVE = 0.9;
const [right, up] = [new THREE.Vector3(), new THREE.Vector3()];
/** Moves the middle of the picture to the right and up, as seen on the screen. */
function shift(view: View, [turn, tilt]: Angles, across: number, high: number) {
  const [a, b] = [turn + view.turn, tilt + view.tilt];
  right.set(Math.cos(a), 0, -Math.sin(a));
  up.set(-Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b));
  // Seen from above, the picture is the ground. The middle stays on it, or one could not come close to the people there.
  if (b > ABOVE) up.set(-Math.sin(a) / Math.sin(b), 0, -Math.cos(a) / Math.sin(b));
  view.x += right.x * across + up.x * high;
  view.y += up.y * high;
  view.z += right.z * across + up.z * high;
}

/** Drags the picture by some pixels; `height` is that of the picture. */
export const pan = (view: View, angles: Angles, dx: number, dy: number, height: number) =>
  shift(view, angles, (-dx * view.away) / height, (dy * view.away) / height);
/** Changes the distance; what is `px`, `py` pixels from the middle of the picture stays there. */
export function zoom(view: View, angles: Angles, by: number, px: number, py: number, height: number, bounds: Bounds) {
  const to = clamp(view.away * by, bounds.away);
  const left = view.away - to;
  shift(view, angles, (px * left) / height, (-py * left) / height);
  view.away = to;
}
/** From level, or as low as given, to nearly straight down. */
export function turn(view: View, [, tilt]: Angles, by: number, up: number, lowest = 0) {
  view.turn += by;
  view.tilt = clamp(tilt + view.tilt + up, [lowest, 1.5]) - tilt;
}
export function limit(view: View, bounds: Bounds) {
  view.x = clamp(view.x, bounds.x);
  view.y = clamp(view.y, bounds.y);
  view.z = clamp(view.z, bounds.z);
}

/** Part of the way back to the picture as it was taken. */
export function toward(view: View, part: number) {
  const rest = 1 - part;
  view.turn = shortest(view.turn);
  for (const key of ['x', 'y', 'z', 'turn', 'tilt'] as const) view[key] *= rest;
  view.away **= rest;
}
export const isHome = ({ x, y, z, away, turn, tilt }: View) =>
  Math.hypot(x, y, z) < 0.001 * away && Math.abs(Math.log(away)) < 0.002 && Math.abs(shortest(turn)) + Math.abs(tilt) < 0.002;
