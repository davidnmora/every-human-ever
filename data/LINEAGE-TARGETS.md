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

# Fathers: what the paternal lines should look like

Written 2026-12-29 (phase 5 of `../ADAM-AND-EVE.md`), before any modelling. The research is in `lineage-research/fathers-*.md`, its
rules in `lineage-research/BRIEF-FATHERS.md`. If it and this file differ, this file counts. The table below is made from
`descent/targets-fathers.csv`, which is separate from the mothers' `targets.csv` because `pipeline/descent.py` fits the mothers to that one.

- **Words:** "paternal line", for everyone. Women have no Y chromosome, but every woman has a father and so a paternal line; she is not tested herself, but her father or brother shows it. We assume that women's paternal lines are mixed as men's are.
- **`check` targets stay out of the fitting.** They were picked before any result was seen; `andes-european` was then changed once, when a better source for Peru turned up. Report them separately.
- **"Now"** is what the model gives without any work on fathers: the mothers' movements, times the untested `men` factors of `moves.csv`, worked out by region. It misses 27 of 50 mixes, 6 of the 12 set aside for checking among them.

<!-- fathers -->
| Target | Wanted | Now | Use | Sure? | Source |
|---|---|---|---|---|---|
| us-american | 5 (3 to 8) | 8.7 **miss** | fit | medium | Hammer 2006, Lao 2010 and census weights, our calculation (fathers-americas.md) |
| us-european | 75 (69 to 80) | 70.8 | fit | medium | As above |
| us-african | 12 (9 to 15) | 13.6 | check | medium | As above; 27-30 percent of African Americans' paternal lines are European |
| us-asian | 8 (5 to 11) | 6.8 | fit | medium | As above |
| canada-american | 4 (2 to 7) | 2.1 | fit | low | No paternal study found; from the census |
| canada-european | 74 (64 to 80) | 76.4 | fit | low | As above |
| mexico-american | 31 (24 to 42) | 59.5 **miss** | fit | medium | Martinez-Cortes 2012, n=659, ten towns, not weighted |
| mexico-european | 65 (53 to 73) | 36.5 **miss** | fit | medium | As above |
| central-american | 35 (20 to 50) | 60.6 **miss** | fit | low | Panama 22 (n=408), El Salvador 31-49, Guatemala: Ladino 25, Maya 94 |
| cuba-group-american | 1 (0 to 5) | 9.9 **miss** | fit | high | Cuba 0, Puerto Rico 0 (n=121), Dominican Republic 3 (n=182) |
| cuba-group-european | 71 (60 to 82) | 36.4 **miss** | fit | medium | 79, 85, 59 |
| cuba-group-african | 27 (15 to 38) | 53.7 **miss** | check | medium | 20, 15, 38 |
| haiti-african | 73 (63 to 82) | 94.5 **miss** | fit | high | Simms 2012: Haiti 77 (n=123), Jamaica 67 (n=159) |
| andes-american | 32 (18 to 46) | 60.1 **miss** | fit | low | Colombia 8, Ecuador 34, Bolivia 28 (n=226), Peru 76 (Sandoval 2025, n=1,585; Lima 59), weighted by us |
| andes-european | 60 (45 to 76) | 32.8 **miss** | check | low | Colombia 79-88, Ecuador 61, Bolivia 65, Peru 15-23 |
| andes-african | 7 (3 to 12) | 6.9 | fit | medium | Colombia 5-16, Ecuador 5, Bolivia 7 |
| venezuela-american | 4 (0 to 15) | 58.1 **miss** | fit | low | Almost none in 13 towns (abstract, 615 people of both sexes); no exact number |
| brazil-american | 2.4 (0.5 to 8) | 11.0 **miss** | fit | medium | Nunes 2025 (n=2,723), quoted in Tavares 2026; Resque 2016: 8 percent at most |
| brazil-european | 71 (64 to 90) | 40.7 **miss** | fit | medium | As above; Resque 2016: 86-96 by region |
| brazil-african | 25 (10 to 32) | 47.7 **miss** | fit | medium | As above; Resque 2016: 15 percent at most |
| chile-american | 8 (3 to 15) | 57.0 **miss** | check | medium | Chile 8 (n=978), eastern Paraguay under 8 |
| argentina-american | 5 (1 to 11) | 38.4 **miss** | fit | medium | Argentina 5 (n=246), Uruguay 0-5 |
| argentina-european | 92 (84 to 98) | 58.2 **miss** | fit | medium | Argentina 94, Uruguay 93-99 |
| australia-indigenous | 1.4 (0.6 to 2.8) | 1.7 | fit | low | Census, and 44 percent of Aboriginal men with an Indigenous line (Nagle 2016, n=657) |
| australia-european | 74 (63 to 82) | 71.4 | fit | low | As above |
| newzealand-pacific | 17 (11 to 24) | 10.9 **miss** | check | low | Maori descent, 40 percent of men with a European line (Underhill 2001), other Pacific peoples |
| southafrica-local | 6 (3 to 13) | 16.8 **miss** | fit | medium | A and B2b: 5 percent of 343 Bantu speakers (Naidoo 2010), more in Khoe-San; B2a not counted |
| southafrica-eurasian | 11 (8 to 15) | 12.0 | check | low | White 7 percent of people, Coloured 8 percent with 38 percent European lines (Quintana-Murci 2010) |
| zambezi-local | 2 (0.5 to 8) | 3.0 | fit | medium | Maputo 1.3 Khoe-San and 1.3 other foragers (Rowold 2014, n=78) |
| ethiopia-eurasian | 22 (11 to 34) | 29.8 | fit | low | J and T: Ethiopia 17-31, Somalia 15, Sudan 30-40; partly second-hand |
| northafrica-african | 10 (4 to 17) | 14.4 | fit | low | Bekada 2013: 6-17 percent, but some of it is E-M35 |
| madagascar-asian | 21 (15 to 30) | 41.4 **miss** | check | high | Pierron 2017, 1,554 men in 257 villages; 50 percent of mothers in the same study |
| arabia-african | 11 (5 to 20) | 9.7 | fit | low | Abu-Amero 2009: 10-14; Bekada 2013: 15 |
| europe-steppe | 50 (38 to 63) | 45.9 | fit | medium | R1b-M269 and R1a: Spain 67, Netherlands about 60, Italy about 43, less in the Balkans; weighted by us |
| europe-farmers | 27 (14 to 42) | 69.2 **miss** | fit | low | G2a, J2, E-V13, T; some came later (our estimate) |
| europe-african | 1.5 (0.2 to 5) | 2.0 | fit | low | No good figure; as for mothers |
| britain-steppe | 62 (48 to 78) | 50.4 | check | medium | R1b and R1a: England about 62, Scotland 80; over 90 percent of 52 Bronze Age men (Olalde 2018) |
| kazakh-eastern | 40 (27 to 56) | 53.4 | check | low | Kazakhs 65-70 (Khussainova 2022, n=1,171), Uzbeks about 40, Tajiks few; weighted by us |
| iran-western | 90 (82 to 96) | 88.6 | fit | medium | Grugni 2012, n=938 |
| india-western | 45 (28 to 66) | 23.1 **miss** | fit | medium | R1a, J, G without L and R2, whose origin is disputed; 67 percent with them (1000 Genomes), 50-90 in Silva 2017 |
| india-steppe | 20 (12 to 30) | 6.3 **miss** | fit | medium | R1a: 17.5 percent of Indian men (Silva 2017), 13 in Tamil Nadu (n=1,680), 27 in 1000 Genomes |
| pakistan-western | 75 (58 to 92) | 55.5 **miss** | fit | low | Lahore 92 with L and R2 (n=48), the north-west over 75 |
| pakistan-steppe | 38 (24 to 52) | 23.9 **miss** | check | low | R1a: Lahore 35 (n=48), the north-west 50 (n=678) |
| india-eastern | 4 (1.5 to 9) | 8.5 | fit | medium | 1000 Genomes 2, Dravidian speakers 2.5, Munda 61 and Tibeto-Burman speakers 86 (Chaubey 2011) |
| bengal-eastern | 16 (8 to 32) | 21.9 | check | low | Bangladesh 12 (n=42), Tharu in Nepal 40 |
| southchina-northern | 65 (45 to 85) | 58.0 | fit | low | Wen 2004 has more northern lines among fathers than mothers; its number (82 percent?) seen only second-hand |
| japan-jomon | 38 (32 to 50) | 12.7 **miss** | fit | medium | D1a2 and C1a1: 37 percent of 2,390 men (Sato 2014); D1a2 alone 35 (Watanabe 2019); Hammer 2006 says 40 |
| islands-local | 77 (60 to 88) | 70.2 | check | low | 15-20 percent out of Taiwan (Soares 2016) |
| siberia-european | 72 (58 to 85) | 75.7 | fit | low | No paternal figure found; Russians 85 percent of Siberia, with Mongolia |
| polynesia-asian | 29 (17 to 47) | 80.6 **miss** | fit | medium | 28 percent of native Polynesians, 66 Melanesian (Kayser 2006, n over 400) |
| adam | 254 (190 to 307) | not measured yet | fit | medium | Thousand years ago. Karmin 2015: 254 (192-307); Petr 2020: 249 (213-293); 190 without A00 |
| exit-lineages | 3 (2 to 5) | not measured yet | fit | medium | C, D and FT (Haber 2019) |
| exit-larger | 90 (78 to 96) | not measured yet | fit | medium | FT; C and D are the rest |
| sampled-100 | 4 (3 to 8) | not measured yet | fit | medium | Lines of 1,243 men in 26 places (Poznik 2016), counted by us in two ways |
| sampled-70 | 8 (5 to 14) | not measured yet | fit | medium | As above |
| sampled-50 | 19 (13 to 32) | not measured yet | fit | medium | As above |
| sampled-40 | 27 (20 to 45) | not measured yet | check | medium | As above |
| sampled-20 | 66 (48 to 100) | not measured yet | fit | medium | As above |
| sampled-10 | 203 (150 to 270) | not measured yet | check | medium | As above |
| sampled-5 | 600 (450 to 780) | not measured yet | fit | low | As above; dates this recent are rough |
| america-founders | 4 (3 to 9) | not measured yet | fit | medium | Q-M3, Q-Z780, C-MPB373, perhaps C-P39 (Pinotti 2019) |
| america-eastern | 95 (80 to 100) | not measured yet | fit | medium | The nearest relatives of all founders are Siberian |
| america-america | 14 (11 to 22) | not measured yet | fit | medium | 1000 Genomes, Q only, n=37 |
| america-china | 50 (40 to 60) | not measured yet | check | medium | 1000 Genomes (fathers_meet.py) |
| india-america | 48 (38 to 58) | not measured yet | fit | medium | As above |
| britain-britain | 25 (14 to 38) | not measured yet | fit | medium | As above: 23, without recent immigrants |
| europe-europe | 31 (20 to 43) | not measured yet | fit | medium | As above: 29, without recent immigrants |
| china-china | 34 (25 to 46) | not measured yet | fit | medium | As above |
| india-india | 51 (40 to 60) | not measured yet | check | medium | As above |
| japan-japan | 52 (38 to 64) | not measured yet | fit | medium | As above; two groups, D and O, that meet 70-80 thousand years ago |
| nigeria-nigeria | 22 (12 to 40) | not measured yet | fit | low | 14 for Yoruba and Esan; about 27 with the north |
| europe-china | 52 (44 to 62) | not measured yet | fit | medium | As above |
| europe-india | 49 (40 to 59) | not measured yet | check | medium | As above |
| europe-nigeria | 77 (66 to 100) | not measured yet | fit | medium | As above |
| britain-close | 50 (33 to 65) | not measured yet | fit | medium | Percent of pairs within 10,000 years: 56 of those without recent immigrants |
| europe-close | 42 (27 to 56) | not measured yet | check | medium | As above: 48 |
| nigeria-close | 35 (18 to 58) | not measured yet | fit | low | 44 for Yoruba and Esan, fewer with the north; many pairs lie just beyond, at 10-11 thousand |
| china-close | 5 (2 to 14) | not measured yet | fit | medium | As above; Yan 2014's three founders give 6 |
| india-close | 12 (5 to 21) | not measured yet | fit | medium | As above |
| japan-close | 13 (6 to 23) | not measured yet | check | medium | As above |
<!-- fathers end -->

