"""When the paternal lines of two men meet, and how many lines there were: from the 1000 Genomes Y chromosomes.

python -I fathers_meet.py FOLDER, with three files in FOLDER from the 1000 Genomes site (phase 3): y.vcf.gz (chrY genotypes),
panel.txt (integrated_call_samples_v3) and hg.txt (1000Y.sample_level_haplogroup_calls.ver5). Dates are pairwise
differences at 0.76e-9 per site and year over 10.3 million sites (Poznik 2016). Few reads per man, so very recent dates are rough.
"""

import gzip
import sys

import numpy as np
from scipy.cluster.hierarchy import linkage
from scipy.spatial.distance import squareform

folder = sys.argv[1]
population = dict(line.split()[:2] for line in open(f"{folder}/panel.txt") if not line.startswith("sample"))
haplogroup = {line.split()[0]: line.split()[2] for line in open(f"{folder}/hg.txt") if line.strip()}
rows = []
for line in gzip.open(f"{folder}/y.vcf.gz", "rt"):
    if line.startswith("##"):
        continue
    fields = line.rstrip("\n").split("\t")
    if line.startswith("#"):
        men = fields[9:]
    else:
        rows.append([1 if g[0] == "1" else 0 if g[0] == "0" else 2 for g in fields[9:]])
calls = np.array(rows, dtype=np.uint8).T
one, zero = (calls == 1).astype(np.float32), (calls == 0).astype(np.float32)
differ = one @ zero.T
both = (one + zero) @ (one + zero).T
years = (differ + differ.T) * calls.shape[1] / both / (2 * 0.76e-9 * 10.3e6)
np.fill_diagonal(years, 0)


def of(names, start=""):
    return [i for i, m in enumerate(men) if population.get(m) in names.split() and haplogroup.get(m, "?").startswith(start)]


GROUPS = {
    "britain": of("GBR"), "europe-west": of("CEU GBR"), "italy": of("TSI"), "spain": of("IBS"), "china": of("CHB CHS"),
    "japan": of("JPT"), "india": of("GIH ITU"), "nigeria": of("YRI ESN"), "native-america": of("MXL PEL CLM PUR", "Q"),
}
PAIRS = """britain/britain europe-west/europe-west italy/italy spain/spain china/china japan/japan india/india nigeria/nigeria
native-america/native-america europe-west/china europe-west/india china/india europe-west/nigeria china/nigeria
native-america/china native-america/india""".split()
print(f"{len(men)} men, {calls.shape[1]} sites\n\npair,men,mean,median,within 5 ka %,within 10 ka %")
for pair in PAIRS:
    a, b = (GROUPS[g] for g in pair.split("/"))
    block = years[np.ix_(a, b)]
    v = block[np.triu_indices(len(a), 1)] if a is b else block.ravel()
    print(f"{pair},{len(a)}x{len(b)},{v.mean() / 1000:.0f},{np.median(v) / 1000:.0f},{100 * (v < 5000).mean():.1f},{100 * (v < 10000).mean():.1f}")

join = linkage(squareform((years + years.T) / 2, checks=False), "average")[:, 2]
print("\nyears ago,lines in this sample")
for ago in (100_000, 70_000, 50_000, 40_000, 20_000, 10_000, 5_000):
    print(f"{ago},{1 + (join > ago).sum()}")
