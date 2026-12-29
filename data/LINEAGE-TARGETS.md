# What the maternal lines should look like, and how the model gets there

Written 2026-12-29. The research, with how each number was checked, is in `lineage-research/`. What the model uses is in
`descent/`: every row has its source and how sure we are.

| File | Holds |
|---|---|
| `descent/regions.csv` | 42 regions: when each was settled, from where, and through how many people today's lines pass |
| `descent/moves.csv` | About 120 movements: from, to, when, the share of mothers who came with them (value, low, high), how much stronger the movement was among men |
| `descent/stocks-2024.csv` | Recent migrants by region, from the UN |
| `descent/targets.csv` | The 68 targets below |

## Approach, and why

1. **Regions, not continents.** People are numbered by region. The countries of a region share its history; China and Russia are split in two. Beringia is a region that nobody lives in after 13,000 BC.
2. **Who descends from whom is a table of its own.** For each region and period: the share of those born whose mother lived in another region. It comes from the movements, never from gaps in population. Women and men have separate shares, because many movements were mostly of men; a maternal line uses only the women's.
3. **A pool of ancestors sets when lines merge.** Most women of the past have no descendants today through daughters alone. `regions.csv` says how many people belonged to the group that has. Small pools (the exit from Africa, Beringia) make lines merge there; large ones keep them apart.
4. **Fitted, not designed.** `pipeline/descent.py` moves the shares within their sourced ranges until today's mixes fit. No single line is placed by hand.
5. **One of many possible histories.** Which woman is whose mother is decided by lot. We drew 18 histories and use number 18: it misses no target, and the lines outside Africa divide 55 to 45, much like M and N. One other missed none; most missed one to three. So the picture is one that could have been, not a reconstruction.

## Targets and results

`node web/scripts/targets.ts --save` writes this table. Mixes are percentages, meetings thousands of years ago (means).

