"""Scenario timing and personalized forecasting for the Silhouette interface."""
from individual import shift
import kinetics as growth
import tissues

import numpy as np
import json
from pathlib import Path

from anthropometry_v4 import FOCUS, sat
from anthropometry_v52 import Model, TILTS
from sections59 import Sections


def delayed_fraction(months, tau):
    """Scenario: onset in months 3–4, 50–52% of plateau at month 9."""
    timing = tau / (tau + 8.)
    onset = 3. + timing
    fraction_at_nine = .52 - .02 * timing
    time_constant = (9. - onset) / -np.log1p(-fraction_at_nine)
    return sat(np.maximum(0., months - onset), time_constant)


class JournalModel(Model):
    calibration56=json.loads((Path(__file__).parent/"model"/"composition63.json").read_text())
    kinetics=json.loads((Path(__file__).parent/"model"/"kinetics63.json").read_text())
    def composition_residual(self,center,spread):
        # Temporary seed until the joint geometry is available. No sex-specific
        # DXA scatter is used to set the association with tape measurements.
        return self.Z[:,122]

    def trans_baseline56(self):
        fit=self.calibration56
        # Conditional model of baseline DXA fat mass / clinical body weight.
        # Inputs are simulated unobserved tapes, not personal measurements;
        # the latter enter once through the journal likelihood.
        b0,bb,bw,bh=fit["b"]
        bmi=self.bmi0
        w=82.6*(self.height/1.788)*(bmi/(74.5/1.788**2))**.47
        h=98.37*(self.height/1.7558)*(bmi/(78.49/1.7558**2))**.34
        correction=b0+bb*(bmi-23.)/4+bw*(self.C0["waist"]-w)/6+bh*(self.C0["hip"]-h)/5
        # Soft extrapolation toward the external mean outside the small cohort.
        distance=max(0.,(18.-bmi)/3.,(bmi-35.)/5.,(self.age-39.)/12.,
                     (1.67-self.height)/.12,(self.height-1.83)/.12)
        self.support56=1/(1+distance**2)
        sd=np.sqrt(self.support56*fit["sd"]**2+(1-self.support56)*6.5**2)
        self.p0=self.p0+(.01*sd-.065)*self.Z[:,122]+.01*self.support56*correction
        self.F0=self.w0*self.p0
        self.L0=self.w0-self.F0
        self.O0=self.L0-self.M0
        self.base_valid=(self.p0>.03)&(self.p0<.65)&(self.M0>0)&(self.O0>self.BMC0)
        self.dxa_status="Trans-specific regularized conditional baseline (Yaish); extrapolation tapered"

    # Systemic lean and fat changes need not wait for visible regional change.
    # Smooth bounded correction: retain part of the 6-month evidence, no
    # discontinuity in velocity at months 6 or 12. Hypothesis, not a fit.
    def recomposition_adjustment(self,months):
        if not self.trans:return 0.
        h=float(months)
        return -.40*self.early56(h)*self.calibration56["early"]*np.maximum(0.,self.L0-self.BMC0)/57.2

    def early56(self,h):
        x=np.clip(h/12.,0.,1.)
        return 16.*x*x*(1.-x)*(1.-x)

    def deposition_progress(self,t):
        return tissues.regional_clock(self,t)

    def regional_ratios(self,F,F0,hf,ageyears,*,weight_only_fat=None):
        if not self.trans:return super().regional_ratios(F,F0,hf,ageyears,weight_only_fat=weight_only_fat)
        return tissues.allocation(self,F,F0,hf,ageyears,weight_only_fat)

    def muscle_change63(self,available,hm):
        return tissues.muscle_change(self,available,hm)

    def _init_prior(self):
        if not hasattr(self, "_paired53"):
            self._paired53 = True
            # Keep all old columns, including the final 11 for ANSUR geometry.
            self.Z=np.concatenate((self.Z[:,:149],self.rng.normal(size=(self.n,35)),self.Z[:,149:]),axis=1)
            # Extra columns in a second draw preserve the seeded 6.1 ensemble.
            self.Z=np.concatenate((self.Z[:,:184],self.rng.normal(size=(self.n,36)),self.Z[:,184:]),axis=1)
            n = len(self.Z) // 2
            if n:
                self.Z[-n:] = -self.Z[:n]
        super()._init_prior()
        self.shapeT61=1.+.18*np.tanh(self.Z[:,173])
        if self.trans:
            q=self.kinetics
            # Preserve the shared trait and independent shape/volume residuals.
            # Median family offset is zero. Scenario is in latent SDs, not heritability.
            family=self.profile.get('familyShift',0.)
            self.bcap*=q['capacity']/3.85*np.exp(.33*family)
            self.vcap*=q['volume']/72*np.exp(.35*family)
            # Interpolate independently calibrated families on each draw.
            self.tailD=.5+.499*np.tanh(self.Z[:,175])
            self.tailV=.5+.499*np.tanh(self.Z[:,176])
            def curve(key,tail,clock,j):
                scale=np.interp(tail,q['grid'],q[key]['tau'])
                shape=np.interp(tail,q['grid'],q[key]['k'])
                return scale*clock,1+(shape-1)*np.exp(.28*np.tanh(self.Z[:,j]))
            self.b_tau,self.shape61=curve('D',self.tailD,(self.b_tau/4.5)**(.32/.55),168)
            self.vtau,self.shapeV61=curve('V',self.tailV,self.vtau/12.,170)
            self.onset61=.35+.3*np.tanh(self.Z[:,169])
            self.delayV=.35+.3*np.tanh(self.Z[:,177])
            self.shapeF61=1.10+.15*np.tanh(self.Z[:,171])
            self.shapeM61=1.10+.15*np.tanh(self.Z[:,172])
            # Standalone mid-arm baseline from NHANES. Do not replace the
            # trans-specific composition prior or enable unsupported DXA metrics.
            from anthropometry_v41_covariance import ftr
            m=self.nh['male_extended']
            point,strength=self.reference_point('nhanes','male',m,np.array([self.age,self.height*100,self.w0]))
            self.arm61={}
            if strength>0:
                j=m['names'].index('arm_girth_nhanes')
                mu=(ftr(point[None,:],m['degree'])@np.array(m['B']))[0,j]
                self.arm61['arm_girth_nhanes']=np.exp(mu+np.sqrt(m['covariance'][j][j])*self.Z[:,174])
            # Size scaling is a sensitivity assumption, not a subgroup fit.
            # Partial pooling of ENIGI and the broader 2025 review, not independent samples.
            self.hlean12 -= .25*(1.81-1.70)
            self.hfat12 += .25*(4.27-4.)
            self.hlean12 *= np.maximum(0., self.L0-self.BMC0)/57.2
            self.hfat12 *= self.w0/79.
            # Gluteal section sensitivity: separate muscle and fat area shares.
            # Illustrative structural allocation, not an estimate of hypertrophy.
            area=self.geom["hip"]
            area *= np.array([.29/.33,.24/.29,.39/.30,1.])
            self.geom["hip"]=area/area.sum(axis=1,keepdims=True)

            # Weighted NHANES 2011-16 regression of gynoid DXA percentage
            # on total DXA fat / scale weight. This is a soft-tissue proxy,
            # NOT a measured area. Transfer changes in log-odds only.
            p=np.clip(self.p0,.03,.65)
            self.gynoid0=1./(1.+np.exp(.0904315073-.8338788864*np.log(p/(1-p))))
            ref=.263 # approximate fitted value near 24% total fat
            odds=self.gynoid0/(1.-self.gynoid0)*(1.-ref)/ref
            area[:,1]*=odds**.75
            self.geom["hip"]=area/area.sum(axis=1,keepdims=True)

            tissues.init_regions(self)
            self.sections59=Sections(self)
    def __init__(self,*args,**kwargs):
        self.off63=frozenset(kwargs.pop('disable',()))
        self.vatContrast63=self.reference63.get('vatContrast',float(np.log(.99/1.18)))
        self.rates61={}
        super().__init__(*args,**kwargs)
        self._offset53 = {}
        self._localSlope59={}
        # Fixed population residual, independent of the current profile,
        # ablation flags, journal and seed. Never refit against this user.
        self._early56={}
        if self.trans and not self.site_parameters and 'residual' not in self.off63:
            ref=self.reference63
            for k,goal in [('waist',-.7),('hip',3.2)]:
                self._localSlope59[k]=ref[k]['slope']
                delta=goal-ref[k]['annual']-self.weight_response56(k,self.w0+74.5*2.34/79)
                self._offset53[k]=delta*self.height/1.788
                early=self.calibration56['six'][k]-ref[k]['early']-.5*delta
                self._early56[k]=early*self.height/1.788

    reference63=json.loads((Path(__file__).parent/'model/reference63.json').read_text())
    def weight_response56(self,key,weight):
        # Small linear residual to the old geometric response. Limited beyond
        # the observed weight shifts. The zero point is the reference visit.
        return (self.calibration56["tape"][key]+self._localSlope59.get(key,0.))*8.*np.tanh((weight-self.w0)/8.)

    def predict(self,state):
        out, ok = super().predict(state)
        if getattr(self,"_offset53",None):
            h = float(self.resolve(state).get("hrt_months",0.))
            # No evidence for compounding the calibration residual past
            # year one. Two smooth intervals through the 6/12 month anchors.
            x=min(1.,max(0.,h/12.))
            gain=x*x*(3.-2.*x)
            for k, v in self._offset53.items():
                early=self.early56(h)
                out[k] = out[k] + gain*v+early*self._early56[k]+self.weight_response56(k,out["weight_kg"])
                out[k+"_residual_cm"]=out[k]-out[k+"_raw_cm"]
                ok &= out[k] > 0.
            out["wh_ratio"] = np.divide(out["waist"],out["hip"],out=np.full(self.n,np.nan),where=out["hip"]>0)
        # Experimental limb geometry: relative regional changes, no independent
        # addition to whole-body tissue mass. Never synthesize missing baselines.
        for key,source,fat,muscle,fi,mi in [
            ('thigh_proximal',self.extra0,'legs_other','legs_other',4,3),
            ('arm_girth_nhanes',getattr(self,'arm61',self.dxa0),'arms','arms',5,4)]:
            if source and key in source:
                rf=out['fat_'+fat]/(self.F0*self.s0[:,fi])
                rm=out['muscle_'+muscle]/(self.M0*self.ms0[:,mi])
                out[key]=(tissues.arm_circumference(self,source[key],rf,rm) if key=='arm_girth_nhanes'
                          else source[key]*np.sqrt(np.maximum(.01,.25+.3*rf+.45*rm)))
        # Breadth and depth of the chest are approximate section proxies.
        for key in ('chest_breadth','chest_depth'):
            if key in self.extra0:
                out[key]=self.extra0[key]*out['underbust']/self.C0['underbust']
        return out,ok

    def weight_anchor(self,age,h):
        point = getattr(self,"_weight_origin53",None)
        if point and age >= point["age_years"]-1e-8 and h >= point["hrt_months"]-1e-8:
            return point
        return super().weight_anchor(age,h)

    def condition_visit(self,record,ll):
        # Robust deterministic ensemble square-root analysis in observation space.
        # Preserve joint latent draws. No repeated importance resampling.
        from anthropometry_v4 import SIGMA
        from copy import deepcopy
        out, ok = self.predict(record["state"])
        keys = list(record["obs"])
        x = np.column_stack([out[k]+shift(self,k,record["month"],record["state"]["weight_kg"]) for k in keys])
        valid = ok & np.isfinite(self.logw+ll) & np.isfinite(x).all(axis=1)
        n = int(valid.sum())
        if n < max(30, 2*len(keys)+1):
            raise ValueError("Insufficient supported draws for this visit")
        y = np.array([record["obs"][k] for k in keys],float)
        mean = x[valid].mean(axis=0)
        residual = y-mean
        sd = np.array([record.get("sigma",{}).get(k,SIGMA[k]) for k in keys],float)
        # Error due to model mismatch is distinct from tape repeatability.
        # Inflate for proximity to the previous observation of the SAME metric.
        for i,k in enumerate(keys):
            extra=1.0 if k in ('waist','hip','abdomen','waist_nhanes') else 0.
            sd[i]=np.hypot(sd[i],extra)
            last=next((r for r in reversed(self.records) if k in r['obs']),None)
            if last:
                corr=.55*np.exp(-(record['month']-last['month'])/.75)
                sd[i]*=np.sqrt((1+corr)/(1-corr))
        var = x[valid].var(axis=0,ddof=1)
        sd = np.hypot(sd,np.sqrt(np.maximum(0.,(residual/3.)**2 - var - sd**2)))
        noise = np.diag(sd**2)
        if "bust" in keys and "underbust" in keys:
            i,j = keys.index("bust"),keys.index("underbust")
            noise[i,j] = noise[j,i] = .5*sd[i]*sd[j]
        chol = np.linalg.cholesky(noise)
        X = np.linalg.solve(chol,(x[valid]-mean).T).T
        r = np.linalg.solve(chol,residual)
        d,U = np.linalg.eigh((X.T@X)/(n-1))
        root = np.sqrt(1.+np.maximum(d,0.))
        Z = self.Z[valid]
        cross = ((Z-Z.mean(axis=0)).T @ X @ U)/(n-1)
        delta = cross @ ((U.T @ r)/root**2)
        analysis = Z + delta - ((X@U)/(root*(root+1.))) @ cross.T
        self.Z = self.Z.copy()
        self.Z[valid] = analysis
        self._init_prior()
        _, keep = self.predict(record["state"])
        valid &= keep & self.base_valid
        if valid.sum()<30:
            raise ValueError("Too few physically valid trajectories")
        self.logw = np.where(valid,0.,-np.inf)
        self.records.append(deepcopy(record))
        return self.diagnostics()

    def hormone_progress(self, months, tau, anchor=None, preserve_legacy=False):
        if not self.trans:return sat(months,tau) if not anchor else sat(months,tau)/sat(anchor,tau)
        # Mammary endpoints keep distinct baseline taus from the clinical layer.
        # Do not impose the body-composition lag on breast tape or 3D volume.
        if preserve_legacy:
            if anchor==36:
                return growth.progress(months,self.delayV,tau,self.shapeV61,self.tailV)
            return growth.progress(months,self.onset61,tau,self.shape61,self.tailD)
        level=delayed_fraction(12.,tau)
        shape=self.shapeF61 if tau is self.h_tau else self.shapeM61 if tau is self.hm_tau else 1.
        progress=lambda m:-np.expm1(np.log1p(-level)*(m/12.)**shape)
        return progress(months) if anchor is None else progress(months)/progress(anchor)

    def training_clock(self,months,tau):
        return -np.expm1(-(months/tau)**self.shapeT61)

    def training_month_limit(self, chronological_months):
        # The journal reference may be later than the start of training.
        return min(600., chronological_months + 12. * self.age)

    # Upper torso, core, gluteopelvic, other legs, arms, other.
    # Scenario assumptions, not estimated percentages of weekly strength gains.
    LOCAL_FOCUS = {"balanced": FOCUS["balanced"],
                   "lower": (.12, .15, 1., .85, .12, .05)}

    def regional_plateau(self, reference_muscle, focus):
        # Keep the original whole-body scale, without transferring unused
        # upper-body growth into the legs. Each area has its own ceiling.
        cap = np.minimum(1., self.t_cap[:, None] * self.t_local)
        if 'training' in self.off63:return np.zeros_like(reference_muscle)
        return .5 * np.maximum(0., reference_muscle) * cap * self.LOCAL_FOCUS[focus]

    def training_muscle_gain(self, reference_muscle, progress):
        return self.regional_plateau(reference_muscle, self.profile["training_focus"]) * progress[:, None]

    def planned_gain(self, reference_muscle, progress, past, future_focus):
        # No loss or retroactive change at the date of a programme switch.
        history = self.training_muscle_gain(reference_muscle, np.minimum(past,progress))
        future = self.regional_plateau(reference_muscle, future_focus)
        return history + future * np.maximum(progress-past,0.)[:, None]

    def torso_tilt(self, state):
        if self.spatial_response is None:
            return super().torso_tilt(state)
        timing = self.hormone_progress(float(state.get("hrt_months", 0.)), 8., 12)
        return np.asarray(TILTS[self.spatial_response]) * float(timing) * self.trans


