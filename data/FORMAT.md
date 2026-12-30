# Exported files

Everything the site loads is in `web/public/data/`, written by `pipeline/`.

## population.json (version 1)

| Field | Meaning |
|---|---|
| `lastEstimate` | Last year that is an estimate; later years are the UN medium projection. |
| `years` | 338 years: every 1,000 to 1 BCE, 100 to 1700, 10 to 1800, then yearly to 2100. BCE is negative; the source's year 0 is kept. |
| `world` | People alive in each year, from the source's own world series. |
| `continents` | Names, indexed by `countries[].continent`. |
| `countries[]` | `code` (ISO 3166 alpha-3, `XKX` for Kosovo), `name`, `continent`, `pop` (one number per year). |
| `range` | UN prediction intervals for the world after `lastEstimate`: `years`, `low95`, `low80`, `high80`, `high95`. |

Countries are present-day ones. They add up to `world` within 0.5%; they are not rescaled.

Border fixes: Serbia before 1800 includes Montenegro; Kosovo is separate from 1950; Curaçao carries the
Netherlands Antilles before 1950; Ireland is the whole island before 1950, and before 1800, where the source has
no figure, it is whatever remains of the world total.

## layout.json (version 2) and layout.bin

One hexagon per million people at 83 time steps: every source year to 1800, then every 10 years to 1950 and every 5
to 2100. `layout.json` has:

| Field | Meaning |
|---|---|
| `peoplePerHex` | 1,000,000 |
| `countries` | Codes, in the same order as `population.json`. |
| `shades` | 0 to 5 per country; countries that touch mostly differ. |
| `steps`, `counts` | Year and number of hexagons of each step. |
| `scales` | Length of the map at each step, for comparing positions between steps. |
| `slots` | Number of slots. A slot is one hexagon followed for as long as it exists. |

`layout.bin` is little-endian and gzipped (GitHub Pages does not compress binaries), with these columns one after another (`total` is the sum of `counts`):

| Column | Type | Length |
|---|---|---|
| country index of each slot | u16 | `slots` |
| slot of each hexagon, step by step, ascending within a step | u16 | `total` |
| q | i16 | `total` |
| r | i16 | `total` |
| fill: percent full, plus 128 if pooled | u8 | `total` |

Hexagons are pointy-top with circumradius 1; the centre is at x = √3 (q + r/2), y = −1.5 r, with y up. The size of a
hexagon never changes, so the map grows with the population. A slot missing from the next step has gone; a slot
missing from the one before is new. Slots never change country.

A country with a million people or more gets full hexagons, rounded so that each continent's large countries add up.
From 200,000 people it gets one hexagon, filled to match. Everyone else is pooled by continent: the pool's hexagons sit
in its most populous countries but stand for the continent, and the last one is partly filled. A last pooled hexagon
under 100,000 people is left out. The filled hexagons add up to the world within 1.5% (8% before 1 CE).

Every map is held to the layout of 1970, so continents keep their places, and a country moves from step to step as one
block that changes at its edges. A hexagon that would have to cross its country gets a new slot instead, so a slot that
ends is not always a loss of people: compare the counts of the country. The site joins such ends to their neighbours
(`web/src/model/moves.ts`).

Small maps are spread out, so that seas stay open. Australia, New Zealand, Madagascar, Japan and Britain never touch
another country, except Britain and Ireland.

`data/layout-report.txt` lists how many hexagons appear, vanish and move at each step.

## outlines.json (version 1)

The countries' real outlines in the Equal Earth projection, centred on 11° E, from Natural Earth (1:50 million).
Written by `pipeline/outlines.py`. About 120 KB when compressed; the site loads it after the first picture.

| Field | Meaning |
|---|---|
| `scale` | Units per 1 of the projection. The land is about 5.4 wide, with y up. |
| `countries` | Codes, in the same order as `population.json`. |
| `rings` | Per country, its pieces of land, largest first. Each is x, y, x, y and so on: the first point, then steps from point to point. They run anticlockwise and are not closed. |

Neighbours share the points of their border. Holes are left out, so an enclave (Lesotho, San Marino) must be drawn after
the country around it: larger countries first. Countries too small for a shape are small squares.

