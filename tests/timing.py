"""Numerical checks of inflection, half-speed and threshold definitions."""
from pathlib import Path
import sys
import numpy as np
root=Path(__file__).resolve().parents[1]/'src/engine'
sys.path[:0]=[str(root),str(root/'model')]
from kinetics import duration,progress,speed,landmarks
from forecast import forecast
from individual import context
for q in [0.,.001,.25,.5,.75,1.]:
    for k in [1.01,1.35,1.8,2.4,3.5]:
        args=.4,4.,k,q
        t=np.linspace(-1.,80.,6000)
        y=progress(t,*args)
        assert np.all(np.diff(y)>=0.) and np.all(y[t<=.4]==0.) and y.max()<=1
        for p in [.5,.63,.90,.99]:
            assert np.isclose(progress(.4+duration(p,*args[1:]),*args),p)
        z=landmarks(*args)
        a,b=z['peak'],z['halfSpeed']
        assert .4<a<b and .4<z['t50']<z['t90']
        assert speed(a,*args)>=max(speed(t,*args))-1.e-10
        assert np.isclose(speed(b,*args),speed(a,*args)*.5)
        for h in [1.,4.,8.,12.]:
            assert np.isclose((progress(h+1e-5,*args)-progress(h-1e-5,*args))/2e-5,speed(h,*args))
def weight(t,w):return dict(obs={},month=t,state=dict(weight_kg=w))
a=[weight(0,75),weight(.2,79)]
b=a+[weight(1,75)]
assert -2<context(a)[0][.2]<0 and context(a)[0][.2]==context(b)[0][.2]
r=forecast(dict(profile=dict(referenceDate='2025-01-01',hrtDate='2025-01-01',height=175,age=25,referenceWeight=74)))
for k in ('difference','volume'):
    g=r['timing62'][k]
    assert np.min(np.diff(g['path'],axis=0))>=0
    assert np.min(np.diff(g['path'],axis=1))>=0
    assert np.allclose(g['fraction'],0)
print('PASS 30 curves, derivatives, peak, half-speed, inverse, causal weight filter and forecast bands')
