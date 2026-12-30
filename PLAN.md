# Plan

One GitHub Pages site showing everyone who has ever lived, about 117 billion people. Zoomed out, you see the shape of humanity. Zoomed in, you see individual (simulated) people.

## 1. Pages

| Page | What it shows |
|---|---|
| **Hex map** | One hexagon per million people, 10,000 BCE to 2100. Time slider, top-five outlines, population chart with projection range. |
| **Map tree** | The hex map lies flat and time runs upward. The trunk stands in Africa, branches leave as people reach each continent, and the crown bursts open near today. |
| **River** (built, then removed on 2026-12-28) | The same people as one stream from Eve to 2100, as thick as the population at each moment, with a small linked map. |
| **Family tree** | Simulated parents and children. You start at one person today and climb. |

The hex map comes first because the map tree is that map stacked through time: cut the tree at any year and the cut face is the hex map for that year.

## 2. How 117 billion people get drawn

**Each person is a thread, not a point.** It starts at birth and ends at death. Two things then hold at once:
- the number of threads crossing a given year is the population that year;
- the total number of threads is everyone ever born.

**Zooming splits the marks.** One mark stands for 1,000,000 people, then 100,000, and so on down to 1. At 1,000,000 per mark the whole of history is about 117,000 marks. Closer in, only the part on screen is generated, with a cap on marks drawn. The current scale is always shown ("1 dot = 10,000 people").

**People are computed, not downloaded.** The site loads only counts per place and period. A fixed formula turns each count into individuals, so the same person is in the same spot on every visit. Counts are split from parent to child so that every zoom level adds up to the same total.

**The time axis is even.** Equal lengths are equal years, so most of history is a thin trunk. Bending time to give births equal room was tried on the river and dropped as confusing.

**Close up**, a mark becomes a simple 3D figure with approximate birth year, region and lifespan, labelled as simulated.

## 3. The family tree

Zoomed in, it is a normal family chart. Zoomed out, the links fade and only the overall shape remains.

- **Everyone gets two parents** from the previous generation, usually from nearby. The parent is computed from the person, so any line can be followed without storing the tree.
- **Mother lines must all meet at Eve.** The mother rule is built so that they do. Climbing from today takes roughly 5,000 to 6,500 steps.
- **Why families must overlap** gets its own scene. Your ancestor slots double each generation: 2, 4, 8, 16. About 29 generations back, around the year 1250, there are 537 million slots but only about 450 million people alive. The same people must fill many slots, so the branches fold back together.
- **Shared ancestors of everyone** come next. Simulations put the most recent one only a few thousand years ago, far later than Eve.

## 4. Data

| Period | Source | Licence |
|---|---|---|
| 10,000 BCE to 2100, by country | Our World in Data long-run population (HYDE 3.3, Gapminder, UN), 2.2 MB | CC BY 4.0 |
| Projection range to 2100 | UN World Population Prospects 2024 | CC BY 3.0 IGO |
| Births per period | Population Reference Bureau table; UN births from 1950 | credit PRB; CC BY 3.0 IGO |
| Before 10,000 BCE | Our own schematic curve and routes, from published dates | ours |
| Country outlines | Natural Earth | public domain |

**Limits to state on the page**
- History is mapped onto present-day countries.
- Before 10,000 BCE there is no usable global count. PRB starts from 2 people in 190,000 BCE as a modelling device; we should not draw that as fact. We use a range and label it schematic.
- Our total ever born will therefore differ somewhat from PRB's 117 billion. Show both.

**Not used for now**
- HYDE 3.5 grids: only needed for detail within countries, and they need a manual download.
- The 125,000-year density grid (Timmermann and Friedrich): its page gives two conflicting licences.
- `time-map` borders: population is counted by modern country, so historical borders would not match.

## 5. Wording rules

- Eve is "the most recent shared mother-line ancestor of everyone alive today", roughly 150,000 years ago.
- She was not the first woman or the only one. People before and beside her appear as roots and neighbouring trunk.
- Do not say everyone who ever lived descends from her. Everyone alive today does.
- Y-chromosomal Adam probably lived about 250,000 years ago; estimates range from 190,000 to 307,000. The two were not a couple.
- Individuals are always labelled simulated.

## 6. Structure

```
pipeline/   Python: download, clean, lay out hexagons, export. Has tests.
data/       curated inputs and the build report (raw downloads ignored)
web/
  public/data/   exported files, the only link between pipeline and site
  src/model/     counts, time scale, people, parents. No graphics code.
  src/render/    camera, marks, zoom levels, shaders
  src/pages/     hexmap, tree, river, family
```

