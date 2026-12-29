# Gap-filling: seven open questions

Checks: **FULL** = opened and read. **ABS** = abstract only. **SNIPPET** = search summary, UNCHECKED. **FETCH** = a fetch tool's summary, not read by me. **CALC** = my arithmetic. No MEMORY figures. cal BP counts from AD 1950.

## 1. Atlantic slave trade (SlaveVoyages API)

Source: the site's estimates endpoint (`/api/assessment/crosstabs/`), using the public client token its front-end ships. People disembarked 1501–1866: 10,702,644. Regions are the site's.

| What | Best value | Range | Kind | Sure? | Source | Checked how |
|---|---|---|---|---|---|---|
| Share of all disembarked, by destination | Brazil 45.5%. British Caribbean 21.7%. Spanish Americas 12.1%. French Caribbean 10.5%. Mainland North America 3.6% (388,744). Dutch Americas 4.2%. Danish WI 1.0%. Africa/Europe 1.5% | | input | high (published estimates) | slavevoyages.org Estimates, queried 2026-12-29 | FULL (API table) |
| Total by 50-year step (thousands) | 1501–50 45; 1551–1600 154; 1601–50 528; 1651–1700 995; 1701–50 2,169; 1751–1800 3,441; 1801–50 3,182; 1851–66 189 | | input | high | same | FULL |
| Brazil / British Carib. / French Carib. / Spanish Am. / Mainland N. Am. (thousands) | 1651–1700: 464 / 283 / 38 / 46 / 15. 1701–50: 892 / 638 / 294 / 55 / 146. 1751–1800: 1,097 / 1,176 / 701 / 90 / 150. 1801–50: 2,055 / 194 / 86 / 589 / 78 | | input | high | same | FULL |
| Brazil sub-regions (thousands) | South-east 2,264 (1,276 of it in 1801–50). Bahia 1,550. Pernambuco 854. Amazonia 142 | | input | high | same | FULL |
| Spanish Americas (thousands) | Cuba 779 (546 in 1801–50). Circum-Caribbean mainland 267 (mostly 1550–1650). Rio de la Plata 67 | | input | high | same | FULL |
| Share female among disembarked (voyage-level) | All: 41% before 1700, 33% in 1701–50, 37% in 1751–1800, 32% in 1801–66. All periods 35% | British Carib. 38%. French Carib. 36%. Dutch 35%. Spanish Am. 32%. Brazil 33% (n=203, noisy) | target | medium: only voyages with a recorded sex ratio (n=3,958 of about 36,000), weighted by number landed. Mainland N. America gave no usable sample in my query | same, voyage records (`percentage_female`) | CALC |
| Share children | All: 12.5% before 1700, 15% in 1701–50, 19% in 1751–1800, 28% in 1801–66. All 20% | Brazil only 8% (n=848). British Carib. 17%. French Carib. 26%. Spanish Am. 28% | target | medium: same caveats | same (`percentage_child`) | CALC |

**Not done:** Eltis & Engerman and the Eltis–Richardson Atlas were not opened. The estimates carry no sex or age, so the shares come from voyage records.

## 2. Bantu expansion

| What | Best value | Range | Kind | Sure? | Source | Checked how |
|---|---|---|---|---|---|---|
| Earliest dated farming sites, from the Russell 2014 site list | Cameroon 7,000–4,000 BP. "Some sites in East Africa by 3000 BP". 3,000–2,000 BP farming reaches southern Africa. By 1,500 BP (AD 450) a clear signal in north-east South Africa and southern Mozambique | | input | medium: the authors say the map reflects research effort | Russell et al. 2014 PLoS ONE (PMC3909244) | FULL (text) |
| Median site date by region, from their Table S2 (108 sites, mean cal BP; I sorted sites into boxes by latitude and longitude) | Great Lakes 1,703 BP (AD 250), 8 sites. Coastal East Africa 1,639 (AD 310), 12. Zambia/Zimbabwe/N Botswana 1,526 (AD 424), 26. Mozambique/Malawi 1,520 (AD 430), 6. South Africa (lat < -22) 1,297 (AD 650), 16. Angola/Namibia 1,154 (AD 800), 12 | Earliest single dates: Great Lakes 3,371, coast 3,346, Zambia 3,518, South Africa 1,993, Angola/Namibia 2,373 | input | **low**: medians describe a site list, not arrival. The earliest dates look like outliers. My boxes may mix regions | same, Table S2 | CALC from FULL table |
| Congo-rainforest phases | Expansions about 1000 BCE–0 and 1000–1400 CE. Collapse about 400–600 CE | | input | medium | Seidensticker et al. 2021 Sci Adv (PMC7880602) | FULL (text) |
| Forager share, autosomal (not maternal) | Ancient Malawi hunter-gatherers were 60–65% San-related. Present-day Malawians (Chewa, Ngoni, Tumbuka, Yao) and Kenyan Bantu fit as about 100% West African-related, so no forager share shows. Zanzibar 1,400 BP was 31% San-related. | | input, AUTOSOMAL | medium: one model, few ancient samples | Skoglund et al. 2017 Cell (PMC5679310) | FULL (text) |

