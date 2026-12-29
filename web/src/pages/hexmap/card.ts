import type { Catastrophe } from '../../model/events.ts';
import { people, yearLabel } from '../../model/format.ts';

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
/** Time to move the mouse from a marker into its card. */
const GRACE = 260;

/** What an event was, in a card above its marker. It floats over the map, which stays where it is. */
export class EventCard {
  event: Catastrophe | null = null;
  private readonly root = $('#event');
  private readonly within: (event: Catastrophe, year: number) => number;
  private closing = 0;

  /** `within` gives the people living in an event's region in a year. */
  constructor(within: (event: Catastrophe, year: number) => number) {
    this.within = within;
    this.root.addEventListener('pointerenter', () => clearTimeout(this.closing));
    this.root.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && this.leave());
    this.root.addEventListener('focusin', () => clearTimeout(this.closing));
    this.root.addEventListener('focusout', () => this.leave());
    $('#event-close').addEventListener('click', () => this.hide());
  }

  hide() {
    clearTimeout(this.closing);
    this.event = null;
    this.root.hidden = true;
  }

  /** Hide in a moment, unless the pointer or the focus arrives in the card first. */
  leave() {
    clearTimeout(this.closing);
    this.closing = window.setTimeout(() => !this.root.contains(document.activeElement) && this.hide(), GRACE);
  }

  show(e: Catastrophe, marker: DOMRect) {
    clearTimeout(this.closing);
    if (e !== this.event) this.write(e);
    this.event = e;
    this.root.hidden = false;
    // On phones it covers the list below the map, never the map, and scrolls if that is not enough.
    const list = $('#ranking').getBoundingClientRect();
    this.root.style.maxHeight = list.height ? `${marker.top - list.top}px` : '';
    this.root.scrollTop = 0;
    const { offsetWidth: w, offsetHeight: h } = this.root;
    const x = Math.min(innerWidth - w - 10, Math.max(10, marker.left + marker.width / 2 - w / 2));
    this.root.style.left = `${x}px`;
    this.root.style.top = `${Math.max(10, marker.top - h - 6)}px`;
  }

  private write(e: Catastrophe) {
    const [before, after] = [this.within(e, e.from), this.within(e, e.to)];
    $('#event h2').textContent = e.name;
    $('#event-when').textContent = `${e.when} AD`;
    $('#event-toll').textContent = e.toll;
    $('#event-data').textContent = e.visible
      ? `On this map, the population of ${e.region} falls from ${people(before)} in ${yearLabel(e.from)} to ${people(after)} in ${yearLabel(e.to)}.`
      : e.why!;
    $('#event-sources').replaceChildren(
      ...e.sources.flatMap(({ label, url }, i) => {
        const link = document.createElement('a');
        link.textContent = label;
        link.href = url;
        return i ? [', ', link] : ['Source: ', link];
      }),
    );
    // One small hexagon per million, pale for those gone.
    const [total, left] = [Math.round(before / 1e6), Math.round(after / 1e6)];
    const tally = $('#event-tally');
    tally.hidden = !e.visible || total > 110;
    if (!tally.hidden) tally.replaceChildren(...Array.from({ length: total }, (_, i) => document.createElement(i < left ? 'b' : 'i')));
  }
}