- The file format is written down in `data/FORMAT.md` and checked on both sides.
- `src/model` never imports from `src/render`, so any visual can be replaced without touching the data.
- Web: Vite, TypeScript, Three.js with custom shaders, as in `redwoods`. All pages share one renderer; the hex map is the same scene seen from above.
- Reuse: Equal Earth projection code from `time-map`, instanced drawing from `redwoods`, Pages workflow and gzipped binary loading from `pop-music-lyric-map`.

## 7. Phases

Each ends with a commit and an updated `PROGRESS.md`.

| # | Build | Done when |
|---|---|---|
| 1 | **Population data.** Download, clean, export by country and year. | World totals match the source, including 4.5M in 10,000 BCE, 1.63B in 1900 and 10.18B in 2100. |
| 2 | **Hex layouts.** Resize countries by population for each time step, fill with hexagons, match hexagons between steps. | Hex count matches world population in millions, and countries are recognisable in 2020 and 2090 next to the Howtown frames. |
| 3 | **Hex map page.** Slider, playback, labels, top five, chart. Deploy. | Live, plays smoothly on a laptop, usable on a phone. |
| 4 | **People model.** Births, lifespans, time scale, splitting, early period. | Every zoom level sums to the same total, and the same person always reappears. |
| 5 | **River.** The simplest 3D shape, used to prove the zoom. | One unbroken zoom from all of history to one person. |
| 6 | **Map tree.** Stacked hex map, early routes, movable cut. | The cut at 2020 matches the hex map page. |
| 7 | **Family tree.** Parents, climb to Eve, overlap scene. | Any person's mother line reaches Eve, and siblings share parents. |
| 8 | **Choose the lead.** Compare all three, link them, polish. | One landing view chosen. |
| 9 | **Recording mode.** Scripted camera paths, vertical framing, frame-by-frame export. | A clean clip exports with no interface showing. |

### Context windows

Start each window fresh from `PLAN.md` and `PROGRESS.md`. Run its phases without stopping, then stop for review.

| Window | Phases | Why stop there |
|---|---|---|
| 1 | 1-3: data, hexagon layouts, live hexagon map | David reacts to the look |
| 2 | 4-5: people model, river | Proves the zoom from all of history to one person |
| 3 | 6: map tree | The biggest visual piece |
| 4 | 7: family tree | Its own hard problem: mother lines meeting at Eve |
| 5 | 8-9: choose the lead, recording mode | Needs David's pick first |

If a window fills up early, finish the phase, update `PROGRESS.md` and clear.

Later: other apes and the age of the Earth for scale, climate and farming markers, places of inferred ancestors.

## 8. Main risks

| Risk | Response |
|---|---|
| Hexagons jump about between time steps | Match each hexagon to its nearest counterpart, and animate births and deaths separately. Tested first in phase 2. |
| 10,000 BCE has fewer than five hexagons, and most countries round to zero | Share hexagons out from the world total, grouped by continent when countries are too small. |
| The zoom shows visible pops between levels | Fade each mark into its ten children. Proved on the river before the harder shapes. |
| Mother lines do not all meet at Eve in a natural-looking way | Small throwaway test before phase 7. Fallback: a precomputed main tree with computed people around it. |
| Phones cannot keep up | Lower mark cap, and the hex map as the light version. |
| Looks like a copy of the Howtown video | Credit it, and use our own colours, type and layout. |

## Sources

- [Our World in Data, long-run population](https://ourworldindata.org/grapher/population-long-run-with-projections)
- [UN World Population Prospects](https://population.un.org/wpp/)
- [PRB, How many people have ever lived on Earth?](https://www.prb.org/articles/how-many-people-have-ever-lived-on-earth/)
- [Poznik 2013](https://doi.org/10.1126/science.1237619), date of Eve
- [Karmin 2015](https://doi.org/10.1101/gr.186684.114), date of Y-chromosomal Adam
- [Rohde, Olson and Chang 2004](http://www.stat.yale.edu/~jtc5/papers/CommonAncestors/NatureCommonAncestors-Article.pdf), shared ancestors of everyone
- [Wang 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC9821931/), generation length (26.9 years; disputed)
- [Howtown, 12,100 years of population change](https://www.youtube.com/shorts/S4qkMsPTtsE), inspiration for the hex map

The 1250 crossover is our own calculation: 26.9-year generations counted back from 2026, against the Our World in Data world totals.
