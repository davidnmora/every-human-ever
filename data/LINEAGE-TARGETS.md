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

- The size of Eve's smaller branch (L0) is luck: 22 million people here, 8 million to 1.2 billion in the 18 draws. Our rough count from `lineage-research/africa.md` is about 100 million, with no published figure behind it. The site gives no number.
- Draws differ only by luck, with the same inputs. So their spread is far smaller than the real doubt: Eve is 140,000 to 147,000 BC in all 18, but 99,000 to 197,000 years ago in the studies.
- Maternal lines hardly merge in the last 5,000 years: 6,945 of 8,246 are left in 5000 BC. The targets `china-close` and the like accept 0, so they cannot catch it. If 0.5 percent of pairs in China met by then, as `tree.md` has it, clearly fewer would be left. The contrast with the fathers' narrowing is therefore probably too strong.
- Pairs from one country never meet within 5,000 years in our sample, rarer than in reality; the targets for this are only upper limits.
- Regions are blocks. Punjab and Kerala, or Quebec and Ontario, differ in reality and hardly do here; the same goes for groups within a country.
- Some movements had to go to the edge of their range to fit (`pipeline/descent.py` lists them): Britain's part in the United States before 1790 and Africa's before 1808, for example, because our people of 1800 have children at the same rate wherever they came from.
- Mean meeting times within a country come from 1000 Genomes samples of single cities, and we rescaled them by 1.5 so that Europeans and East Asians meet about 60,000 years ago, as the dated tree demands. They are weak targets.
- Eve is held to about 150,000 years ago by a small first group. Her date is an input as much as a result.
- The targets were also used for fitting, so meeting them shows that the model can agree with the evidence, not that it predicts it.

# Fathers: what the paternal lines should look like

Targets written 2026-12-29 (phase 5 of `../ADAM-AND-EVE.md`), before any modelling; the results are from phase 6. The research is in `lineage-research/fathers-*.md`, its
rules in `lineage-research/BRIEF-FATHERS.md`. If it and this file differ, this file counts. The table below is made from
`descent/targets-fathers.csv`, which is separate from the mothers' `targets.csv` because `pipeline/descent.py` fits the mothers to that one.

- **Words:** "paternal line", for everyone. Women have no Y chromosome, but every woman has a father and so a paternal line; she is not tested herself, but her father or brother shows it. We assume that women's paternal lines are mixed as men's are.
- **`check` targets stay out of the fitting.** They were picked before any result was seen; `andes-european` was then changed once, when a better source for Peru turned up. Report them separately.
- **Before any work on fathers** the model missed 27 of the 50 mixes. Now it misses 3 of all 80 targets, 2 of them among the 19 set aside.

`node web/scripts/targets.ts --fathers --save` writes this table.

