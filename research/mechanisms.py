"""Mechanism perturbations. Common draws, fixed group offsets, no post-hoc refitting."""
import numpy as np,sys,json
from pathlib import Path
engine=Path(__file__).resolve().parents[1]/'src/engine'
sys.path[:0]=[str(engine),str(engine/'model')]
from trajectory import JournalModel
from anthropometry_v4 import F_NAMES,M_NAMES
from geometry_v45 import ellipse
from tissues import GROUPS
flags=('system','regional','vat','lean_map','baseline','abdomen_map','shape','training','arm','breast','projection','residual','weight_map')
keys=['training_gain63','fat_kg','fat_vat','fat_gluteopelvic','muscle_legs_other','muscle_arms','waist','abdomen','hip','underbust','breast_difference','arm_girth_nhanes','thigh_proximal','breast_volume_ml']
def state(t,w,training=0):
    return dict(hrt_months=t,elapsed_months=t,weight_kg=w,training_months=training)
def measure(profile,plan,off=()):
    m=JournalModel(profile,n=8000,seed=45,disable=off)
    values=[]
    mask=m.base_valid.copy()
    for st in [state(0,profile['reference_weight_kg']),plan]:
        o,ok=m.predict(st)
        mask&=ok
        def close(x,y):np.testing.assert_allclose(x[ok],np.broadcast_to(y,x.shape)[ok],rtol=1.e-9,atol=1.e-8)
        close(o['weight_kg'],o['fat_kg']+o['lean_kg'])
        close(o['fat_kg'],sum(o['fat_'+k] for k in F_NAMES))
        close(o['lean_kg'],sum(o['muscle_'+k] for k in M_NAMES)+o['other_lean_kg'])
        close(o['bust'],o['underbust']+o['breast_difference'])
        close(o['abdomen'],o['navel_shape_factor']*ellipse(o['waist_breadth_navel'],o['waist_depth_navel']))
        assert np.all(o['fat_upper_torso'][ok]>o['breast_fat_kg_subset'][ok])
        for name in m.sections59.prior:
            close(o[name+'_total_cm2'],sum(o[name+'_'+k+'_cm2'] for k in ['sat','vat','muscle','other']))
        values.append({k:o[k].copy() for k in keys if k in o})
    return {k:values[1][k]-values[0][k] for k in values[1]},mask,values[0]
if __name__=='__main__':
    report={}
    for name,w,tm in [('year',74.5*(1+2.34/79),0),('training',74.5,12),('loss',67.,0)]:
        profile=dict(age=29,height_cm=178.8,reference_weight_kg=74.5,training_focus='lower')
        plan=state(12,w,tm)
        main,ok,base=measure(profile,plan)
        print(name,'valid',ok.sum())
        report[name]=dict(change={k:float(np.median(v[ok])) for k,v in main.items()},
            percent={k:float(100*np.median(v[ok]/base[k][ok])) for k,v in main.items() if k!='training_gain63'},effects={})
        for flag in flags:
            other,z,_=measure(profile,plan,[flag])
            keep=z&ok
            diff={k:(v-other[k])[keep] for k,v in main.items()}
            if flag in ('regional','vat','lean_map','projection','shape','arm','weight_map','residual'):
                # With training, a different local muscle baseline changes the
                # trainable mass. Check the full compensating fat delta.
                assert np.max(np.abs(diff['fat_kg']+diff['training_gain63']))<1e-8
                if not tm or flag!='lean_map':assert np.max(np.abs(diff['fat_kg']))<1e-8
            if flag=='residual':
                for k in main.keys()-{'waist','hip'}:assert np.max(np.abs(diff[k]))<1e-8,k
            if flag=='vat':
                for k in ['fat_gluteopelvic','muscle_arms']:assert np.max(np.abs(diff[k]))<1e-8
            if flag=='projection':
                for k in main.keys()-{'breast_difference'}:assert np.max(np.abs(diff[k]))<1e-8
            if flag=='training' and not tm:assert all(np.max(abs(x))<1e-8 for x in diff.values())
            report[name]['effects'][flag]={k:np.quantile(v,[.05,.5,.95]).tolist() for k,v in diff.items()}
            print(flag,{k:round(float(np.median(v)),4) for k,v in diff.items() if np.max(abs(v))>1.e-6})
    for k in flags:
        assert any(max(abs(x) for x in val)>1.e-6 for plan in report.values() for val in plan['effects'][k].values()),k
    target=Path(__file__).with_name('mechanisms63.json')
    if '--write' in sys.argv:target.write_text(json.dumps(report,indent=2,allow_nan=False)+'\n')
    else:
        def equal(a,b):
            if isinstance(a,dict):
                assert a.keys()==b.keys()
                for k in a:equal(a[k],b[k])
            else:np.testing.assert_allclose(a,b,rtol=1.e-5,atol=1.e-7)
        equal(report,json.loads(target.read_text()))
    print('PASS 13 perturbations, 3 plans, per-draw mass and geometry checks')
