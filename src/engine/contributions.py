"""Accounting on common draws. Changes in group priors are not causal estimates."""
import numpy as np
from individual import shift

def explain(model,first,last,points,requested,trends,weights):
    a,i,t,pg0=first
    b,j,u,pg1=last
    keep=i&j&(weights>0)
    if not keep.any():return {}
    w=weights[keep]/weights[keep].sum()
    def avg(x):return float(x) if np.isscalar(x) else float(w@x[keep])
    def delta(k):return b[k]-a[k]
    def section(k):
        # C = C0 sqrt(A/A0) plus the residual from changing aspect ratio.
        A0,_,_,s,v,*_=model.sections59.prior[k]
        factor=np.zeros_like(A0)
        factor[keep]=model.C0[k][keep]/(A0[keep]*(np.sqrt(a[k+'_total_cm2'][keep]/A0[keep])+np.sqrt(b[k+'_total_cm2'][keep]/A0[keep])))
        amount=(s+v)*delta('fat_kg')/model.F0
        local=delta(k+'_sat_cm2')+delta(k+'_vat_cm2')-amount
        terms=dict(fatAmount=amount*factor,allocation=local*factor,
                   muscle=delta(k+'_muscle_cm2')*factor,other=delta(k+'_other_cm2')*factor)
        terms['shape']=delta(k+'_raw_cm')-sum(terms.values())
        return terms
    def tissue(k):
        if k in model.sections59.prior:return section(k)
        if k in ('bust','breast_difference'):
            terms=dict(tape=delta('baseD63'),projection=delta('projection63'))
            terms['fatGeometry']=delta('breast_difference')-sum(terms.values())
            if k=='bust':terms['underbust']=delta('underbust')
            return terms
        if k=='breast_volume_ml':
            fat=delta('breast_fat_kg_subset')*1000/(2*.90)
            return dict(localFat=fat,nonfat=delta(k)-fat)
        if k in ('fat_kg','lean_kg','lean_soft_kg'):
            sign=-1. if k=='fat_kg' else 1.
            terms=dict(weight=sign*delta('weight_partition63'),system=sign*delta('lean_shift63'),
                       training=sign*delta('training_gain63'))
            if k=='fat_kg':terms['weight']+=delta('weight_kg')
            terms['age']=delta(k)-sum(terms.values())
            return terms
        if k=='muscle_kg':return dict(training=delta('training_gain63'),remaining=delta(k)-delta('training_gain63'))
        if k.startswith('fat_') and k.endswith(tuple(['torso','sat','vat','gluteopelvic','legs_other','arms','other'])):
            amount=delta('fat_kg')*a[k]/a['fat_kg']
            return dict(fatAmount=amount,allocation=delta(k)-amount)
        if k in ('arm_girth_nhanes','thigh_proximal','shoulder_width'):
            return dict(localGeometry=delta(k))
        return {}
    result={}
    for k in requested:
        if k not in a or k not in b:continue
        y,z=(pt['values'][k][1] for pt in (points[0],points[-1]))
        if y is None or z is None:continue
        terms=tissue(k)
        if not terms:continue
        raw=sum(terms.values())
        ref=delta(k)-raw
        if k in ('waist','hip'):terms['calibration']=ref
        if k in trends:
            terms['journal']=shift(model,k,u,b['weight_kg'])-shift(model,k,t,a['weight_kg'])
        # The difference is generally derived from two observed tapes.
        if k=='breast_difference' and 'bust' in trends and 'underbust' in trends and (
                k not in trends or trends[k][0]<=max(trends['bust'][0],trends['underbust'][0])):
            def relative(key):
                return shift(model,key,u,b['weight_kg'])-shift(model,key,t,a['weight_kg'])
            terms['journal']=relative('bust')-relative('underbust')
        values={name:avg(val) for name,val in terms.items()}
        if not all(np.isfinite(v) for v in values.values()):continue
        if k in pg1 or k in pg0:values['scenario']=pg1.get(k,0.)-pg0.get(k,0.)
        values['alignment']=z-y-sum(values.values())
        result[k]=dict(terms=values,structure=avg(raw),total=z-y)
    return result
