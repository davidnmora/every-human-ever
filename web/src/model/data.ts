/** The exported files, parsed and checked. The format is described in data/FORMAT.md. */

export type Country = { code: string; name: string; continent: number; pop: number[] };

export type Population = {
  version: number;
  lastEstimate: number;
  years: number[];
  world: number[];
  continents: string[];
  countries: Country[];
  range: { years: number[]; low95: number[]; low80: number[]; high80: number[]; high95: number[] };
};

export type LayoutHead = {
  version: number;
  peoplePerHex: number;
  countries: string[];
  shades: number[];
  steps: number[];
  counts: number[];
  /** Length of the map at each step, for comparing positions between steps. */
  scales: number[];
  slots: number;
};

export type Layout = LayoutHead & {
  /** Country index of each slot. A slot is one hexagon followed for as long as it exists. */
  slotCountry: Uint16Array;
  /** One entry per time step. `slot` is ascending. */
  at: { slot: Uint16Array; q: Int16Array; r: Int16Array; fill: Uint8Array }[];
};

/** `fill` holds how full a hexagon is, in percent, plus 128 if it stands for the small populations of its continent. */
export const fullness = (fill: number) => (fill & 127) / 100;
export const isPooled = (fill: number) => fill >= 128;

export function parseLayout(head: LayoutHead, buffer: ArrayBuffer): Layout {
  const total = head.counts.reduce((a, b) => a + b, 0);
  if (head.version !== 2) throw new Error(`layout.json has version ${head.version}`);
  if (buffer.byteLength !== 2 * head.slots + 7 * total) throw new Error('layout.bin does not match layout.json');
  const slot = new Uint16Array(buffer, 2 * head.slots, total);
  const q = new Int16Array(buffer, 2 * (head.slots + total), total);
  const r = new Int16Array(buffer, 2 * (head.slots + 2 * total), total);
  const fill = new Uint8Array(buffer, 2 * (head.slots + 3 * total), total);
  let from = 0;
  const at = head.counts.map((n) => {
    const cut = <T extends Uint16Array | Int16Array | Uint8Array>(a: T) => a.subarray(from, from + n) as T;
    const step = { slot: cut(slot), q: cut(q), r: cut(r), fill: cut(fill) };
    from += n;
    return step;
  });
  return { ...head, slotCountry: new Uint16Array(buffer, 0, head.slots), at };
}

export async function gunzip(body: ReadableStream<Uint8Array<ArrayBuffer>>): Promise<ArrayBuffer> {
  return new Response(body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export async function load(base: string): Promise<{ population: Population; layout: Layout }> {
  const get = async (name: string) => {
    const response = await fetch(`${base}data/${name}`);
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    return response;
  };
  const [population, head, bytes] = await Promise.all([
    get('population.json').then((r) => r.json() as Promise<Population>),
    get('layout.json').then((r) => r.json() as Promise<LayoutHead>),
    get('layout.bin').then((r) => gunzip(r.body!)),
  ]);
  if (population.version !== 1) throw new Error(`population.json has version ${population.version}`);
  return { population, layout: parseLayout(head, bytes) };
}
