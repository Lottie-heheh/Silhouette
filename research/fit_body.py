"""Fit from the original OSF archive. No individual data are bundled or written."""
import argparse,sys,json,numpy as np
from pathlib import Path
engine=Path(__file__).resolve().parents[1]/'src/engine'
sys.path[:0]=[str(engine),str(engine/'model')]
from yaish_data import read_yaish
from trajectory import JournalModel
import forecast as F
from fit_reference import fit_reference
import individual as ind
from anthropometry_v4 import SIGMA
def design(person):
    first=person.visits[0]; obs=first.observations
    bmi=first.weight/(person.height/100)**2
    old=100*19.1/79+1.2*(bmi-72.3/1.786**2)+.23*(person.age-28)
    # Height-normalized tape deviations around the size model.
    w=82.6*(person.height/178.8)*(bmi/(74.5/1.788**2))**.47
    h=98.37*(person.height/175.58)*(bmi/(78.49/1.7558**2))**.34
    return [1,(bmi-23)/4,(obs["waist"]-w)/6,(obs["hip"]-h)/5],100*obs["fat_kg"]/first.weight-old
def fit(rows):
    x,y=map(np.array,zip(*map(design,rows)))
    # Fit the persistent individual fat residual from baseline and paired
    # DXA visits. Back-project the second visit under the population shift.
    for i,person in enumerate(rows):
        if 6 not in person.visits: continue
        a,b=person.visits[0],person.visits[6]
        residual=(b.observations["fat_kg"]-a.observations["fat_kg"]-.64*(b.weight-a.weight)-2.16*a.weight/79)
        y[i]+=.5*100*residual/a.weight
    # Regularised deviations from the age/BMI model, regularisation centered at external population equation.
    # Initial uncertainty is intentionally retained when few independent records are available.
    means=x[:,1:].mean(0)
    x[:,1:]-=means
    reg=np.diag([44,16,6,12])
    b=np.linalg.solve(x.T@x+reg,x.T@y)
    err=y-x@b
    b[0]-=means@b[1:]
    spread=np.sqrt((err@err+8*6.5**2)/(len(y)+8-3))
    # Fit within-person 6-month slopes. Stabilise changes with approximate
    # expected tissue partition at 75 kg. Do not extrapolate these slopes as causal.
    pairs=[p for p in rows if 6 in p.visits]
    dw=np.array([p.visits[6].weight-p.visits[0].weight for p in pairs])
    def delta(k):return np.array([p.visits[6].observations[k]-p.visits[0].observations[k] for p in pairs])
    tape={}
    for k,base in [('waist',.70),('hip',.53)]:
        # Huber influence on paired departures, retaining the original ridge.
        # Threshold two single-visit SDs for a difference of two measurements.
        resid=delta(k)-base*dw
        slope=0.
        center=float(np.median(resid))
        for _ in range(12):
            weights=np.minimum(1.,(2*1.5*np.sqrt(2))/np.maximum(np.abs(resid-center-slope*dw),1e-8))
            xc=dw-np.average(dw,weights=weights)
            slope=float((xc*weights)@resid/((xc*weights)@xc+36*16))
            center=float(np.average(resid-slope*dw,weights=weights))
        tape[k]=slope
    excess=-float(np.mean(delta('lean_soft_kg')-.36*dw))
    # Angus 6 month lean change -2.16 kg, weight assumed stable; partial
    # pooling with this cohort, then shrink toward original delayed curve.
    early=1.0*((63*2.16+len(dw)*excess)/(63+len(dw))-1.10)
    intercept={}
    for k,target in [('waist',-.01),('hip',1.61)]:
        observed=np.mean(delta(k)-dw*({'hip':.53,'waist':.70}[k]+tape[k]))
        # Angus population end point is a level difference; the net
        # conditional slope is unidentified. Give it partial weight.
        intercept[k]=float((len(dw)*observed+14*target)/(len(dw)+14))
    return dict(six=intercept,b=b.tolist(),sd=float(spread),n=len(y),early=early,tape=tape)
def contrast(who):
    def measure(v):
        a,b=(v.observations[k] for k in ('android','gynoid'))
        return np.log(b/(1-b))-np.log(a/(1-a))
    return measure(who.visits[6])-measure(who.visits[0])

