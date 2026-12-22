"""Synthetic journal. No participation or personal records required."""
from pathlib import Path
import sys
import numpy as np
from datetime import date,timedelta
from copy import deepcopy
engine=Path(__file__).resolve().parents[1]/'src/engine'
sys.path[:0]=[str(engine),str(engine/'model')]
from forecast import forecast
from individual import TAPE,pool_errors
import json
for file in ['offline-meta.json','offline-meta-en.json']:
    m=json.loads((engine.parent/file).read_text())
    for k in TAPE:assert m[k]['sigma']==TAPE[k]
origin=date(2025,1,1)
p=dict(age=24,height=175,referenceDate=str(origin),hrtDate=str(origin),referenceWeight=73)
v=[]
for i in range(11):
    b=89+.42*i
    v.append(dict(date=str(origin+timedelta(days=14*i)),weight=73,obs=dict(bust=b,underbust=83,hip=96,waist=82,arm_girth_nhanes=30,thigh_proximal=55),repeats={'bust':[b-.1,b,b+.1]}))
def run(visits,scenario=None,**profile):
    return forecast(dict(profile={**p,**profile},visits=visits,keys=[*v[0]['obs'],'breast_difference','breast_volume_ml','weight_kg','fat_kg','lean_kg'],scenario=scenario or {}))
def last(r,k='bust'):return r['points'][-1]['values'][k][1]
r=run(v)
assert not r['historyOnly']
assert r['errors61']['bust']['df']==22
assert 0<r['errors61']['bust']['used']<r['errors61']['bust']['single']<TAPE['bust']
assert r['individual61']['capacity'][1]>r['prior61']['capacity'][1]
for k,y in v[-1]['obs'].items():assert np.isclose(r['points'][0]['values'][k][1],y)
for pt in r['points']:
    z=pt['values']
    assert np.isclose(z['bust'][1]-z['underbust'][1],z['breast_difference'][1])
    assert np.isclose(z['weight_kg'][1],z['lean_kg'][1]+z['fat_kg'][1])
    for q in z.values():assert np.isfinite(q).all() and q[0]<=q[1]<=q[2]
assert run(v,forecastOrigin=v[5]['date'])==run(v[:6])
assert abs(last(run(v[-8:]))-last(r))>1.e-5
assert last(run([],{'familyShift':-.5}),'breast_volume_ml') < last(run([]),'breast_volume_ml') < last(run([],{'familyShift':.5}),'breast_volume_ml')
assert r==run(v,{'familyShift':0})
a=deepcopy(v)
a[-1]['sigma']={'bust':.88}
assert pool_errors(a)['bust']['used']==.88
for x in [[0,0],[1],[90,90],[float('nan'),1],[True,True],[1]*31]:
    a=deepcopy(v)
    a[0]['repeats']['bust']=x
    try:pool_errors(a)
    except ValueError:pass
    else:raise AssertionError(x)
print('PASS metadata, 11 dates, repetitions, explicit SD, family scenario, history truncation, support, mass and quantiles')
