import type { Catastrophe } from '../../model/events.ts';
import type { Timeline } from './timeline.ts';

const SPACING = 12;

type Item = { event: Catastrophe; root: HTMLButtonElement; name: HTMLElement; span: HTMLElement; width: number };

/** The row of events above the chart. Solid markers show in the data, hollow ones do not. */
export class Markers {
  private readonly items: Item[];
  private readonly row: HTMLElement;
  private readonly timeline: Timeline;

  constructor(row: HTMLElement, timeline: Timeline, events: Catastrophe[], on: { pick: (event: Catastrophe, touch: boolean) => void; enter: (event: Catastrophe) => void; leave: () => void }) {
    this.row = row;
    this.timeline = timeline;
    this.items = events.map((event) => {
      const root = document.createElement('button');
      root.type = 'button';
      root.className = event.visible ? 'marker' : 'marker hollow';
      root.ariaLabel = `${event.name}, ${event.when} AD`;
      const text = document.createElement('span');
      text.textContent = event.short ?? event.name;
      root.append(document.createElement('i'), text);
      let touch = false;
      root.addEventListener('pointerdown', (e) => (touch = e.pointerType !== 'mouse'));
      root.addEventListener('click', () => on.pick(event, touch));
      root.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && on.enter(event));
      root.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && on.leave());
      root.addEventListener('focus', () => root.matches(':focus-visible') && on.enter(event));
      root.addEventListener('blur', () => on.leave());
      const span = document.createElement('div');
      span.className = 'span';
      span.hidden = true;
      row.append(span, root);
      return { event, root, name: text, span, width: 0 };
    });
  }

  select(event: Catastrophe | null) {
    for (const item of this.items) {
      const on = item.event === event;
      item.root.setAttribute('aria-pressed', String(on));
      item.span.hidden = !on;
    }
  }

  /** Where an event's marker is on the screen, also if there was no room to show it. */
  place(event: Catastrophe): DOMRect {
    const { root } = this.items.find((item) => item.event === event)!;
    const row = this.row.getBoundingClientRect();
    return new DOMRect(row.left + parseFloat(root.style.left) - 8, row.top, 16, row.height);
  }

  layout() {
    const width = this.row.clientWidth;
    const x = (year: number) => this.timeline.share(this.timeline.position(year)) * width;
    const placed: { at: number; item: Item }[] = [];
    // The most important events claim their place first; the rest are dropped where there is no room. The arrows in
    // the caption still reach them.
    for (const item of [...this.items].sort((a, b) => a.event.rank - b.event.rank)) {
      const { start, end } = item.event;
      const at = Math.min(width - 6, Math.max(6, (x(start) + x(end)) / 2));
      item.root.style.left = `${at}px`;
      item.span.style.left = `${x(start)}px`;
      item.span.style.width = `${Math.max(2, x(end) - x(start))}px`;
      item.root.hidden = placed.some((p) => Math.abs(p.at - at) < SPACING);
      if (!item.root.hidden) placed.push({ at, item });
    }
    // Names stand above the markers: centred, or to one side where that is what fits.
    const taken: [number, number][] = [];
    for (const { at, item } of placed) {
      item.width ||= item.name.offsetWidth;
      const w = item.width;
      const [centred, before, after] = [at - w / 2, at - w + 6, at - 6];
      const start = (item.event.nameBefore ? [before, centred, after] : [centred, before, after]).find(
        (from) => from >= 0 && from + w <= width && taken.every(([a, b]) => from > b + 12 || from + w < a - 12),
      );
      item.name.style.visibility = start === undefined ? 'hidden' : 'visible';
      if (start === undefined) continue;
      item.name.style.left = `${start - at + 8}px`;
      taken.push([start, start + w]);
    }
  }
}