def refit(rows):
    a=fit(rows)
    complete=[p for p in rows if 6 in p.visits]
    # Regularise the three-month response towards the structural prior.
    # A separate variance component allows for unmodelled biological variation.
    # Different DXA ROIs are not disjoint body regions. Use as timing
    # information only, regularized towards a 60% six-month fraction.
    delta=np.array([contrast(p) for p in complete])
    endpoint=np.log((1.34/.97)/(1.18/1.))
    fraction=float(np.clip((delta.sum()/endpoint+42*.60)/(len(delta)+42),.45,.90))
    # Integrate the lognormal time prior and solve for the target fraction.
    x,w=np.polynomial.hermite.hermgauss(12)
    z=np.exp(.40*np.sqrt(2)*x[:,None])
    k=1.45+.30*np.tanh(np.sqrt(2)*x)
    lo,hi=.001,6.
    for _ in range(40):
        v=.5*(lo+hi)
        y=w@(np.expm1(-v*z)/np.expm1(-v*z*2**k))@w/np.pi
        if y<fraction:lo=v
        else:hi=v
    a.update(rate=v,delta=float(delta.mean()),fraction=fraction)
    a['residual']={}
    for k,b in [('waist',.70),('hip',.53)]:
        def change(i,j):
            return np.array([p.visits[j].observations[k]-p.visits[i].observations[k]-
                    (b+a['tape'][k])*(p.visits[j].weight-p.visits[i].weight) for p in complete])
        a['residual'][k]=float(np.sqrt(np.mean(np.minimum(change(3,6)**2,25))))
    return a

parser=argparse.ArgumentParser()
parser.add_argument('archive',type=Path)
parser.add_argument('--write',action='store_true')
parser.add_argument('--test',action='store_true')
parser.add_argument('--sigma',type=float,choices=[.5,1.5])
opts=parser.parse_args()
records=read_yaish(opts.archive)
result=refit(records)
if opts.write:
    (engine/'model/composition63.json').write_text(json.dumps(result,indent=2))
else:
    for key in result:
        for i in (result[key] if isinstance(result[key],dict) else [None]):
            a,b=result[key],JournalModel.calibration56[key]
            assert np.allclose(a if i is None else a[i],b if i is None else b[i]),key
print('Fitted',len(records),'baseline records')
if not opts.test and __name__=='__main__':sys.exit()
if opts.test:
    import pandas as pd
    if opts.sigma:
        for key in ['waist','hip']:SIGMA[key]=ind.TAPE[key]=opts.sigma
    errors=[]
    contrast_errors=[]
    for who in records:
     if 6 not in who.visits:continue
     a,b,y=[who.visits[m] for m in (0,3,6)]
     JournalModel.calibration56=refit([p for p in records if p.number!=who.number])
     contrast_errors.append([contrast(who),JournalModel.calibration56['fraction']*np.log(1.34/.97/1.18)])
     JournalModel.reference63=fit_reference()
     F.cached_key=None
     p=dict(referenceDate='2026-01-01',age=who.age,height=who.height,referenceWeight=a.weight,hrtDate='2026-01-01')
     keys=['waist','hip','fat_kg','lean_soft_kg']
     vis=[dict(date=d,weight=x.weight,obs={k:x.observations[k] for k in keys[:2]}) for d,x in zip(['2026-01-01','2026-04-03'],(a,b))]
     for n in (1,2):
      for known in (True,False):
       sc=dict(horizon=6 if n==1 else 3,tapeMode='trend',weightMode='target' if known else 'stable',targetWeight=y.weight if known else None)
       r=F.forecast(dict(profile=p,visits=vis[:n],scenario=sc,keys=keys))
       z=r['points'][-1];assert z['date']=='2026-07-03'
       for k in keys:
        q=z['values'][k]; obs=y.observations[k];m=z['measurement'].get(k)
        e=q[1]-obs
        errors.append([n,str(known),k,e,q[2]-q[0],None if not m else float(m[0]<=obs<=m[2]),None if not m else m[2]-m[0]])
     print('.',end='',flush=True)
    d=pd.DataFrame(errors,columns=['visits','known','key','err','width','coverage','measurement_width'])
    d['abs']=d.err.abs()
    print(d.groupby(['visits','known','key']).mean().round(4).to_string())
    
    x,y=np.array(contrast_errors).T
    print('DXA contrast n, mean, original fixed .60 MAE, calibrated LOO MAE, zero MAE',len(x),x.mean(),np.abs(x-.60*np.log(1.34/.97/1.18)).mean(),np.abs(x-y).mean(),np.abs(x).mean())
