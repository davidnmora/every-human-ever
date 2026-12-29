/**
 * A Hilbert curve through a unit cube. Neighbours on the curve are neighbours in space, so any run of people in a
 * list is a compact clump, and a clump of ten splits into ten smaller ones close by.
 * After C. Hamilton, "Compact Hilbert Indices" (2006). A state is an entry corner and a direction.
 */
const rotate = (v: number, by: number) => ((v << by) | (v >> (3 - by))) & 7;
const gray = (i: number) => i ^ (i >> 1);
const ones = (i: number): number => (i & 1 ? 1 + ones(i >> 1) : 0);
const entry = (w: number) => (w === 0 ? 0 : gray(2 * Math.floor((w - 1) / 2)));
const turn = (w: number) => (w === 0 ? 0 : ones(w % 2 ? w : w - 1) % 3);

/** For state * 8 + which eighth of the curve: the corner of the cube it fills (bits x, y, z), and the state inside. */
export const CORNER = new Uint8Array(24 * 8);
export const INSIDE = new Uint8Array(24 * 8);
for (let state = 0; state < 24; state++) {
  const [e, d] = [state & 7, state >> 3];
  const by = (d + 1) % 3;
  for (let w = 0; w < 8; w++) {
    CORNER[state * 8 + w] = rotate(gray(w), by) ^ e;
    INSIDE[state * 8 + w] = (e ^ rotate(entry(w), by)) | (((d + turn(w) + 1) % 3) << 3);
  }
}

/** The point a share `f` of the way along the curve, to within 2^-depth. Writes x, y, z into `out`. */
export function alongCurve(f: number, depth: number, out: Float64Array) {
  let [state, x, y, z, size] = [0, 0, 0, 0, 1];
  for (let i = 0; i < depth; i++) {
    f *= 8;
    const w = Math.min(7, Math.floor(f));
    f -= w;
    size /= 2;
    const corner = CORNER[state * 8 + w];
    if (corner & 1) x += size;
    if (corner & 2) y += size;
    if (corner & 4) z += size;
    state = INSIDE[state * 8 + w];
  }
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return size;
}
