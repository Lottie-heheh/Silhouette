"""V4.2 empirical baseline geometry, preserving V4 longitudinal channels.
No population classifier; no anthropometry optimization. Cohort labels refer to reference data.
"""
from pathlib import Path
import json, numpy as np
import anthropometry_v4 as legacy
from anthropometry_v41_covariance import ftr,predict_reference

FILE=Path(__file__).with_name('trained_v42.json')
CORE=['underbust','waist','abdomen','hip','shoulder_width','shoulder_girth']
EXTRA=['biacromial','hip_breadth','chest_breadth','chest_depth','buttock_depth','thigh_proximal','waist_breadth_navel','waist_depth_navel','sitting_height','wrist']
legacy.SIGMA.update({k:(1.5 if k in ('thigh_proximal','sitting_height') else .7) for k in EXTRA})

def load_models(path=FILE):return json.loads(Path(path).read_text())
def fitmean(m,x):return (ftr(np.asarray(x,float).reshape(1,3),m['degree'])@np.asarray(m['B']))[0]
def sqrtm(C):
    s,U=np.linalg.eigh(C)
    if np.min(s)<=0:raise ValueError('covariance not positive definite')
    return (U*np.sqrt(s))@U.T

def reference(source,age,height_cm,weight_kg,observations=None,error_sd=None,path=FILE):
    """Independent ANSUR static reference (cm, kg, years), never a dynamic change model."""
    if source=='nhanes_pooled':raise ValueError('Pooled DXA lacks demographics; use pooled_dxa instead')
    return predict_reference(load_models(path)[source],age,height_cm,weight_kg,observations,error_sd)

def pooled_dxa(height_cm,weight_kg,observations=None,error_sd=None,path=FILE):
    """Exploratory pooled DXA mixed ages/sexes; no age/sex claim, not used as V4 prior."""
    m=load_models(path)['nhanes_pooled'];out=predict_reference(m,30,height_cm,weight_kg,observations,error_sd)
    # The reference helper returns transformed fat logit; convert quantiles to percent.
    q=out['values']
    if 'fat_logit' in q: q['fat_pct']=q.pop('fat_logit')
    return {'limitations':m['limitations'],'reference':out}

