"""Embed data/master-data.json into the production manager app.

    python3 scripts/embed_master_data.py           rewrite the constants
    python3 scripts/embed_master_data.py --check   only report whether they are current

It replaces RMN, STOCK_ASOF, STOCK, PKG, FGS and PKUSE in
apps/production-manager/app.js. Recipes are not covered: RCP in that file and
PRODUCTS in apps/mixer/app.js are still edited by hand.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MASTER = ROOT / 'data' / 'master-data.json'
APP = ROOT / 'apps' / 'production-manager' / 'app.js'
d=json.loads(MASTER.read_text(encoding='utf-8')); ss=d['stock_snapshot']
rmd={r['code']:r for r in d['raw_materials']}
RMN={c:[r['name'], r.get('pack_unit','') or '', r.get('pack_kg',0) or 0] for c,r in rmd.items()}
def rnd(v): return None if v is None else round(v,3)
stock=[]; seen=set()
for r in ss['raw_materials']:
    m=rmd[r['code']]; seen.add(r['code'])
    stock.append({'c':r['code'],'n':m['name'],'u':r['unit'],'o':{k:rnd(v) for k,v in r['by_owner'].items()},'ph':rnd(r.get('physical_total'))})
for c,m in rmd.items():
    if c not in seen: stock.append({'c':c,'n':m['name'],'u':m.get('unit','كجم'),'o':{},'ph':None,'none':1})
pmd={p['code']:p for p in d['packaging_materials']}
pkg=[]
for r in ss['packaging']:
    p=pmd[r['code']]; x={'c':r['code'],'n':p['name'],'g':p.get('group_name',''),'u':r['unit'],'o':{k:rnd(v) for k,v in r['by_owner'].items()}}
    if r.get('export_part'): x['ex']=r['export_part']
    if r.get('note'): x['nt']=r['note']
    if p.get('use'): x['us']=p['use']
    if p.get('market'): x['mk']=p['market']
    pkg.append(x)
pd={p['code']:p for p in d['products']}
fg=[{'c':r['code'],'n':pd.get(r['code'],{}).get('name',r['code']),'own':pd.get(r['code'],{}).get('owner','F'),'q':r['qty']} for r in ss['finished_goods']]
pku={}
for pr in d['products']:
    k=pr['code'][3:]; ppc=pr.get('pack_per_carton') or {}; lst=[]
    for c in pr.get('packaging') or []:
        if c.endswith('-E'): continue  # الخطة بتفترض محلي لحد ما الخطة تقول تصدير
        q = ppc.get(c)
        if q is None and c.startswith('PM-CTN-'): q = 1
        lst.append([c, q])
    if lst: pku[k]=lst
J=lambda o: json.dumps(o,ensure_ascii=False,separators=(',',':'))
out=("// رصيد المخازن الحقيقي من ملف المالك «"+ss['source']+"» (جرد "+ss['as_of']+") عن طريق البيانات الرئيسية master-data.json\n"
 "// ph = الموجود فعلياً في أرض المصنع · رصيد مالك بالسالب = استعمل خامة مالك تاني ومديون له · none = لسه مالهاش رصيد متسجل\n"
 "var STOCK_ASOF = "+J(ss['as_of'])+";\n"
 "var STOCK = "+J(stock)+";\n"
 "var PKG = "+J(pkg)+";\n"
 "var FGS = "+J(fg)+";\n"
 "// خامات التعبئة لكل كرتونة من البيانات الرئيسية (pack_per_carton)، الكرتونة نفسها = 1 · null = لسه مش معروف\n"
 "var PKUSE = "+J(pku)+";")

old = APP.read_text(encoding='utf-8')
new, a = re.subn(r"// رصيد المخازن الحقيقي.*?\nvar PKUSE = [^\n]*", lambda _: out, old, count=1, flags=re.S)
new, b = re.subn(r"var RMN = [^\n]*", lambda _: "var RMN = " + J(RMN) + ";", new, count=1)
if not (a and b):
    sys.exit('Could not find the constants in ' + str(APP))
if '--check' in sys.argv:
    print('up to date' if new == old else 'OUT OF DATE: run without --check')
    sys.exit(new != old)
APP.write_text(new, encoding='utf-8')
print('unchanged' if new == old else 'updated', APP.relative_to(ROOT))
