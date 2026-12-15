"""V4.3: empirical NHANES composition baseline; V4.2 geometry and dynamic engine retained.
Cross-sectional survey relations do not determine individual tissue change.
"""
from pathlib import Path
import json,copy,numpy as np
from numeric_v50 import expit
from anthropometry_v41_covariance import ftr,condition
import anthropometry_v42 as previous
import anthropometry_v4 as legacy
FILE=Path(__file__).with_name('nhanes_v43.json')
STATIC=['arm_girth_nhanes','appendicular_lean_soft_kg','android_gynoid_fat_ratio','dxa_vat_kg']
legacy.SIGMA.update(dict(zip(STATIC,[1.,1.,.10,.10])))

def load(path=FILE):return json.loads(Path(path).read_text())
def supported(m,x):
 return bool(np.all(x>=m['support_min']) and np.all(x<=m['support_max']) and m['bmi_range'][0]<=x[2]/(x[1]/100)**2<=m['bmi_range'][1])
def static_reference(sex,age,height_cm,weight_kg,observations=None,n=30000,seed=43,path=FILE):
 """Survey-recorded male/female, not a GAHT cohort. Observations in physical units; (value, SD) pairs optional.
 Returns marginal simulated quantiles. ALR outcomes reported as disjoint regional shares.
 """
 if isinstance(n,bool) or int(n)!=n or n<1:raise ValueError('n must be a positive integer')
 m=load(path)[sex+'_extended'];x=np.array([age,height_cm,weight_kg],float)
 if not supported(m,x):raise ValueError('Outside NHANES marginal support; joint support not guaranteed inside.')
 names=m['names'];mu=ftr(x[None,:],m['degree'])[0]@np.array(m['B']);C=np.array(m['covariance']);idx=[];vals=[];errs=[]
 for k,v in (observations or {}).items():
  if k not in ('waist_nhanes','hip_nhanes','arm_girth_nhanes','fat_pct','bmc_kg','appendicular_lean_soft_kg'):raise ValueError('unsupported observation')
  if isinstance(v,(list,tuple)):v,s=v
  else:s=0.
  v=float(v);s=float(s)
  if not np.isfinite(v+s) or v<=0 or s<0 or (k=='fat_pct' and v>=100):raise ValueError('invalid measurement')
  if k=='fat_pct':idx.append(names.index('fat_logit'));vals.append(np.log(v/(100-v)));errs.append((s*100/(v*(100-v)))**2)
  else:idx.append(names.index(k));vals.append(np.log(v));errs.append((s/v)**2)
 mu,C=condition(mu,C,idx,vals,np.diag(errs));ev,U=np.linalg.eigh((C+C.T)/2);z=mu+np.random.default_rng(seed).normal(size=(n,len(names)))@(U*np.sqrt(np.maximum(ev,0))).T
 out={k:(100*expit(z[:,i]) if k=='fat_logit' else np.exp(z[:,i])) for i,k in enumerate(names) if not k.endswith('_alr')};out['fat_pct']=out.pop('fat_logit');out['fat_kg']=out['fat_pct']*weight_kg/100;out['lean_kg']=weight_kg-out['fat_kg'];out['lean_soft_kg']=out['lean_kg']-out['bmc_kg']
 s=legacy.softmax(np.column_stack([z[:,names.index(k+'_fat_alr')] for k in ('trunk','legs','arms')]+[np.zeros(n)]))
 for i,k in enumerate(('trunk','legs','arms','head')):out[k+'_fat_share']=100*s[:,i]
 valid=(out['bmc_kg']+out['appendicular_lean_soft_kg']<out['lean_kg'])&(out['dxa_vat_kg']<out['fat_kg']*s[:,0])
 if not valid.any():raise ValueError('No feasible particles under the supplied DXA observations')
 return {'quantiles_5_50_95':{k:np.quantile(v[valid],[.05,.5,.95]).tolist() for k,v in out.items()},'valid_fraction':float(valid.mean()),'limitations':'MEC-weighted complete-case static reference, no trans-specific or longitudinal calibration; marginal support check only.'}

