"""Anthropometry v4.0: population-informed Bayesian structural RESEARCH prototype.
Requires numpy. Run python anthropometry_v4.py [profile.json]. Not clinically validated.
No optimization of weight/body appearance. Forecasts conditional on a supplied scenario.
Default reference: adult starting feminizing GAHT after androgenic puberty (ENIGI-like).
See README for sources, assumptions, unsupported uses and schema.
"""
import numpy as np
import json, sys, copy
from itertools import product
from anthropometry_v4_reference import population_reference, adolescent_reference, observed_growth

F_NAMES=['upper_torso','abdominal_sat','vat','gluteopelvic','legs_other','arms','other']
M_NAMES=['upper_torso','core','gluteopelvic','legs_other','arms','other']
# Baseline conditional geometry: reference mean, SD proxy, height m, weight kg,
# BMI elasticity (assumption), fat area, muscle area, other soft area, fat proxy, muscle proxy.
# ENIGI chest anchor, other legacy ANSUR I summary anchors; upper hip is a weak proxy.
ROWS={
 'underbust':(88.8,8.9,1.786,72.3,.28,.17,.22,.12,0,0),
 'waist':(82.6,11.1,1.788,74.5,.47,.45,.16,.12,1,1),
 'abdomen':(86.24,8.64,1.7558,78.49,.50,.49,.15,.12,1,1),
 'upper_hip':(93.,7.,1.7558,78.49,.30,.27,.25,.10,3,2),
 'hip':(98.37,6.22,1.7558,78.49,.34,.29,.30,.08,3,2),
 'shoulder_width':(49.18,2.59,1.7558,78.49,.07,.02,.08,.03,5,4),
 'shoulder_girth':(117.52,6.04,1.7558,78.49,.18,.10,.26,.10,5,4)}
# Swiss whole-body MRI, PMID 28432747: male ASAT/TAT=1.2/5.3, VAT/TAT=.8/5.3.
# Volumetric adipose fractions transported as approximate fat-mass priors, NOT DXA measurements.
# Remaining shares use broad legacy proxy ratios and are normalized.
def fat_shares(asat,vat,other):
    out=np.zeros(7);out[[1,2]]=[asat,vat];out[[0,3,4,5,6]]=np.asarray(other)/sum(other)*(1-asat-vat);return out
F_SHARE=fat_shares(1.2/5.3,.8/5.3,[.20,.20,.23,.08,.04])
M_SHARE=np.array([7,4,3,11,4,1])/30
H_F=np.array([1.21,1.18,1.,1.34,1.42,1.33,1.28]) # mixed-region proxies, not disjoint observed estimates
H_M_SHARE=np.array([.22,.04,.11,.37,.26,0.])
DEFAULT={'cohort':'trans_woman','age':25.,'training_focus':'balanced'}
# Historical ANSUR anchors (means, not civilian medians), female proxy; beta and geometry retained as unvalidated.
FEMALE_ROWS={
 'underbust':(76.97,5.10,1.6294,62.01,.28,.17,.22,.12,0,0),
 'waist':(72.55,6.30,1.6294,62.01,.47,.45,.16,.12,1,1),
 'abdomen':(79.19,8.27,1.6294,62.01,.50,.49,.15,.12,1,1),
 'upper_hip':(90.,7.,1.6294,62.01,.30,.27,.25,.10,3,2),
 'hip':(96.69,6.02,1.6294,62.01,.34,.29,.30,.08,3,2),
 'shoulder_width':(43.26,2.26,1.6294,62.01,.07,.02,.08,.03,5,4),
 'shoulder_girth':(102.69,5.22,1.6294,62.01,.18,.10,.26,.10,5,4)}
MALE_ROWS={**ROWS,'underbust':(92.61,6.54,1.7558,78.49,*ROWS['underbust'][4:]),'waist':(83.99,7.40,1.7558,78.49,*ROWS['waist'][4:])}
F_SHARE_F=fat_shares(1.6/6.4,.4/6.4,[.18,.25,.255,.07,.04]) # female MRI aggregate anchors; unmeasured subregions are proxies
M_SHARE_F=np.array([.19,.12,.12,.40,.13,.04]) # aggregate upper/lower difference from Janssen, local partition assumed

# Local typical training coverage, not mass shares; structural assumptions.
FOCUS={'balanced':[.70,.50,.75,.75,.70,.10], 'lower':[.10,.40,1.,.85,.10,.05]}
SIGMA={**{k:1.5 for k in ROWS},'shoulder_width':.9,'waist_nhanes':1.5,'bust':1.5,'breast_difference':1.3,'breast_volume_ml':15.,'fat_pct':2.0,'fat_kg':1.5,'lean_kg':1.8,'lean_soft_kg':1.8,'bone_mineral_kg':.20,'muscle_kg':2.5}
SIGMA.update({'fat_'+k: max(.15,.10*19.1*s) for k,s in zip(F_NAMES,F_SHARE)})
SIGMA.update({'muscle_'+k: max(.25,.12*30*s) for k,s in zip(M_NAMES,M_SHARE)})


def softmax(x):
    z=np.exp(x-x.max(axis=-1,keepdims=True));return z/z.sum(axis=-1,keepdims=True)

def sat(t,tau): return -np.expm1(-np.asarray(t)/tau)
def at12(t,tau): return sat(t,tau)/sat(12.,tau)

def weighted_quantile(x,w,qs=(.05,.5,.95)):
    ok=np.isfinite(x)&(w>0); x=x[ok]; w=w[ok]
    if not len(x): return [None]*len(qs)
    i=np.argsort(x); x=x[i];w=w[i]; c=(np.cumsum(w)-.5*w)/w.sum()
    return np.interp(qs,c,x).tolist()

