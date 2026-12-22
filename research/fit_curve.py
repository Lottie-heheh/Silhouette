"""Aggregate calibration. No journal records used. See validation-6.2-en.md."""
import numpy as np,json,sys
from pathlib import Path
engine=Path(__file__).resolve().parents[1]/'src/engine'
sys.path[:0]=[str(engine),str(engine/'model')]
from kinetics import progress
# Rounded cumulative targets in cm; published endpoint supersedes rounded sum.
# Volume interim means estimated from Fig 3, low weight. Last point reported.
D=([3,6,9,12],[1.8,3.1,3.4,3.7],[1.]*4,.32)
V=([3,6,9,12,18,24,36],[26,50,71,77,80,89,72],[.05]*6+[1.],.55)
x,w=np.polynomial.hermite.hermgauss(5)
a,b,c=np.meshgrid(x*np.sqrt(2),x*np.sqrt(2),x*np.sqrt(2),indexing='ij')
w=(w[:,None,None]*w[None,:,None]*w[None,None,:]/np.pi**1.5).ravel()
a,b,c=[i.ravel() for i in [a,b,c]]
def fit(data,q,omit=None,exp=False,regular=False):
    times,ys,weight,sd=data
    y=np.array(ys)
    wt=np.array(weight)
    if omit is not None:wt[omit]=0.
    t=np.array(times)[None,:,None]
    def sweep(tau,k):
        g=progress(t,.35+.3*np.tanh(c),tau[:,None,None]*np.exp(sd*a),
                   1. if exp else 1+(k[:,None,None]-1)*np.exp(.28*np.tanh(b)),q)@w
        cap=(g@(wt*y))/((g*g)@wt)
        diff=g*cap[:,None]-y
        loss=diff**2@wt
        penalty=(.15 if data is D else 2.5)**2*(k-1)**2
        i=np.argmin(loss+penalty if regular else loss)
        return tau[i],k[i],float(np.sqrt(loss[i]/wt.sum())),diff[i]
    tau,k=6.,1.85
    for step in (1.,.2,.04,.008,.0016):
        u,v=np.meshgrid(tau+step*np.arange(-6,11),[1.] if exp else k+.15*step*np.arange(-7,10))
        ok=(u>=.7)&(u<=20)&((v>=1.05)|exp)&(v<=3.5)
        tau,k,rmse,err=sweep(u[ok],v[ok])
    return float(tau),float(k),rmse,err
out=dict(grid=[0.,.25,.5,.75,1.],capacity=3.6,volume=64.,comparison={})
for name,data in [('D',D),('V',V)]:
    result=[fit(data,q,regular=True) for q in out['grid']]
    out[name]=dict(tau=[r[0] for r in result],k=[r[1] for r in result])
for name,q,exp in [('exponential',0.,True),('weibull',0.,False),('burr',.5,False),('loglogistic',1.,False)]:
    errors=[float(fit(D,q,i,exp)[3][i]) for i in range(4)]
    out['comparison'][name]=dict(rmse=fit(D,q,None,exp)[2],looMAE=float(np.mean(np.abs(errors))),errors=errors)
for q in out['grid']:
    errors=[float(fit(D,q,i,regular=True)[3][i]) for i in range(4)]
    out['comparison']['regular'+str(q)]=dict(rmse=fit(D,q,regular=True)[2],looMAE=float(np.mean(np.abs(errors))),errors=errors)
from trajectory import JournalModel
JournalModel.kinetics=out
profiles=[(22,165,60),(26,177,76),(36,185,90)]
def check(times=(3,6,9,12,36),volume_only=False):
    rows=[]
    for age,height,weight in profiles:
        model=JournalModel(dict(age=age,height_cm=height,reference_weight_kg=weight,cohort='trans_woman'),n=8000,seed=45)
        def pred(t):
            return model.predict(dict(weight_kg=weight,hrt_months=t,elapsed_months=t,training_months=0.))
        x,v=pred(0)
        row=[]
        for t in times:
            y,u=pred(t)
            key='breast_volume_ml' if volume_only or t==36 else 'breast_difference'
            row.append(float(np.mean((y[key]-x[key])[v&u])))
        rows.append(row)
    return np.mean(rows,axis=0)
for i in range(8):
    result=check()
    out["volume"]*=72/result[-1]
    out["capacity"]*=3.7/result[-2]
out['fitted']=check().tolist()
out['volumeChecks']=check(V[0],True).tolist()
print(out)
target=engine/'model/kinetics63.json'
if '--write' in sys.argv:
    target.write_text(json.dumps(out,indent=2)+'\n')
else:
    current=json.loads(target.read_text())
    def verify(a,b):
        if isinstance(a,dict):
            assert a.keys()==b.keys()
            for k in a:verify(a[k],b[k])
        else:assert np.allclose(a,b,rtol=1.e-5)
    verify(out,current)
