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
ends is not always a loss of people: compare the counts of the country.

Small maps are spread out, so that seas stay open. Australia, New Zealand, Madagascar, Japan and Britain never touch
another country, except Britain and Ireland.

`data/layout-report.txt` lists how many hexagons appear, vanish and move at each step.

## people.json (version 1)

Births and lifespans by continent and period, from which the site computes every single person (`web/src/model/people.ts`).

| Field | Meaning |
|---|---|
| `firstEstimate` | -10000. Counts before this year are schematic. |
| `earlyBirths` | Everyone born before `firstEstimate`: a low guess, the one used, and a high one. |
| `periods` | Boundaries of the periods: every 5,000 years to 10,000 BC, 250 to AD 1, 50 to 1700, then 5 to 2100. |
| `alive` | Per continent (order as in `population.json`): people alive at each boundary. |
| `births` | Per continent: births in each period. |
| `life` | Per continent and period: 26 ages in tenths of years. A 25th of those born died between each pair. |

**Births.** Rates per 1,000 people a year are the Population Reference Bureau's: 80 until AD 1, 60 from 1200 to 1650, 50 in
1750, 40 from 1850 to 1900, with straight lines between. From 1950 they are the UN's births by country.

**Lifespans** follow from births and population. Each continent is stepped year by year from 10,000 BC with every age
counted, and mortality is set so that the known population is left. This makes average lives as short as the birth
rates imply (about 12 years before AD 1, as PRB also says), and shorter still for those born before a collapse. Within a
continent, lifespans do not vary by country.

**Moving.** Life expectancy is capped (by the UN's figure from 1950). Where that leaves too few people, others moved in.
They are counted once, on the continent they moved to. Where they came from is a rough guess by century.

**Before 10,000 BC** there is no usable count. The curve is ours: 0.3 million people in 150,000 BC, 0.5 in 70,000, 1 in
50,000, 2.5 in 30,000, 3 in 20,000. It starts near a genetic estimate of 100,000 to 300,000 people about 130,000 years
ago (Sjödin 2012) and stays inside published ranges (Hassan 1981; Kremer 1993; Gautney and Holliday 2015). Continents are
settled from 52,000 BC (Asia), 48,000 (Oceania), 43,000 (Europe), 14,000 (North America) and 12,500 (South America), and
their shares grow evenly from there. Several of these dates are disputed.

**Total.** About 105 billion born by 2025, fewer than PRB's 117 billion: PRB assumes 300 million people in AD 1, our
population source 232 million.
