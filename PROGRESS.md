# Progress

**Next:** phase 6 of `ADAM-AND-EVE.md` (Adam: model and rebuild); start from the part on fathers in `data/LINEAGE-TARGETS.md`. Phases 1 (camera, axis, no wrapping), 2 (figures), 3 (the million), 4 (the story) and 5 (Adam: research and targets) are done; their results, and the table of steps, are at the end of that file. After Adam's tree: David picks the lead page, then phases 8-9 of `PLAN.md` (recording mode). `LINEAGES.md` is carried out in full.

Live: https://davidnmora.github.io/every-human-ever/ (`#year=1900` opens at a year, `#map=earth` in Equal Earth) and https://davidnmora.github.io/every-human-ever/tree/ (`#year=`, `#span=` years in view, `#view=above`) and https://davidnmora.github.io/every-human-ever/family/ (the story; `#step=1..33`. Exploring: `#person=region.period.number`, `#view=overlap` or `eve`)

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
- 2026-12-28, phase 7: the family tree, `web/family/index.html`, `web/src/pages/family/` (a worker finds the relatives), `web/src/model/families.ts` (parents and children), `places.ts`, `lines.ts`, `web/src/render/strokes.ts`. `web/scripts/lines.ts` saves everyone's mother lines (part of `make data`, half a minute).
- 2026-12-28, window 4 again, after David's feedback: the family page opens as a guided story in 13 steps (`web/src/pages/family/story.ts` has the words and shots). The free view is behind "Skip the story" and at the end; "Tell the story" leads back.
- 2026-12-28, window 4 again, David's questions (what became of the other women's descendants, and was there an Adam): six more story steps, 14-19, and the science in the grey notes. `web/src/model/village.ts` is the example, `web/src/pages/family/village.ts` draws it.
- 2026-12-28: David had the river removed (page, `threads.ts`, `stream.ts`, its tests). It is in git before this commit if it is ever wanted. The map tree got Eve and Adam.
- 2026-12-28: the hexagon map can turn into the real outlines, in the Equal Earth projection. `pipeline/outlines.py` exports `outlines.json`; `web/src/model/outlines.ts` (where each hexagon goes, what happens when), `web/src/render/outlines.ts`, `web/src/pages/hexmap/earth.ts`.
- 2026-12-29, David's feedback on the family story: it now builds up to the hexagon map (steps 2-5) and shows everyone's lines in parts (steps 13-17). 25 steps.
- 2026-12-29, `LINEAGES.md`, all five phases: research on maternal lines (`data/lineage-research/`), targets (`data/LINEAGE-TARGETS.md`), a new model of descent by 42 regions (`data/descent/`, `pipeline/regions.py`, `pipeline/descent.py`, `web/src/model/descent.ts`, `families.ts`), a comparison with 68 targets (`web/scripts/targets.ts`), and the family story in 31 steps with Rosa (Peru) and João (Brazil) in place of Reza.
- 2026-12-29, phase 1 of `ADAM-AND-EVE.md`: no wrapping around the map's edge, one bent time axis, real zooms, and free hands in the story and in exploring.
- 2026-12-29, phase 2 of `ADAM-AND-EVE.md`: people are figures, not dots, on the family page and the map tree (`web/src/render/figures.ts`).
- 2026-12-29, phase 3 of `ADAM-AND-EVE.md`: every hexagon is a crowd of exactly a million people (`web/src/model/crowd.ts`, `web/src/render/crowd.ts`); steps `among` and `sample` go down to Priyanka and out again. 32 steps.
- 2026-12-29, phase 4 of `ADAM-AND-EVE.md`: the story opens and ends with Eve, Adam and the whole tree by night; merging is shown on the real lines (`web/src/pages/family/neighbours.ts`); every step carries something over from the one before. 33 steps.
- 2026-12-29, phase 5 of `ADAM-AND-EVE.md`: research on paternal lines (`data/lineage-research/fathers-*.md`) and 80 targets (`data/descent/targets-fathers.csv`), 19 of them kept out of the fitting. Nothing on the site changed.