New kinds of target, for phase 6 to add: `sampled-lines` counts the lines of 1,243 people drawn from the 26 places of the 1000 Genomes project, as Poznik 2016 did (counting all our lines would give more, because we follow more people); `close` within 10,000 years. Means and shares of meetings come from `lineage-research/fathers_meet.py`.

## The great narrowing

Inputs rather than targets: Karmin 2015's effective numbers of men (their Table S4), which are far below the number of men alive.

| Region | Lowest | Afterwards | When (their 0.74e-9 clock) |
|---|---|---|---|
| Near East | 3,000 | 44,000 | 6300 BC |
| Southeast Asia | 4,000 | 24,000 | 3900 BC |
| Africa | 1,000 | 5,000 | 3400 BC |
| Europe | 1,000 | 40,000 | 3000 BC |
| Central Asia | 1,000 | 2,000 | 2700 BC |
| South Asia | 3,000 | 16,000 | 2300 BC |
| Siberia | 1,000 | 13,000 | AD 600 |

At the narrowest there were up to 17 women with descendants in the maternal lines for each man in the paternal ones; about two to one at other times. Nobody finds a matching fall in the number of men alive. Why it happened is disputed: wars between clans of men related through their fathers (Zeng 2018), or simply such clans growing unequally and splitting, without violence (Guyon 2024).