<!-- fathers -->
| Target | Wanted | Result | Use | Sure? | Source |
|---|---|---|---|---|---|
| us-american | 5 (3 to 8) | 5.5 | fit | medium | Hammer 2006, Lao 2010 and census weights, our calculation (fathers-americas.md) |
| us-european | 75 (69 to 80) | 75.9 | fit | medium | As above |
| us-african | 12 (9 to 15) | 10.5 | check | medium | As above; 27-30 percent of African Americans' paternal lines are European |
| us-asian | 8 (5 to 11) | 7.4 | fit | medium | As above |
| canada-american | 4 (2 to 7) | 3.8 | fit | low | No paternal study found; from the census |
| canada-european | 74 (64 to 80) | 76.6 | fit | low | As above |
| mexico-american | 31 (24 to 42) | 30.7 | fit | medium | Martinez-Cortes 2012, n=659, ten towns, not weighted |
| mexico-european | 65 (53 to 73) | 66.6 | fit | medium | As above |
| central-american | 35 (20 to 50) | 32.7 | fit | low | Panama 22 (n=408), El Salvador 31-49, Guatemala: Ladino 25, Maya 94 |
| cuba-group-american | 1 (0 to 5) | 1.1 | fit | high | Cuba 0, Puerto Rico 0 (n=121), Dominican Republic 3 (n=182) |
| cuba-group-european | 71 (60 to 82) | 71.9 | fit | medium | 79, 85, 59 |
| cuba-group-african | 27 (15 to 38) | 28.0 | check | medium | 20, 15, 38 |
| haiti-african | 73 (63 to 82) | 67.0 | fit | high | Simms 2012: Haiti 77 (n=123), Jamaica 67 (n=159) |
| andes-american | 32 (18 to 46) | 32.3 | fit | low | Colombia 8, Ecuador 34, Bolivia 28 (n=226), Peru 76 (Sandoval 2025, n=1,585; Lima 59), weighted by us |
| andes-european | 60 (45 to 76) | 59.4 | check | low | Colombia 79-88, Ecuador 61, Bolivia 65, Peru 15-23 |
| andes-african | 7 (3 to 12) | 6.4 | fit | medium | Colombia 5-16, Ecuador 5, Bolivia 7 |
| venezuela-american | 4 (0 to 15) | 3.5 | fit | low | Almost none in 13 towns (abstract, 615 people of both sexes); no exact number |
| brazil-american | 2.4 (0.5 to 8) | 2.5 | fit | medium | Nunes 2025 (n=2,723), quoted in Tavares 2026; Resque 2016: 8 percent at most |
| brazil-european | 71 (64 to 90) | 75.1 | fit | medium | As above; Resque 2016: 86-96 by region |
| brazil-african | 25 (10 to 32) | 28.2 | fit | medium | As above; Resque 2016: 15 percent at most |
| chile-american | 8 (3 to 15) | 8.7 | check | medium | Chile 8 (n=978), eastern Paraguay under 8 |
| argentina-american | 5 (1 to 11) | 5.7 | fit | medium | Argentina 5 (n=246), Uruguay 0-5 |
| argentina-european | 92 (84 to 98) | 90.7 | fit | medium | Argentina 94, Uruguay 93-99 |
| australia-indigenous | 1.4 (0.6 to 2.8) | 1.7 | fit | low | Census, and 44 percent of Aboriginal men with an Indigenous line (Nagle 2016, n=657) |
| australia-european | 74 (63 to 82) | 71.6 | fit | low | As above |
| newzealand-pacific | 17 (11 to 24) | 9.8 **miss** | check | low | Maori descent, 40 percent of men with a European line (Underhill 2001), other Pacific peoples |
| southafrica-local | 6 (3 to 13) | 8.5 | fit | medium | A and B2b: 5 percent of 343 Bantu speakers (Naidoo 2010), more in Khoe-San; B2a not counted |
| southafrica-eurasian | 11 (8 to 15) | 10.9 | check | low | White 7 percent of people, Coloured 8 percent with 38 percent European lines (Quintana-Murci 2010) |
| zambezi-local | 2 (0.5 to 8) | 2.5 | fit | medium | Maputo 1.3 Khoe-San and 1.3 other foragers (Rowold 2014, n=78) |
| ethiopia-eurasian | 22 (11 to 34) | 31.0 | fit | low | J and T: Ethiopia 17-31, Somalia 15, Sudan 30-40; partly second-hand |
| northafrica-african | 10 (4 to 17) | 11.3 | fit | low | Bekada 2013: 6-17 percent, but some of it is E-M35 |
| madagascar-asian | 21 (15 to 30) | 28.0 | check | high | Pierron 2017, 1,554 men in 257 villages; 50 percent of mothers in the same study |
| arabia-african | 11 (5 to 20) | 9.3 | fit | low | Abu-Amero 2009: 10-14; Bekada 2013: 15 |
| europe-steppe | 50 (38 to 63) | 60.4 | fit | medium | R1b-M269 and R1a: Spain 67, Netherlands about 60, Italy about 43, less in the Balkans; weighted by us |
| europe-farmers | 27 (14 to 42) | 6.2 **miss** | fit | low | G2a, J2, E-V13, T; some came later (our estimate) |
| europe-african | 1.5 (0.2 to 5) | 1.2 | fit | low | No good figure; as for mothers |
| britain-steppe | 62 (48 to 78) | 69.0 | check | medium | R1b and R1a: England about 62, Scotland 80; over 90 percent of 52 Bronze Age men (Olalde 2018) |
| kazakh-eastern | 40 (27 to 56) | 43.3 | check | low | Kazakhs 65-70 (Khussainova 2022, n=1,171), Uzbeks about 40, Tajiks few; weighted by us |
| iran-western | 90 (82 to 96) | 89.3 | fit | medium | Grugni 2012, n=938 |
| india-western | 45 (28 to 66) | 48.4 | fit | medium | R1a, J, G without L and R2, whose origin is disputed; 67 percent with them (1000 Genomes), 50-90 in Silva 2017 |
| india-steppe | 20 (12 to 30) | 16.8 | fit | medium | R1a: 17.5 percent of Indian men (Silva 2017), 13 in Tamil Nadu (n=1,680), 27 in 1000 Genomes |
| pakistan-western | 75 (58 to 92) | 81.0 | fit | low | Lahore 92 with L and R2 (n=48), the north-west over 75 |
| pakistan-steppe | 38 (24 to 52) | 41.8 | check | low | R1a: Lahore 35 (n=48), the north-west 50 (n=678) |
| india-eastern | 4 (1.5 to 9) | 4.2 | fit | medium | 1000 Genomes 2, Dravidian speakers 2.5, Munda 61 and Tibeto-Burman speakers 86 (Chaubey 2011) |
| bengal-eastern | 16 (8 to 32) | 27.5 | check | low | Bangladesh 12 (n=42), Tharu in Nepal 40 |
| southchina-northern | 65 (45 to 85) | 66.6 | fit | low | Wen 2004 has more northern lines among fathers than mothers; its number (82 percent?) seen only second-hand |
| japan-jomon | 38 (32 to 50) | 38.0 | fit | medium | D1a2 and C1a1: 37 percent of 2,390 men (Sato 2014); D1a2 alone 35 (Watanabe 2019); Hammer 2006 says 40 |
| islands-local | 77 (60 to 88) | 65.8 | check | low | 15-20 percent out of Taiwan (Soares 2016) |
| siberia-european | 72 (58 to 85) | 74.9 | fit | low | No paternal figure found; Russians 85 percent of Siberia, with Mongolia |
| polynesia-asian | 29 (17 to 47) | 33.0 | fit | medium | 28 percent of native Polynesians, 66 Melanesian (Kayser 2006, n over 400) |
| adam | 254 (190 to 307) | 254.0 | fit | medium | Thousand years ago. Karmin 2015: 254 (192-307); Petr 2020: 249 (213-293); 190 without A00 |
| exit-lineages | 3 (2 to 5) | 3.0 | fit | medium | C, D and FT (Haber 2019) |
| exit-larger | 90 (78 to 96) | 82.9 | fit | medium | FT; C and D are the rest |
| sampled-100 | 4 (3 to 8) | 4.0 | fit | medium | Lines of 1,243 men in 26 places (Poznik 2016), counted by us in two ways |
| sampled-70 | 8 (5 to 14) | 5.0 | fit | medium | As above |
| sampled-50 | 19 (13 to 32) | 20.0 | fit | medium | As above |
| sampled-40 | 27 (20 to 45) | 27.0 | check | medium | As above |
| sampled-20 | 66 (48 to 100) | 51.0 | fit | medium | As above |
| sampled-10 | 203 (150 to 270) | 144.0 **miss** | check | medium | As above |
| sampled-5 | 600 (450 to 780) | 459.0 | fit | low | As above; dates this recent are rough |
| america-founders | 4 (3 to 9) | 5.0 | fit | medium | Q-M3, Q-Z780, C-MPB373, perhaps C-P39 (Pinotti 2019) |
| america-eastern | 95 (80 to 100) | 100.0 | fit | medium | The nearest relatives of all founders are Siberian |
| america-america | 14 (11 to 22) | 18.9 | fit | medium | 1000 Genomes, Q only, n=37 |
| america-china | 50 (40 to 60) | 50.8 | check | medium | 1000 Genomes (fathers_meet.py) |
| india-america | 48 (38 to 58) | 51.7 | fit | medium | As above |
| britain-britain | 25 (14 to 38) | 26.2 | fit | medium | As above: 23, without recent immigrants |
| europe-europe | 31 (20 to 43) | 24.3 | fit | medium | As above: 29, without recent immigrants |
| china-china | 34 (25 to 46) | 39.0 | fit | medium | As above |
| india-india | 51 (40 to 60) | 47.1 | check | medium | As above |
| japan-japan | 52 (38 to 64) | 40.1 | fit | medium | As above; two groups, D and O, that meet 70-80 thousand years ago |
| nigeria-nigeria | 22 (12 to 40) | 12.6 | fit | low | 14 for Yoruba and Esan; about 27 with the north |
| europe-china | 52 (44 to 62) | 54.9 | fit | medium | As above |
| europe-india | 49 (40 to 59) | 52.6 | check | medium | As above |
| europe-nigeria | 77 (66 to 100) | 83.3 | fit | medium | As above |
| britain-close | 50 (33 to 65) | 41.8 | fit | medium | Percent of pairs within 10,000 years: 56 of those without recent immigrants |
| europe-close | 42 (27 to 56) | 52.8 | check | medium | As above: 48 |
| nigeria-close | 35 (18 to 58) | 38.2 | fit | low | 44 for Yoruba and Esan, fewer with the north; many pairs lie just beyond, at 10-11 thousand |
| china-close | 5 (2 to 14) | 7.3 | fit | medium | As above; Yan 2014's three founders give 6 |
| india-close | 12 (5 to 21) | 6.2 | fit | medium | As above |
| japan-close | 13 (6 to 23) | 8.6 | check | medium | As above |
<!-- fathers end -->

