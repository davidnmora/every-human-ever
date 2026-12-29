# Migration between regions since 1500, as movements of women

Researched 2026-12-29. "Checked" = I opened the source and saw the number. UNCHECKED = seen only in a search summary. Slave trades and genetic shares are covered separately.

Data: the UN table by region is `un-migrants-2024-by-region.csv` beside this file; the other datasets are in `data/input/migration/`, which git ignores (see `README.md`).

Source keys:
- [McK] McKeown, "Global Migration and Regionalization, 1840-1940", https://escholarship.org/uc/item/4t49t5zq (full text)
- [EM] Engerman & Margo, Table 9.2 from Eltis 1999, https://www.bu.edu/econ/files/2013/03/c11745.pdf
- [Bai] Baines, adapted from Willcox & Ferenczi, via https://www.encyclopedia.com/history/encyclopedias-almanacs-transcripts-and-maps/emigration-0
- [SA] Sánchez-Alonso 2018, https://ehes.org/wp/EHES_134.pdf
- [UN] UN DESA, International Migrant Stock 2024 (CC BY 3.0 IGO), https://www.un.org/development/desa/pd/content/international-migrant-stock

## 1. Europeans to the Americas, 1500-1820

| What | Best value | Range | Kind | Sure? | Source | Checked how |
|---|---|---|---|---|---|---|
| Net Europeans 1500-1580 | 232k: Spain 139k, Portugal 93k | | input | medium: modelled | [EM] | table |
| 1580-1640 | 430k: Spain 188k, Britain 126k, Portugal 110k, France 4k, NL 3k | | input | medium | [EM] | table |
| 1640-1700 | 514k: Britain 248k, Spain 158k, Portugal 50k, France 45k, NL 13k | | input | medium | [EM] | table |
| 1700-1760 | 891k: Britain 372k, Portugal 270k, Spain 193k, France 51k, NL 5k | | input | medium | [EM] | table |
| 1500-1760 | 2.07M: Britain 746k, Spain 678k, Portugal 523k, France 100k, NL 20k | | input | medium | [EM] | table |
| Female share, Spanish to the Indies 1560-79 | 28.5% | ~10% before 1540 (UNCHECKED) | input | medium: identified passengers, ~20% sample | Boyd-Bowman, https://files.eric.ed.gov/fulltext/ED099152.pdf | abstract |
| Female share, New England Great Migration (1630s) | ~35-40% | 33-40% | input | medium: family migration, not typical | Tomlins 2001, https://library.fes.de/libalt/journals/swetsfulltext/11116561.pdf | text (60-67% male) |
| Female share, Chesapeake and servants generally | ~25% | 15-35% | input | low: FROM MEMORY. Tomlins reports male servants about 3:1 over female in New England | | not checked |
| Female share, Portuguese to Brazil | ≤10-15% | | input | low: FROM MEMORY | | not checked |

Destinations follow the colonising power (Spain → Spanish America, Portugal → Brazil, Britain → North America and Caribbean, France → Canada and Caribbean). That mapping is my simplification; [EM] gives origin only. German-speakers are absent from [EM].

## 2. Europeans to the Americas, 1820-1930

