# Progress

**Next:** David reacts to the map tree. Then window 4, phase 7 (family tree).

Live: https://davidnmora.github.io/every-human-ever/ (`#year=1900` opens at a year) and https://davidnmora.github.io/every-human-ever/river/ (`#year=`, `#zoom=0..1`, `#person=continent.period.number`) and https://davidnmora.github.io/every-human-ever/tree/ (`#year=`, `#span=` years in view, `#view=above`)

## Done
- 2026-12-28: data, genetics and code-reuse research; plan written.
- 2026-12-28, phase 1: `pipeline/download.py`, `population.py`. Exports `population.json`.
- 2026-12-28, phase 2: `pipeline/geography.py` (projection, shapes), `cartogram.py` (stretching), `layout.py` (filling, matching). Exports `layout.json` and `layout.bin`; per-step movement in `data/layout-report.txt`.
- 2026-12-28, phase 3: `web/`, deployed by `.github/workflows/pages.yml` on every push.

- 2026-12-28, after phase 3: mass-death events on the timeline (`web/src/model/events.ts`) and a stretched/even time axis.
- 2026-12-28, David's first feedback: steadier map, falling hexagons (`web/src/render/fallers.ts`), event cards on hover (`web/src/pages/hexmap/card.ts`), a chart that grows with time (the default), and one bar split by continent as the colour key (`continents.ts`).
- 2026-12-28, phase 4: `pipeline/people.py` exports `people.json` (births and lifespans by continent and period). `web/src/model/`: `people.ts` (person from number, splitting), `hilbert.ts`, `stream.ts` (river cross-section), `marks.ts` (everyone in a box at a zoom level), `countries.ts`.
- 2026-12-28, phase 5: the river, `web/river/index.html`, `web/src/pages/river/`, `web/src/render/threads.ts`. Both pages link to each other.
- 2026-12-28, phase 6: the map tree, `web/tree/index.html`, `web/src/pages/tree/`, `web/src/model/tree.ts` (columns between steps, early routes), `web/src/render/trunk.ts`. The cut face is drawn by the hexagon map's own `HexField`; a test checks that the tree's coast at each cut is the map's.

## Decisions
- One public repo, several pages, deployed to GitHub Pages.
- Prototype all three 3D shapes: map tree, river, family tree. Choose the lead after seeing them.
- Website first; recording mode afterwards.
- A hexagon never changes size, so the map's area grows with the population. The camera follows most of the way (`GROWTH` in `web/src/pages/hexmap/main.ts`). The map tree can stack the layouts as they are.
- The cartogram is our own: a least-squares rubber sheet that keeps countries upright, then a short flow-based pass for exact areas. The flow method alone smeared Europe and Russia. If the sea is too soft, Africa runs into South America; a test guards that.
- Hexagons for fewer than a million people are partly filled (rules in `data/FORMAT.md`). Small populations are pooled under their continent's name, never as "elsewhere".
- Each step's hexagons are an exact assignment (linear programme) to one lattice. A hexagon never changes country.
- Steadiness: every map is pulled weakly towards the 1970 layout, maps are averaged over neighbouring steps, and layouts are built outwards from 1970, each country keeping its old block where it can. About 98% of hexagons move with their country (it was 69%). The camera frame is smoothed too, and playback no longer eases at each step.
- When a country's population falls, the hexagons it loses turn dark and drop off the screen, during playback and replays only. This includes projected ageing after 2030.
- Years are always written with BC or AD, after the number. The header is two columns, title and year, then total and key; the map starts below it.
- Look: pale ground, one hue per continent, a shade per country, dark outlines, Archivo in its wide cut. The population chart is the slider.
- Events are solid if the data falls by more than 3% between the steps around them, hollow if not; a test checks this. Every toll is stated on its cited page. Playback does not stop at them; it slows down where one shows. Clicking a marker replays its steps and stops. The card floats and never moves the map.
- Not marked: falls around 1800 and 1950 that come from the source switching datasets, and slow losses such as the Atlantic slave trade.
- People model: births follow PRB's rates and the UN's; lifespans are solved for, so that the threads crossing a year are the people alive (within 7%, tested). Early lives average about 12 years because PRB's rates imply it.
- Our total is 105 billion born by 2025, not PRB's 117: our source has fewer people in AD 1. Before 10,000 BC the curve is ours, 11 billion births with a range of 4 to 26.
- A person is continent, period and number; their place comes from a Hilbert curve, so any run of ten is a clump. Every mark is one real (simulated) person standing for the rest, and one of its ten children is the same person. Changing `people.json` or the hashes changes who everyone is.
- People who changed continent are counted once, where they moved to.
- River: its cross-section is half an ellipse whose area is the population, one person per square unit; continents lie side by side. Time and width zoom at different rates, or a life would be thousands of times longer than the screen.
- Zooming: marks are built in a worker around the lane in focus, with positions relative to it, so precision never runs out. A new level starts out lying on its parents and splits apart, so nothing pops. A flight waits if the next level is not ready.
- Coming closer, the view follows the focused lane and sinks to its depth; what lies above is cut away. Threads get thinner so the figures can be seen. Figures are the people alive in the year in focus, sized by age.
- David's feedback on the river: equal lengths are always equal years (an equal-births option made no sense to him, so it is gone; this overrides `PLAN.md`), there is no random-person button (click a thread, then "Zoom in on them"), and the small map shows the hexagon map of the year in focus, bottom left.
- Map tree: heights are always even in years. "Years in view" zooms along time only, and the width always fits the map at the cut. It opens on the last 12,000 years, cut at 2025, because with all of history in view the crown is a flat disc on a thread.
- Map tree: the cut rests on the hexagon map's steps, and every 5,000 years before 10,000 BC. "Grow the tree" plays them. Seen from above, the tree below the cut fades so that the map can be read.
- Map tree: only hexagons on a coast get a column (86,000 pieces, one draw call). The cross-section is the population, also in the trunk; branches still on their way are drawn at the thinnest visible width.
- Early routes (`ROUTES` in `tree.ts`) are a sketch, and the page says so. Arrival dates are those of `pipeline/people.py`; change both together. The way to America arcs around the north of the map.
- No UI framework so far. Reconsider Svelte in phase 8, when four pages share navigation, cards and controls; `model/` and `render/` would not change.

## Known limits
- Individual lives do not vary by country within a continent, only by continent and period.
- Up close, threads and figures can overlap, because places are random rather than seats.
- The source smooths over the 1918 flu, both world wars and the 1870s famines, so they do not show. Several event sources are Wikipedia; worth replacing before the video.
- On phones there is not room for every event marker; the arrows in the event card reach them all. The card has arrows only on touch screens; with a mouse on the even axis some events have no marker.
- Africa has one hexagon, 23% full, in 10,000 BCE: the source gives it 230,000 people.
- The step to 1600 changes most, because the population of the Americas collapses.
- Australia and Russia are flattened: large land, few people.
- Map tree: Africa's trunk narrows sharply just before 10,000 BC, where our early curve meets the source's low figure. It ran at 60 frames a second in headless Chrome on the Mac, also with the processor slowed four times; no real phone was tried.
- River speed was only measured in headless Chrome on the Mac (60 frames a second, also with the processor slowed four times), not on a phone.
- Phone performance was only tested in an emulated phone with a slowed processor, not on a real one.
