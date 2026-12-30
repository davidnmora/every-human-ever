/**
 * The map as a sheet that can be rolled up into a globe. Equal Earth keeps areas, and a globe whose radius is the unit of the
 * projection has the same area as the flat map. So hexagons and countries are as large on the globe as they are on the map.
 * The same is worked out in render/globe.ts.
 */

const [A1, A2, A3, A4] = [1.340264, -0.081106, 0.000893, 0.003796];
export const EQUAL_EARTH = [A1, A2, A3, A4] as const;
/** The projection's y at the North Pole. */
export const POLE = 1.3173627591574;
const ROOT3 = Math.sqrt(3);

type Pair = [number, number];
type Triple = [number, number, number];

const slope = (t: number) => {
  const [t2, t6] = [t * t, t ** 6];
  return A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2);
};
/** Longitude (from the middle of the map) and latitude, in radians, to a place in the projection. */
export function project(lon: number, lat: number): Pair {
  const t = Math.asin((ROOT3 / 2) * Math.sin(lat));
  const [t2, t6] = [t * t, t ** 6];
  return [(2 * lon * Math.cos(t)) / (ROOT3 * slope(t)), t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))];
}
/** The reverse. Places past the edge of the map go on around the globe. */
export function unproject(x: number, y: number): Pair {
  y = Math.min(POLE, Math.max(-POLE, y));
  let t = y / 1.25;
  for (let i = 0; i < 6; i++) {
    const [t2, t6] = [t * t, t ** 6];
    t -= (t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2)) - y) / slope(t);
  }
  return [(x * ROOT3 * slope(t)) / (2 * Math.cos(t)), Math.asin(Math.min(1, Math.max(-1, (2 / ROOT3) * Math.sin(t))))];
}

export type Globe = {
  /** Where the origin of the projection is on the map, and the radius: the size of its unit. */
  origin: Pair;
  radius: number;
  /** 0: flat, 1: a globe. */
  round: number;
  /** The place where the sheet stays put, and lies level: on the map, and its longitude and latitude. */
  top: Pair;
  spin: Pair;
  /** What heights above the map are multiplied by on the full globe. */
  rise: number;
};
export const flat = (): Globe => ({ origin: [0, 0], radius: 1, round: 0, top: [0, 0], spin: [0, 0], rise: 1 });

/** Puts a longitude and latitude, or a place on the map, on top. */
export function spinTo(globe: Globe, lon: number, lat: number) {
  const [x, y] = project(lon, lat);
  globe.spin = [lon, lat];
  globe.top = [globe.origin[0] + x * globe.radius, globe.origin[1] + y * globe.radius];
}
export function topAt(globe: Globe, x: number, y: number) {
  globe.top = [x, y];
  globe.spin = unproject((x - globe.origin[0]) / globe.radius, (y - globe.origin[1]) / globe.radius);
}

/** Where a place at some height above the map goes, and which way is up there. */
export function curl(globe: Globe, [x, y, height]: Triple, round = globe.round): { at: Triple; up: Triple } {
  if (round <= 0) return { at: [x, y, height], up: [0, 0, 1] };
  const { origin, radius, top, spin, rise } = globe;
  const [lon, lat] = unproject((x - origin[0]) / radius, (y - origin[1]) / radius);
  const [a, b, c] = [round * (lon - spin[0]), round * lat, round * spin[1]];
  const [north, out] = [Math.sin(b), Math.cos(a) * Math.cos(b)];
  const up: Triple = [Math.sin(a) * Math.cos(b), Math.cos(c) * north - Math.sin(c) * out, Math.sin(c) * north + Math.cos(c) * out];
  const r = radius / round;
  // Rolled out, the sphere would be a map with even degrees. What it differs from ours goes away as the globe closes.
  const rest = 1 - round;
  const high = height * (1 + (rise - 1) * round);
  return {
    at: [
      top[0] + r * up[0] + rest * (x - top[0] - radius * (lon - spin[0])) + up[0] * high,
      top[1] + r * up[1] + rest * (y - top[1] - radius * (lat - spin[1])) + up[1] * high,
      r * (up[2] - 1) + up[2] * high,
    ],
    up,
  };
}

/** The place on the map that is seen at a point straight above the full globe, or null beside it. */
export function seenAt(globe: Globe, x: number, y: number): Pair | null {
  const { origin, radius, top, spin } = globe;
  const [u, v] = [(x - top[0]) / radius, (y - top[1]) / radius];
  const w2 = 1 - u * u - v * v;
  if (w2 < 0) return null;
  const [c, w] = [spin[1], Math.sqrt(w2)];
  const north = Math.cos(c) * v + Math.sin(c) * w;
  let lon = spin[0] + Math.atan2(u, Math.cos(c) * w - Math.sin(c) * v);
  lon -= 2 * Math.PI * Math.round(lon / (2 * Math.PI));
  const [px, py] = project(lon, Math.asin(Math.min(1, Math.max(-1, north))));
  return [origin[0] + px * radius, origin[1] + py * radius];
}
