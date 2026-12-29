import { Countries } from '../../model/countries.ts';
import type { Population } from '../../model/data.ts';
import { buildMarks, type Region } from '../../model/marks.ts';
import { People, type PeopleFile } from '../../model/people.ts';
import { Stream } from '../../model/stream.ts';

export type Start = { people: PeopleFile; population: Pick<Population, 'years' | 'countries' | 'continents'>; order: number[] };

let build: ((region: Region) => ReturnType<typeof buildMarks>) | null = null;

addEventListener('message', ({ data }: MessageEvent<Start | Region>) => {
  if ('people' in data) {
    const people = new People(data.people);
    const stream = new Stream(people);
    const countries = new Countries(data.population, data.order);
    build = (region) => buildMarks(people, stream, countries, region);
    return;
  }
  const batch = build!(data);
  const { x, y, t, px, py, pt, years, look, cell, who } = batch;
  postMessage(batch, { transfer: [x, y, t, px, py, pt, years, look, cell, who].map((a) => a.buffer as ArrayBuffer) });
});
