import { MAP_YEAR } from './places.ts';

/**
 * How high a year stands above today, in years as they are near today. Going up, years get closer together:
 * `bend` is how many years back it takes for them to be half as far apart. So all of time fits in one picture without
 * squeezing it, and a line keeps its shape while the camera moves away.
 */
export const BEND = 150;
/** So large that a few thousand years are evenly spaced: for the family tree. */
export const EVEN = 1e7;

/** The same is worked out in render/strokes.ts. Before today and after it, the axis goes on without a corner. */
export const heightAt = (year: number, bend = BEND) => {
  const ago = MAP_YEAR - year;
  return ago <= 0 ? ago : bend * Math.log1p(ago / bend);
};
export const yearAt = (height: number, bend = BEND) => MAP_YEAR - (height <= 0 ? height : bend * Math.expm1(height / bend));
/** Height of one year at a time, next to one of today. */
export const yearHeight = (year: number, bend = BEND) => 1 / (1 + Math.max(0, MAP_YEAR - year) / bend);

/** How far a year is on the way from one to another, by height: lines are straight between their places. */
export function share(from: number, to: number, year: number): number {
  const [a, b] = [heightAt(from), heightAt(to)];
  return a === b ? 0 : (heightAt(year) - a) / (b - a);
}