## people.json (version 3)

Births and lifespans by region and period, from which the site computes every single person (`web/src/model/people.ts`).
The 42 regions are groups of present-day countries (`data/descent/regions.csv`). China and Russia are split.

| Field | Meaning |
|---|---|
| `firstEstimate` | -10000. Counts before this year are schematic. |
| `earlyBirths` | Everyone born before `firstEstimate`: a low guess, the one used, and a high one. |
| `regions`, `continents` | Short names, and the continent of each (order as in `population.json`). |
| `periods` | Boundaries of the periods: every 5,000 years to 65,000 BC, 1,000 to 10,000 BC, 250 to AD 1, 50 to 1700, then 5 to 2100. |
| `alive` | Per region: people alive at each boundary. |
| `births` | Per region: births in each period. |
| `shares` | Shares of those born, in thousandths, from 0 to 1000. They are closer together at the top, where adults are. |
| `life` | Per region and period: the ages, in tenths of years, by which those shares have died. |

**Births.** Rates per 1,000 people a year are the Population Reference Bureau's: 80 until AD 1, 60 from 1200 to 1650, 50 in
1750, 40 from 1850 to 1900, with straight lines between. From 1950 they are the UN's births by country.

**Lifespans** follow from births and population. Each region is stepped year by year from 10,000 BC with every age
counted, and mortality is set so that the known population is left. This makes average lives as short as the birth
rates imply (about 12 years before AD 1, as PRB also says), and shorter still for those born before a collapse. Within a
region, lifespans do not vary by country.

