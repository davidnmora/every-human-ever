"""Sums the UN's International Migrant Stock 2024 to our draft regions. Needs openpyxl, and the UN's two workbooks in
data/input/migration/ (page linked in migration.md). Writes un-migrants-2024-by-region.csv and prints a summary."""
import openpyxl,csv,collections
from pathlib import Path
HERE=Path(__file__).parent
D=str(HERE.parent/'input'/'migration')
R={}
def put(r,codes):
    for c in codes.split(): R[int(c)]=r
put('north-africa','12 818 434 504 788 729 732')
put('west-africa','204 854 132 384 270 288 324 624 430 466 478 562 566 654 686 694 768')
put('central-africa','24 120 140 148 178 180 226 266 678')
put('east-africa','108 174 262 232 231 404 480 175 638 646 690 706 728 800 834')
put('southern-africa','72 748 426 516 710 508 716 894 454')
put('madagascar','450')
put('near-east','51 31 48 196 268 368 376 400 414 422 512 634 682 275 760 792 784 887')
put('iran-afghanistan','364 4')
put('central-asia','398 417 762 795 860 496')
put('south-asia','50 64 356 462 524 586 144')
put('china','156 344 446 158')
put('japan-korea','392 408 410')
put('se-mainland','104 116 418 704 764')
put('se-islands','96 360 458 608 702 626')
put('europe-south','8 20 70 191 292 300 336 380 470 499 807 620 674 688 705 724 412')
put('europe-west','40 56 250 276 438 442 492 528 756')
put('europe-north','208 233 234 246 352 372 428 440 578 752 826 830 831 832 833 744')
put('europe-east','112 100 203 348 616 498 642 643 703 804')
put('north-america','124 840 60 304 666')
put('mexico','484')
put('central-america','84 188 222 320 340 558 591')
put('caribbean','660 28 533 44 52 535 92 136 192 531 212 214 308 312 332 388 474 500 630 652 659 662 663 670 534 780 796 850')
put('andes','68 170 218 604')
put('brazil','76')
put('southern-cone','32 152 600 858 238')
put('venezuela-guianas','862 328 740 254')
put('australia','36')
put('new-zealand','554')
put('new-guinea/melanesia','598 90 548 540 242')
put('poly-micro','316 296 584 583 520 580 585 16 184 258 570 882 772 776 798 876')
def rows(f,s):
    wb=openpyxl.load_workbook(D+'/'+f,read_only=True)
    for i,r in enumerate(wb[s].iter_rows(values_only=True)):
        if i>=11: yield r
# population by destination, sex (thousands), 2024
tot={};totf={};idx={}
for r in rows('undesa_pd_2024_ims_stock_by_sex_and_destination.xlsx','Table 1'):
    c=r[4]
    if isinstance(c,int) and c<900: tot[c]=r[12] or 0; totf[c]=r[28] or 0; idx[r[0]]=c
pop={};popf={}
for r in rows('undesa_pd_2024_ims_stock_by_sex_and_destination.xlsx','Table 2'):
    c=idx.get(r[0])
    if c: pop[c]=(r[11] or 0)*1000; popf[c]=(r[27] or 0)*1000
T=collections.defaultdict(float);F=collections.defaultdict(float);names={};missing=set()
ser=collections.defaultdict(float)
for r in rows('undesa_pd_2024_ims_stock_by_sex_destination_and_origin.xlsx','Table 1'):
    d,o=r[4],r[6]
    if not(isinstance(d,int) and isinstance(o,int)) or d>=900: continue
    if o>=900 and o!=2003: continue
    names[d]=r[1];names[o]=r[5]
    T[d,o]+=r[14] or 0; F[d,o]+=r[30] or 0
for c in set([d for d,o in T]+[o for d,o in T]):
    if c!=2003 and c not in R: missing.add((c,names.get(c)))
print('unmapped',missing)
regs=list(dict.fromkeys(R.values()))
with open(HERE/'un-migrants-2024-by-region.csv','w') as fh:
    w=csv.writer(fh); w.writerow(['dest_region','origin_region','stock_total','stock_female','share_of_dest_population','share_of_dest_female_population'])
    for dr in regs:
        ds=[c for c in pop if R.get(c)==dr]
        P=sum(pop[c] for c in ds); PF=sum(popf[c] for c in ds)
        if not P: print('zero',dr,ds); continue
        agg=collections.defaultdict(lambda:[0,0])
        for (d,o),v in T.items():
            if R.get(d)==dr:
                k=R.get(o,'unknown'); agg[k][0]+=v; agg[k][1]+=F[d,o]
        for k,(t,f) in agg.items(): w.writerow([dr,k,t,f,t/P,f/PF])
        allt=sum(tot[c] for c in ds); allf=sum(totf[c] for c in ds)
        inner=agg.get(dr,[0,0])
        ext=sorted([(v[1]/PF*100,k,v[1]/v[0]*100 if v[0] else 0) for k,v in agg.items() if k not in(dr,'unknown')],reverse=True)
        extf=sum(e[0] for e in ext); unk=agg.get('unknown',[0,0])[1]/PF*100
        print(f"| {dr} | pop {P/1e6:.0f}M | fb {allt/P*100:.1f}% | fbF {allf/PF*100:.1f}% | Fshare {allf/allt*100:.0f}% | outside-region F {extf:.1f}% | within {inner[1]/PF*100:.1f}% | unk {unk:.1f}% | "+'; '.join(f'{k} {p:.2f} (F{s:.0f})' for p,k,s in ext[:4] if p>=0.05))
print()
for c in [840,124,36,554,276,250,826,32,76,484,604,710,702,458,784,682,634,414,512,48,376,398,643]:
    l=sorted([(v,o) for (d,o),v in T.items() if d==c],reverse=True)[:5]
    print(names[c],f"fb {tot[c]/pop[c]*100:.1f}% F-of-women {totf[c]/popf[c]*100:.1f}% Fshare {totf[c]/tot[c]*100:.0f}",'|',', '.join(f"{names[o]} {v/1e6:.2f}M (F{F[c,o]/v*100:.0f})" for v,o in l))