<!-- table -->
| Target | Wanted | Result | Sure? | Source |
|---|---|---|---|---|
| us-american | 15 (11 to 20) | 15.3 | medium | NHANES and census weights, our calculation (americas.md) |
| us-european | 63 (56 to 70) | 63.8 | medium | As above |
| us-african | 14 (11 to 18) | 15.5 | medium | As above |
| us-asian | 8 (5 to 11) | 8.8 | medium | As above |
| canada-american | 5 (2 to 10) | 5.0 | low | No maternal figure; from the census |
| canada-european | 70 (60 to 80) | 69.5 | low | As above |
| mexico-american | 89 (85 to 93) | 90.5 | high | Bodner 2021, n=2,021 |
| mexico-european | 8 (5 to 11) | 7.5 | high | As above |
| central-american | 90 (83 to 96) | 90.8 | medium | El Salvador 91, Panama 83, Guatemala 91-100 |
| cuba-group-american | 32 (24 to 42) | 34.3 | medium | Cuba 35 (n=943), Dominican Republic 22, Puerto Rico 61 (n=800), weighted |
| cuba-group-european | 21 (14 to 28) | 20.3 | medium | 27, 19, 12 |
| cuba-group-african | 47 (37 to 57) | 54.5 | medium | 39, 61, 27 |
| haiti-african | 98 (92 to 100) | 94.5 | high | Bukhari 2017, Wilson 2012, Deason 2012 |
| andes-american | 89 (84 to 95) | 88.3 | medium | Colombia 85 (n=1,526), Peru 90, Bolivia 98, Ecuador 96 |
| andes-african | 5 (2 to 8) | 8.0 | medium | Colombia 5, Peru 6, Bolivia 1 |
| venezuela-american | 78 (68 to 86) | 76.5 | low | Gomez-Carballa 2012, two places |
| brazil-american | 35 (29 to 41) | 36.0 | medium | Nunes 2025, n=2,723 |
| brazil-european | 23 (17 to 31) | 19.8 | medium | As above |
| brazil-african | 42 (35 to 48) | 42.0 | medium | As above |
| chile-american | 87 (80 to 92) | 86.5 | medium | Chile 88 (n=659), Paraguay 87 (n=537) |
| argentina-american | 68 (52 to 77) | 75.0 | medium | Argentina 75 (n=7,431) or 54 (n=246); Uruguay 34 |
| argentina-european | 28 (20 to 44) | 26.3 | medium | As above |
| australia-indigenous | 4 (2 to 7) | 4.8 | low | Census ancestry, our calculation |
| australia-european | 72 (62 to 80) | 64.0 | low | As above |
| newzealand-pacific | 22 (16 to 30) | 21.8 | low | Maori descent 19.6 percent, other Pacific peoples 8 |
| southafrica-local | 28 (20 to 38) | 22.5 | low | L0d/L0k about 28 percent of South Africa, our weighting (africa.md) |
| southafrica-eurasian | 8 (5 to 12) | 8.3 | low | Census groups |
| zambezi-local | 4 (1 to 10) | 6.3 | medium | L0d/L0k 3 percent or less (Barbieri 2014) |
| ethiopia-eurasian | 28 (20 to 37) | 22.0 | medium | Ethiopia 21-37, Somalia 39, Sudan 17 |
| northafrica-african | 22 (16 to 30) | 21.5 | medium | Morocco 16-20, Algeria 20, Tunisia 27-30, Egypt 23 |
| madagascar-asian | 50 (38 to 62) | 47.3 | low | Ricaut 2009, partly from a search summary |
| arabia-african | 20 (12 to 30) | 19.8 | medium | Yemen 38, Oman and Qatar 16, Saudi Arabia and Emirates 10 |
| europe-farmers | 70 (55 to 85) | 66.2 | low | Hunter-gatherers leave about 15 (10-25) percent, and the steppe adds some of its own (Fu 2012, our reading) |
| europe-african | 1.5 (0.2 to 5) | 2.6 | medium | L under 1 percent, plus recent immigrants |
| britain-steppe | 40 (20 to 60) | 38.5 | low | 90 percent turnover by people who were themselves about half steppe on the mothers' side |
| kazakh-eastern | 42 (32 to 52) | 40.5 | medium | Kazakhs 50, Uzbeks 45, Tajiks 30 |
| iran-western | 90 (83 to 96) | 89.8 | high | Derenko 2013, n=352 |
| india-western | 12 (8 to 17) | 15.6 | medium | Metspalu 2004, n=2,544 |
| pakistan-western | 42 (28 to 55) | 50.0 | medium | Punjab 43, east of Iran 26-57 |
| india-eastern | 5 (3 to 10) | 4.3 | medium | Castes 4, all samples 10 |
| bengal-eastern | 15 (6 to 28) | 17.5 | low | Bangladesh about 7 (n=30), more in Nepal and Bhutan |
| southchina-northern | 42 (30 to 56) | 42.8 | low | Northern lineages 36 percent of 657 southern Han, our sorting of Wen 2004's table; a summary of the paper says about half |
| japan-jomon | 14 (9 to 20) | 15.5 | medium | M7a and N9b 9.2 percent at least; other summaries 12-17 |
| islands-local | 75 (62 to 88) | 77.4 | medium | At most about 20 percent out of Taiwan (Hill 2007) |
| siberia-european | 72 (60 to 85) | 71.5 | low | Russians 85 percent of Siberia, with Mongolia |
| polynesia-asian | 88 (78 to 97) | 85.0 | high | 94 percent of native Polynesians (Kayser 2006, n over 400); lower here because recent settlers are counted too |
| eve | 150 (140 to 160) | 144.9 | medium | Thousand years ago. Fu 2013: 157 (120-197); Rieux 2014: 143 (112-180) |
| exit-lineages | 2 (1 to 4) | 3.0 | high | M and N (Posth 2016) |
| exit-larger | 55 (45 to 75) | 55.1 | low | Share of the larger of M and N among people outside Africa: M is 65 percent in India, about half in East Asia, none in Europe; our estimate |
| lines-100 | 8 (5 to 16) | 8.0 | medium | Branches of the dated tree (Mitotree 2026 preprint, counted by us) |
| lines-70 | 33 (18 to 45) | 27.0 | medium | As above |
| lines-50 | 200 (90 to 260) | 91.0 | medium | As above. Ours follows fewer people, so fewer lines |
| lines-40 | 400 (180 to 480) | 214.0 | medium | As above |
| lines-20 | 1600 (800 to 1900) | 940.0 | medium | As above |
| america-founders | 15 (10 to 40) | 40.0 | medium | At least 15 founding lineages (Perego 2010) |
| america-eastern | 95 (80 to 100) | 100.0 | high | Founders A, B, C, D are East Asian branches; X is rare |
| america-asia | 45 (23 to 70) | 54.6 | medium | Sister branches 18-27 thousand years ago at the closest; M or N 50-58; L3 66-78 |
| india-america | 58 (50 to 72) | 55.2 | medium | M or N 50-58, L3 66-78 (Posth 2016, Mitotree) |
| europe-europe | 46 (36 to 56) | 50.2 | low | 1000 Genomes differences, rescaled so that Europe and East Asia meet about 60 |
| china-china | 58 (45 to 64) | 52.3 | low | As above |
| india-india | 57 (45 to 66) | 52.9 | low | As above |
| japan-japan | 56 (42 to 64) | 50.6 | low | As above |
| nigeria-nigeria | 94 (72 to 115) | 102.7 | low | As above |
| europe-china | 60 (52 to 72) | 57.3 | medium | The dated tree |
| europe-nigeria | 94 (75 to 130) | 103.8 | low | As above |
| britain-close | 0.17 (0 to 0.6) | 0.0 | low | Percent of pairs who meet within 1,000 years: at most (tree.md) |
| china-close | 0.5 (0 to 1.7) | 0.0 | low | Percent of pairs within 5,000 years: at most (tree.md) |
| india-close | 1.3 (0 to 3) | 0.0 | low | As above |
<!-- end -->

## How sure is this?

- **Measured:** today's mixes where a large national sample exists (Mexico, Brazil, Cuba, Puerto Rico, Colombia, Iran, Panama), the order of the tree's branches, and the two lineages outside Africa.
- **Estimated by others:** dates of branches (clocks differ by a factor of 1.6), populations before 1800, sizes of early groups, the slave trade by region.
- **Our own estimates:** most shares of prehistoric movements (published figures are of the whole genome, rarely of mothers), the exchange between neighbours, how far people moved within a region, Canada's and Australia's mixes, and the place of the first people. All are marked `low` in the files.

## Where the model falls short

- Eve's smaller branch (L0) leads to 22 million people here. By our rough count from `lineage-research/africa.md` it is about 100 million.
- Pairs from one country never meet within 5,000 years in our sample, rarer than in reality; the targets for this are only upper limits.
- Regions are blocks. Punjab and Kerala, or Quebec and Ontario, differ in reality and hardly do here; the same goes for groups within a country.
- Some movements had to go to the edge of their range to fit (`pipeline/descent.py` lists them): Britain's part in the United States before 1790 and Africa's before 1808, for example, because our people of 1800 have children at the same rate wherever they came from.
- Mean meeting times within a country come from 1000 Genomes samples of single cities, and we rescaled them by 1.5 so that Europeans and East Asians meet about 60,000 years ago, as the dated tree demands. They are weak targets.
- Eve is held to about 150,000 years ago by a small first group. Her date is an input as much as a result.
- The targets were also used for fitting, so meeting them shows that the model can agree with the evidence, not that it predicts it.