| What | Best value | Range | Kind | Sure? | Source | Checked how |
|---|---|---|---|---|---|---|
| Europeans to Americas 1846-1940 (gross) | 55-58M, ~65% to US | | input | high | [McK] | text |
| By destination 1830-1914 (gross) | US 33M, Argentina 5M, Canada 5M, Brazil 5M, Australia 4M; total 54M | | input | medium: rounded, definitions differ | [Bai] | table |
| By origin 1830-1914 | Britain 11.5M, Italy 10M, Ireland 7M, Germany 5M, Spain+Portugal 4.5M; all Europe 52M | | input | medium | [Bai] | table |
| Latin America 1870-1930 | 13M; >90% to Argentina, Brazil, Uruguay, Cuba | | input | high | [SA] | text |
| Europeans who "settled", mid-19th c.-1930 | Argentina ~4M, Brazil ~2M, Cuba + Uruguay <0.6M | Brazil ~4M entries 1870-1940 (same paper) | input | low: gross/net wording unclear | [SA] | text |
| US migrant stock by origin | >90% North/West Europe 1850; 1920: 45% North/West, 41% South/East | | target | high | Abramitzky & Boustan 2017, https://pmc.ncbi.nlm.nih.gov/articles/PMC5794227/ | text |
| Female share of arrivals in US | ~40% 1860s-1890s; ~30% 1900-1914; 54% late 1930s | as low as 20% early 19th c. | input | high | [McK] | text |
| Female share, South America | below the US (fewer Italian women) | 25-35% | input | low: range FROM MEMORY | McKeown 2010, https://doi.org/10.1017/S174002281000001X (footnote 24) | footnote (direction only) |
| Return, Europeans from US | ~30% (from 1908 official data) | 13% early 1880s to >50% 1910s [McK]; 60-75% in 1900s-10s (Bandiera et al. 2013) | input | medium: methods differ | Abramitzky & Boustan; [McK] | text |
| Return, Brazil | 46% | Canada and Brazil above US [McK] | input | medium | Levy 1974 in [SA] | text |
| Return to Spain from all America 1870-1930 | 47% (lowest from Argentina, highest Cuba) | | input | medium | Yáñez 1994 in [SA] | text |

## 3. Australia, New Zealand, South Africa, Siberia

| What | Best value | Range | Kind | Sure? | Source | Checked how |
|---|---|---|---|---|---|---|
| Convicts to Australia 1787-1868 | 162k, of whom 25k women (15.4%) | total 162-167k | input | high | National Library of Australia (Bateson), https://www.library.gov.au/research/family-history/family-history-research-guide/convicts-research-guide/female-convicts | page (women); total UNCHECKED |
| Europeans to Australia, NZ, South Africa 1840-1940 | ~4.5M | | input | medium | [McK] | text |
| Return from Australia | 60% in 1890s → 20% in 1910s | | input | medium | [McK] | text |
| Female share, free migrants to Australia/NZ | ~40% | 35-50% | input | low: FROM MEMORY (assisted schemes sought women) | | not checked |
| Russians into Siberia and Central Asia 1846-1940 | ≥13M | | input | medium | [McK] (after Treadgold) | text |
| Female share, Siberian peasant settlers | 48% (85,647 of 178,504) | | input | low: UNCHECKED, year unknown | Treadgold, *The Great Siberian Migration* | search summary |

## 4. Asian migrations

McKeown's three systems, 1846-1940 (millions, gross): Americas 55-58; Southeast Asia, Indian Ocean rim and South Pacific 48-52; Manchuria, Siberia, Central Asia and Japan 46-51. All checked in [McK].

| What | Best value | Range | Kind | Sure? | Source | Checked how |
|---|---|---|---|---|---|---|
| Indians overseas | >29M: Burma >15M, Ceylon >8M, Malaya ~4M, rest ~1M | ~30M | input | high | [McK] | text |
| Share indentured | <8% | 25% in 1840-60 | input | high | [McK] | text |
| Indenture by colony | Mauritius 453k, British Guiana 239k, Natal 152k, Trinidad 148k, Réunion 121k, Fiji 61k, Jamaica 36k, Suriname 34k, East Africa 32k | total ~1.6M incl. 400k Malaya | input | medium | https://en.wikipedia.org/wiki/Indian_indenture_system | table (tertiary) |
| Female share, Indian migrants | rarely above 20% before 1930s | Burma ≤10% (UNCHECKED) | input | high | [McK] | text |
| Female share, Indian indenture | 29% (quota 40 women per 100 men) | 20-29% (quota 25:100 in 1864) | input | medium: UNCHECKED | | search summary |
| Chinese to Southeast Asia | ≥19M | to 22M | input | medium | [McK] | text |
| Chinese into Manchuria and Siberia | 28-33M (+~2M Koreans) | | input | medium; north China → Manchuria/north China boundary, internal to "china-north" | [McK] | text |
| Asians to the Americas | ≤2.5M | | input | high | [McK] | text |
| Chinese indenture | <0.75M, of which 0.25M Latin America/Caribbean before 1874 | | input | high | [McK] | text |
| Female share, leaving Hong Kong | 6% (1860s), 18% (late 1920s), 36% (late 1930s) | | input | high; Americas-bound in 19th c. lower still (FROM MEMORY) | [McK] | text |
| Female share, to Manchuria, 1920s | 10-20% | | input | medium | [McK] | text |
| Return, Asia to Southeast Asia 1871-1930 | 63-75%; Chinese 64%, Indian 78% | Manchuria >65% | input | high | [McK] | text |
| Japanese to Brazil 1908-1941 | 189k, mostly in families (~40-45% female) | | input | low: count UNCHECKED, share FROM MEMORY | Brown Univ. page | search summary |

