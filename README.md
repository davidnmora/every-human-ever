# every-human-ever

Everyone who has ever lived, in one zoomable picture. Three pages are live:

- the [hexagon map](https://davidnmora.github.io/every-human-ever/): the world's population from 10,000 BC to 2100, one hexagon per million people;
- the [map tree](https://davidnmora.github.io/every-human-ever/tree/): those maps stacked through time, from Adam and Eve and one trunk in Africa to today's crown; cut it at any year to see that year's map;
- the [family tree](https://davidnmora.github.io/every-human-ever/family/): a guided story that opens with Eve and her whole tree by night, goes down to one (simulated) woman in India, and climbs back through her family tree, two strangers in Peru and Brazil and everyone's maternal lines, to "Mitochondrial Eve" and what became of the women beside her, then up everyone's paternal lines to "Adam"; then explore it freely.

More:

- [PLAN.md](PLAN.md): the design. [PROGRESS.md](PROGRESS.md): where things stand. [data/FORMAT.md](data/FORMAT.md): the exported files.
- [data/LINEAGE-TARGETS.md](data/LINEAGE-TARGETS.md): how who descends from whom was modelled and how well it fits what is known. [data/lineage-research/](data/lineage-research/README.md): the sources.
- How sure it is: every step of the story is labelled measured, estimated, our model or made-up example; lines fade with age; and "Show another possible history" draws the maternal lines again with other luck.
- Drawing choices worth knowing: maternal lines are solid and paternal ones hollow; on the family page years get closer together going up, and the way from Siberia to the Americas, really a short one over the Bering Strait, sweeps along the top because the map puts its two sides at opposite edges.
- `make dev` runs the site (first `npm install` in `web/`). `make data` rebuilds the data (about a minute and a half; needs Python 3.12 and Node).
- Every push to `main` deploys.

Population: [Our World in Data](https://ourworldindata.org/grapher/population-long-run-with-projections) (CC BY 4.0), from HYDE 3.3, Gapminder and UN World Population Prospects 2024. Births: [Population Reference Bureau](https://www.prb.org/articles/how-many-people-have-ever-lived-on-earth/) and, from 1950, the UN. Projection range: [UN WPP 2024](https://population.un.org/wpp/) (CC BY 3.0 IGO). Outlines: Natural Earth. Inspired by [Howtown](https://www.youtube.com/shorts/S4qkMsPTtsE).