class Model:
    def __init__(self,profile=None,n=30000,seed=20261208):
        self.input_profile=copy.deepcopy(profile or {});self.profile={**DEFAULT,**(profile or {})}; self.n=int(n); self.seed=seed
        self.cohort=self.profile['cohort']; self.age=float(self.profile['age'])
        if self.cohort=='trans_woman' and self.profile.get('pubertal_history','androgenic_completed')!='androgenic_completed':raise ValueError('Adult transition priors not validated after early puberty suppression; use adolescent/history reference pathway.')
        if self.cohort not in ('cis_man','cis_woman','trans_woman'):raise ValueError('unknown cohort')
        if self.age<18:raise ValueError('Age 16–17: use adolescent_reference; no validated individual intervention forecast.')
        self.female=self.cohort=='cis_woman'; self.trans=self.cohort=='trans_woman'
        self.ref=population_reference('cis_woman' if self.female else 'cis_man',self.age,
                                      interpolate=getattr(self,'continuous_support',False))
        center=self.ref['median']; baseh=178.6 if self.trans else center['height_cm']; basew=72.3 if self.trans else center['weight_kg']
        self.profile.setdefault('height_cm',baseh); self.profile.setdefault('reference_weight_kg',basew)
        self.rows=dict(ROWS if self.trans else FEMALE_ROWS if self.female else MALE_ROWS)
        # NHANES hip protocol, modern age-band marginal anchors for cis references; no equivalent trans data.
        hr=baseh/100; wr=basew
        if not self.trans:
            row=self.rows['hip'];self.rows['hip']=(center['hip'],(self.ref['p75']['hip']-self.ref['p25']['hip'])/1.349,hr,wr,*row[4:])
            wc=center['waist_nhanes'];sd=(self.ref['p75']['waist_nhanes']-self.ref['p25']['waist_nhanes'])/1.349
        else:
            # Transport iliac site offset from historical/national reference only as weak proxy, NOT an observed ENIGI measure.
            wc=ROWS['waist'][0]+3.;sd=12.
        self.rows['waist_nhanes']=(wc,sd,hr,wr,*self.rows['waist'][4:])
        self.fshare=F_SHARE_F if self.female else F_SHARE
        self.mshare=M_SHARE_F if self.female else M_SHARE

        self.reference_proxy=False
        if profile and 'current_weight_kg' in profile and 'reference_weight_kg' not in profile:
            if float(profile.get('current_hrt_months',0))>0 or float(profile.get('current_training_months',0))>0:
                raise ValueError('Already exposed: specify pre-exposure reference weight or use cohort prior and dated observations; do not treat current weight as pretreatment.')
            self.profile['reference_weight_kg']=float(profile['current_weight_kg']);self.reference_proxy=True
        self.height=self.profile['height_cm']/100; self.w0=float(self.profile['reference_weight_kg']); self.age=float(self.profile['age']); self.bmi0=self.w0/self.height**2
        if not (1.3<=self.height<=2.2 and 18<=self.age<=70 and 16<=self.bmi0<=45):raise ValueError('Outside prototype baseline domain (adults, height 130–220 cm, BMI 16–45).')
        if self.profile['training_focus'] not in FOCUS: raise ValueError('training_focus must be balanced or lower')
        self.rng=np.random.default_rng(seed); self.records=[]; self.Z=self.rng.normal(size=(self.n,160));self._init_prior();self.logw=np.where(self.base_valid,0.,-np.inf)

    def _init_prior(self):
        n=self.n; cursor=0
        def normal(size=None):
            nonlocal cursor
            if size is None or size==n: k=1; shape=(n,)
            else: k=size[1];shape=size
            a=self.Z[:,cursor:cursor+k].reshape(shape);cursor+=k;return a
        z=lambda:normal();ln=lambda med,s:med*np.exp(s*z())
        self.frame=z(); self.adip=z(); self.musc=z(); self.lower=z(); self.gh=z(); self.gt=z(); self.gb=z()
        # ENIGI 19.1 kg mean fat / (19.1 + 57.2 mean DXA lean): ratio of group means, bone mineral omitted. Not observed median BF.
        # Deurenberg age/BMI slopes; transport error deliberately wider than original SEE 4.1 pp.
        if self.trans:
            # BMC is unobserved, approximate 2.7 kg only for ratio-of-means correction.
            p_center=19.1/(19.1+57.2+2.7)+.012*(self.bmi0-72.3/1.786**2)+.0023*(self.age-28)
        else:
            # Center at separate DXA age-group medians; adjust for BMI relative to marginal NHANES anchors.
            # Above 59 no current DXA anchor: freeze at last age value, broaden uncertainty, not extrapolated mean.
            from anthropometry_v4_reference import BF, BF_AGES, dxa_band
            if getattr(self,'continuous_support',False):
                bf=float(np.interp(self.age,BF_AGES,BF[self.cohort]))/100
            else:
                bf=BF[self.cohort][dxa_band(self.age)]/100
            rb=self.ref['median']['weight_kg']/(self.ref['median']['height_cm']/100)**2
            p_center=bf+.012*(self.bmi0-rb)
        spread=(.065 if self.trans or self.age>59 else .055)
        residual = self.adip
        if self.trans and hasattr(self, "composition_residual"):
            residual = self.composition_residual(p_center, spread)
        self.p0=p_center+spread*residual
        self.F0=self.w0*self.p0; self.L0=self.w0-self.F0
        # Lee et al. MRI regression, race offset omitted (unobserved); broaden residual outside validation group.
        mcenter=.244*self.w0+7.8*self.height+6.6*(not self.female)-.098*self.age-3.3
        self.M0=mcenter+3.3*(.25*self.frame-.30*self.adip+.90*self.musc)
        self.O0=self.L0-self.M0;self.BMC0=(2.4 if self.female else 3.0)*(self.height/(1.633 if self.female else 1.761))**2*np.exp(.12*z());self.base_valid=(self.p0>.03)&(self.p0<.65)&(self.M0>0)&(self.O0>self.BMC0)
        # Independent priors plus shared latent traits; covariance is hypothetical, not fitted to raw cohort.
        fz=normal(size=(n,7))*np.array([.32,.30,.55,.35,.32,.30,.40]) + self.lower[:,None]*np.array([-.12,-.18,-.15,.20,.20,0,0])
        self.s0=softmax(np.log(self.fshare)+fz)
        mz=normal(size=(n,6))*.15+self.lower[:,None]*np.array([-.10,0,.15,.10,-.08,0])
        self.ms0=softmax(np.log(self.mshare)+mz)
        self.k=ln(10.4,.30); self.q=1/(1+np.exp(-(.20+.65*z()))) # shares of weight-driven FFM change assigned to muscle
        self.h_tau=ln(8.,.60);self.hm_tau=ln(10.,.60);self.b_tau=ln(4.5,.55)
        self.hlean12=-1.70+2.8328*(-.40*self.gh+.9165*z()) # ENIGI observed SD of changes; normal approximation
        self.hfat12=4.0+4.468*(.5*self.gh+.866*z()) # same cohort; correlation is an assumption
        self.hmuscle_share=1/(1+np.exp(-(.95+.65*z()))) # portion of H lean residual assigned to muscle
        self.hfat_response=np.exp(.35*self.gh[:,None]+.30*normal(size=(n,7)))
        self.vat_exp=ln(.25,.60)
        # Typical full-body resistance training: plateau relative to muscle size; 7% at 10 weeks is only a short-term anchor.
        self.t_tau=ln(9.,.70);self.t_cap=.30*np.exp(.40*self.gt+.30*z())
        self.t_local=np.exp(.20*normal(size=(n,6)))
        # Breast difference, distinct from volume. 4.1 +/- 2.9 baseline, +3.7 cm at 12m cohort mean.
        dz=.25*self.adip+.97*z();self.d0=(13.74+4.0*dz if self.female else (4.1+2.9*dz if self.trans else 6.53+3.0*dz))
        self.bcap=3.85*np.exp(-.07*dz+.33*self.gb+.25*z());self.bfat=.8*z() # 1:1 equal fat-response is center, not constraint
        self.v0=28*np.exp(.40*z());self.vcap=72*np.exp(.35*self.gb+.30*z());self.vtau=ln(12.,.55)
        self.gland_fraction=1/(1+np.exp(-.8*z())) # UNKNOWN composition fraction, not measured, wide prior
        self.age_muscle_rate=ln(.005,.65) # annual fractional drift after 45; scenario prior, not longitudinal calibration
        self.age_training_rate=ln(.010,.70) # response attenuation after 55; uncertain, no age cliff
        self.age_vat_rate=ln(.015,.70) # annual relative VAT shift after 45; directional prior only
        self.menopause_lean_rate=ln(.12,.70) # extra observed lean slope difference SWAN, uncertain fixed-weight transport
        self.height_age_rate=ln(.0008,.60) # illustrative stature decrease after 50, overridden by measured height

        
        # Calibrate remaining natural-waist geometry discrepancy against Klaver cohort (not a new proven mechanism).
        self.waist_h_residual=np.zeros(n) # removed unvalidated direct HRT waist shrinkage
        self.C0={};self.geom={}
        for name,(mean,sd,hr,wr,beta,af,am,ao,fi,mi) in self.rows.items():
            c=mean*(self.height/hr)*(self.bmi0/(wr/hr**2))**beta
            lf= .10 if name=='shoulder_width' else (.65 if name in ('waist','abdomen') else .40)
            lm= .60 if name in ('shoulder_width','shoulder_girth') else .20
            # residual variation not fitted; approximate dependence on frame/adiposity/muscle/shape.
            shared=.35*self.frame+lf*self.adip+lm*self.musc+(.30 if name in ('hip','upper_hip') else 0)*self.lower
            rem=np.sqrt(max(.15,1-(.35**2+lf**2+lm**2+(.30 if name in ('hip','upper_hip') else 0)**2)))
            self.C0[name]=c*np.exp((sd/mean)*(shared+rem*z()))
            # simplex, positive constant structure; 7 independent geometry blocks.
            center=np.array([1-af-am-ao,af,am,ao]);self.geom[name]=softmax(np.log(center)+.35*normal(size=(n,4)))

    def hormone_progress(self, months, tau, anchor=None, preserve_legacy=False):
        if preserve_legacy or anchor is None:
            return sat(months, tau)
        return sat(months, tau) / sat(anchor, tau)

    def training_month_limit(self, chronological_months):
        return chronological_months

    def training_muscle_gain(self, reference_muscle, progress):
        focus = np.asarray(FOCUS[self.profile["training_focus"]])
        plateau = np.minimum(1., self.t_cap[:, None] * focus * self.t_local)
        return reference_muscle * plateau * progress[:, None]

    def predict(self,state):
        """Absolute exposure state since reference: weight_kg, hrt_months, training_months OR training_fraction.
        Training months represent equivalent months of typical regular progressive training, not calendar time when inactive.
        No explicit weight means illustrative population GAHT weight trend (no causal prediction of weight change from training). User records must supply weight.
        """
        h=float(state.get('hrt_months',0)); tm=state.get('training_months',None); frac=state.get('training_fraction',None)
        if not np.isfinite(h) or (tm is not None and not np.isfinite(float(tm))) or (frac is not None and not np.isfinite(float(frac))):raise ValueError('nonfinite exposure')
        if h<0 or (tm is not None and float(tm)<0) or (frac is not None and not 0<=float(frac)<=1):raise ValueError('invalid exposure')
        if not self.trans and h!=0:raise ValueError('GAHT branch is only defined for trans_woman')
        if tm is not None and frac is not None:raise ValueError('use months OR fraction, not both')
        if 'weight_kg' in state and 'bmi' in state:raise ValueError('supply weight OR BMI')
        elapsed=float(state.get('elapsed_months',max(h,float(tm or 0))))
        age=float(state.get('age_years',self.age+elapsed/12))
        if not np.isfinite(age) or age<self.age or age>79:raise ValueError('invalid forecast age')
        if 'age_years' in state and 'elapsed_months' in state and abs(age-self.age-elapsed/12)>1e-6:raise ValueError('age and elapsed time disagree')
        chronological_months = 12*(age-self.age)
        if h>chronological_months+1e-6 or float(tm or 0)>self.training_month_limit(chronological_months)+1e-6:
            raise ValueError('Exposure cannot exceed chronological time since reference')
        ageyears=max(0.,age-45)-max(0.,self.age-45)
        mt=float(state.get('menopause_transition_years',0))
        if not np.isfinite(mt) or mt<0 or mt>age-self.age+1e-8 or (mt>0 and not self.female):raise ValueError('menopause transition exposure must be documented and within elapsed time, cis_woman branch only')
        menopause_L=-self.menopause_lean_rate*mt
        heightyears=max(0.,age-50)-max(0.,self.age-50)
        height=self.height*np.exp(-self.height_age_rate*heightyears)
        if 'height_cm' in state:height=np.full(self.n,float(state['height_cm'])/100)
        if getattr(self,'continuous_support',False):
            valid_height=np.isfinite(height)&(height>=1.3)&(height<=2.2)
            if 'height_cm' in state and not valid_height.all():raise ValueError('height outside 130–220 cm')
        else:
            if not np.all(np.isfinite(height)&(height>1.3)&(height<2.2)):raise ValueError('invalid height')
            valid_height=np.ones(self.n,dtype=bool)
        training_age=np.exp(-self.age_training_rate*max(0.,(age+self.age)/2-55))
        T=np.full(self.n,float(frac)) if frac is not None else getattr(self,"training_clock",sat)(float(tm or 0),self.t_tau/training_age)
        hf=self.hormone_progress(h,self.h_tau,12); hm=self.hormone_progress(h,self.hm_tau,12)
        b=self.hormone_progress(h,self.b_tau,12,preserve_legacy=True)
        Hlean_obs=self.hlean12*hm; Hfat_obs=self.hfat12*hf
        off=getattr(self,'off63',())
        if 'system' in off:
            Hlean_obs=Hlean_obs*0.
            Hfat_obs=Hfat_obs*0.
        Wnat=self.w0+Hlean_obs+Hfat_obs
        adjustment=self.recomposition_adjustment(h) if hasattr(self,"recomposition_adjustment") else 0.
        if "system" not in off:Hlean_obs=Hlean_obs+adjustment
        if 'weight_kg' not in state and 'bmi' not in state:
            weight_anchor=getattr(self,'weight_anchor',None)
            last=(weight_anchor(age,h) if weight_anchor else self.records[-1]['state'] if self.records else None)
        else:
            last=None
        if 'weight_kg' in state: W=np.full(self.n,float(state['weight_kg']))
        elif 'bmi' in state: W=float(state['bmi'])*height**2
        elif last is not None:
            lh=float(last['hrt_months'])
            W=float(last['weight_kg'])+self.hlean12*(hm-self.hormone_progress(lh,self.hm_tau,12))+self.hfat12*(hf-self.hormone_progress(lh,self.h_tau,12))
        elif 'current_weight_kg' in self.profile:
            lh=float(self.profile.get('current_hrt_months',0))
            W=float(self.profile['current_weight_kg'])+self.hlean12*(hm-self.hormone_progress(lh,self.hm_tau,12))+self.hfat12*(hf-self.hormone_progress(lh,self.h_tau,12))
        else: W=Wnat
        if not np.isfinite(W).all():raise ValueError('nonfinite weight')
        if (W<=0).all():raise ValueError('nonpositive weight')
        # Weight-only partition, independent of downstream H/T redistribution.
        # Subtract predicted weight-only contribution to the observed GAHT lean change.
        F0=np.maximum(self.F0,.01)
        def partition(weight):
            lo=np.full(self.n,1e-10);hi=np.maximum(weight,F0)*4
            for _ in range(40):
                f=(lo+hi)/2; v=f+self.L0+self.k*np.log(f/F0)-weight
                hi=np.where(v>0,f,hi);lo=np.where(v<=0,f,lo)
            f=(lo+hi)/2;return f,self.k*np.log(f/F0)
        Fw,DL=partition(W);_,DLnat=partition(Wnat)
        HM=Hlean_obs-DLnat
        # Breast volume and gland mass share same latent growth process; total change counted in FFM only once.
        Vgain=self.vcap*self.hormone_progress(h,self.vtau,36,preserve_legacy=True)
        if 'breast' in off:
            Vgain=Vgain*0.
            b=b*0.
        G=2*Vgain*self.gland_fraction*1.04/1000 if self.trans else np.zeros(self.n)
        hmi=(self.muscle_change63(HM-G,hm) if self.trans and hasattr(self,'muscle_change63') else
             ((HM-G)*self.hmuscle_share)[:,None]*H_M_SHARE)
        Mi0=self.M0[:,None]*self.ms0
        # Age muscle loss at fixed W changes FFM and hence fat, not a second weight pathway.
        age_region=np.array([.8,.8,1.2,1.2,.8,.8])
        AM=Mi0*np.expm1(-self.age_muscle_rate[:,None]*ageyears*age_region)
        Mi_ref=Mi0+(self.q*DL)[:,None]*self.ms0+hmi+AM
        # Local plateau scales with the post-weight/HRT reference muscle, no temporary diet penalty.
        if "future_training_focus" in state and hasattr(self, "planned_gain"):
            past = getattr(self,"training_clock",sat)(float(state["training_at_origin"]),self.t_tau/training_age)
            TM = self.planned_gain(Mi_ref,T,past,state["future_training_focus"])
        else:
            TM=self.training_muscle_gain(Mi_ref,T)
        Mi=Mi_ref+TM
        O=self.O0+(1-self.q)*DL+G+(HM-G)-hmi.sum(axis=1)+menopause_L
        L=self.L0+DL+HM+AM.sum(axis=1)+TM.sum(axis=1)+menopause_L;F=W-L
        # Invalid nonpositive tissue outcomes are tracked, not coerced into feasible forecasts.
        Fsafe=np.maximum(F,1e-10)
        # normalized disjoint regional depots. Distinct from aggregate fat growth.
        atomic_R=None
        if hasattr(self,"regional_ratios"):
            # Same total mass; only the fractions assigned to depots change.
            regional_h=self.deposition_progress(h) if self.trans and hasattr(self,"deposition_progress") else hf
            Fi,atomic_R=self.regional_ratios(F,F0,regional_h,ageyears,weight_only_fat=Fw);R=Fi/(F0[:,None]*self.s0)
        else:
            logits=np.log(self.s0)+hf[:,None]*np.log(H_F)*self.hfat_response
            # Preferential VAT loss only for weight-associated fat loss; no extra local training effect.
            logits[:,2]+=self.vat_exp*np.minimum(0,np.log(Fsafe/F0))+self.age_vat_rate*ageyears # direct depot response to total fat loss, once
            S=softmax(logits);Fi=F[:,None]*S;R=Fi/(F0[:,None]*self.s0)
        if atomic_R is not None and self.trans:
            # Breast fat is a subset of upper-torso fat; exclude it from the non-breast section proxy.
            bf0=2*.7*self.v0*.90/1000
            bf=2*(.7*self.v0+Vgain*(1-self.gland_fraction))*np.maximum(0,R[:,0])*.90/1000
            available=F0*self.s0[:,0]-bf0
            nonbreast_ok=(available>0)&(Fi[:,0]>bf)
            atomic_R[:,0]=np.divide(Fi[:,0]-bf,available,out=np.ones(self.n),where=nonbreast_ok)
        else:nonbreast_ok=np.ones(self.n,dtype=bool)
        MR=Mi/Mi0;OR=(O-G-self.BMC0)/(self.O0-self.BMC0) # fixed bone mineral, not shrinkage with soft tissue
        # Geometry proxy mixtures; no second fat/weight term.
        R[:,1]=.85*R[:,1]+.15*R[:,2];R[:,5]=.5*R[:,5]+.5*R[:,0]
        MR[:,4]=.65*MR[:,4]+.35*MR[:,0]
        valid=valid_height&self.base_valid&nonbreast_ok&(Wnat>0)&(Mi_ref.min(axis=1)>0)&(F>0)&(L>0)&(O-G>self.BMC0)&(Mi.min(axis=1)>0)&(OR>0)&(W/height**2>=16)&(W/height**2<=45)
        out={'age_years':np.full(self.n,age),'height_cm':height*100,'bmi':W/height**2,'weight_kg':W,'bone_mineral_kg':self.BMC0,'fat_pct':100*F/W,'fat_kg':F,'lean_kg':L,'lean_soft_kg':L-self.BMC0,'muscle_kg':Mi.sum(axis=1),'other_lean_kg':O,'training_fraction':T,'gland_gain_kg':G}
        for i,k in enumerate(F_NAMES):out['fat_'+k]=Fi[:,i]
        for i,k in enumerate(M_NAMES):out['muscle_'+k]=Mi[:,i]
        sections=getattr(self,'sections59',None)
        if sections:shifts=sections.shifts(self.torso_tilt(state))
        for name,row in self.rows.items():
            fi,mi=row[-2:]; a=self.geom[name]; fat_ratio=R[:,fi] if atomic_R is None else self.regional_geometry(name,atomic_R); area=a[:,0]+a[:,1]*fat_ratio+a[:,2]*MR[:,mi]+a[:,3]*OR
            if name=="hip" and self.trans and hasattr(self,"gynoid0"):
                # Diagnostics are changes of dimensionless area relative to
                # baseline. Four disjoint terms, sum = area - 1.
                out["hip_global_area"]=a[:,1]*(F/F0-1)
                out["hip_allocation_area"]=a[:,1]*(fat_ratio-F/F0)
                out["hip_muscle_area"]=a[:,2]*(MR[:,mi]-1)
                out["hip_other_area"]=a[:,3]*(OR-1)
            if sections and name in sections.prior:
                valid &= sections.predict(name,fat_ratio,atomic_R,MR[:,mi],OR,out,shifts)
                continue
            valid&=area>0;out[name]=self.C0[name]*np.sqrt(np.maximum(area,0))
            # No direct hormone-to-waist bypass; local model error is not biological change.
        out['breast_difference']=self.d0+self.bcap*b+self.bfat*(R[:,0]-1)
        # A negative difference is anatomically possible due to tapering, so don't truncate the observation.
        out['bust']=out['underbust']+out['breast_difference']
        if self.trans:
            # Baseline breast fat fraction and gland share are proxies, partitioned within existing upper torso fat.
            breast_fat_ml=(.7*self.v0+Vgain*(1-self.gland_fraction))*np.maximum(.0,R[:,0])
            breast_fat_kg=2*breast_fat_ml*.90/1000
            valid&=breast_fat_kg<=Fi[:,0]
            out['breast_fat_kg_subset']=breast_fat_kg
            out['breast_volume_ml']=.3*self.v0+Vgain*self.gland_fraction+breast_fat_ml
            if hasattr(self,'tailD'):
                # Only the volume deviation from a neutral torso fat ratio.
                # Project a spherical cap to the tape, with a bounded response.
                base=np.maximum(3.,self.C0['underbust']/16.)
                def arc(v):
                    r=np.maximum(base,(1.5*v/np.pi)**(1./3.))
                    h=2*r*np.sinh(np.arcsinh(3*v/(np.pi*r**3))/3.)
                    return 2*(r*r+h*h)*np.arctan(h/r)/h-2*r
                # Part of the tape signal comes directly from a change of
                # projection. Fit the remaining amplitude after this term.
                neutral=arc(self.v0+Vgain)
                delta=arc(out['breast_volume_ml'])-neutral
                out['projection63']=.25*(neutral-arc(self.v0))
                if 'projection' in self.off63:out['projection63']*=0.
                out['breast_difference']+=out['projection63']
                out['baseD63']=self.bcap*b
                out['breast_difference']+=2.*np.tanh(delta/2.)
                out['bust']=out['underbust']+out['breast_difference']
        else:out['breast_volume_ml']=np.full(self.n,np.nan) # no compatible population anchor for this measurement protocol
        out['wh_ratio']=np.divide(out['waist'],out['hip'],out=np.full(self.n,np.nan),where=out['hip']>0);out['ffmi']=L/height**2
        if hasattr(self,'off63'):
            out['training_gain63']=TM.sum(axis=1)
            out['lean_shift63']=HM
            out['weight_partition63']=DL
        # Check mass conservation on every valid draw.
        if valid.any():
            assert np.max(np.abs((Fi.sum(axis=1)-F)[valid]))<1e-7
            assert np.max(np.abs((Mi.sum(axis=1)+O-L)[valid]))<1e-7
        return out,valid

    def weights(self):
        finite=np.isfinite(self.logw)
        if not finite.any():raise RuntimeError('No supported posterior particles: check inputs, increase samples or improve priors.')
        w=np.exp(self.logw-np.max(self.logw[finite]));return w/w.sum()

    def _likelihood(self,record,previous=None):
        state=record['state'];obs=record['obs'];sig=record.get('sigma',{})
        if not self.trans and 'breast_volume_ml' in obs:raise ValueError('Breast volume observation operator uncalibrated for cis references')
        out,valid=self.predict(state);keys=list(obs)
        if not keys or any(k not in SIGMA for k in keys):raise ValueError('Empty or unsupported observations')
        scales=np.array([float(sig.get(k,SIGMA[k])) for k in keys]);values=np.array([float(obs[k]) for k in keys])
        if not np.all(np.isfinite(values)) or not np.all(np.isfinite(scales)) or np.any(scales<=0):raise ValueError('bad observations/errors')
        err=(np.column_stack([out[k] for k in keys])-values)/scales
        # Short-term correlated tape residuals. Weak assumed correlation, not an empirical error model.
        if previous is not None and 'covariance' not in record:
            gap=float(record['month'])-float(previous['month'])
            prevobs=previous['obs']; shared=[k for k in keys if k in prevobs and (k in self.rows or k in ('bust','breast_difference'))]
            if shared and gap>0:
                pout,pvalid=self.predict(previous['state']);valid&=pvalid
                rho_time=.65*np.exp(-gap/.75)
                for k in shared:
                    j=keys.index(k);ps=float(previous.get('sigma',{}).get(k,SIGMA[k]));rprev=(pout[k]-float(prevobs[k]))/ps
                    err[:,j]=(err[:,j]-rho_time*rprev)/np.sqrt(1-rho_time**2)
        if 'covariance' in record:
            cov=np.asarray(record['covariance'],dtype=float)
            if cov.shape!=(len(keys),len(keys)) or not np.isfinite(cov).all() or not np.allclose(cov,cov.T):raise ValueError('Covariance must be symmetric, finite, ordered by obs keys')
            try:chol=np.linalg.cholesky(cov)
            except np.linalg.LinAlgError:raise ValueError('Covariance must be positive definite; exact redundant measurements not admissible')
            # supplied covariance is raw measurement scale matrix. Temporal correlation not applied to joint blocks.
            raw=np.column_stack([out[k] for k in keys])-values
            zerr=np.linalg.solve(chol,raw.T).T
            ll=-(4+len(keys))/2*np.log1p(np.sum(zerr*zerr,axis=1)/4)
            return np.where(valid,ll,-np.inf)
        ll=np.zeros(self.n);used=set()
        if 'bust' in keys and 'underbust' in keys:
            i=keys.index('bust');j=keys.index('underbust');rho=.5
            d2=(err[:,i]**2+err[:,j]**2-2*rho*err[:,i]*err[:,j])/(1-rho*rho)
            ll-=3*np.log1p(d2/4);used={i,j}
        for i in range(len(keys)):
            if i not in used:ll-=2.5*np.log1p(err[:,i]**2/4)
        return np.where(valid,ll,-np.inf)

    def _logtarget(self,records,record,beta):
        v=np.where(self.base_valid,0.,-np.inf)
        prev=None
        for rec in records:
            v+=self._likelihood(rec,prev);prev=rec
        if beta>0:v+=beta*self._likelihood(record,prev)
        return v

    def _resample_move(self,record,beta,moves=3):
        w=self.weights();rng=self.rng
        # systematic resampling followed by prior-preserving pCN Metropolis moves.
        idx=np.searchsorted(np.cumsum(w),(rng.random()+np.arange(self.n))/self.n).clip(max=self.n-1)
        self.Z=self.Z[idx].copy();self._init_prior();self.logw=np.zeros(self.n)
        current=self._logtarget(self.records,record,beta);rates=[]
        for _ in range(moves):
            rho=.13 # fixed step, not evidence calibrated
            prop=copy.copy(self);prop.Z=np.sqrt(1-rho**2)*self.Z+rho*rng.normal(size=self.Z.shape);prop._init_prior()
            proposed=prop._logtarget(self.records,record,beta)
            with np.errstate(invalid='ignore'):
                accept=np.isfinite(proposed)&(np.log(rng.random(self.n))<proposed-current)
            self.Z[accept]=prop.Z[accept];current[accept]=proposed[accept];rates.append(float(accept.mean()))
            self._init_prior()
        return float(np.mean(rates)) if rates else None

    def update(self,record,smc=True):
        """Independent visit. Adaptive tempering SMC + resampling/pCN for posterior support.
        Use actual measured weight and cumulative equivalent training exposure. Never enter derived measures twice.
        """
        record=copy.deepcopy(record)
        t=float(record['month']);state=record['state'];obs=record['obs']
        state.setdefault('age_years',float(self.profile.get('journal_start_age',self.age))+t/12)
        if self.records and float(state.get('hrt_months',0))<float(self.records[-1]['state'].get('hrt_months',0)):raise ValueError('cumulative GAHT exposure cannot decrease')
        if self.records and state['age_years']<self.records[-1]['state']['age_years']:raise ValueError('chronological age cannot decrease')
        if not np.isfinite(t):raise ValueError('invalid session month')
        if t<0:raise ValueError('negative calendar month')
        if self.records and t<=self.records[-1]['month']:raise ValueError('Use unique increasing session months; combine same-session data.')
        if 'weight_kg' not in state or 'hrt_months' not in state or not ('training_months' in state or 'training_fraction' in state):raise ValueError('Observation state must include measured weight, HRT and training exposure')
        if float(state['weight_kg'])<=0:raise ValueError('invalid measured weight')
        if 'breast_difference' in obs and ('bust' in obs or 'underbust' in obs):raise ValueError('Derived breast difference overlaps with raw measurements; use one representation.')
        if sum(k in obs for k in ['fat_pct','fat_kg','lean_kg'])>1:raise ValueError('Enter only one total composition measure at fixed weight')
        if 'lean_soft_kg' in obs and 'bone_mineral_kg' in obs and any(k in obs for k in ('fat_pct','fat_kg','lean_kg')):raise ValueError('At fixed weight these three quantities are redundant; use independent components.')
        if 'lean_soft_kg' in obs and any(k in obs for k in ('fat_pct','fat_kg','lean_kg','bone_mineral_kg')) and 'covariance' not in record:raise ValueError('Related DXA measures require a joint error scale matrix, or enter one.')
        # Regional sums overlap total measurements; avoid duplicate evidence without known joint covariance.
        if any(k in obs for k in ['fat_pct','fat_kg','lean_kg']) and any(k.startswith('fat_') and k not in ('fat_pct','fat_kg') for k in obs) and 'covariance' not in record:raise ValueError('Do not enter total and overlapping regional fat in the same visit without joint DXA covariance')
        if 'muscle_kg' in obs and any(k.startswith('muscle_') and k!='muscle_kg' for k in obs) and 'covariance' not in record:raise ValueError('Do not enter total and overlapping regional muscle in same visit without covariance')
        ll=self._likelihood(record,self.records[-1] if self.records else None)
        if not np.isfinite(self.logw+ll).any():raise RuntimeError('No viable particles for this observation; posterior unchanged')
        if smc and hasattr(self,'condition_visit') and 'covariance' not in record:
            return self.condition_visit(record,ll)
        beta=0.;stages=0;rates=[]
        while beta<1-1e-8:
            ll=self._likelihood(record,self.records[-1] if self.records else None)
            def ess(step):
                x=self.logw if step==0 else self.logw+step*ll; m=np.max(x);w=np.exp(x-m);return w.sum()**2/(w@w)
            if smc and ess(1-beta)<.50*self.n:
                lo,hi=0.,1-beta
                for _ in range(25):
                    mid=(lo+hi)/2
                    if ess(mid)<.50*self.n:hi=mid
                    else:lo=mid
                step=max(lo,min(1-beta,1e-5))
            else:step=1-beta
            self.logw+=step*ll;beta=min(1.,beta+step);stages+=1
            if smc and (beta<1-1e-8 or 1/(self.weights()@self.weights())<.65*self.n):
                rates.append(self._resample_move(record,beta))
            if stages>100:raise RuntimeError('Tempering failed: check data/model')
        self.records.append(copy.deepcopy(record));self.last_smc={'tempering_stages':stages,'move_acceptance':rates};return self.diagnostics()

    def diagnostics(self):
        w=self.weights();ess=1/(w@w);return {'ESS':float(ess),'n':self.n,'sessions':len(self.records),'warning': 'Low weight ESS; increase n/re-fit before interpretation' if ess<max(100,.005*self.n) else None,'smc':getattr(self,'last_smc',None)}

    def summarize(self,state,keys=None):
        out,valid=self.predict(state);w=self.weights();mass=float(w[valid].sum())
        ww=w*valid;keys=keys or ['age_years','height_cm','bmi','weight_kg','fat_pct','fat_kg','muscle_kg','lean_kg','lean_soft_kg','bone_mineral_kg','training_fraction',*self.rows,'bust','breast_difference','breast_volume_ml','wh_ratio']
        warnings=[]
        if self.reference_proxy:warnings.append('Current untreated reference mass used as anchor')
        if self.bmi0>=30:warnings.append('Lee muscle equation extrapolated beyond original BMI <30 sample')
        if self.age<21:warnings.append('Late maturation may continue; adult branch assumes completed puberty; measured height can override')
        if self.age>59 or float(np.nanmedian(out['age_years']))>59:warnings.append('Age >59: DXA center extrapolated/frozen and age drift scenario priors; not validated')
        if mass<.9:warnings.append('Many particles incompatible with tissue mass constraints; conditional quantiles may be selective')
        if 'weight_kg' not in state and 'bmi' not in state:warnings.append('No exogenous future mass: conditional cohort trend for GAHT or stable weight for cis; not a weight forecast')
        return {'valid_posterior_mass':min(1.,mass),'warnings':warnings,'conditional_5_50_95':{k:weighted_quantile(out[k],ww) for k in keys},'diagnostics':self.diagnostics()}

    def changes(self,first,last,keys=None):
        a,va=self.predict(first);b,vb=self.predict(last);w=self.weights()*(va&vb);keys=keys or [*self.rows,'bust','breast_difference','fat_kg','lean_kg','weight_kg']
        return {'valid_posterior_mass':float(w.sum()),'paired_change_5_50_95':{k:weighted_quantile(b[k]-a[k],w) for k in keys}}

    def latent_summary(self):
        w=self.weights();return {k:weighted_quantile(x,w) for k,x in {'reference_fat_pct':100*self.p0,'reference_muscle_kg':self.M0,'forbes_k':self.k,'training_tau_months':self.t_tau,'training_cap_relative':self.t_cap,'breast_cap_cm':self.bcap,'breast_tau_months':self.b_tau,'breast_volume_cap_ml':self.vcap,'breast_volume_tau_months':self.vtau,'hormone_lean_12_kg':self.hlean12,'hormone_fat_12_kg':self.hfat12,'lower_distribution_latent':self.lower,'age_muscle_rate':self.age_muscle_rate,'age_training_rate':self.age_training_rate,'age_vat_rate':self.age_vat_rate,'bone_mineral_kg':self.BMC0,'gland_fraction':self.gland_fraction,'menopause_lean_rate':self.menopause_lean_rate}.items()}

    def full_latent_summary(self):
        """Quantiles of all particle-indexed numerical latent arrays, including vector components."""
        w=self.weights(); result={}
        for k,x in vars(self).items():
            if k in ('Z','logw','base_valid') or not isinstance(x,np.ndarray) or x.ndim==0 or x.shape[0]!=self.n:continue
            if x.ndim==1:result[k]=weighted_quantile(x,w)
            elif x.ndim==2:result[k]=[weighted_quantile(x[:,j],w) for j in range(x.shape[1])]
        result['initial_measurements']={k:weighted_quantile(x,w) for k,x in self.C0.items()}
        result['geometry']={k:[weighted_quantile(x[:,j],w) for j in range(4)] for k,x in self.geom.items()}
        return result

    def revise_profile(self,**changes):
        """Rebuild priors and replay visits when exogenous baseline info is corrected."""
        profile={**self.input_profile,**changes}
        if self.reference_proxy and 'reference_weight_kg' not in changes:profile.pop('reference_weight_kg',None)
        new=Model(profile,self.n,self.seed)
        for rec in self.records:new.update(rec)
        return new

    def factorial(self,weight,hrt_months,training_months):
        # Same posterior particles in all 8 counterfactuals; factor effects conditional on chosen mass scenario.
        ds={};mask=np.ones(self.n,dtype=bool)
        for w,h,t in product((0,1),repeat=3):
            out,v=self.predict({'weight_kg':weight if w else self.w0,'hrt_months':hrt_months*h,'training_months':training_months*t,'elapsed_months':max(hrt_months,training_months)});ds[w,h,t]=out;mask&=v
        wgt=self.weights()*mask;res={}
        for k in [*self.rows,'bust']:
            a=lambda w,h,t:ds[w,h,t][k];base=a(0,0,0);W=a(1,0,0)-base;H=a(0,1,0)-base;T=a(0,0,1)-base
            WH=a(1,1,0)-base-W-H;WT=a(1,0,1)-base-W-T;HT=a(0,1,1)-base-H-T;WHT=a(1,1,1)-base-W-H-T-WH-WT-HT
            assert np.allclose((base+W+H+T+WH+WT+HT+WHT)[mask],a(1,1,1)[mask])
            res[k]={name:weighted_quantile(x,wgt) for name,x in zip(['W','H','T','WH','WT','HT','WHT'],[W,H,T,WH,WT,HT,WHT])}
        return {'valid_posterior_mass':float(wgt.sum()),'effects':res}


