"""Additional exact invariants for the structural/protocol boundary."""
from pathlib import Path
import numpy as np,sys,json
engine=Path(__file__).resolve().parents[1]/'src/engine'
sys.path[:0]=[str(engine),str(engine/'model')]
from trajectory import JournalModel
from forecast import forecast
from anthropometry_v44 import GROUPS
from tissues import allocation
def profile(weight):return dict(age=27,height_cm=177,reference_weight_kg=weight)
def state(t,w):return dict(hrt_months=t,elapsed_months=t,weight_kg=w)
models=[JournalModel(profile(w),n=2000,seed=45) for w in (60.,85.,105.)]
for m in models:
    assert m._offset53==models[0]._offset53
    assert m._localSlope59==models[0]._localSlope59
    valid=m.base_valid
    np.testing.assert_allclose(m.atomic0.sum(axis=1),1.,atol=1e-10)
    r=m.deposition_progress(12.)
    np.testing.assert_allclose(r,1.)
    assert np.all(m.deposition_progress(3.)<m.deposition_progress(6.))
    F=m.F0[valid]
    neutral=m.deposition_progress(0.)
    a,b=allocation(m,m.F0,m.F0,neutral,0,m.F0)
    np.testing.assert_allclose(b[valid],1.)
    x,y=allocation(m,.8*m.F0,m.F0,neutral,0,.8*m.F0)
    expected=.8**(1.+.30*np.exp(.40*m.Z[valid,117]))
    np.testing.assert_allclose(x[valid,2]/a[valid,2],expected)
    normal=m.predict(state(12.,m.w0))[0]
    m.off63=frozenset(['vat'])
    no=m.predict(state(12.,m.w0))[0]
    np.testing.assert_allclose(no['fat_vat']+no['fat_abdominal_sat'],normal['fat_vat']+normal['fat_abdominal_sat'])
    for k in ('fat_gluteopelvic','fat_arms','fat_upper_torso','muscle_legs_other','hip','bust'):
        np.testing.assert_allclose(no[k],normal[k])
    for k in ('waist','hip'):
        later=m.predict(state(36.,m.w0))[0]
        np.testing.assert_allclose(later[k+'_residual_cm'],normal[k+'_residual_cm'],atol=1.e-9)
p=dict(referenceDate='2025-01-01',age=27,height=177,referenceWeight=76,hrtDate='2025-01-01')
vis=[dict(date=d,weight=76,obs=dict(waist=82-j,hip=96+j,bust=90+j,underbust=85)) for j,d in enumerate(['2025-01-01','2025-03-01','2025-05-01'])]
keys='bust breast_difference underbust breast_volume_ml waist hip abdomen waist_nhanes fat_kg lean_kg muscle_kg fat_arms fat_vat thigh_proximal arm_girth_nhanes'.split()
for mode in ('mechanistic','trend','structural','weight','full'):
    r=forecast(dict(profile=p,visits=vis,scenario=dict(tapeMode=mode,weightMode='target',targetWeight=72,horizon=24,trainingRate=.6,progesterone=True),keys=keys))
    json.dumps(r,allow_nan=False)
    assert 'bust' in r['contributions63']
    for k,v in r['contributions63'].items():
        a,b=[r['points'][j]['values'][k][1] for j in [0,-1]]
        assert np.isclose(sum(v['terms'].values()),b-a)
        if mode=='mechanistic':
            assert abs(v['terms'].get('calibration',0.))<1e-9 and 'journal' not in v['terms']
print('PASS group invariance, weight allometry, abdominal isolation, bounded calibration and five-mode accounting')