## 5. Since 1950: UN stock, mid-2024, by draft region (both columns female)

Female shares of world migrants: 48.0% ([UN], checked). Computed by me from the destination-by-origin workbook. "Outside" = women born in another draft region ÷ all women living there (all ages). China north/south and South Asia north/south cannot be split. Southern Africa here includes Zimbabwe, Mozambique, Zambia, Malawi. Russia is all in europe-east. Kind: target (stock) / input (modern mothers). Sure: high for rich countries, low for much of Africa and Asia (imputed; some countries count foreigners, not foreign-born).

| Region | Foreign-born women % | Outside % | Main outside origins (% of women) |
|---|---|---|---|
| north-africa | 1.6 | 1.3 | east-africa 0.8, near-east 0.2 |
| west-africa | 1.7 | 0.1 | |
| central-africa | 2.2 | 1.1 | north-africa 0.6 |
| east-africa | 1.9 | 0.7 | central-africa 0.4, north-africa 0.2 |
| southern-africa | 2.1 | 0.5 | |
| madagascar | 0.1 | 0.1 | |
| near-east | 11.6 | 6.1 | south-asia 2.4, north-africa 1.1, se-islands 0.9 |
| iran-afghanistan | 3.1 | 0.1 | |
| central-asia | 5.2 | 3.4 | europe-east 3.0 |
| south-asia | 0.7 | 0.2 | |
| china | 0.5 | 0.2 | |
| japan-korea | 2.5 | 2.2 | china 0.9, se-mainland 0.6 |
| se-mainland | 1.3 | 0.2 | |
| se-islands | 1.3 | 0.5 | |
| europe-south | 13.8 | 11.3 | europe-east 2.7, andes 1.5 |
| europe-west | 18.4 | 14.4 | europe-east 4.8, europe-south 2.4, near-east 1.8, north-africa 1.8 |
| europe-north | 16.7 | 11.6 | europe-east 3.1, south-asia 2.2 |
| europe-east | 6.6 | 2.1 | central-asia 1.2 |
| north-america | 16.4 | 15.3 | mexico 2.9, caribbean 2.0, south-asia 1.5, china 1.2 |
| mexico | 1.2 | 1.2 | north-america 0.6 |
| central-america | 2.6 | 1.1 | |
| caribbean | 3.8 | 1.8 | venezuela-guianas 0.7 |
| andes | 5.1 | 4.8 | venezuela-guianas 4.4 |
| brazil | 0.5 | 0.5 | |
| southern-cone | 5.3 | 3.6 | andes 1.6, venezuela-guianas 0.9 |
| venezuela-guianas | 5.0 | 4.5 | andes 3.3 |
| australia | 31.0 | 31.0 | south-asia 4.9, europe-north 4.6, china 3.5, se-islands 3.1 |
| new-zealand | 28.5 | 27.0 | europe-north 5.0, china 3.6, south-asia 3.0 |
| new-guinea/melanesia | 0.9 | 0.8 | |
| polynesia-micronesia | 15.4 | 10.7 | se-islands 3.9 |

Countries (foreign-born % of women / female % of migrants): US 15.6/51; Canada 23.2/53; Australia 31.0/51; Germany 19.6/50; France 14.0/52; UK 16.4/48; Singapore 57.6/57; Malaysia 5.1/23; UAE 67.0/33; Qatar 60.5/23; Saudi Arabia 22.7/22; Kuwait 58.8/34.

**Flows, 1990-2020:** Abel & Cohen sex-specific estimates, 5-year origin×destination×sex for ~200 countries, version of 2025-03-26, 627k rows, https://figshare.com/collections/_/5800838 (licence not stated in the API; paper https://doi.org/10.1038/s41597-022-01271-z). Downloaded. Female share of movers 46.9-49.2% by period (my sum, pseudo-Bayesian column; checked). Total-flow version updated to IMS2024: https://figshare.com/articles/dataset/7731233. No data 1950-1990; earlier UN-based flows exist only for both sexes (FROM MEMORY).

