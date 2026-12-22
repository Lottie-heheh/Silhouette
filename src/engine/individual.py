"""6.3 • observation errors and joint, finite-duration rate effects."""
import numpy as np
from kinetics import duration
from anthropometry_v4 import SIGMA

# Working scales, not population estimates. Total SD of one reading on a new day.
TAPE=dict(waist=1.,hip=.85,bust=.75,underbust=.75,abdomen=1.,waist_nhanes=1.,
          upper_hip=.85,shoulder_girth=1.,thigh_proximal=.8,arm_girth_nhanes=.6,
          wrist=.35,breast_difference=.75,shoulder_width=.9,biacromial=.7,
          hip_breadth=.7,chest_breadth=.7,chest_depth=.7,buttock_depth=.7,
          waist_breadth_navel=.7,waist_depth_navel=.7,sitting_height=1.)
SIGMA.update(TAPE)
# Distinguish single repeat scatter, between-day variation and bias floor.
# Repeats only identify the first term. Other components are sensitivity assumptions.
def error_components(key):
    sd=TAPE[key]
    repeat=min(.5,.75*sd)
    floor=.32*sd
    return repeat,np.sqrt(sd**2-repeat**2-floor**2),floor

def pool_errors(visits):
    stats={}
    for v in visits:
        for k,r in v.get('repeats',{}).items():
            if k not in TAPE or k not in v['obs'] or not isinstance(r,list) or not 2<=len(r)<=30:
                raise ValueError('Проверь повторы измерений.')
            if not all(type(x) in (float,int) and np.isfinite(x) and abs(x)<=10000 and
                       (x>0 or k=='breast_difference') for x in r):
                raise ValueError('Проверь повторы измерений.')
            if abs(np.mean(r)-float(v['obs'][k]))>1e-4:
                raise ValueError('Среднее повторов не совпадает с меркой.')
            ss,df=stats.get(k,(0.,0))
            stats[k]=(ss+float(np.sum((np.array(r)-np.mean(r))**2)),df+len(r)-1)
    output={}
    for visit in visits:
        sd=dict(visit.get('sigma') or {})
        for k in visit['obs'].keys() & TAPE.keys():
            prior,day,floor=error_components(k)
            ss,df=stats.get(k,(0.,0))
            # Six prior degrees of freedom guard against zero variance of duplicates.
            repeat2=(6*prior**2+ss)/(6+df)
            n=len(visit.get('repeats',{}).get(k,[0]))
            effective=float(np.sqrt(floor**2+day**2+repeat2/n))
            auto=sd.get(k) in (None,'')
            if auto:sd[k]=effective
            output[k]=dict(single=float(np.sqrt(floor**2+day**2+repeat2)),
                repeat=float(np.sqrt(repeat2)),day=float(day),floor=float(floor),
                count=n,df=df,used=float(sd[k]),manual=not auto)
        visit['sigma']=sd
    return output

# Joint latent rate prior. Use one column per outcome. Its observation operator
# is an integrated velocity peaked at the latest observation. The finite tail
# cannot be mistaken for an indefinitely increasing tissue mass.
DYNAMIC=['waist','hip','underbust','breast_difference','abdomen','waist_nhanes',
         'upper_hip','shoulder_girth','shoulder_width','waist_breadth_navel',
         'waist_depth_navel','breast_volume_ml','arm_girth_nhanes','thigh_proximal',
         'chest_breadth','chest_depth','hip_breadth','buttock_depth']
def history(records):
    series={}
    for r in records:
        for k,y in r['obs'].items():
            series.setdefault(k,[]).append((r['month'],float(y),r.get('sigma',{}).get(k,SIGMA[k]),r['state']))
    return series

def rates(records):
    rows=history(records)
    out={}
    for j,k in enumerate(DYNAMIC):
        hist=rows.get(k,[])
        if k=='breast_difference':hist=sorted(hist+rows.get('bust',[]),key=lambda a:a[0])
        if len(hist)<2:continue
        first,last=hist[0][0],hist[-1][0]
        if last-first<.2:continue
        gap=last-hist[-2][0]
        scale=(3. if k=='breast_volume_ml' else .30 if k in ('waist','abdomen','waist_nhanes') else
               .20 if k in ('hip','upper_hip','underbust','breast_difference','shoulder_girth') else .12)
        out[k]=(150+j,first,last,scale*np.exp(-max(0.,gap-3.)/4.),1.25)
    return out

# Slopes for translating only the transient part of scale weight (cm/kg).
# The full structural prediction already models long-lived mass changes.
SLOPE=dict(waist=.70,waist_nhanes=.70,abdomen=.70,hip=.53,upper_hip=.5,
           underbust=.38,breast_difference=.035,shoulder_girth=.3,
           thigh_proximal=.24,arm_girth_nhanes=.12)

def context(records):
    # Causal EWMA. Limit the adjustment to 2 kg and let days of separation
    # reduce the contribution of the previous reading.
    hist={}
    for r in records:
        t,raw=r['month'],r['state']['weight_kg']
        offset=0. if not hist else 2*np.tanh((level-raw)/2)*np.exp2(-(t-last)*30.437/7)
        level,last=raw+offset,t
        hist[t]=offset
    specs={}
    series=history(records)
    for k in DYNAMIC:
        rows=series.get(k,[])
        if k=='breast_difference':rows=sorted(rows+series.get('bust',[]),key=lambda a:a[0])
        if len(rows)<3:continue
        dw=np.ptp([r[-1]['weight_kg']+hist[r[0]] for r in rows])
        span=rows[-1][0]-rows[0][0]
        specs[k]=(min(1.,span/3.)*min(1.,(len(rows)-2)/3.),min(1.,dw/3.))
    return hist,specs

def shift(model,key,month,weight=None):
    if key=='bust':
        return shift(model,'underbust',month,weight)+shift(model,'breast_difference',month,weight)
    if key not in model.rates61:return 0.
    idx,start,end,scale,tau=model.rates61[key]
    t=month-end
    x=np.sign(t)*(-np.expm1(-abs(t)/tau))-np.expm1((start-end)/tau)
    ans=model.Z[:,idx]*(scale*tau*x)
    hist,specs=model.context62
    strength,spread=specs.get(key,(0.,0.))
    j=idx-150
    if strength:
        # A second finite episode is estimated jointly, with no reset of HRT time.
        slow=4.5
        u=np.sign(t)*(-np.expm1(-abs(t)/slow))-np.expm1((start-end)/slow)
        ans+=model.Z[:,184+j]*(strength*.65*scale*slow*u)
    if weight is not None and hist and key in SLOPE:
        last=max(hist)
        offset=hist.get(month,hist[last]*np.exp2(-max(month-last,0.)*30.437/7))
        slope=SLOPE[key]
        ans+=slope*offset
        gain=(.06 if key=='breast_difference' else .28*slope)
        ans+=gain*spread*np.tanh(model.Z[:,202+j])*8*np.tanh((weight+offset-model.w0)/8)
    return ans

def diagnostics(model,weights,quantile):
    def interval(x):return list(map(float,quantile(x,weights)))
    return {k:interval(x) for k,x in {
        'capacity':model.bcap,'timescale':duration(1-np.exp(-1.),model.b_tau,model.shape61,model.tailD),'shape':model.shape61,
        'onset':model.onset61,'volumeCapacity':model.vcap,'volumeTime':duration(1-np.exp(-1.),model.vtau,model.shapeV61,model.tailV),
        'fatTime':model.h_tau,'leanTime':model.hm_tau,'trainingTime':model.t_tau,
        'lean12':model.hlean12,'fat12':model.hfat12}.items()}

