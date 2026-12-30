# Directive: one continuous picture, real figures, and Adam's tree

Written 2026-12-29 for fresh sessions. Read `PROGRESS.md` first, then this. It follows David's review of the 31-step story on `/family/`. One phase per context window. Each ends with a commit, a deploy and an updated `PROGRESS.md`.

## What David asked for

1. **No wrapping around the map's edge.** Lines from Siberia to the Americas simply bend across the picture.
2. **A proper opening.** Religious texts say we all descend from one woman; science found a real Eve, and a real Adam; today we draw their entire family tree, with some surprises.
3. **Show the million.** Step 17 (`sample`) claims a million people and shows about a thousand dots, and Priyanka's black dot is unexplained. Zoom right in to Priyanka as a simple 3D figure among a million others, then out until they become the colour of the hexagon.
4. **Object permanence.** Every step keeps something on screen that carries over into the next. Step 18 (`merging`) breaks this: it swaps in a separate diagram.
5. **Free hands.** Drag and pan as much as you like, at any time. The next step starts from wherever you left the view.
6. **Zoom out for real.** Do not squeeze the lines to fit more years in. Make them somewhat shorter overall, then move the camera back to reveal more above. A blend is fine if needed.
7. **"Why Africa?"** in the note of step 25 (`eve`) answers a question nobody on that step has asked.
8. **People, not dots.** Simple human figures for women and men, everywhere in the piece.
9. **Adam's tree is built too:** everyone's paternal lines, not just the dashed sketch. (Decided 2026-12-29, when asked.)

## Principles for every step

- Name what carries over from the step before and into the step after: a figure, a line, or the map. If nothing does, redesign the step. Keep this as a column in the table of steps below.
- One scene and one camera. Nothing is drawn in screen space over an emptied scene, except words and keys.
- A number in the words must be true of the picture. "A million" means a million are there.
- The words never refer to something the reader has not met yet.

## Phase 1. Camera and lines (items 1, 5, 6)

**Remove the wrapping.** Take out `AROUND`, `Round`, `roundOf`, `apart`, `cutAt` and the wrapping in `between` and `smoothed` (`web/src/model/lines.ts`), and their uses: `overEdge`, `routeOf` and `onRoute` in `web/src/pages/family/main.ts`, `family.worker.ts`, `web/scripts/trace.ts` and `lines.ts`, `story.test.ts`. Rebuild `lines.bin`.
- On our map, the Americas are far left and Siberia far right, so the lines must cross the picture. Going back in time they should sweep over in one calm curve along the **northern edge** of the map, so nobody reads it as a trip through Europe or Africa. Spread the crossing over several thousand years, not one 1,000-year step.
- Three people's own lines and the world's lines must take the same way.
- Rewrite what describes the wrap: steps `strait` and `bridge`, "About", `README.md`, `data/FORMAT.md`. Say plainly that the real way was short, over the Bering Strait, and only looks long because this map puts its two sides at opposite edges.

**Zoom for real.** Now every step sets `span` (years in view) and the height of a year is `1 / span`, while the map keeps its size. So lines get squashed. From 500 to 150,000 years is a factor of 300, so a true zoom on an even time axis would shrink the map to a speck.
- Try first: **a fixed, stretched time axis**, such as `height = ln(1 + years ago / a)`. With `a` = 300, the steps from 1480 to Eve need a zoom of about 6 instead of 300. Lines then keep their length and shape for good, and the camera does all the moving.
- If the map gets too small, blend: let the axis compress by at most 2x on the way, and keep the map at least about a third of the picture's width.
- The first steps, from Priyanka to her tree of ancestors, cover about 100 to 800 years. They may keep an even axis of their own, handing over at `line`. The lines are not to jump there.
- Apply the axis in one place: `stand()` in `web/src/render/strokes.ts` and one function in the model for `heightOf`. **Trap:** pieces of line are straight between their ends, so on the new axis a joining line must be placed by height and not by year (`placeAt`, `onLine`, `onRoute`), or lines will miss each other where they merge.
- The ruler must make the stretching obvious, with uneven round years, and one step must say it once: "higher up, the same distance is more years."
- Compare both with screenshots of `cousins`, `everyone`, `apart` and `climb` before settling. Write the choice down here.