### Births to foreign-born mothers

| Country, year | % of births | Births share ÷ female stock share | Sure? | Source | Checked how |
|---|---|---|---|---|---|
| US 2015 | 23 | ~1.5 | high | Pew 2017, https://www.pewresearch.org/short-reads/2017/08/29/over-the-past-25-years-immigrant-moms-bolstered-births-in-48-states/ | page. 24.5% for 2024: UNCHECKED preprint |
| Canada 2024 | 42.3 (22.5 in 1997); India 10.3, Philippines 3.1, China 2.0 | 1.8 | high | StatCan via https://thehub.ca/2025/11/14/foreign-born-mothers-gave-birth-to-nearly-half-of-ontario-and-b-c-s-babies-in-2024-statistics-canada/ | news page |
| Australia 2025 | ~37 (~33 in 2014) | 1.2 | medium | ABS via https://www.id.com.au/insights/articles/australias-births-and-fertility-rate-2025/ | secondary page |
| Germany 2024 | 32.5 | 1.7 | high | Eurostat demo_facbc | dataset |
| France 2024 | 26.1 | 1.9 | high | Eurostat demo_facbc | dataset |
| England & Wales 2023 | 31.8 (33.9 in 2024, UNCHECKED) | ~1.9 (UK stock) | high | ONS, https://www.ons.gov.uk/peoplepopulationandcommunity/birthsdeathsandmarriages/livebirths/bulletins/parentscountryofbirthenglandandwales/2023 | bulletin |
| EU27 2024 | 23.8 | | high | Eurostat | dataset |
| 2024: AT 35.7, BE 35.1, CH 45.3, ES 33.2, IT 22.4, NL 22.0, NO 27.1, PT 33.0, SE 29.8 | | | high | Eurostat | dataset |
| Qatar 2023 | 76 non-Qatari (Asian 35, other Arab 33) | ~1.25 | medium: child's nationality, not mother's birthplace | https://www.data.gov.qa (quarterly-registered-live-births-by-gender-and-nationality) | API |

UAE, Saudi, Kuwait births: not obtained.

## 6. Ancestry of today's population by country of origin c.1500

**Putterman & Weil, World Migration Matrix 1500-2000, v1.1** (2009; paper QJE 2010). Page: https://sites.google.com/brown.edu/louis-putterman/world-migration-matrix-1500-2000; spreadsheet https://drive.google.com/uc?export=download&id=1BC9tdKJ_uZi8F8BvzPdo9LXQKpRxsJZ6. Legacy `.xls`, 172 destination rows × ~172 origin columns (page says 165 countries), rows sum to 1; Word appendices explain each country. No licence stated on the page: cite it, and do not redistribute without asking. Downloaded and checked. Kind: target. Sure: medium-low.

| Country | % of ancestry (origin as of 1500) |
|---|---|
| US | Britain 18.4, Germany 17.5, Ireland 8.9, Italy 6.4, Mexico 4.9, Spain 4.8, France 4.4, Poland 3.6, US itself 3.2; Europe 76, sub-Saharan Africa 9.6 |
| Canada | Britain 35.2, France 18.1, Germany 7.6, Italy 4.5, Ireland 4.4, China 3.6, native 3.3; Europe 85 |
| Mexico | native 62.5, Spain 30.0, Africa 6.7 |
| Peru | native 64.2, Spain 28.0, Africa 5.7 |
| Brazil | Portugal 55.4, Italy 11.0, native 9.1, Angola 6.6, Germany 5.0; Europe 74, Africa 16 |
| Argentina | Italy 44.1, Spain 30.2, native 5.0; Europe 90 |
| Australia | Britain 62.9, Ireland 8.6, Germany 3.6, Italy 3.5, China 2.3, native 2.0 |
| New Zealand | Britain 67.5, Ireland 11.8, native 9.3, Samoa 3.3, China 2.2 |
| South Africa | native 78.6, Britain 5.4, Germany 4.0, Netherlands 3.6, France 3.1, India 2.9 |
| Singapore | China 77, Indonesia 11, India 6, Malaysia 3 |
| Malaysia | native 60, China 26, India 7.5, Indonesia 4, Philippines 2.5 |