## Decisions
- Step numbers in the entries below are those of the time they were written. The steps as they are now are in the table in `ADAM-AND-EVE.md`, phase 4.
- Descent, 2026-12-29: people are numbered by region, not continent. Who descends from whom is a table of its own, fitted within sourced ranges; it is never inferred from gaps in population. Women and men have separate shares. The reasons are in `data/LINEAGE-TARGETS.md`.
- Descent: `HISTORY` in `families.ts` picks one of many equally possible draws. After any change to `people.json`, `descent.json` or the rules, run `targets.ts` for several histories, choose one, pick the story's people again (`web/src/pages/family/people.ts`) and run `lines.ts`. `story.test.ts` fails if they no longer fit the words.
- The term is "maternal line" (and "paternal line") everywhere. "Thread" is left once in "About", as an image.
- Family story, steps 11-16: Rosa's line stays in the Americas, goes over the Bering Strait and meets Priyanka's outside Africa; João's crosses the Atlantic in the time of the slave trade and meets theirs much earlier. Steps 20-22, on all the Americas, repeat what these two lines showed. The words do not give either of them a people or a life story: they are simulated.
- Family story, steps 17 and 18 (`among`, `sample`) show that a line is a sample of one in a million, step 19 what merging and thickness mean (now on the real lines, in `neighbours.ts`). A key to the widths stands beside every picture of everyone's lines, and the climb also says how many people were alive.
- The Bering Strait: lines from the Americas sweep along the northern edge of the map to Siberia (`northward` in `model/lines.ts`; David's wish: nothing leaves the picture). Later crossings are drawn across the map.
- Family page: years get closer together going up (`model/axis.ts`), and the reader can pan, turn and zoom at any time (`pages/family/view.ts`). This overrides "equal lengths are always equal years" below, on this page only.
- Notes in the story say what is measured, estimated or our own model where it first matters; "About" has it in full.
- Family story, steps 2-5: India on the real map, the whole real map, the morph to hexagons, then Priyanka's hexagon. The morph is one step: a stop with hexagons of different sizes inside the real countries was too confusing (David). A `Shot` has `earth` (where the hexagons are) and `land` (how far the outlines cover them); `inParts` in `model/outlines.ts`. Steps have names (`ORDER` in `story.ts`), so one can be added without renumbering the code.
- Family story, steps 19-23: the last 500 years, the Americas' ocean crossings, their 10,000 years apart, the way back to Siberia, and everyone back to Africa; then the climb. `single` in a `Shot` fades all lines but those marked as American. Lines have places every 50 years since 1500 (`lineYears` in `model/lines.ts`), because crossings were a blur before.
- Equal Earth: hexagons travel to places inside their own country, west to west and north to north, close up, and the outlines come in over them; back is the reverse (1.5 s, `phases` in `model/outlines.ts`). The buttons say "Population hexagons" and "Actual area". The real map fills the height and is moved west (`WEST` in `earth.ts`), with the empty Pacific cut off at the sides, so that hexagons travel half as far and the camera stays (David's wish). No pale borders between countries, as on the hexagon map. Fills say which country it is, not how many people: no density scale. Nothing falls off this map. `window.hexmap.still(year, morph)` draws any moment, for checks and for the recording mode.
- Family story, steps 26-29: a small made-up village (12 couples, 10 generations), labelled as such and not part of the simulated world. Its seed was picked so that one mother line is left exactly at the end, two of Eve's daughters carry it, a neighbour with only sons is still everyone's ancestor, and each first woman is an ancestor of all or of nobody. `cast` checks this and `village.test.ts` guards it. Ordinary random villages take longer to come down to one thread.
- Family story, step 31 (David asked why Adam's partner is not Eve): a close-up of Adam's family, a sketch: his line through sons goes on, hers through daughters ends. The words say "most likely", because she could also be on Eve's own mother line.
- Family story: the science is in the small grey notes, where each claim comes up: what mitochondrial DNA is (step 6), the clock (16), why Africa (25), the Y chromosome (30). "About" has it in full. On phones a note has room for three lines.
- Family story, step 30: Adam's line is a dashed sketch, because he lived before our simulated people begin (150,000 BC). His dot is in the middle of Africa and labelled "somewhere"; the band shows 200,000-300,000 years ago. Constants are in `ADAM_BORN` in `story.ts`.
- Family story: Priyanka, Rosa and João are real simulated people, each the one who stands for a hexagon in `lines.bin`, so their lines are among everyone's. All numbers in the text come from the data.
- Family story: how trees become lines is said outright: a tree doubles, it cannot double forever, so keep one maternal line per person, two lines meet, then one line per hexagon. The end is a close-up of Eve drawn like the first picture of Priyanka, with the two daughters through whom everyone descends.
- David's feedback on the story: no headlines; each step is a short, crisp paragraph with the key words in bold. The stranger has a step of their own that says who they are and why they are there (to test the claim on two people).
- Family story: a picture is a `Shot`, and the page draws any mix of two. Zooms keep a point in place (`blend`). `window.tree.still(step, t)` draws any moment, for checks and for the recording mode.
- One public repo, several pages, deployed to GitHub Pages.
- Three pages are left: hexagon map, map tree, family tree. The river was tried and removed. Choose the lead from these.
- Website first; recording mode afterwards.
- A hexagon never changes size, so the map's area grows with the population. The camera follows most of the way (`GROWTH` in `web/src/pages/hexmap/main.ts`). The map tree can stack the layouts as they are.
- 2026-12-29: the Equal Earth formula was wrong until now and made everything √3 too wide. Corrected, and all layouts and lines rebuilt; a test checks it against the published width. The seas now shrink alike in both directions (`SEA_SCALE`), because the map no longer has to be squeezed from east to west.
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
- A person is region, period and number; their place comes from a Hilbert curve, so any run of ten is a clump. Every mark is one real (simulated) person standing for the rest, and one of its ten children is the same person. Changing `people.json` or the hashes changes who everyone is.
- People who changed region are counted once, where they moved to.
- Zooming: marks are built in a worker around the lane in focus, with positions relative to it, so precision never runs out. A new level starts out lying on its parents and splits apart, so nothing pops. A flight waits if the next level is not ready.
- Coming closer, the view follows the focused lane and sinks to its depth; what lies above is cut away. Threads get thinner so the figures can be seen. Figures are the people alive in the year in focus, sized by age.
- Equal lengths are always equal years, on every page (an equal-births option made no sense to David; this overrides `PLAN.md`).
- Map tree: heights are always even in years. "Years in view" zooms along time only, and the width always fits the map at the cut. It opens on everything, cut at 2025, so that Eve and Adam are in view (David asked for both on the main chart); before that it opened on the last 12,000 years, which shows the crown better (`#span=12000`).
- Map tree: the picture goes down to 300,000 BC (`FLOOR`), but the tree itself still starts at 150,000 BC. From there a dashed line, a sketch, leads down to Adam and his band. Eve stands on the trunk, at the date from `lines.json`. Both are hidden from above. Adam's dates are in `web/src/model/adam.ts`, shared with the family page.
- Map tree: the cut rests on the hexagon map's steps, and every 5,000 years before 10,000 BC. "Grow the tree" plays them. Seen from above, the tree below the cut fades so that the map can be read.
- Map tree: only hexagons on a coast get a column (86,000 pieces, one draw call). The cross-section is the population, also in the trunk; branches still on their way are drawn at the thinnest visible width.
- What each hexagon does between two steps is worked out once, in `moves` (`web/src/model/moves.ts`), for the hexagon map and the map tree. A new hexagon branches off from the nearest one of its country, or else its continent, and one that goes merges into such a neighbour, so an unbroken line of people is an unbroken line on screen (David's wish; tested). When a continent's pooled hexagon changes country, it moves over. One exception: French Polynesia in 1985, whose neighbours are across the date line.
- Early routes (`ROUTES` in `tree.ts`) are a sketch, and the page says so. Arrival dates are those of `pipeline/people.py`; change both together. The way to America arcs around the north of the map.
- Family tree: the past is up. People are figures; circles (women) and squares (men) only where they are too small to recognise. One zoom from one family, through all ancestors, to everyone's mother lines on today's map. The play button climbs from mother to mother up to Eve. Clicking a person puts them in the middle; clicking another line shows where it meets the first.
- Parents are computed, not stored (rules in `data/FORMAT.md`). Eve is not planted: she is where the lines meet, 143,000 BC. The first sizes of `east-africa` in `data/descent/regions.csv` set her date.
- In the ancestors view, each step outwards doubles the number of people. That makes "all places filled" a straight cone, which can be compared with everyone alive. It crosses 29 generations back, about 1160-1200, not 1250 as in `PLAN.md`, because our generations are 28 years.
- Ancestors are worked out person by person for 14 generations (12 on phones).
- People's ages were redone in phase 7: too many adults of the past lived to 100, because the top 4% of ages were spread evenly. Everyone kept their birth and place, but ages changed, on the river too.
- On phones the links to the pages take the place of the title.
- No UI framework so far. Reconsider Svelte in phase 8, when three pages share navigation, cards and controls; `model/` and `render/` would not change.
- The bar of continents runs as on a map, west to east and north before south (David's wish). Only the bar: the data keeps its order.

## Known limits

- Equal Earth: where labels are crowded, one can land on a neighbour (Pakistan's on Kazakhstan). The smallest islands are hard to see and to point at without zooming in.
- Individual lives do not vary by country within a region, only by region and period.
- Up close, threads and figures can overlap, because places are random rather than seats.
- The source smooths over the 1918 flu, both world wars and the 1870s famines, so they do not show. Several event sources are Wikipedia; worth replacing before the video.
- On phones there is not room for every event marker; the arrows in the event card reach them all. The card has arrows only on touch screens; with a mouse on the even axis some events have no marker.
- Africa has one hexagon, 23% full, in 10,000 BCE: the source gives it 230,000 people.
- The step to 1600 changes most, because the population of the Americas collapses.
- Australia and Russia are flattened: large land, few people.
- Map tree: Africa's trunk narrows sharply just before 10,000 BC, where our early curve meets the source's low figure. It ran at 60 frames a second in headless Chrome on the Mac, also with the processor slowed four times; no real phone was tried.
- Family tree: a man's children take 1 to 2 seconds to find in recent centuries ("Looking for children"). Brothers and sisters are those of the same mother; half-siblings through the father are not shown. How often people moved is a guess, and it sets how soon ancestors repeat. 60 frames a second in headless Chrome on the Mac; no real phone was tried.
- Descent: regions are blocks, so differences within a country hardly show. Many prehistoric shares are our own estimates. Eve's smaller branch has 22 million people here and probably about 100 million in reality. Two people from one country never share a foremother within 5,000 years here, which is rarer than in reality. More in `data/LINEAGE-TARGETS.md`.
- `data/descent/stocks-2024.csv` was made from the UN's workbook by hand (`stocks.py`), not by `make data`.
- Family story: the last six steps ran at 60 frames a second in headless Chrome on the Mac; so did the map steps. Checked on desktop and on an emulated phone, not on a real one.
- Phone performance was only tested in an emulated phone with a slowed processor, not on a real one.
