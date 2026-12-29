# Directive: maternal lines that behave like the real ones

Written 2026-12-29 for a fresh session. Read `PROGRESS.md` first, then this. David wants a very large effort here: get the science and the model right before touching the pictures.

**Carried out in full on 2026-12-29.** Results and limits: `data/LINEAGE-TARGETS.md`, `PROGRESS.md`.

## Goal

The family tree shows one maternal line per million people today, back to Mitochondrial Eve. Who lived where is based on data, but who descends from whom is mostly our own rough guess, and it is wrong in ways that matter. Rework it so that the lines cross, merge and branch about when, where and in what numbers genetics and history say they did. Then use one real contrast, Priyanka and someone from the Americas, to tell it.

## What David asked for

1. **Replace Reza** with someone in the Americas, who is more plausibly unrelated to Priyanka. Their line should also serve as the worked example for the Americas as a whole.
2. **Explain the lines far better.** Is there a better word than "thread"? Does each always stand for a million people? Do they never mix? Why are there super thick ones from about 50,000 BC back?
3. **Rework the data** to approximate how genetics, migration and descent really played out. This is the main work.

## What is wrong now (measured 2026-12-29)

| Now | Why |
|---|---|
| About 27% of North America's lines leave the Americas, and 1% of South America's. | `simulate()` in `pipeline/people.py` moves people only when a continent's own births cannot explain its population. Migration alongside natural growth, and the replacement of one people by another, never show. |
| The collapse of the Indigenous population after 1492 does not change who descends from whom. | Same cause. |
| 47 of Asia's lines come from South America in the last centuries. | The same rule run backwards: any continent with "spare" people is a source. |
| 107 separate lines leave Africa, though six carry most of the people. | Everyone outside Africa should come down to two (M and N), soon after leaving. |
| Three quarters of the lines of the Americas meet Priyanka's only in Eve herself, 147,000 BC. | Same cause. They should meet hers no earlier than about the exit from Africa. |
| Nothing marks farming spreading into Europe, the Bantu expansion, the settling of the Pacific, and so on. | Descent knows only six continents, local mothers and a small constant `EXCHANGE`. |

## 1. Targets first

Research and write `data/LINEAGE-TARGETS.md`: a table of targets, each with a value, a range, a source and how sure it is. Check every number at its source; the ones here are from memory and only show the kind of thing wanted. Agree on the table before modelling.

- **The tree itself:** dates of Eve, of L3, of M and N, and of the main branches; how many lineages left Africa and when.
- **Today's mix, by country or region:** the share of people whose maternal line is Indigenous American, European, African or Asian. It differs greatly between Mexico, Peru, Brazil, Argentina, the Caribbean, the US and Canada. Maternal shares differ from overall ancestry, often a lot.
- **Settling:** Australia and New Guinea, Europe, the Americas (including the pause in Beringia and the few founding lineages A, B, C, D and X), the Pacific, Madagascar.
- **Later movements:** farmers into Europe, steppe migrations (mostly men, so weaker in maternal lines), the Bantu expansion, back-migration into Africa, Austronesians, the slave trades, colonial settlement, and migration since 1800.
- **When lines meet:** typical dates for two people from the same village, country, continent, and from different continents.

## 2. Model

Choose the approach after the targets are known, and write down why. Questions to settle:

- **Regions.** Six continents are too coarse. Perhaps 20 to 40 regions, with countries made of them.
- **Who descends from whom** needs its own table: for each region and period, the share of mothers from each other region. Recent periods from migration and slave-trade records and today's genetics, older ones from the literature. Do not infer it from gaps in population.
- **Male and female movement differ.** Mothers and fathers need separate shares.
- **Growth and bottlenecks** set when lines merge. Effective population size, not the census, is what matters.
- **Fit or design?** Prefer mechanisms with sourced inputs, tuned to the targets. Never hand-place single lines.

Keep: parents computed from the person rather than stored, everyone's mother traceable in the browser, totals that agree with `population.json`, the same answer on every visit, and a rebuild of a few minutes at most. If one of these stands in the way, say so and ask.

Test against the targets: a script that prints every target beside the result, with the main ones guarded in the test suite. Report misses honestly, here and in "About the family tree".

## 3. Explain the lines

Use one term everywhere: **maternal line**. It is what geneticists say, and it is plain. "Matriarchal" means ruled by women. "Thread" may stay as an image once, not as the term. The page now mixes "thread", "line" and "mothers' line".

The story must make these clear, each when it first matters, in words and picture:

- **A line is one person's:** her mother, her mother, and so on. Each step is one woman.
- **One line per hexagon is a sample.** We follow one person out of each million. The others in the hexagon have lines of their own, which are not drawn. A line does not mean that a million people lived there in the past.
- **Lines never mix; they only merge.** Going back, two lines meet when two people had the same foremother, and stay together from there. People mix all the time, through fathers too, but each person still has exactly one maternal line. All other ancestors are left out.
- **Thickness is how many of today's lines have merged**, so how many living people descend from that woman through mothers. It is not how many people were alive. That is why few, thick lines remain far back. Show it with a small example and a key before the thick ones appear. Consider also showing how many people were alive then.

## 4. Story

- Pick a simulated person in the Americas whose maternal line is Indigenous, perhaps in Peru, Mexico or Bolivia. Suggested arc: the line stays in the Americas for over 10,000 years, crosses from Siberia, and meets Priyanka's in Asia or near the way out of Africa, tens of thousands of years ago.
- Consider a second person in the Americas whose line crosses the Atlantic within a few centuries, for contrast.
- The steps about everyone in the Americas then repeat what the reader has just seen one line do.
- "Unrelated" needs care: they are related through mothers only long ago, but probably much sooner through other ancestors.
- Priyanka herself may change if the people change. Pick again if needed; `story.test.ts` guards the facts.
- Be careful and plain about colonisation, the collapse of Indigenous populations and slavery. Name peoples respectfully and do not invent individual histories for real groups.
- David, 2026-12-29: change the story as much as needed to help people understand the data, its context and the approximations made. Say what is measured, what is estimated and what is our own model, where each first matters (phase 4), and in full in "About" (phase 5).
- Handle the Bering Strait better: it is at both edges of our map, and lines now sweep across Europe.

## Phases

David, 2026-12-29: carry out the whole plan without stopping for approval. Commit after each phase and update `PROGRESS.md`, so that a fresh context can go on from there.

1. Targets, with sources. (No longer waits for David's approval.)
2. The new model of descent, with the comparison script. Repeat until it fits.
3. Rebuild the data and check all three pages.
4. The explanation of maternal lines, the new second person, and the steps on the Americas.
5. "About", `data/FORMAT.md`, known limits, a check on phones, deploy.

Research suits parallel subagents, one per part of the world or question. Model choices and the story's words stay on the main thread.