## What phase 6 needs to know

1. **Success must run in the paternal line.** With equal chances of sons for all men, no setting gives half of all British pairs meeting within 10,000 years and Italians at 53,000 on the median. A period and region need a setting for how unequal it was, strongest at the dates above.
2. **`men` must be fitted, within a range of its own,** as `share` is for mothers. The agents' suggested factors in the reports compare today's fathers with today's mothers. That is only a hint: a later movement thins an earlier one. African men in the Americas are the main case. About two came for each woman, yet their lines are rarer than the women's, partly because later European fathers replaced them and partly because they had far fewer surviving children.
3. **Colonial America needs a floor lowered:** Cuba and Puerto Rico have no Indigenous paternal lines in several hundred men, but a third or more of the mothers' lines are Indigenous. The cap in `shares_of` (0.9 of each generation) and the 3 percent left local should be checked.
4. **Movements to add, for men only:** steppe men had almost no farmer fathers (the model gives them some, so `europe-farmers` is far too high now); hunter-gatherer men came back in the Middle Neolithic (Mathieson 2018).
5. **Against the grain:** in Japan more Jomon lines are left among fathers than among mothers, so `korea,japan` needs a factor well below 1. In Polynesia most paternal lines are Melanesian, and most maternal ones Asian.
6. **Adam lived before our simulated people begin** (150,000 BC). About 5 of the lines in the 1000 Genomes tree are older than 100,000 years, and A00 parted 254,000 years ago. About 190,000 years ago the next one (A0) did.
7. **Generations** are longer for fathers, about 31 years against 23 to 28 for mothers (Wang 2023). The model has 28 for both. Changing it for fathers must not change who anyone's mother is.