Flaws:
- **Sexes pooled.** For mixed groups it prefers autosomal admixture. Argentina shows 5% native, but mtDNA is 53.7% Native American (Corach et al. 2010, 246 men from 8 provinces, https://pubmed.ncbi.nlm.nih.gov/20059473/, abstract checked). A maternal version differs most exactly where the model cares.
- Frozen at 2000: misses a quarter century of migration.
- Largely infers 1500 location from present ethnicity; crude splits where data are thin (Argentina: 3% each to several European countries; appendix, checked). Critique: Briggeman 2022, https://econjwatch.org/File+download/1221/BriggemanMar2022.pdf (UNCHECKED).
- Modern borders; no sub-national split (China, India, Russia).
- "Native" means inside today's borders, so within-region movement looks like migration and vice versa.

To make a maternal version: keep its rows for countries with little sex bias; elsewhere replace the continental split with mtDNA haplogroup shares (Africa / Europe / native / Asia), and use PW or migration flows only to divide each continental share among countries.

I found no newer or better ancestry-by-origin matrix (one search; not exhaustive).

## 7. Proposal: yearly share of mothers born in each other region

For destination r, origin o, year t:

`share(r←o, t) = φ × W(r←o, t) / [W_local(r, t) + φ_all × W_foreign(r, t)]`

W = women of childbearing age; φ = fertility of migrants relative to locals.

1. **2000 onwards:** use births by mother's birthplace where published. Elsewhere take the UN female stock share × φ. The observed ratio of birth share to all-age female stock share is 1.2-1.9 in rich countries (table above); it bundles age structure and fertility. Default 1.5 (range 1.2-1.9).
2. **1950-2000:** same, from UN/World Bank stocks (UN 2024 starts at 1990; earlier stocks FROM MEMORY: World Bank 1960 onwards).
3. **1500-1950:** build W from flows. For each cohort: arrivals × female share f × (1 − female return rate) × mortality at arrival; keep each survivor as a mother for ~15-20 years (arrivals are young adults, plus girls who arrive as children); apply survival by age. Divide by the simulation's own women of that age in r.
4. Female return rates are unpublished in the sources read. Assume women returned less than men: about 0.7 × the overall rate (my assumption, flag as a tunable).
5. Feed only foreign-**born** mothers. The simulation makes the second generation itself, so do not feed ancestry shares as inputs.
6. **Test** the 2000 output against the maternal version of PW and against mtDNA studies, by walking maternal lines back to 1500.

## Notes for the model

- Gross is not net: Southeast Asia and Manchuria had 63-75% return, the US ~30%.
- Men dominate most long-distance flows before 1930 (women ~30-40% transatlantic, ~20% or less from India and China), so halving a total-migration figure overstates maternal flow. The Gulf today is the same: female share of migrants 20-34%.
- Local women bore the children of male-only migrants; those children's maternal lines are local.
- Colonial mortality and native population collapse change the denominator as much as flows change the numerator.
- Settlers with high fertility (French Canada, British America, Boers) left far more descendants than their numbers (FROM MEMORY); φ should be allowed above 1 for them.
- Internal migration (Russia → Siberia, north China → Manchuria, India → Ceylon south) is inter-regional only if the region borders say so.

## Gaps

- Europeans 1760-1820 by origin and destination.
- Origin × destination table for 1820-1930 (Ferenczi & Willcox vol. 1 has it; not opened). US by origin and decade (DHS yearbook) not tabulated.
- Female shares: Argentina, Brazil, Uruguay, Cuba, Canada, South Africa, NZ, Chesapeake, Portuguese, French, Japanese. Gabaccia & Zanoni 2012 (https://doi.org/10.1017/S0145553200011688, DOI from memory) should cover several.
- Migration into Africa (Europeans to Algeria and southern Africa by sex; Arabs, Indians into East Africa).
- Intra-Asian and intra-African movement before 1850; 1940-1990 forced migrations (Partition, post-war Europe, Soviet deportations) are not covered here.