class Model(legacy.Model):
    def __init__(self,profile=None,n=30000,seed=20261208,calibration_path=FILE):
        self.calibration_path=Path(calibration_path);self.emp_models=load_models(self.calibration_path)
        super().__init__(profile,n,seed)
    def _init_prior(self):
        super()._init_prior()
        self.empirical_status='outside ANSUR I marginal support; legacy prior retained'
        self.empirical_notes=[];self.extra0={}
        sex='female' if self.female else 'male';m=self.emp_models['ansur1_'+sex]
        x=np.array([self.age,self.height*100,self.w0]);lo=np.array(m['support_min']);hi=np.array(m['support_max'])
        reference_point=getattr(self,'reference_point',None)
        if reference_point is None:
            if np.any(x<lo)|np.any(x>hi):return
            strength=1.
        else:
            x,strength=reference_point('ansur',sex,m,x)
            if strength<=0:return
        names=m['names']; ii=[names.index(k) for k in CORE];C=np.asarray(m['covariance'])[np.ix_(ii,ii)]; means=fitmean(m,x)[ii]
        # Legacy exact standardized log-geometry correlation is L L^T + diag(rem^2).
        load=[];rem=[];old=[];anchor=[]
        for k in CORE:
            mean,sd,hr,wr,beta,*_=self.rows[k]; lf=.10 if k=='shoulder_width' else (.65 if k in ('waist','abdomen') else .40);lm=.60 if k in ('shoulder_width','shoulder_girth') else .20;lower=.30 if k in ('hip','upper_hip') else 0.
            l=np.array([.35,lf,lm,lower]);load.append(l);rem.append(max(.15,1-l@l));c=mean*(self.height/hr)*(self.bmi0/(wr/hr**2))**beta
            old.append(np.log(self.C0[k]/c)/(sd/mean))
            if self.trans:
                h=1.786;w=72.3;anchor.append(mean*(h/hr)*((w/h**2)/(wr/hr**2))**beta)
        L=np.array(load);S=L@L.T+np.diag(rem)
        # Symmetric positive transport maps Gaussian covariance exactly (before biological rejection).
        # Preserves prior associations approximately, not empirical latent/tissue loadings.
        root=sqrtm(S); inv=np.linalg.inv(root);B=inv@sqrtm(root@C@root)@inv
        r=np.column_stack(old)@B
        mode=self.profile.get('anthro_center','hybrid')
        if mode not in ('hybrid','ansur'):raise ValueError('anthro_center must be hybrid or ansur')
        if self.trans and mode=='ansur':raise ValueError('Use hybrid clinical baseline for trans branch')
        if self.trans:
            # Clinical baseline centers preserved; ANSUR conditional gradients and covariance transferred provisionally.
            means=np.log(anchor)+means-fitmean(m,[25,178.6,72.3])[ii]
            self.empirical_notes.append('Trans baseline: transported male-recorded ANSUR residual shape and gradients; ENIGI/legacy anchors retained; not trans longitudinal calibration.')
        elif mode=='hybrid':
            # Preserve civilian hip anchor only; not treat NHANES and ANSUR protocols as interchangeable.
            h0=self.ref['median']['height_cm'];w0=self.ref['median']['weight_kg']; a=np.clip(np.array([self.age,h0,w0]),lo,hi);j=CORE.index('hip');means[j]=np.log(self.ref['median']['hip'])+means[j]-fitmean(m,a)[ii[j]]
            self.empirical_notes.append('Cis hybrid centers: ANSUR I core except civilian hip anchor; static covariance from military data.')
        scale=float(self.profile.get('empirical_sd_scale',1.25 if self.trans else 1.0))
        if not np.isfinite(scale) or scale<=0:raise ValueError('empirical_sd_scale positive')
        legacy_bust=self.C0['underbust']+self.d0
        for j,k in enumerate(CORE):
            empirical_log=means[j]+scale*r[:,j]
            self.C0[k]=np.exp(empirical_log) if strength==1 else np.exp(
                (1-strength)*np.log(self.C0[k])+strength*empirical_log)
        # For cis baseline only: joint chest circumference, then derive difference exactly.
        # For trans retain clinical breast baseline and clinical growth channel; no military chest-to-growth inference.
        if not self.trans:
            j=names.index('bust');cov=np.array(m['covariance']);g=np.linalg.solve(C,cov[ii,j]);var=cov[j,j]-cov[j,ii]@g
            logb=fitmean(m,x)[j]+scale*(r@g+np.sqrt(max(var,1e-12))*self.Z[:,-1])
            bust=np.exp(logb) if strength==1 else (1-strength)*legacy_bust+strength*np.exp(logb)
            self.d0=bust-self.C0['underbust']
        # Other geometry observables are sampled jointly, at baseline only.
        full_cov=np.array(m['covariance']);allmu=fitmean(m,x)
        cond_keys=CORE+([] if self.trans else ['bust']);ci=[names.index(k) for k in cond_keys]; ei=[names.index(k) for k in EXTRA]
        cc=full_cov[np.ix_(ci,ci)];ec=full_cov[np.ix_(ei,ci)];gc=np.linalg.solve(cc,ec.T);vc=full_cov[np.ix_(ei,ei)]-ec@gc
        rc=r if self.trans else np.column_stack((r,(logb-allmu[names.index('bust')])/scale))
        samples=np.exp(allmu[ei]+scale*(rc@gc+self.Z[:,-1-len(EXTRA):-1]@sqrtm(vc)))
        self.extra0=dict(zip(EXTRA,samples.T))
        self.empirical_status=('ANSUR I empirical baseline covariance active' if strength==1
                               else 'ANSUR I empirical baseline partially weighted')
        self.empirical_notes.append('Population associations with latent tissue masses remain partly assumed; cross-era and clinical transport not validated. SD scale is a scenario choice.')
    def predict(self,state):
        out,valid=super().predict(state)
        if self.extra0 and np.allclose(out['age_years'],self.age) and np.allclose(out['weight_kg'],self.w0) and np.allclose(out['training_fraction'],0) and float(state.get('hrt_months',0))==0:
            out.update(self.extra0)
        return out,valid
    def _likelihood(self,record,previous=None):
        if set(record['obs'])&set(EXTRA):
            out,_=self.predict(record['state'])
            if any(k not in out for k in set(record['obs'])&set(EXTRA)):raise ValueError('Additional geometry measures are supported only at the reference visit, within ANSUR support.')
        return super()._likelihood(record,previous)
    def baseline_geometry(self):
        state={'age_years':self.age,'weight_kg':self.w0,'hrt_months':0,'training_months':0}
        return self.summarize(state,CORE+['bust']+list(self.extra0))
    def summarize(self,state,keys=None):
        out=super().summarize(state,keys);out['empirical_baseline_status']=self.empirical_status;out['warnings']+=self.empirical_notes;return out
    def revise_profile(self,**changes):
        profile={**self.input_profile,**changes}
        if self.reference_proxy and 'reference_weight_kg' not in changes:profile.pop('reference_weight_kg',None)
        new=Model(profile,self.n,self.seed,self.calibration_path)
        for rec in self.records:new.update(rec)
        return new

if __name__=='__main__':
    import sys
    if len(sys.argv)>1:
        obj=json.loads(Path(sys.argv[1]).read_text());m=Model(obj.get('profile'),obj.get('n',10000),obj.get('seed',20261208))
        for rec in obj.get('observations',[]):m.update(rec)
        print(json.dumps({'forecasts':[m.summarize(s) for s in obj.get('forecasts',[{}])],'latent':m.latent_summary()},indent=2))
    else:
        print(json.dumps({c:Model({'cohort':c},n=10000).summarize({}) for c in ('cis_man','cis_woman','trans_woman')},indent=2))