## 3. China

| What | Best value | Range | Kind | Sure? | Source | Checked how |
|---|---|---|---|---|---|---|
| Wen 2004 admixture coefficients (north into south, mtDNA vs Y) | **not obtained**: paywalled, no open copy. The abstract says only that males played a larger role than females | | | | Wen et al. 2004 Nature 431:302 | ABS |
| Substitute: mtDNA lineages of Han samples by group (my own sort of the Wen supplementary Table 3) | Northern Han (n=462): northern-type 56%, southern-type 31%, other 14%. Southern Han (n=657): northern-type 36%, southern-type 50%, other 14% | Guangdong 19 / 71 (n=68). Fujian 31 / 57. Jiangxi 30 / 65. Zhejiang 36 / 39. Jiangsu 46 / 45. Anhui 48 / 40. Shanghai 52 / 32 (north / south %) | target | **low**: it is not Wen's method. "Northern" = A, C, D, G, Y, Z, M8a, M9a, west Eurasian. "Southern" = B, F, M7, R9. Samples are 16–70 people | Wen et al. 2004, supplementary Table 3 (Springer MOESM3) | CALC from FULL table |
| South's share of China's people, north/south of the Huai–Qinling line | AD 2: north about 80%. 742: north:south = 6:5 (north 55%). 1085: south 65–66%. About 1200: south 60–70%. 1400, 1800: **no figure found** (1393 population centre at its south-eastern extreme). 2020: south 49–59% | Maddison: three-quarters north in 750, against Ge's 55% | input | **low**: a hobby page quoting Ge Jianxiong's book (2000–05), not opened at source. 2020 is mine | imperialchina.pages.dev/maps/population.html; Wikipedia, Population history of China (Maddison) | page text FULL |
| 2020, my sum | Whole southern provinces (Shanghai to Tibet, 14 of them) 692M of 1,410M = 49%. Adding Jiangsu and Anhui (they straddle the Huai) gives 59% | | target | medium: Henan and Shaanxi not split | Wikipedia table of 2020 census by province | FETCH, CALC |

## 4. Canada and Siberia

| What | Best value | Range | Kind | Sure? | Source | Checked how |
|---|---|---|---|---|---|---|
| Canada maternal mix | **none found for the country.** Quebec (Gaspé) has Native American maternal lines; Newfoundland has one Mi'kmaq-derived A2 | | | | Moreau et al. 2009, 2013; Pope et al. 2011 | SNIPPET |
| Canada 2021 census (not maternal) | Immigrants 23.0%. Indigenous identity 5.0% (1.8M). Indigenous ancestry 6.1% (2.2M). European origins 52.5%. Visible minority about 25% (South Asian 7.1%,) | | target (labelled non-maternal) | high | Statistics Canada, The Daily, 2022-10-26 | FULL |
| Siberia, total people | 1600: no count, "doubtful that it exceeded 300,000". 1709: 230,000 Russians. 1795: 1.19M (with the Far East).  1897: 5.76M. 1926: over 11M. 1959: over 18M | Catholic Encyclopedia: Russians alone about 1.6M by 1800. 1700, 1800, 1900 exact: none | input | low-medium: scope of "Siberia" shifts | Dmochowski via a Przegląd Narodowościowy article; Catholic Encyclopedia; Richards via Wikipedia | Dmochowski FULL, rest FETCH |
| Siberia, Indigenous share | About 160,000 in the early 1600s (Dolgikh). 25% in 1816, 15% in 1897 (822,000 counted, Dolgikh). 2021: 1.635M, which is 4.4% of 37.07M (CALC), "about 5%" per Wikipedia | 1816: 220k vs 651k male "souls" | input | medium for 1816–97, low earlier | Dameshek, Irkutsk Yearbook; Wikipedia, Siberian peoples | Dameshek FULL, Wikipedia FETCH |
| Siberia 2021 | 37.07M (Ural + Siberian + Far Eastern districts, so "Siberia" is wide) | | target | low on definition | Wikipedia, Demographics of Siberia | FETCH |

## 5. Turkey, Japan, Korea, Vietnam, Pakistan

