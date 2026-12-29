import type { Population } from './data.ts';

/** A sudden mass death marked on the timeline. Every figure in `toll` is stated on one of the `sources`. */
export type Catastrophe = {
  name: string;
  /** Shorter name for the timeline. */
  short?: string;
  when: string;
  start: number;
  end: number;
  /** Time steps compared on the map: the last before and the first after. */
  from: number;
  to: number;
  continents?: string[];
  countries?: string[];
  /** The place, as in "the population of ...". */
  region: string;
  toll: string;
  /** Whether the place loses people between `from` and `to` in our data. */
  visible: boolean;
  /** For events that are not visible: why not. */
  why?: string;
  /** Playback stops here for a moment. */
  stop?: boolean;
  /** Which marker wins where there is not room for all. 1 is first. */
  rank: number;
  /** Put the name to the left of the marker, to leave room for the next one. */
  nameBefore?: boolean;
  sources: { label: string; url: string }[];
};

const wiki = (page: string, label = 'Wikipedia') => ({ label, url: `https://en.wikipedia.org/wiki/${page}` });

export const CATASTROPHES: Catastrophe[] = [
  {
    name: 'Antonine Plague', when: '165 to 180', start: 165, end: 180, from: 100, to: 200,
    continents: ['Europe'], region: 'Europe',
    toll: 'Probably smallpox. Most estimates put the dead at 5 to 10 million, around a tenth of the Roman Empire, but they range from 2% to a third.',
    visible: false, why: 'It does not show on this map: the source has Europe growing slowly through the second century.',
    rank: 12, sources: [wiki('Antonine_Plague')],
  },
  {
    name: 'Fall of Han China', when: '184 to 280', start: 184, end: 280, from: 200, to: 300,
    countries: ['CHN'], region: 'China',
    toll: 'Rebellion, war, famine and epidemics. The census counted 56 million people under the Han and 16 million in 280. Much of that gap is people the state could no longer count, so there is no reliable death toll.',
    visible: true, stop: true, rank: 4, sources: [wiki('Three_Kingdoms#Population')],
  },
  {
    name: 'Plague of Justinian', when: 'from 541', start: 541, end: 600, from: 500, to: 600,
    continents: ['Europe'], region: 'Europe',
    toll: 'The first known bubonic plague pandemic. It is often said to have killed a third to half of the Mediterranean world. A 2019 study found no evidence for a toll that high.',
    visible: true, rank: 6,
    sources: [{ label: 'Max Planck Institute', url: 'https://www.shh.mpg.de/1577479/justinianic-plague' }],
  },
  {
    name: 'An Lushan rebellion', when: '755 to 763', start: 755, end: 763, from: 700, to: 800,
    countries: ['CHN'], region: 'China',
    toll: 'Civil war in Tang China. The census recorded 36 million fewer people afterwards, partly because the count itself broke down. A later estimate of the dead is 13 million.',
    visible: true, rank: 7, sources: [wiki('An_Lushan_rebellion')],
  },
  {
    name: 'Mongol conquests', when: '1206 to 1279', start: 1206, end: 1279, from: 1200, to: 1300,
    countries: ['CHN', 'IRN', 'IRQ'], region: 'China, Iran and Iraq',
    toll: 'Often put at 40 to 60 million dead, but that figure rests on weak evidence. Historians agree on millions, and disagree on how much of China’s decline was death and how much was poor counting.',
    visible: true, stop: true, rank: 5, sources: [wiki('Destruction_under_the_Mongol_Empire')],
  },
  {
    name: 'Black Death', when: '1346 to 1353', start: 1346, end: 1353, from: 1300, to: 1400,
    continents: ['Europe'], region: 'Europe',
    toll: 'Bubonic plague killed up to 50 million people in Europe, 30% to 60% of everyone there, and many more in the Middle East and North Africa.',
    visible: true, stop: true, rank: 1, nameBefore: true,
    sources: [{ label: 'Our World in Data', url: 'https://ourworldindata.org/historical-pandemics' }, wiki('Black_Death')],
  },
  {
    name: 'Colonisation of the Americas', short: 'Americas after 1492', when: '1492 to 1600', start: 1492, end: 1600, from: 1500, to: 1600,
    continents: ['North America', 'South America'], region: 'the Americas',
    toll: 'Diseases brought by Europeans, with war, enslavement and famine, killed about 90% of Indigenous people within a century. One study puts the population before 1492 at 60 million, within a range of 45 to 78 million.',
    visible: true, stop: true, rank: 2,
    sources: [{ label: 'Koch and others, 2019', url: 'https://eprints.whiterose.ac.uk/id/eprint/154711/' }],
  },
  {
    name: 'Fall of the Ming', when: '1618 to 1683', start: 1618, end: 1683, from: 1600, to: 1700,
    countries: ['CHN'], region: 'China',
    toll: 'War, famine and epidemics as the Qing replaced the Ming. An estimated 25 million people died.',
    visible: false, why: 'It does not show as a fall on this map, because the steps here are a century apart. China barely grows between 1600 and 1700.',
    rank: 9, sources: [wiki('Transition_from_Ming_to_Qing')],
  },
  {
    name: 'Taiping Rebellion', when: '1850 to 1864', start: 1850, end: 1864, from: 1850, to: 1870,
    countries: ['CHN'], region: 'China',
    toll: 'One of the deadliest civil wars in history. The usual figure is 20 million dead, 5% to 10% of China’s people. Some estimates are higher.',
    visible: true, stop: true, rank: 3,
    sources: [{ label: 'JSTOR Daily', url: 'https://daily.jstor.org/taiping-chinas-nineteenth-century-civil-war' }],
  },
  {
    name: 'Famines in India and China', short: 'Famines of the 1870s', when: '1876 to 1879', start: 1876, end: 1879, from: 1870, to: 1880,
    countries: ['CHN', 'IND'], region: 'India and China',
    toll: 'Drought, made far worse in India by British policy, killed 5.6 to 9.6 million people there and 9.5 to 13 million in northern China.',
    visible: false, why: 'They do not show on this map: the source has both countries growing slowly through the 1870s.',
    rank: 11, sources: [wiki('Great_Famine_of_1876–1878', 'Wikipedia on India'), wiki('Northern_Chinese_Famine_of_1876–1879', 'on China')],
  },
  {
    name: 'First World War and 1918 flu', short: 'First World War, 1918 flu', when: '1914 to 1920', start: 1914, end: 1920, from: 1910, to: 1920,
    continents: ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'], region: 'the world',
    toll: 'The war killed roughly 15 to 22 million people. The flu that followed killed between 17 and 50 million, and by the highest estimate 100 million.',
    visible: false, why: 'They hardly show on this map. The source fills these years with smooth curves, so the flu is missing from it. A few countries, such as France, do shrink.',
    rank: 8, sources: [{ label: 'Our World in Data on the flu', url: 'https://ourworldindata.org/spanish-flu-largest-influenza-pandemic-in-history' }, wiki('World_War_I_casualties', 'Wikipedia on the war')],
  },
  {
    name: 'Second World War', when: '1939 to 1945', start: 1939, end: 1945, from: 1930, to: 1950,
    continents: ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'], region: 'the world',
    toll: 'The deadliest war in history: 60 to 75 million people, about 3% of everyone alive.',
    visible: false, why: 'It does not show as a fall in the world total, because more people were born than died. The source also smooths over these years: Poland shrinks, but the Soviet losses are missing.',
    rank: 8.5, sources: [wiki('World_War_II_casualties')],
  },
  {
    name: 'Great Chinese Famine', short: 'Chinese famine', when: '1958 to 1962', start: 1958, end: 1962, from: 1955, to: 1965,
    countries: ['CHN'], region: 'China',
    toll: 'The famine of the Great Leap Forward killed an estimated 36 million people, more than any other famine since 1870.',
    visible: false, why: 'It does not show on this map, whose steps here are five years apart. In the yearly data China almost stops growing from 1959 to 1961.',
    rank: 10, sources: [{ label: 'Our World in Data', url: 'https://ourworldindata.org/famines' }],
  },
  {
    name: 'COVID-19', when: '2020 and 2021', start: 2020, end: 2021, from: 2015, to: 2020,
    continents: ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'], region: 'the world',
    toll: 'The World Health Organization counts 14.9 million deaths above normal in two years, within a range of 13.3 to 16.6 million.',
    visible: false, why: 'It does not show on this map. The world still grew by about 67 million people in each of those years.',
    rank: 13, sources: [{ label: 'WHO', url: 'https://www.who.int/news/item/05-05-2022-14.9-million-excess-deaths-were-associated-with-the-covid-19-pandemic-in-2020-and-2021' }],
  },
];

/** Indices of the countries an event is about. */
export function membersOf(event: Catastrophe, population: Population): Set<number> {
  const out = new Set<number>();
  population.countries.forEach((c, i) => {
    if (event.countries?.includes(c.code) || event.continents?.includes(population.continents[c.continent])) out.add(i);
  });
  return out;
}