class Model(previous.Model):
 def __init__(self,profile=None,n=30000,seed=20261208,calibration_path=previous.FILE,nhanes_path=FILE):
  self.nhanes_path=Path(nhanes_path);self.nh=load(nhanes_path);super().__init__(profile,n,seed,calibration_path)
 def _init_prior(self):
  super()._init_prior();self.dxa_status='legacy prior retained';self.dxa0={}
  mode=self.profile.get('nhanes_baseline','auto')
  if mode not in ('auto','off','male_proxy'):raise ValueError('nhanes_baseline must be auto, off or male_proxy')
  if self.trans and mode=="auto" and hasattr(self,"trans_baseline56"):
   self.trans_baseline56()
   return
  if mode=='off' or (self.trans and mode!='male_proxy'):return
  if mode=='male_proxy' and not self.trans:raise ValueError('male_proxy only for trans pre-GAHT baseline sensitivity')
  m=self.nh[('female' if self.female else 'male')+'_extended'];x=np.array([self.age,self.height*100,self.w0]);
  reference_point=getattr(self,'reference_point',None)
  if reference_point is None:
   strength=float(supported(m,x))
  else:
   x,strength=reference_point('nhanes','female' if self.female else 'male',m,x)
  if strength<=0:self.dxa_status='outside NHANES support; legacy prior retained';return
  names=m['names'];mu=ftr(x[None,:],m['degree'])[0]@np.asarray(m['B']);C=np.array(m['covariance']);i=names.index('hip_nhanes');jj=[j for j in range(len(names)) if j!=i];g=C[jj,i]/C[i,i];S=C[np.ix_(jj,jj)]-np.outer(C[jj,i],C[i,jj])/C[i,i]
  # Preserve ANSUR hip and core geometry; bridge via NHANES hip protocol, explicitly approximate.
  # Conditional covariance calibrated on NHANES; marginal covariance of combined hybrid differs from NHANES.
  cond=mu[jj]+(np.log(self.C0['hip'])-mu[i])[:,None]*g
  samples=cond+self.Z[:,130:130+len(jj)]@previous.sqrtm(S);z=dict(zip([names[j] for j in jj],samples.T))
  empirical_fat=expit(z['fat_logit'])
  self.C0['waist_nhanes']=np.exp(z['waist_nhanes']) if strength==1 else np.exp(
      (1-strength)*np.log(self.C0['waist_nhanes'])+strength*z['waist_nhanes'])
  self.p0=empirical_fat if strength==1 else (1-strength)*self.p0+strength*empirical_fat
  self.BMC0=np.exp(z['bmc_kg']) if strength==1 else np.exp(
      (1-strength)*np.log(self.BMC0)+strength*z['bmc_kg'])
  self.F0=self.w0*self.p0;self.L0=self.w0-self.F0;self.O0=self.L0-self.M0
  s=legacy.softmax(np.column_stack([z[k+'_fat_alr'] for k in ('trunk','legs','arms')]+[np.zeros(self.n)]))
  # Bridge DXA disjoint fat masses to finer legacy regions. Pelvic split is an uncalibrated mapping, not DXA measurement.
  old=self.s0.copy(); t=old[:,[0,1,2,3]].copy();t[:,3]*=.5;t/=t.sum(axis=1,keepdims=True);l=old[:,[3,4]].copy();l[:,0]*=.5;l/=l.sum(axis=1,keepdims=True)
  self.s0=np.zeros_like(old);self.s0[:,[0,1,2,3]]=s[:,0,None]*t;self.s0[:,[3,4]]+=s[:,1,None]*l;self.s0[:,5]=s[:,2];self.s0[:,6]=s[:,3]
  if strength<1:self.s0=(1-strength)*old+strength*self.s0
  self.dxa0={k:np.exp(z[k]) for k in STATIC};self.base_valid=(self.p0>.03)&(self.p0<.65)&(self.M0>0)&(self.O0>self.BMC0)
  if reference_point is None:self.base_valid&=(self.dxa0['appendicular_lean_soft_kg']+self.BMC0<self.L0)&(self.dxa0['dxa_vat_kg']<s[:,0]*self.F0)
  self.dxa_status='NHANES male pre-GAHT sensitivity proxy' if self.trans else 'NHANES sex-specific conditional tissue prior active'
  if strength<1:self.dxa_status+=' (partial weight)'
  self.empirical_notes+=['DXA conditional on hybrid hip; NHANES waist and composition drawn jointly. ANSUR hip protocol/center transport approximate. DXA trunk/leg to fine regions uses assumed pelvic split; head used as other proxy. DXA VAT ROI not whole-body VAT. ALM not treated as skeletal muscle; muscle prior retained.']
 def predict(self,state):
  out,valid=super().predict(state)
  if self.dxa0 and np.allclose(out['age_years'],self.age) and np.allclose(out['weight_kg'],self.w0) and np.allclose(out['training_fraction'],0) and float(state.get('hrt_months',0))==0:out.update(self.dxa0)
  return out,valid
 def _likelihood(self,record,previous=None):
  if set(record['obs'])&set(STATIC):
   out,_=self.predict(record['state'])
   if any(k not in out for k in set(record['obs'])&set(STATIC)):raise ValueError('DXA-specific static observations only at supported reference visit; no validated dynamic operator.')
  return super()._likelihood(record,previous)
 def summarize(self,state,keys=None):
  out=super().summarize(state,keys);out['dxa_baseline_status']=self.dxa_status;return out
 def revise_profile(self,**changes):
  profile={**self.input_profile,**changes}
  if self.reference_proxy and 'reference_weight_kg' not in changes:profile.pop('reference_weight_kg',None)
  new=Model(profile,self.n,self.seed,self.calibration_path,self.nhanes_path)
  for rec in self.records:new.update(rec)
  return new

if __name__=='__main__':
 import sys
 obj=json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv)>1 else {};m=Model(obj.get('profile'),obj.get('n',10000),obj.get('seed',43))
 for rec in obj.get('observations',[]):m.update(rec)
 print(json.dumps({'forecasts':[m.summarize(s) for s in obj.get('forecasts',[{}])],'latent':m.latent_summary()},indent=2))