## For the story

- **The narrowing**, seen as many lines running into a few, at a different date in each part of the world.
- **Mothers and fathers from different continents:** Mexico (89 percent of maternal lines Indigenous, about 31 of paternal), Argentina (68 and 5), Madagascar (50 and 21 Asian), Polynesia (88 and 29 Asian). Rosa and João are from two such places.
- **Say it plainly:** in the Americas this gap comes from conquest and slavery. European men had children with Indigenous and African women, often by force, while Indigenous and African men died or were kept from having families.
- **Do not name anyone.** The lineage often tied to Genghis Khan is probably older than he is: 2,600 years (2,000 to 3,200), and spread by Mongolic speakers in general (Wei 2018).
- **"Adam" is a date for a tree, not a first man.** 254,000 years ago, 190,000 to 307,000. He is older than Eve here; nobody knows where he lived. The band in `web/src/model/adam.ts` (298,000 to 198,000 BC) is a rounder one and should become 305,000 to 188,000 BC, which also covers the date without A00.

## How sure is this?

- **Good:** Madagascar, Britain's Bronze Age, African Americans, Cuba and Puerto Rico, native Polynesians, India's steppe lines, the order and rough dates of the main branches.
- **Weak:** Southern China (Wen 2004's table not seen), Venezuela, Canada, Central America, Siberia's Russians, Sudan and Ethiopia, Pakistan (one city and one province), Central Asia (our weights). No sample is weighted like a census.
- **The clock** moves all dates by 10 to 30 percent.
- **Same data twice:** the meetings and the sampled lines both come from the 1000 Genomes men, so they are not independent evidence. They leave out the Near East, North Africa, Central Asia, Siberia, New Guinea and Australia.