**Free hands in the story.** Today `pointermove` returns at once if there is a story.
- Split `Shot` into **camera** (place, height, distance, turn, tilt) and **content** (all else). Touching the picture hands the camera to the reader; the content carries on to its end.
- Drag pans. Shift-drag or right-drag turns. Pinch or ctrl-wheel zooms at the pointer; two fingers also turn. The plain wheel still turns the page.
- The story's controls sit right above its words. The beads are grouped into six chapters (`CHAPTERS` in `story.ts`); only the current one shows all its beads and its title.
- Next, back and the beads blend from the view as it is now to the next step's shot. A turned view goes back the shorter way.
- Limits only so that the scene cannot be lost. A small "Back to the view" button appears once the reader has moved.
- The same gestures work in exploring, where drag now turns or zooms.

**Done when:** no line leaves the picture; from `alone` to `climb` lines keep their length, or shrink by at most 2x; every step can be dragged, also in mid-move, and Next goes on smoothly from there; frame rate measured on the heaviest steps (`everyone` to `climb`).

## Phase 2. Figures (item 8)

- Two simple 3D figures, a woman and a man, in one friendly, plain style: head and body, no faces. Tell them apart by more than colour, and without leaning on a dress alone. Made in code, small enough to draw thousands of times.
- They replace `Dots` in `web/src/render/strokes.ts` everywhere: Priyanka, her family and ancestors, Rosa, João, Eve, Adam, their children, the village, the ends of lines. `Dots` already knows who is `female`.
- Sizes: full 3D when large, a flat silhouette when small, and below about 6 pixels a simple mark, because nothing can be recognised there. The change must not show. The doubling tree has up to 17,000 ancestors (5,000 on phones), so test it there.
- The three people need to be recognisable each time: their hexagon's outline, name and place, and perhaps a colour or a detail of their own.
- Clicking and hovering keep working with the new shapes (`personAt`).

**Done when:** no person in the piece is a dot at a size where a figure would be readable, on desktop and on the emulated phone.

## Phase 3. The million (item 3)

David again, 2026-12-29, on step 17 as it is: "one small figure = 1,000 people" is a confusing abstraction that is never used again. **Every figure is one person, always.** Zoom all the way down to Priyanka in a dense cluster of single people, then back out, while a sea of individuals gets smaller until it blurs into the hexagon's colour. The viewer should come away believing that **every** hexagon on the map is not a flat colour but a million people. Zoomed out, one colour or texture may stand for them.

- A million people on a six-sided grid in the hexagon: 577 rings around the middle give 1,000,519 places, so leave 519 out at the corners and it is **exactly a million**. Priyanka is in the middle.
- Zoom: from her figure at full height out to the whole hexagon, about a factor of 1,000, on the same camera.
- Drawing: only the few thousand figures nearest the camera are real ones. All others come from a shader on the hexagon that works out the grid point under each pixel, draws the silhouette, and fades to the average colour once a person is smaller than about 2 pixels. Choose the colours of figures and ground so that their average **is** the hexagon's colour; then the end of the zoom is the map itself, with no cross-fade.
- Women and men about half each, placed by a fixed hash. Positions relative to the hexagon, or the numbers get too coarse at this zoom.
- The words count as it goes: her, a hundred, ten thousand, a million.
- The words must state the link: these are the million people Priyanka stands for; she is the one we picked, and hers is the one line we draw.

**Done when:** a slow recording from figure to map shows no pop, no shimmer and no change of colour at the end, on desktop and on the emulated phone.

## Phase 4. The story (items 2, 4, 7)

**New opening, two steps.** Drafts; keep David's voice:

> 1. Sacred texts of **Judaism, Christianity and Islam** tell of one woman and one man from whom we all descend. Amazingly, science has since found **a real-life Eve**: a woman everyone alive descends from, mother by mother. And **a real-life Adam**, through fathers.
>
> 2. Today, for what we believe is **the first time ever**, let's draw Eve's entire family tree, from the **8.2 billion people** alive today back to her. There will be some surprises.

- Step 2 says "Adam's and Eve's" only once phase 7 is live.
- Check before publishing: the texts and how each puts it; that the number matches the one used in the other steps. Search for earlier drawings of such a tree. If "the first time ever" cannot be backed up, narrow it to what can, and record what was found in `data/lineage-research/`.
- Notes must add, briefly: nobody found her remains, her existence follows from DNA; she and Adam were not a couple and not the first people; "entire" means one line for every million people.
- Picture: her figure, then his, high up in the dark; then the lines run down from Eve, spreading, to the map of everyone today; then in to one figure, Priyanka. The end of the story returns to the same picture.
- Later steps now need new words, as they reveal Eve for the first time: `hexagon`, `grandmother`, `parents`.