**Moving.** Life expectancy is capped (by the UN's figure from 1950). Where that leaves too few people, others moved in.
They are counted once, in the region they moved to. Who descends from whom is not taken from this: see `descent.json`.

**Before 10,000 BC** there is no usable count. The curve is ours: 0.3 million people in 150,000 BC, 0.5 in 70,000, 1 in
50,000, 2.5 in 30,000, 3 in 20,000. It starts near a genetic estimate of 100,000 to 300,000 people about 130,000 years
ago (Sjödin 2012) and stays inside published ranges (Hassan 1981; Kremer 1993; Gautney and Holliday 2015). Regions are
settled at the dates in `data/descent/regions.csv`, from 60,000 BC (the Near East) by way of 49,000 (New Guinea) and 44,000
(Europe) to 14,000 (North America), and their shares grow evenly from there. Several of these dates are disputed.

**Total.** About 105 billion born by 2025, fewer than PRB's 117 billion: PRB assumes 300 million people in AD 1, our
population source 232 million.

## descent.json (version 2)

Between which regions people descend from each other. Written by `pipeline/descent.py` from `data/descent/`; why it works
like this, and how well it does, is in `data/LINEAGE-TARGETS.md`.

| Field | Meaning |
|---|---|
| `regions[]` | `name`, `continent`, `start` (year settled), `source` (regions of its first people, with shares), `countries` (codes; for a split country also the share of its people by year and its part of the map: west, east, south and north edge, 0 to 1). |
| `kin` | Per region, at each period boundary: people among whom all of today's maternal lines run. |
| `mothers`, `fathers` | Of the women (`mothers`) and the men (`fathers`) born in a region, those whose mother lived in another: to, from, first and last period, share in 1/100,000. |
| `paternal` | In the same form: of those born in a region, those whose father lived in another. |
| `clans` | Per region, at each period boundary: people among whom all of today's paternal lines run. |

The shares are fitted: least squares moves each movement of `moves.csv` within its range until today's mixes of
`targets.csv` come out. The fathers' shares are fitted apart, from `moves-fathers.csv` and `targets-fathers.csv`.
`pipeline/descent.py --fathers` does only these, `--clans` only the pools of `clans.csv`; both leave the mothers' side as it is.

## lines.json (version 2) and lines.bin

`lines-1`, `-4`, `-5` and `-10` (`OTHERS` in `web/src/model/lines.ts`) have the same form: other draws of the maternal lines, for "Show another possible history".

The maternal lines of one living person per hexagon of the 2025 map, back to Eve. Written by `web/scripts/lines.ts`, which
uses the same code as the site, so it must be run again when `people.json`, `descent.json`, `layout.bin` or the rules
below change. The people of the story (`web/src/pages/family/people.ts`) always have a line.

| Field of `lines.json` | Meaning |
|---|---|
| `eve` | Region, period and number of the woman in whom all lines meet. |
| `years` | Years at which places are given: 2025, then every 50 from 2000 to 1500, then every 1,000 from AD 1000 back. |
| `count`, `samples` | Number of lines and of places. |

`lines.bin` is little-endian and gzipped, with these columns one after another. Lines that go back furthest come first, so
a line always joins one that comes before it.

| Column | Type | Length |
|---|---|---|
| year in which the line joins another (the first line: in which Eve was born) | f32 | `count` |
| number of the person it starts from | u32 | `count` |
| the line it joins | u16 | `count` |
| hexagon of the 2025 map on which it starts | u16 | `count` |
| x, then y, on the hexagon map, times 64 | i16 | `samples` each |
| region, then period, of the person it starts from | u8 | `count` each |
| region of the place | u8 | `samples` |

A line has a place for every one of `years` after the year in which it joins. Places are smoothed over a few thousand
years. The way from the Americas back to Siberia is drawn, not computed: in reality it was short, over the Bering Strait,
but on the map the two are at opposite edges. So the lines cross the picture in one curve along its northern edge, spread
over 12,000 to 22,000 BC (`northward` in `web/src/model/lines.ts`).

Lines are straight between their places on the page's axis, on which years get closer together going up
(`web/src/model/axis.ts`). So a place between two years is found by height (`share`), not by year.

## fathers.json (version 2) and fathers.bin

The paternal lines of the same people, from the same hexagons, in the same form as `lines.json` and `lines.bin` (write them with
`node web/scripts/lines.ts fathers`). Two differences: there is no `eve`, and `sketch` is the year before which nothing is
simulated. The few lines left by then join at dates known from today's Y chromosomes (`web/src/model/adam.ts`), and `years` goes on to
252,000 BC. The first line ends in Adam, at `ADAM_SPOT` (`web/src/model/adam.ts`).
The family page loads both files only when the story gets near them, from the step `climb` on. It draws what is before `sketch` dashed.

## How parents are worked out

Nothing is stored: `web/src/model/families.ts` computes parents from the person.

- **Mother.** A point is drawn 15 to 41 years before the birth (28 on average), in the same neighbourhood: 250 people long
  ago, a town of 30,000 today. Of the first four women around it who were 15 to 46 and alive at the birth, one is drawn by
  lot (since 1700, simply the first). 12% of mothers lived some villages away and 0.12% anywhere in the region.
- **Father.** Each woman has a list of partners, found in the same way. The father is the first who was alive and at least 15.
  Brother and sister are never a couple; other relatives can be. Until 1950 some fathers lived in another region than the
  mother (`paternal`); all children of a woman, and of up to a thousand neighbours, draw the same lot.
- **Clans.** Paternal lines have pools of their own, lowest about 3000 BC. The father of a man of the clans is one too, so
  brothers of whom only one is of the clans can have different fathers.
- **Other regions.** `descent.json` says for what share of those born the mother lived in another region. Neighbours, from
  one to a thousand of them, move together, so that children can be found quickly. The first people of a region have
  mothers where its people came from.
- **When lines merge.** Most women of the past have no descendants today through daughters alone. Those who can have them
  are "the kin"; `descent.json` says how many there are. The mother of kin is always kin. By 1000 BC everyone is. Going
  back the kin become few, above all on the way out of Africa and in Beringia, so lines merge there.
- **Eve.** All kin go back to one small group in Africa about 150,000 years ago, and Eve is the woman in whom their lines
  meet. She is not chosen beforehand; only the time is set.
- **History 18.** All of this is drawn by lot, and `HISTORY` in `families.ts` says which draw is used. Another number gives
  another, equally possible world, with other people as Priyanka, Rosa and João. `FATHERS` does the same for the clans and for
  fathers from other regions; it changes no mother.

What this gets wrong: real people married by class, faith and distance, and moved in waves. The number of different
ancestors some generations back depends on our guesses about moving. So does the way the lines cross the map.
