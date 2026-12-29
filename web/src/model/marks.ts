import { CORNER, INSIDE } from './hilbert.ts';
import { TEN } from './people.ts';

/** Calls `emit` once, in order, with every mark that may touch the box within the unit cube of a period. */
export function marksIn(n: number, level: number, box: number[], emit: (mark: number) => void) {
  const perMark = TEN[level] / n;
  const lastMark = Math.ceil(n / TEN[level]) - 1;
  let next = 0;
  const visit = (state: number, f: number, share: number, x: number, y: number, z: number, size: number) => {
    if (x > box[1] || x + size < box[0] || y > box[3] || y + size < box[2] || z > box[5] || z + size < box[4]) return;
    const inside =
      x >= box[0] && x + size <= box[1] && y >= box[2] && y + size <= box[3] && z >= box[4] && z + size <= box[5];
    if (inside || share <= perMark) {
      const last = Math.min(lastMark, Math.ceil((f + share) / perMark - 1e-9) - 1);
      for (let mark = Math.max(next, Math.floor(f / perMark + 1e-9)); mark <= last; mark++) emit(mark);
      next = Math.max(next, last + 1);
      return;
    }
    const half = size / 2;
    for (let w = 0; w < 8; w++) {
      const corner = CORNER[state * 8 + w];
      visit(
        INSIDE[state * 8 + w], f + (w * share) / 8, share / 8,
        x + (corner & 1 ? half : 0), y + (corner & 2 ? half : 0), z + (corner & 4 ? half : 0), half,
      );
    }
  };
  visit(0, 0, 1, 0, 0, 0, 1);
}
