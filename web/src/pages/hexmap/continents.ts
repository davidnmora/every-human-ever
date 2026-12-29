import { people, short } from '../../model/format.ts';
import { CONTINENTS } from '../../render/palette.ts';

const PADDING = 7;
/** A name on its own may come closer to the edges. */
const TIGHT = 3;
const GAP = 2;
/** Shorter forms, longest first, for when the name does not fit. */
const SHORTER: Record<string, string[]> = {
  Africa: ['Afr.'],
  Europe: ['Eur.'],
  'North America': ['N. America', 'N. Am.', 'NA'],
  'South America': ['S. America', 'S. Am.', 'SA'],
  Oceania: ['Oc.'],
};
/** As on a map: west to east, and north before south. */
const ORDER = ['North America', 'South America', 'Europe', 'Africa', 'Asia', 'Oceania'];
/** Colours on which dark text reads better than light. */
const DARK_TEXT = new Set(['Asia', 'South America']);

type Part = { name: string; names: string[]; root: HTMLElement; label: HTMLElement; amount: HTMLElement; shown: string };

/** Everyone alive, as one bar split by continent. It is also the key to the map's colours. */
export class ContinentBar {
  private readonly root: HTMLElement;
  private readonly parts: Part[];
  private readonly pen = document.createElement('canvas').getContext('2d')!;
  private readonly widths = new Map<string, number>();
  private width = 0;

  constructor(root: HTMLElement, names: string[]) {
    this.root = root;
    this.parts = names.map((name, c) => {
      const part = document.createElement('li');
      const label = document.createElement('b');
      const amount = document.createElement('span');
      part.style.background = CONTINENTS[c];
      part.classList.toggle('dark', DARK_TEXT.has(name));
      part.append(label, amount);
      return { name, names: [name, ...(SHORTER[name] ?? [])], root: part, label, amount, shown: '' };
    });
    root.append(...[...this.parts].sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name)).map((part) => part.root));
  }

  /** Call when the space for the bar has changed, and once the font has loaded. */
  resize() {
    this.width = this.root.clientWidth;
    this.widths.clear();
  }

  /** `sizes` sets the widths and may lie between two steps; `counts` is what the labels say. */
  set(sizes: number[], counts: number[]) {
    const total = sizes.reduce((a, b) => a + b, 0);
    const room = this.width - GAP * (sizes.length - 1);
    this.parts.forEach((part, c) => {
      const width = (sizes[c] / total) * room;
      part.root.style.width = `${width.toFixed(2)}px`;
      const [name, amount] = this.fit(part.names, short(counts[c]), width);
      const shown = `${name}|${amount}|${counts[c]}`;
      if (shown === part.shown) return;
      part.shown = shown;
      part.label.textContent = name;
      part.amount.textContent = amount;
      part.root.title = `${part.name}: ${people(counts[c])}`;
      part.root.ariaLabel = part.root.title;
    });
  }

  /** The fullest label that fits: a name with its count if any form allows it, then a name alone, then nothing. */
  private fit(names: string[], amount: string, width: number): [name: string, amount: string] {
    const both = names.find((name) => this.measure(name, 680) + 6 + this.measure(amount, 400) <= width - 2 * PADDING);
    if (both) return [both, amount];
    return [names.find((name) => this.measure(name, 680) <= width - 2 * TIGHT) ?? '', ''];
  }

  private measure(text: string, weight: number): number {
    const key = `${weight} ${text}`;
    let width = this.widths.get(key);
    if (width === undefined) {
      const { fontSize, fontFamily } = getComputedStyle(this.root);
      this.pen.font = `${weight} ${fontSize} ${fontFamily}`;
      width = this.pen.measureText(text).width + 1;
      this.widths.set(key, width);
    }
    return width;
  }
}