`sampled-lines` counts the lines of about 1,230 people drawn from the places of the 1000 Genomes project, as Poznik 2016 did (counting all our lines would give more). Where a country has too few hexagons, its neighbours stand in for it. Means and shares of meetings come from `lineage-research/fathers_meet.py`.

## How the fathers' model works

1. **Mothers come first and stay as they are.** The fathers' side has tables of its own in `descent.json` (`paternal`, `clans`), and a test checks that no mother depends on it.
2. **Fathers can come from another region than the mother.** `descent/moves-fathers.csv` has the share of fathers for 65 movements, each with a range and a source; the other movements take the mothers' share times `men`. `pipeline/descent.py` fits them to the targets marked `fit`.
3. **Clans** are the men in whom today's paternal lines run (`descent/clans.csv`). The father of such a man is one of them too. The pools are far smaller than the mothers', lowest at the dates below, and grow fast afterwards. Their sizes are our own, set by trial until lines merge when they should; they are not Karmin's numbers.
4. **The first 100,000 years are a sketch.** Our people begin 150,000 BC. Three lines are left there, and they join at published dates: 157,000 or 188,000 and 252,000 BC (`web/src/model/adam.ts`). So `adam` is put in, not found.
5. **One of many possible histories.** Of 96 draws tried quickly and about a dozen compared in full, we use number 84 (`FATHERS` in `families.ts`), chosen by the fitted targets alone. Most draws miss three to seven: small pools leave much to luck.
6. **It is fragile.** With the mothers of histories 1, 4, 5 and 10 instead of 18, draws 1 to 3 miss 7 to 15 of the 80 (`targets.ts 1 --fathers --mothers=4`). So the site offers other histories for the maternal lines only (`OTHERS` in `web/src/model/lines.ts`: the first four that miss at most two targets, none of them marked `high`).