def demo():
    results={}
    for c in ('cis_man','cis_woman','trans_woman'):
        m=Model({'cohort':c},n=12000)
        states=[{'hrt_months':0,'training_months':0,'elapsed_months':0},{'hrt_months':36 if m.trans else 0,'training_months':0,'elapsed_months':36}]
        results[c]=[m.summarize(s) for s in states]
    results['youth']={c:adolescent_reference(c,16) for c in ('cis_man','cis_woman','trans_woman')}
    print(json.dumps(results,indent=2,ensure_ascii=False))
if __name__=='__main__':
    if len(sys.argv)==1:demo()
    else:
        data=json.load(open(sys.argv[1])); profile=dict(data.get('profile',{})); records=data.get('records',[])
        if float(profile.get('age',25))<18:
            if records or data.get('forecasts'):raise ValueError('Adolescent branch is descriptive only; no intervention forecast. Supply growth_records for observed height history.')
            result=adolescent_reference(profile.get('cohort','trans_woman'),float(profile['age']))
            if data.get('growth_records'):result['observed_growth']=observed_growth(data['growth_records'])
            print(json.dumps(result,indent=2,ensure_ascii=False));sys.exit()
        m=Model(profile,data.get('n',30000),data.get('seed',20261208))
        for rec in records:m.update(rec)
        last=m.records[-1]['state'] if m.records else {'hrt_months':0,'training_months':0,'age_years':m.age}
        default={'hrt_months':last['hrt_months']+12 if m.trans else 0,'age_years':last['age_years']+1}
        if 'training_fraction' in last:default['training_fraction']=last['training_fraction']
        else:default['training_months']=last.get('training_months',0)
        print(json.dumps({'profile':m.profile,'latent':m.full_latent_summary() if data.get('full_latents') else m.latent_summary(),'forecast':[{'state':s,**m.summarize(s)} for s in data.get('forecasts',[default])]},indent=2,ensure_ascii=False))