**Merging without the sketch.** Delete `MergingPicture`. David again, 2026-12-29: step 18 is totally disconnected from the map; the demonstration has to use the real map, real lines and real people. Tell it on the picture already there: `cousins` ends with the three lines meeting. Stay on it, and count at the joints: 1 line, 2 lines, 3 lines, thicker each time. Then a few of the neighbours' real lines appear and merge as well.

**New order there:** `cousins` → `merging` (same picture) → `sample` (down Priyanka's line into her hexagon, to her figure, and out through the million) → `everyone` (the camera keeps pulling back, and every hexagon grows its line).

**"Why Africa?"** Move the reason to where Africa first matters, the step `africa`, in the main words: the oldest branches of the maternal tree are found among people there. At `eve`, say where she lived in the main words and keep only the note about the smaller branch.

**Then check all steps** against the principles, above all these joints: `sized` → `hexagon`, `grandmother` → `parents`, `line` → `rosa`, `eve` → `beside` (Eve's own figure should become the Eve of the village), `tally` → `adam` → `couple`. Write the table of steps here with its carry-over column. Fewer steps are welcome.

**Done when:** the table has no gaps; a recording of the whole story has no cut; every step is looked at on desktop and on the emulated phone; words follow the wording rules in `PLAN.md`.

## Phase 5. Adam: research and targets (item 9)

As in phase 1 of `LINEAGES.md`: `data/lineage-research/` for facts and sources, and the table in `data/LINEAGE-TARGETS.md` gets a part for fathers. Check every number at its source; those below are from memory.

- **The tree:** date of Adam (studies range widely; `web/src/model/adam.ts` uses 252,000 BC, with a band from 298,000 to 198,000 BC), the oldest branches A00 and A0, the exit from Africa (C, D, F), and where his line may have been.
- **Where fathers differ from mothers:** the collapse in the number of paternal lines about 5,000 to 7,000 years ago; steppe migrations into Europe and South Asia; the Bantu expansion; Han expansion to the south; the Americas after 1492, where the paternal lines are far more European than the maternal ones; the few very large recent lineages, such as the one linked to the Mongol empire, with how contested they are.
- **Today's mix** of paternal lines by country or region, and typical dates at which two men's lines meet.
- Women have no Y chromosome, but every woman has a father and so a paternal line. Settle the words for this early: "paternal line", for everyone.

**Done when:** each target has a value, a range, a source and a confidence.

## Phase 6. Adam: model and rebuild

- `descent.json` already has a separate `fathers` table (from the factor for fathers in `data/descent/moves.csv`). It has never been tested against anything: only the maternal side was fitted.
- New needs: fathers merge faster than mothers (fewer men have most of the children, and the collapse above), with its own setting per period. Check what a change of father does to the rest: Priyanka's family tree, `doubling` and `folding` use fathers too, and the maternal lines must stay **exactly** as they are.
- The simulated people begin after Adam's likely date. Decide how to go back far enough: extend them, or let the last few lines run on beyond them in a way that is openly marked as a sketch.
- Trace paternal lines for the same person of every hexagon into their own file. `lines.bin` is 0.8 MB; load Adam's only when the story gets near it.
- `targets.ts` covers both sides; main targets are guarded in the tests. Keep some targets **out of the fitting** and report on them separately, which the maternal side lacks.

**Done when:** targets are printed beside results, misses are written down, and maternal results are unchanged.

## Phase 7. Adam in the story

- The same map, axis, camera and figures. From the same hexagons and people, the maternal lines fade as the paternal ones grow, in a way that tells the two apart without relying on colour, which stands for the continent.
- Let Priyanka, Rosa and João lead again. Paternal lines should bring the surprises: people whose mothers' and fathers' lines lead to different continents, and the sudden narrowing about 5,000 to 7,000 years ago. Use what the model really shows.
- `adam` and `couple` are rewritten around the real lines. The opening now promises both, and the end shows both trees at once, with Eve and Adam where each lived.
- "About", `README.md`, `data/FORMAT.md` and phones. Move the finished directives' results into `PROGRESS.md`.

## Decisions and results

(Add here as phases finish.)

### Phase 1, done 2026-12-29

**The axis** (`web/src/model/axis.ts`): `height = a · ln(1 + years ago / a)` with `a` = 150 (`BEND`). Compared with 300: from the step back to 1480 to Eve the camera has to move away by 3 instead of 6 times, so the map stays larger. The years since 1480 are 22% of the height. The family tree has an even axis (`EVEN`); the bend is part of a `Shot` and changes on the way to `line`.
- The camera does most of the zoom, squeezing the rest: `SHRINK` = 0.45 in `story.ts`. From `everyone` to `climb` lines shrink by about 1.7 times, and the map ends at about half of its largest width. The steps back to 1480 leave room above the lines on purpose: "shorter overall".
- Places on a line are found by height (`share`), never by year. Close-ups of Eve and Adam are even again (`closeTo` in `main.ts`), because there a pixel is less than a float can tell apart on the bent axis.
- The ruler shows rounder and rounder years going up. `grandmother` says it once.

**The way from the Americas to Siberia** (`northward` in `lines.ts`): one curve north of the map, spread over 12,000 to 22,000 BC, before the smoothing. The world's lines and the three people's use the same function. `strait` and "About" say that the real way was short.

**Free hands** (`web/src/pages/family/view.ts`): a `Shot` is a `Camera` and content, and the reader's `View` is an offset to it.
- In the story the camera stays at its place on the map and in time while the step goes on (`keep`). Next sets off from the view as it is (`taken`): checked pixel by pixel on 16 steps.
- What is shown depends on the shot, never on where the reader went (`away` in a `Shot`).
- Pictures made for one step (village, merging) now stand in the scene, where their step is taken (`framed`), so they can be moved too. Phase 2 and 3 can build on this: everything is in one scene with one camera.
- Eve's close-up is now a real zoom, along the last two lines into her two daughters.
- In exploring, the plain wheel and the slider still zoom through time, and the camera's offset stays.
- Frame rate: 60 per second on `folding`, `joao` and `everyone` to `eve` in headless Chrome on the Mac, also with the processor slowed four times. No real phone was tried.

### Phase 2, done 2026-12-29

**Figures** (`web/src/render/figures.ts`, in place of `Dots`): one square per person, and a shader that draws a head and a body made of balls and cones, lit from the upper left. No triangles and no separate levels of detail: between 10 and 6 pixels of height a figure turns into the old mark (circle or square).
- Women: wide at the bottom, long dark hair. Men: wide at the shoulders, short hair. A figure has one colour from head to foot, the continent's, with only the hair darker: no skin colour is shown or suggested (David).
- Size is still that of the old dot (`size`); a figure is 3.2 times as high (`TALL`) and stands 1 below its place (`OVER`, `UNDER`). They turn with the scene but lean back when seen from above, so on the map they are seen from the front. Phase 3 can use the same shapes in its shader.
- Priyanka, Rosa and João (`own` 1, 2, 3): dark clothes like their lines, a pale outline, and a sash, two stripes or a hem in their continent's colour. `drawThree` in `main.ts` draws them in all steps; Priyanka is one object from the first step to the climb, and again at `adam`. Where Rosa and João are shown together they step a little aside.
- In the big tree people grow with the picture as the reader comes closer, up to `LARGEST`.
- Steps `parents` to `line` stand on a pale map (`onMap` in `story.ts`), seen from the angle of `grandmother`, so the map is there from `india` to `sample` (David).
- The world's lines start without figures, except Priyanka's: 8,000 would hide the map.
- 60 frames a second in headless Chrome on the Mac on `doubling`, `folding`, `line`, `cousins`, `climb` and `sons`, also as an emulated phone with the processor slowed four times. No real phone was tried.
- `merging` still shows its sketch; phase 4 replaces it.

Left for later from phase 1: `line` → `rosa` and `merging` → `everyone` still cross-fade (phase 4), and at the step after `doubling` more ancestors appear at once.

### Phase 3, done 2026-12-29

**The crowd** is a shader on the hexagons (`web/src/render/crowd.ts`). For every pixel it works out who stands there and draws them with the same code as the figures (`person` in `figures.ts`). There are no separate real figures near the camera, so there is no seam. The rules of the grid, exactly 1,000,000 places, are in `web/src/model/crowd.ts` and tested; the shader repeats them.
- **All** hexagons are crowds, at any step and in exploring. The reader can zoom from the map down to single people in any of them; partly filled hexagons have fewer.
- Ground and people average to the hexagon's colour, which takes over between 6 and 2 pixels of height. Up close the ground is paler, so that people stand out.
- Priyanka is in the middle of hers and as large as the others, until she would get too small to find; then she stays at the size she has on the map. Her line is drawn throughout.
- One step became two: `among` (down to her) and `sample` (out to the map around India, 16 seconds, with a running count). They still come before `merging`; phase 4 changes the order. The end of `sample` is a map from above, from which `everyone` can go on.
- Seen from above, panning and zooming now stay on the ground (`ABOVE` in `view.ts`). From the side, zooming at the map does not lead down to the people. Between two close-ups far apart the camera rises and comes down again (`FAR` in `story.ts`).
- Checked: average colour from one frame to the next changes by less than 0.6 of 255 through the zoom, without pops. 60 frames a second in headless Chrome on the Mac at double resolution, also as an emulated phone with the processor slowed four times (its graphics chip was not slowed). No real phone was tried.

### Phase 4, done 2026-12-29

**The steps.** 33 instead of 32: three new ones (`sacred`, `tree`, `end`), and two gone (`india` is now part of `land`, `hexagon` of `sized` and `grandmother`). What carries over from the step before:

| # | Step | Carries over |
|---|---|---|
| 1 | `sacred` | (the start: Eve, then Adam, in the dark) |
| 2 | `tree` | both figures; the lines run down from Eve |
| 3 | `priyanka` | the lines sink into the map, which turns into the real one; then down to her |
| 4 | `land` | Priyanka and the real map |
| 5 | `sized` | the countries, Priyanka |
| 6 | `grandmother` | the hexagon map, Priyanka; Eve again |
| 7-9 | `parents`, `doubling`, `folding` | Priyanka on the map; her tree grows |
| 10 | `line` | the same tree, now pale, and her mothers |
| 11 | `rosa` | Priyanka, her line, the map |
| 12-15 | `alone` to `joao` | the same lines and people |
| 16 | `cousins` | all three lines |
| 17 | `merging` | exactly the same picture |
| 18 | `among` | Priyanka's line, followed down to her |
| 19 | `sample` | Priyanka and her line |
| 20 | `everyone` | the map, Priyanka and her line; all others grow |
| 21 | `crossings` | everyone's lines; João's and Rosa's in black |
| 22-23 | `apart`, `bridge` | the lines; Rosa's in black |
| 24-25 | `africa`, `climb` | the lines; all three in black |
| 26 | `eve` | the last two lines, Eve |
| 27 | `beside` | Eve herself, who steps into the village |
| 28-30 | `mothers`, `sons`, `tally` | the village |
| 31 | `adam` | Eve, who goes from the village back to her place above the map |
| 32 | `couple` | Adam |
| 33 | `end` | Adam; then the picture of step 2, with the three people |

- **"The first time ever" could not be backed up** (`data/lineage-research/opening.md`): many have drawn the maternal tree, though we found none scaled to everyone alive on a map. The words now say "As far as we can find, nobody has drawn it like this before". The number stays 8.2 billion, that of our map (2025); the UN's for the start of 2027 is 8.3.
- **Night** (`night` in a `Shot`, `darken` in `palette.ts`): all drawings share the one ground colour, and the page's own colours follow. Colours mixed with the ground when they are built must use `DAY`. Dark lines become light (`lit`).
- **Merging** (`web/src/pages/family/neighbours.ts`): the three lines get as thick as what has merged in them, then nine real lines from hexagons near theirs grow up beside them. They are picked by rule, not by hand, so that they merge at different heights. The numbers at the joints are counted, not written.
- A step can have a picture on the way (`via`), used in both directions; so far only `priyanka`.
- The generations after the tenth now grow in at `folding` instead of appearing at once.
- Checked: 41 pictures per step, compared one after another, on desktop and as an emulated phone: no step starts with a cut. 60 frames a second in headless Chrome on the Mac, also as a phone with the processor slowed four times. No real phone was tried.
- For phase 7: `sacred`, `tree` and `end` are ready for Adam's lines. `end` says that his is only a sketch so far.

### Phase 5, done 2026-12-29

Targets, results of the model as it is, and notes for phases 6 and 7 are in `data/LINEAGE-TARGETS.md`, in the part on fathers; sources in `data/lineage-research/fathers-*.md`.
- 80 targets in `data/descent/targets-fathers.csv`, apart from the mothers' because those are fitted to `targets.csv`. 19 are marked `check` and must stay out of the fitting.
- The words: "paternal line", for everyone, women too.
- Without any fitting, the fathers' side misses about half of today's mixes. The `men` factors in `moves.csv` need fitting, and men need unequal success that runs in the paternal line.
- Adam stays at 252,000 BC. His band should become 305,000 to 188,000 BC (`web/src/model/adam.ts`, and the words of `adam`); left for phase 7, which rewrites that step.
- Not found: a share of northern fathers in southern China read at its source, and any figure for Canada, Honduras or Siberia's Russians.

### Phase 6, done 2026-12-29

How the model works, its results and its misses are in `data/LINEAGE-TARGETS.md`, in the part on fathers.
- 77 of 80 targets are met, 17 of the 19 set aside. Maternal lines are the same: same mothers, same joins, 0 of 68 missed.
- Of 8,246 paternal lines 244 are left 10,000 BC (3,286 of the maternal ones), 21 in 50,000 BC and 3 in 150,000 BC, where our people begin. From there to Adam is a sketch, marked by `sketch` in `fathers.json`.
- **For phase 7:** `fathers.bin` (0.6 MB) can be read with `parseLines`. Its people and hexagons are those of `lines.bin`, but in another order. `families.fatherLine(id)` gives one person's line. Lines cross from the Americas to Siberia as the mothers' do (`northward`).
- **For phase 7:** mothers and fathers of today are as before, but Rosa's father line leaves the Americas in 1709 and João's in 1895. If another way suits the story better, pick other people; do not pick another draw for it.
- Not changed: the mothers' generation is still 28 years, the fathers' comes to about 31.

### Phase 7, done 2026-12-29

**The steps.** 37 instead of 33: `fathers`, `oceans`, `sides` and `narrowing` are new, `adam`, `couple`, `end` and `tree` rewritten. Steps 1 to 30 are as in the table of phase 4.

| # | Step | Carries over |
|---|---|---|
| 31 | `fathers` | Eve goes from the village back above the map; her tree sinks into it; Priyanka and her maternal line, beside which the paternal one grows |
| 32 | `oceans` | Priyanka's two lines, the map; Rosa's and João's grow |
| 33 | `sides` | Rosa, João and their lines; everyone's maternal lines come back, and the paternal ones take their place |
| 34 | `narrowing` | the same paternal lines, further back, with a count of both kinds |
| 35 | `adam` | the paternal lines; Eve, above the map |
| 36 | `couple` | Adam |
| 37 | `end` | Adam; then the picture of step 2, with both trees |

- **Solid and hollow:** maternal lines are solid, paternal ones have two edges and a pale inside (`hollow` in `Strokes`). Below about 3 pixels there is no room for it, so there the words say which lines are shown. Where both start from one person, the paternal one is drawn 6 pixels to the side.
- **What the model shows:** in 1500, 118 of the Americas' 1,060 paternal lines were there, and 490 of the maternal ones. From 1000 to 5000 BC, paternal lines go from 7,906 to 531, maternal ones from 8,057 to 6,945. The three people meet 53,000 BC in the Near East. All numbers in the words come from the data.
- **Rosa's paternal line is not typical** of Peru, where about 1 in 5 is European. Her step says so. The draw was not changed for it.
- **Adam** stands where the simulated paternal lines end, in East Africa (`ADAM_SPOT`, tested), not in the middle of Africa as before. The words say that nobody knows where.
- **Loading:** `fathers.bin` is fetched from step `climb` on; the story waits at `fathers` if it is not there yet. Exploring still shows maternal lines only.
- **The opening** promises both trees, but only Eve's is drawn there ("Eve's comes first"), so that the page does not start with another 0.6 MB.
- In the last picture the two trunks stand almost in the same place in Africa, so Eve's covers most of Adam's below her.
- Checked on desktop and as an emulated phone with the processor slowed four times: no step starts with a cut, 60 frames a second in headless Chrome on the Mac. No real phone was tried.