**Where it falls short**
- `europe-farmers`: 6 percent instead of 27 (14 to 42). In this draw, Europe's lines from before the steppe come mostly from its hunter-gatherers.
- `newzealand-pacific`: 10 instead of 17 (11 to 24), set aside. The fit made European settlers too many there, to get few Pacific lines among migrants to Australia.
- `sampled-10`: 144 lines 10,000 years ago instead of 203 (150 to 270), set aside.
- **The set-aside targets are not fully independent.** While setting the pools we saw some of them, and for a while raised pools for `sampled-10`; that was undone, and they were hidden from then on. The set-aside mixes were never used.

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

At the narrowest the effective number of women was up to 17 times that of men, and about twice at other times. These are numbers worked out from DNA, not counts of people. Nobody finds a matching fall in the number of men alive. Why it happened is disputed: wars between clans of men related through their fathers (Zeng 2018), or simply such clans growing unequally and splitting, without violence (Guyon 2024).

## For the story

- **The narrowing**, seen as many lines running into a few, at a different date in each part of the world.
- **Mothers and fathers from different continents:** Mexico (89 percent of maternal lines Indigenous, about 31 of paternal), Argentina (68 and 5), Madagascar (50 and 21 Asian), Polynesia (88 and 29 Asian). Rosa and João are from two such places. In our draw Rosa's paternal line is in southern Europe before 1709 and João's in western Europe before 1895; both go back to eastern Europe, where they meet about 28,500 BC. Priyanka's comes to Pakistan from Iran about 9200 BC, and meets theirs in the Near East about 53,000 BC.
- **Say it plainly:** in the Americas this gap comes from conquest and slavery. European men had children with Indigenous and African women, often by force, while Indigenous and African men died or were kept from having families.
- **Do not name anyone.** The lineage often tied to Genghis Khan is probably older than he is: 2,600 years (2,000 to 3,200), and spread by Mongolic speakers in general (Wei 2018).
- **"Adam" is a date for a tree, not a first man.** 254,000 years ago, 190,000 to 307,000. He is older than Eve here; nobody knows where he lived. The band in `web/src/model/adam.ts` is 305,000 to 188,000 BC, which also covers the date without A00.

## How sure is this?

- **Good:** Madagascar, Britain's Bronze Age, African Americans, Cuba and Puerto Rico, native Polynesians, India's steppe lines, the order and rough dates of the main branches.
- **Weak:** Southern China (Wen 2004's table not seen), Venezuela, Canada, Central America, Siberia's Russians, Sudan and Ethiopia, Pakistan (one city and one province), Central Asia (our weights). No sample is weighted like a census.
- **The clock** moves all dates by 10 to 30 percent.
- **Same data twice:** the meetings and the sampled lines both come from the 1000 Genomes men, so they are not independent evidence. They leave out the Near East, North Africa, Central Asia, Siberia, New Guinea and Australia.
