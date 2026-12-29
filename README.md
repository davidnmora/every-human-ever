# every-human-ever

Everyone who has ever lived, in one zoomable picture. Four pages are live:

- the [hexagon map](https://davidnmora.github.io/every-human-ever/): the world's population from 10,000 BC to 2100, one hexagon per million people;
- the [map tree](https://davidnmora.github.io/every-human-ever/tree/): those maps stacked through time, from one trunk in Africa to today's crown; cut it at any year to see that year's map;
- the [river](https://davidnmora.github.io/every-human-ever/river/): about 105 billion lives as threads, from all of history down to one (simulated) person;
- the [family tree](https://davidnmora.github.io/every-human-ever/family/): a guided story from one (simulated) woman in India, through her family tree and everyone's mother lines, to "Mitochondrial Eve", what became of the women beside her, and "Adam"; then explore it freely.

More:

- [PLAN.md](PLAN.md): the design. [PROGRESS.md](PROGRESS.md): where things stand. [data/FORMAT.md](data/FORMAT.md): the exported files.
- `make dev` runs the site (first `npm install` in `web/`). `make data` rebuilds the data (about a minute and a half; needs Python 3.12 and Node).
- Every push to `main` deploys.

Population: [Our World in Data](https://ourworldindata.org/grapher/population-long-run-with-projections) (CC BY 4.0), from HYDE 3.3, Gapminder and UN World Population Prospects 2024. Births: [Population Reference Bureau](https://www.prb.org/articles/how-many-people-have-ever-lived-on-earth/) and, from 1950, the UN. Projection range: [UN WPP 2024](https://population.un.org/wpp/) (CC BY 3.0 IGO). Outlines: Natural Earth. Inspired by [Howtown](https://www.youtube.com/shorts/S4qkMsPTtsE).
