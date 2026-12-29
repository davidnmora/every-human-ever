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
