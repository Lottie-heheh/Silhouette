"""Experimental regional fat refinement; same profile/observation/forecast API as V4.3.
DXA proxy partition is not an MRI anatomical measurement. Longitudinal validation absent.
"""
from pathlib import Path
import json,numpy as np
from numeric_v50 import expit,logit
from anthropometry_v41_covariance import ftr
import anthropometry_v43 as previous
import anthropometry_v4 as legacy
from anthropometry_v42 import sqrtm
FILE=Path(__file__).with_name('regional_v44.json')
# Seven public regions; internally pelvis split at trunk/leg boundary.
# atomic upper, ASAT, VAT, pelvic-trunk, pelvic-leg, remaining-leg, arm, other
GROUPS=([0,1,2,3],[4,5],[6],[7])

def normalize(x):return x/x.sum(axis=1,keepdims=True)
def transport(x, target, idx):
 x[:,idx]=normalize(x[:,idx])*target[:,None]

def to7(x):return np.column_stack([x[:,:3],x[:,3]+x[:,4],x[:,5:]])

class Model(previous.Model):
 def __init__(self,profile=None,n=30000,seed=20261208,calibration_path=previous.previous.FILE,nhanes_path=previous.FILE):
  self.regional_models=json.loads(FILE.read_text());super().__init__(profile,n,seed,calibration_path,nhanes_path)
 def _init_prior(self):
  super()._init_prior();s=self.s0.copy();n=self.n
  # Split the unmeasured pelvic depot; uncertainty is a structural prior, not DXA.
  split=expit(.55*self.Z[:,109]);a=np.column_stack([s[:,:3],s[:,3]*split,s[:,3]*(1-split),s[:,4:]])
  self.regional_status='clinical/legacy regional baseline retained; DXA transport not validated'
  if self.dxa0:
   m=self.regional_models['female' if self.female else 'male'];x=np.array([self.age,self.height*100,self.w0]);
   reference_point=getattr(self,'reference_point',None)
   if reference_point is None:
    strength=float(previous.supported(m,x))
   else:
    x,strength=reference_point('regional','female' if self.female else 'male',m,x)
   if strength>0:
    mu=ftr(x[None,:],2)[0]@np.array(m['B']);C=np.array(m['covariance']);ii=[0,1,2];jj=list(range(4,11));
    known=np.column_stack([logit(np.clip(self.p0,1e-6,1-1e-6)),np.log(self.C0['waist_nhanes']),np.log(self.C0['hip'])]);gain=np.linalg.solve(C[np.ix_(ii,ii)],C[np.ix_(ii,jj)]);V=C[np.ix_(jj,jj)]-C[np.ix_(jj,ii)]@gain
    z=mu[jj]+(known-mu[ii])@gain+self.Z[:,110:117]@sqrtm(V)
    coarse=legacy.softmax(np.column_stack([z[:,:3],np.zeros(n)]));self.roi_proxies=expit(z[:,3:]);
    # Within-group mappings: modest odds shifts from measured proxies. 0.5 shrinkage is unvalidated.
    # Do NOT equate DXA ROI VAT with whole-body VAT, or gynoid ROI with gluteal fat.
    inherited=np.column_stack([a[:,inds].sum(axis=1) for inds in GROUPS]) if strength<1 else None
    delta=.5*strength*(z[:,3:]-mu[7:]);a[:,1]*=np.exp(delta[:,0]);a[:,2]*=np.exp(delta[:,0]+delta[:,2]);a[:,4]*=np.exp(delta[:,1]);
    if strength<1:
     # Blend group totals independently of the attenuation of within-group contrasts.
     coarse=(1-strength)*normalize(inherited)+strength*coarse
    for i,inds in enumerate(GROUPS):transport(a,coarse[:,i],list(inds))
    self.dxa0['android_gynoid_fat_ratio']=coarse[:,0]*self.roi_proxies[:,0]/(coarse[:,1]*self.roi_proxies[:,1]);self.dxa0['dxa_vat_kg']=self.F0*coarse[:,0]*self.roi_proxies[:,3]*self.roi_proxies[:,2]
    self.regional_status='NHANES regional conditional prior active; subdepot mapping approximate'
  self.atomic0=normalize(a);self.s0=to7(self.atomic0)
  self.empirical_notes+=['V4.4: explicit non-overlapping trunk/leg pelvic split; ROI measures are proxies, not whole depots. Regional longitudinal coefficients are research assumptions.']
 def regional_ratios(self,F,F0,hf,ageyears,*,weight_only_fat=None):
  a=self.atomic0; loss_source=weight_only_fat if getattr(self,"isolate_weight_loss",False) and weight_only_fat is not None else F
  r=np.maximum(loss_source,1e-10)/F0;h=hf
  # Preferential VAT loss: exact weight-only allometry, exponent 1.3 median (Hallgreen-Hall 2008).
  # For gain, neutral default, no extrapolated loss exponent.
  exponent=1+ .30*np.exp(.40*self.Z[:,117]);loss=np.minimum(1,r);vat=a[:,2]*loss**(exponent-1)
  p=a.copy();p[:,2]=0;p=normalize(p)*(1-vat[:,None]);p[:,2]=vat
  # Modest non-VAT trunk vs leg loss contrast; uncertain transfer from Look AHEAD.
  # These coefficients are scenario priors, not fitted slopes. Use remainder normalized excluding VAT.
  beta=.10 if self.female else .20
  if self.trans: beta=.20-.10*np.clip(h,0,1)
  beta=np.broadcast_to(beta,(self.n,));p[:,[0,1,3]]*=loss[:,None]**beta[:,None];p=normalize(p)
  # Reapply exact VAT fraction after the non-VAT contrast, avoiding multiple counting of loss.
  p[:,2]=0;p=normalize(p)*(1-vat[:,None]);p[:,2]=vat
  # GAHT: broad DXA factors, then internal contrasts. Preserve broad-group targets exactly.
  broad=np.column_stack([p[:,i].sum(1) for i in GROUPS]);g=np.exp(.35*self.gh[:,None]+.20*self.Z[:,118:122])
  mult=np.array([1.21,1.42,1.33,1.28]);targets=normalize(broad*np.exp(h[:,None]*g*np.log(mult)))
  local=np.array([1.21,1.18,1.,1.34,1.34,1.42,1.33,1.28]);p*=np.exp(h[:,None]*np.log(local)*self.hfat_response[:,[0,1,2,3,3,4,5,6]]);p[:,2]*=np.exp(self.age_vat_rate*ageyears)
  if self.trans and hasattr(self,"sections59") and getattr(self,"vat_gain59",True):
   # Bounded preference on weight gain. UKB MRI suggests the direction only.
   # The shift redistributes trunk fat without adding any total fat.
   p[:,2]*=np.exp(.25*np.tanh(2.*np.maximum(np.log(r),0.)))
  for i,inds in enumerate(GROUPS):transport(p,targets[:,i],list(inds))
  return to7(F[:,None]*p),F[:,None]*p/(F0[:,None]*a)
 def regional_geometry(self,name,R):
  # Fixed site-specific sensitivity mixtures of ratios, not an anatomical area measurement.
  # Unknown geometric sensitivities retained from V4; these mixture weights are hypotheses.
  # Waist and abdomen are not the same cross section, nor is upper hip the full gluteal region.
  weights={'underbust':[1,0,0,0,0,0,0,0], 'waist':[0,.85,.15,0,0,0,0,0], 'waist_nhanes':[0,.65,.15,.20,0,0,0,0], 'abdomen':[0,.75,.20,.05,0,0,0,0], 'upper_hip':[0,.10,0,.70,.20,0,0,0], 'hip':[0,0,0,.35,.60,.05,0,0], 'shoulder_width':[.5,0,0,0,0,0,.5,0], 'shoulder_girth':[.5,0,0,0,0,0,.5,0]}
  w=np.array(weights[name]);return R@w
 def summarize(self,state,keys=None):
  o=super().summarize(state,keys);o['regional_baseline_status']=self.regional_status;return o
 def revise_profile(self,**changes):
  p={**self.input_profile,**changes}
  if self.reference_proxy and 'reference_weight_kg' not in changes:p.pop('reference_weight_kg',None)
  new=Model(p,self.n,self.seed,self.calibration_path,self.nhanes_path)
  for rec in self.records:new.update(rec)
  return new
if __name__=='__main__':
 import sys
 obj=json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv)>1 else {};m=Model(obj.get('profile'),obj.get('n',10000),obj.get('seed',43))
 for rec in obj.get('observations',[]):m.update(rec)
 print(json.dumps({'forecasts':[m.summarize(s) for s in obj.get('forecasts',[{}])],'latent':m.latent_summary()},indent=2))
