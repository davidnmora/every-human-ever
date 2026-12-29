"""Writes stocks-2024.csv: women and men living in each region who were born in another, as shares of all women and men
there. From the UN's International Migrant Stock 2024 (UN DESA, CC BY 3.0 IGO; page linked in
data/lineage-research/migration.md). Only needed again if the regions change. Needs openpyxl and the UN's two workbooks
in data/input/migration/, and the inputs of the pipeline."""
import collections
import csv
import gzip
import sys
from pathlib import Path

import openpyxl

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import regions  # noqa: E402

INPUT = HERE.parent / "input"
code_of = {}
with gzip.open(INPUT / "wpp-indicators.csv.gz", "rt", encoding="utf-8-sig", newline="") as f:
    for row in csv.DictReader(f):
        if row["ISO3_code"]:
            code_of[int(row["LocID"])] = row["ISO3_code"]
code_of |= {412: "XKX"}
parts = collections.defaultdict(list)
for r in regions.load():
    for code, part in r["countries"]:
        share = float(regions.part_share(code, part, [2020])[0])
        if share:
            parts[code].append((r["region"], share))


def rows(name, sheet):
    book = openpyxl.load_workbook(INPUT / "migration" / name, read_only=True)
    yield from list(book[sheet].iter_rows(values_only=True))[11:]


where, people = {}, collections.defaultdict(lambda: [0.0, 0.0])
file = "undesa_pd_2024_ims_stock_by_sex_and_destination.xlsx"
for r in rows(file, "Table 1"):
    if isinstance(r[4], int) and r[4] in code_of:
        where[r[0]] = code_of[r[4]]
for r in rows(file, "Table 2"):
    # Both sexes in 2024 in column 11, women in column 27, in thousands.
    for region, share in parts.get(where.get(r[0]), []):
        people[region][0] += share * (r[27] or 0) * 1000
        people[region][1] += share * ((r[11] or 0) - (r[27] or 0)) * 1000
stock = collections.defaultdict(lambda: [0.0, 0.0])
for r in rows("undesa_pd_2024_ims_stock_by_sex_destination_and_origin.xlsx", "Table 1"):
    to, origin = (code_of.get(c) if isinstance(c, int) else None for c in (r[4], r[6]))
    if not to or not origin:
        continue
    for a, s in parts[to]:
        for b, t in parts[origin]:
            if a != b:
                stock[a, b][0] += s * t * (r[30] or 0)
                stock[a, b][1] += s * t * ((r[14] or 0) - (r[30] or 0))
with open(HERE / "stocks-2024.csv", "w", newline="") as f:
    out = csv.writer(f, lineterminator="\n")
    out.writerow(["to", "from", "women", "men"])
    for (a, b), (w, m) in sorted(stock.items()):
        shares = w / people[a][0], m / people[a][1]
        if max(shares) >= 0.0005:
            out.writerow([a, b, *(f"{v:.4f}" for v in shares)])
