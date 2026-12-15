"""Scenario checks for breast volume. Run with Python 3.12 and NumPy."""
import sys
from pathlib import Path
import math
engine=Path(__file__).resolve().parents[1]/'src/engine'
sys.path[:0]=[str(engine),str(engine/'model')]
from forecast import forecast,progesterone_factor
def check(a,b,tol=1.e-7):assert abs(a-b)<tol,(a,b)
def run(on=True,start=6,pct=None,months=24,extra=None,visits=None,only=None,profile=None):
    s=dict(horizon=months,progesterone=on,progesteroneStartMonth=start)
    if pct is not None:s['progesteronePct']=pct
    s.update(extra or {})
    p=dict(referenceDate='2024-01-01',age=26,height=177,referenceWeight=76,hrtDate='2024-01-01')
    p.update(profile or {})
    v=visits if visits is not None else [dict(date=p['referenceDate'],weight=76,obs=dict(bust=91,underbust=86,waist=82,hip=96))]
    return forecast(dict(profile=p,scenario=s,visits=v,keys=only or ['bust','breast_difference','underbust','breast_volume_ml','waist','hip','fat_kg']))
def mid(point,k='breast_volume_ml'):return point['values'][k][1]
def bydate(r):return {x['date']:x for x in r['points']}
base=run(False);bm=bydate(base)
for start in (0,3.5,6,12,18,30):
    r=run(start=start)
    check(r['progesteroneStart'],start)
    prev=0
    for d,pt in bydate(r).items():
        t=pt['hrtMonths']
        check(mid(pt,'bust')-mid(pt,'underbust'),mid(pt,'breast_difference'))
        for lo,m,hi in pt['values'].values():assert lo<=m<=hi
        if d not in bm:continue
        for k in ['waist','hip','fat_kg','underbust']:check(mid(pt,k),mid(bm[d],k))
        ratio=mid(pt)/mid(bm[d])
        if t<=start:check(ratio,1.)
        if t>=start+12:check(ratio,1.165)
        assert prev<=ratio+1e-10
        prev=ratio
    print(start,round(100*(prev-1),5))
for m in [0,6,12,24]:
    check(progesterone_factor(6+m,6,16.5),[1.,1.12375,1.165,1.165][[0,6,12,24].index(m)])
for mode in ('trend','weight','full','structural'):
    orig=run(False,extra={'tapeMode':mode})
    assert run(pct=0,extra={'tapeMode':mode})['points']==orig['points']
    assert run(extra={'tapeMode':mode,'continueHrt':False})['points']==run(False,extra={'tapeMode':mode,'continueHrt':False})['points']
    r=run(pct=30,extra={'tapeMode':mode})
    check(mid(r['points'][-1])/mid(orig['points'][-1]),1.30)
check(mid(run(only=['breast_volume_ml'])['points'][-1]),mid(run()['points'][-1]))
prior=[dict(date='2025-01-01',weight=76,hrtMonths=12,obs=dict(bust=96,underbust=85,breast_volume_ml=200))]
for start in (0,6,12,16):
    anchored=run(visits=prior,start=start);neutral=run(False,visits=prior)
    x=anchored['points'][0]
    check(mid(x),200);check(mid(x,'bust'),96)
    check(mid(anchored['points'][-1])/mid(neutral['points'][-1]),1.165/progesterone_factor(12,start,16.5))
assert run(profile={'hrtDate':''})['points']==run(False,profile={'hrtDate':''})['points']
legacy=run(start=18,pct=25,extra={'progesteroneBasis':'plateau'})['points'][-1]
check(mid(legacy)/mid(base['points'][-1]),1+.25*(1-math.exp(-(legacy['hrtMonths']-18)/6)))
for bad in (-1, True, 1000):
    try: run(start=bad)
    except ValueError:pass
    else: raise AssertionError('invalid start allowed')
print('PASS current readings, historical and future starts, legacy curve, units, timing and identities')
