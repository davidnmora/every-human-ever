/** Pointy-top hexagons with circumradius 1, y up. */
export const SQRT3 = Math.sqrt(3);

export const hexX = (q: number, r: number) => SQRT3 * (q + r / 2);
export const hexY = (r: number) => -1.5 * r;

export function nearestHex(x: number, y: number): [q: number, r: number] {
  const r = -y / 1.5;
  const q = x / SQRT3 - r / 2;
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return [rq, rr];
}

export const cellKey = (q: number, r: number) => (q + 1024) * 2048 + r + 1024;
