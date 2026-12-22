"""Refit static fat allocation and upper arm elasticities with NHANES public XPTs."""
import argparse,json
import pandas as pd
import numpy as np
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('raw',type=Path)
p.add_argument('--write',action='store_true')
args=p.parse_args()
def survey(year,s):
    def read(prefix):
        name=prefix+'_'+s
        choices=[args.raw/(name+'.xpt'),args.raw/(name+'.XPT'),args.raw/'longitudinal_2026_12'/'NHANES'/str(year)/(name+'.XPT')]
        return pd.read_sas(next(v for v in choices if v.is_file()),format='xport')
    x=read('DEMO').merge(read('BMX'),on='SEQN',validate='1:1').merge(read('DXX'),on='SEQN',validate='1:1')
    bmi=x.BMXWT/(x.BMXHT*.01)**2
    x=x[(x.DXAEXSTS==1)&(x.RIAGENDR==1)&x.RIDAGEYR.between(18,59)&bmi.between(16,45)&(x.WTMEC2YR>0)&(x.DXDTOFAT>0)]
    d=pd.DataFrame(dict(age=x.RIDAGEYR,h=x.BMXHT/178.8,w=x.WTMEC2YR,f=x.DXDTOFAT/1000,
        waist=x.BMXWAIST,arm=x.BMXARMC,fa=(x.DXXLAFAT+x.DXXRAFAT)/1000,
        la=(x.DXDLALE+x.DXDRALE)/1000,trunk=x.DXXTRFAT/x.DXDTOFAT,
        legs=(x.DXXLLFAT+x.DXXRLFAT)/x.DXDTOFAT,test=year==2017))
    d['arms']=d.fa/d.f
    d['other']=1-d.trunk-d.legs-d.arms
    return d.replace([np.inf,-np.inf],np.nan).dropna()
d=pd.concat([survey(y,s) for y,s in zip([2011,2013,2015,2017],'GHIJ')],ignore_index=True)
d=d[(d.other>0)&(d.fa>0)&(d.la>0)]
t=d.test.values;w=d.w.values
def fit(X,Y):
    a=X[~t];b=Y[~t]
    return np.linalg.solve(a.T@(w[~t,None]*a),(a.T*w[~t])@b)
def error(a,b):return np.average(np.abs(a[t]-b[t]),axis=0,weights=w[t])
x=np.column_stack([np.ones(len(d)),np.log(d.f/19.1/d.h),np.log(d.h),(d.age-28)/20,np.log(d.waist/85/d.h)])
y=d[['trunk','legs','arms','other']].values
z=np.log(y[:,:3]/y[:,3:])
B=fit(x,z)
C=np.linalg.cholesky(np.cov((z-x@B)[~t].T,aweights=w[~t]))
pred=np.column_stack([np.exp(x@B),np.ones(len(d))]);pred/=pred.sum(axis=1,keepdims=True)
null=np.broadcast_to(np.average(y[~t],weights=w[~t],axis=0),y.shape)
X=np.column_stack([np.ones(len(d)),np.log(d.fa/2),np.log(d.la/7),np.log(d.h),(d.age-28)/20])
arm=np.log(d.arm.values)
coef=fit(X,arm)
ref=fit(X[:,[0,3,4]],arm)
out=dict(train=int(sum(~t)),test=int(sum(t)),B=B.tolist(),C=C.tolist(),arm=coef.tolist(),
         armMAE=[error(np.exp(X[:,[0,3,4]]@ref),np.exp(arm)),error(np.exp(X@coef),np.exp(arm))],
         constant=(100*error(null,y)).tolist(),conditional=(100*error(pred,y)).tolist())
print({k:v for k,v in out.items() if k not in ('B','C')})
target=Path(__file__).resolve().parents[1]/'src/engine/model/regions63.json'
if args.write:target.write_text(json.dumps(out,indent=2)+'\n')
else:
    saved=json.loads(target.read_text())
    for k in out:assert np.allclose(out[k],saved[k],rtol=1.e-5),k
