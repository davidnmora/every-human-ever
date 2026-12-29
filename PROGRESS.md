# Progress

**Next:** David reacts to the look of the hexagon map. Then window 2, phases 4-5 (people model, river). Start with phase 4.

Live: https://davidnmora.github.io/every-human-ever/ (`#year=1900` opens at a year)

## Done
- 2026-12-28: data, genetics and code-reuse research; plan written.
- 2026-12-28, phase 1: `pipeline/download.py`, `population.py`. Exports `population.json`.
- 2026-12-28, phase 2: `pipeline/geography.py` (projection, shapes), `cartogram.py` (stretching), `layout.py` (filling, matching). Exports `layout.json` and `layout.bin`; per-step movement in `data/layout-report.txt`.
- 2026-12-28, phase 3: `web/`, deployed by `.github/workflows/pages.yml` on every push.

- 2026-12-28, after phase 3: mass-death events on the timeline (`web/src/model/events.ts`) and a stretched/even time axis.

## Decisions
- One public repo, several pages, deployed to GitHub Pages.
- Prototype all three 3D shapes: map tree, river, family tree. Choose the lead after seeing them.
- Website first; recording mode afterwards.
- A hexagon never changes size, so the map's area grows with the population. The camera follows most of the way (`GROWTH` in `web/src/pages/hexmap/main.ts`). The map tree can stack the layouts as they are.
- The cartogram is our own: a least-squares rubber sheet that keeps countries upright, then a short flow-based pass for exact areas. The flow method alone smeared Europe and Russia. If the sea is too soft, Africa runs into South America; a test guards that.
- Hexagons for fewer than a million people are partly filled (rules in `data/FORMAT.md`). Small populations are pooled under their continent's name, never as "elsewhere".
- Each step's hexagons are an exact assignment (linear programme) to one lattice, matched to the step before country by country. A hexagon never changes country.
- Look: pale ground, one hue per continent, a shade per country, dark outlines, Archivo in its wide cut. The population chart is the slider.
- Events are solid if the data falls by more than 3% between the steps around them, hollow if not; a test checks this. Every toll is stated on its cited page. Playback stops at five of them.
- Not marked: falls around 1800 and 1950 that come from the source switching datasets, and slow losses such as the Atlantic slave trade.

## Known limits
- The source smooths over the 1918 flu, both world wars and the 1870s famines, so they do not show. Several event sources are Wikipedia; worth replacing before the video.
- On phones there is not room for every event marker; the arrows in the event card reach them all.
- Africa has one hexagon, 23% full, in 10,000 BCE: the source gives it 230,000 people.
- The steps around 1600 move most, because the population of the Americas collapses.
- Australia and Russia are flattened: large land, few people.
- Phone performance was only tested in an emulated phone with a slowed processor, not on a real one.
