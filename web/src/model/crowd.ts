/**
 * A million people in a hexagon. They stand on a grid of rings around the middle, whose corners are the hexagon's. 577 rings
 * have room for 1,000,519, so 519 places near the corners of the last ring stay empty and exactly a million are left.
 * The shader in render/crowd.ts follows the same rules; what is here is for the page and for the tests.
 */
export const RINGS = 577;
/** Distance between two people, where a hexagon has radius 1. The rest is a path along its edge, so nobody stands in the next one. */
export const SPACE = 1 / (RINGS + 2.5);
/** Height of a figure, in spaces. */
export const HEIGHT = 0.95;
/** In the last ring, places so close to a corner are empty ... */
const CUT = 43;

/** Whether someone stands `a` places up and `b` to the upper right of the middle. */
export function stands(a: number, b: number): boolean {
  const c = -a - b;
  const ring = Math.max(Math.abs(a), Math.abs(b), Math.abs(c));
  if (ring < RINGS) return true;
  if (ring > RINGS || Math.min(Math.abs(a), Math.abs(b), Math.abs(c)) > CUT) return ring === RINGS;
  // ... except for three of them.
  return (a === RINGS && b === -CUT) || (b === RINGS && c === -CUT) || (c === RINGS && a === -CUT);
}

/** People on a piece of ground of so many square units of the map, if all of it is hexagons. */
export const peopleOn = (area: number) => area / (SPACE * SPACE * Math.sqrt(0.75));