| What | Best value | Range | Kind | Sure? | Source | Checked how |
|---|---|---|---|---|---|---|
| Turkey, East Eurasian maternal share | Anatolian Turks 8% (n=50). Iran Turks 2.5% (n=40) | Central Asian maternal flow about 8% (D4c, G2a; 3,362 people, 2021) | target | medium: small 2004 sample, 2021 sample not national | Quintana-Murci et al. 2004 AJHG (PMC1181978) | FETCH (Table 2 sums); Kars 2021 via Wikipedia, SNIPPET |
| Japan, Jomon-attributed | M7a 7.9% + N9b 1.3% = 9.2% of 2,062 present-day Japanese | older summaries 12–17% (SNIPPET). D4b2 is also Jomon-era, so 9% is a floor | target | medium | Adachi et al. 2021 Sci Rep (PMC8200360) | FULL |
| Korea | D4 23.8%, all D 32.4%, A 8.1%, G 10.3%. Northern lineages about 60%. Southern-prevalent B 14.6%, M7 10.3%, F 9.7%, which is over 30% | sample size not read | target | medium | Jin et al. 2009 PLoS ONE (PMC2615218) | FULL (text) |
| Vietnam | M 39% (M7 20%), N 61% (R9'F 27%, B 25%). North (Cao Bang, Hanoi, Hai Phong): M at least 42%, M7 at least 20%, R9'F 28–36%. Lao Cai: B 41%. South (Mekong): N commoner, M7 lowest. Whole mtDNA, 609 people: F1 19.4%, B4 17.4%, M7 9.4% | no north/south percentages beyond these | target | medium: 622 people from six places, 399 of them northern | Sci Rep 2017 (PMC5626762); PMC6076260 | FULL |
| Pakistan, % West Eurasian / South Asian / East Eurasian / African | Pathan 48/52/0/0 (n=44). Sindhi 48/52/0/0 (23). Baluch 41/57/0/3 (39). Makrani 15/45/0/39 (33). Hunza 59/36/5/0 (44) | | target | medium: small samples, and a fetch tool added up the table. It matches the paper's text on Makrani (39% African) and Parsi (about 60% South Asian) | Quintana-Murci 2004 | FETCH |

## 6. Mothers born away from home

| What | Best value | Range | Kind | Sure? | Source | Checked how |
|---|---|---|---|---|---|---|
| Couples who married in their home parish, Lincolnshire 1700–1836 | 94.9% (212,310 marriages) | 92.2% to 96.9% by 25-year period. Median move 6.4–12.1 km. Men and women not significantly different | target | medium: the register gives the marriage parish, usually the bride's, so a bride born elsewhere is missed | Lincolnshire marriage-register study (PMC7689171) | FULL |
| Parish endogamy, County Durham | Stanhope 1662–85: 85.0% (274 marriages). Easington: 77.9%. Seaham: 44.7% | smaller parishes are less endogamous | target | medium | Durham thesis (etheses.durham.ac.uk/7130) | FULL |
| Residence rule | 51.3% patrilocal/virilocal of 99 forager societies (Marlowe, via a table). 14.5% matrilocal (SNIPPET). | | input | medium | table in PMC2999363; Marlowe 2004 | table FULL |
| Women's migration vs men's | Y variants more localised than mtDNA (Seielstad 1998). Others dispute it: patrilocality may not have been the forager norm | | input | medium | Seielstad 1998 (PMID 9806547); Wilkins 2006 (PMID 16479583) | ABS |

**Not found:** a per-generation mtDNA migration rate between neighbouring regions (about six searches). From the Lincolnshire figure a model could take 5% of couples moving about 10 km per generation, which is my inference, not a source.

## 7. Female effective size vs census

| What | Best value | Range | Kind | Sure? | Source | Checked how |
|---|---|---|---|---|---|---|
| Ne/N, North Greenland Polar Eskimos (hunter-gatherers, genealogies) | mtDNA 0.7–0.9. Autosomal and X 0.6–0.7. Y 0.5. | three methods differ slightly | target | medium: one small population with genealogies | Matsumura & Forster 2008 Proc R Soc B (PMC2602656) | ABS |
| Lifetime children per woman, mean / variance (var÷mean in brackets, CALC) | Dobe !Kung 4.7 / 4.9 (1.04, n=62). Hadza 3.6 / 5.1 (1.4, 44). Ache 7.8 / 3.6 (0.46). Yanomamo 3.4 / 4.4 (1.3, 380). | | input | medium: all children, not daughters who have daughters. Small n. | PMC3096780 (table of 18 populations; title not recorded) | FETCH of table |
| Female vs male effective size | Nf/Nm above 1 through history, and rising | | input | medium | Lippold et al. 2014 Investig Genet | ABS |

Variance near the mean is Poisson-like, which puts female Ne near N in a constant population. Heritable fertility, famine and village extinction would lower it; I found no number.

## Gaps
Wen 2004 admixture numbers; Grollemund 2015; Eltis–Engerman; Ge Jianxiong at source; Canada mtDNA; exact Siberia 1700/1800/1900; China 1400 and 1800 splits; migration rate; variance in daughters who reproduce. Access failures: PMC pages (used Europe PMC and E-utilities), Nature, PNAS, Cell (403).
