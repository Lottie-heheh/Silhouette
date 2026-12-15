"""Scenario timing and personalized forecasting for the Silhouette interface."""
from dataclasses import dataclass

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
    calibration56=json.loads((Path(__file__).parent/"model"/"composition56.json").read_text())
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
        # Variation in timing of preferential redistribution. A rapid
        # individual onset, not a shared date at which mass jumps.
        start=3.0+2.75*np.tanh(self.Z[:,129]*.65)
        width=.45
        soft=lambda x:width*np.logaddexp(0.,x/width)
        active=lambda m:soft(m-start)-soft(-start)
        level=delayed_fraction(12.,self.h_tau)
        return -np.expm1(np.log1p(-level)*active(t)/active(12.))/level

    def _init_prior(self):
        if not hasattr(self, "_paired53"):
            self._paired53 = True
            n = len(self.Z) // 2
            if n:
                self.Z[-n:] = -self.Z[:n]
        super()._init_prior()
        if self.trans:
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

            self.sections59=Sections(self)
    def __init__(self,*args,**kwargs):
        super().__init__(*args,**kwargs)
        self._offset53 = {}
        self._localSlope59={}
        if self.trans and not self.site_parameters:
            # Calibrate the prior once, never against a user's observed outcome.
            # Median of paired changes matched to cohort mean, a working approximation.
            ref = dict(weight_kg=self.w0, hrt_months=0., training_months=0., elapsed_months=0.)
            # Match the group only in the neutral geometry. Spatial scenarios
            # then change the profile once without re-fitting to their outcome.
            scenario=self.spatial_response
            self.spatial_response=None
            before, x = super().predict(ref)
            # Pool the prior's physical slope and the empirical reference halfway.
            # Estimate before conditioning on an individual's observations.
            step=min(2.,self.w0*.025)
            left,i=super().predict(dict(ref,weight_kg=self.w0-step))
            right,j=super().predict(dict(ref,weight_kg=self.w0+step))
            for key,base in [('waist',.70),('hip',.53)]:
                if (i&j).sum()>=30:
                    slope=np.median((right[key]-left[key])[i&j])/(2*step)
                elif (i&x).sum()>=30:slope=np.median((before[key]-left[key])[i&x])/step
                elif (j&x).sum()>=30:slope=np.median((right[key]-before[key])[j&x])/step
                else:slope=base
                self._localSlope59[key]=float(.5*np.clip(base-slope,-.36,.36))
            del left,right
            middle, z = super().predict(dict(ref,hrt_months=6., elapsed_months=6.))
            self._early56={}
            after, y = super().predict(dict(ref, hrt_months=12., elapsed_months=12.,
                                           weight_kg=self.w0*(1.+2.34/79.)))
            self.spatial_response=scenario
            if np.count_nonzero(x & y) >= 30:
                for k, target in (("waist",-.7),("hip",3.2)):

                    raw = np.median((after[k]-before[k])[x & y])+self.weight_response56(k,self.w0*(1.+2.34/79.))
                    self._offset53[k] = target*self.height/1.788 - raw
                    expected=np.median((middle[k]-before[k])[x & z])+float(self.hormone_progress(6,8.,12.))*self._offset53[k]
                    if k=="hip":
                        # Only one group anchor. Allow prior anatomy to affect
                        # response, no imposed 6-month hip circumference.
                        self._early56[k]=0.
                    else:
                        self._early56[k]=self.calibration56["six"][k]*self.height/1.788-expected

    def weight_response56(self,key,weight):
        # Small linear residual to the old geometric response. Limited beyond
        # the observed weight shifts. The zero point is the reference visit.
        return (self.calibration56["tape"][key]+self._localSlope59.get(key,0.))*8.*np.tanh((weight-self.w0)/8.)

    def predict(self,state):
        out, ok = super().predict(state)
        if getattr(self,"_offset53",None):
            h = float(self.resolve(state).get("hrt_months",0.))
            gain = float(self.hormone_progress(h,8.,12.))
            for k, v in self._offset53.items():
                early=self.early56(h)
                out[k] = out[k] + gain*v+early*self._early56[k]+self.weight_response56(k,out["weight_kg"])
                out[k+"_residual_cm"]=out[k]-out[k+"_raw_cm"]
                ok &= out[k] > 0.
            out["wh_ratio"] = np.divide(out["waist"],out["hip"],out=np.full(self.n,np.nan),where=out["hip"]>0)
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
        x = np.column_stack([out[k] for k in keys])
        valid = ok & np.isfinite(self.logw+ll) & np.isfinite(x).all(axis=1)
        n = int(valid.sum())
        if n < max(30, 2*len(keys)+1):
            raise ValueError("Insufficient supported draws for this visit")
        y = np.array([record["obs"][k] for k in keys],float)
        mean = x[valid].mean(axis=0)
        residual = y-mean
        sd = np.array([record.get("sigma",{}).get(k,SIGMA[k]) for k in keys],float)
        if self.records:
            last = self.records[-1]
            corr = .65*np.exp(-(record["month"]-last["month"])/.75)
            sd *= np.array([np.sqrt((1+corr)/(1-corr)) if k in last["obs"] else 1. for k in keys])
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
        # Mammary endpoints keep distinct baseline taus from the clinical layer.
        # Do not impose the body-composition lag on breast tape or 3D volume.
        if preserve_legacy:
            return sat(months, tau)
        level=delayed_fraction(12.,tau)
        progress=lambda m:-np.expm1(np.log1p(-level)*(m/12.))
        return progress(months) if anchor is None else progress(months)/progress(anchor)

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


@dataclass(frozen=True)
class MeasurementTrend:
    last_month: float
    last_value: float
    anchor_state: dict
    slope: float | None
    slope_sd: float
    reliability: float
    last_sigma: float
    innovation: float = 0.

    def adjust(self, month, anchor, quantiles, positive=True):
        # Extrapolate only the part not explained by each dated structural state.
        # A decaying rate gives at most one equivalent month of carryover.
        lo, mid, hi = quantiles
        t = max(0.,month-self.last_month)
        duration = -np.expm1(-t)
        center = self.last_value + (mid-anchor) + duration*(self.slope or 0.)
        # No jump at last visit. Let the likely measurement component
        # of the last residual decorrelate over the journal error timescale.
        center -= -np.expm1(-t/.75)*self.innovation
        extra = 1.64485362695*duration*self.slope_sd
        if positive and center<=0:
            return list(quantiles)
        low = center-np.hypot(mid-lo,extra)
        return [float(max(0.,low) if positive else low),float(center),
                float(center+np.hypot(hi-mid,extra))]


def measured_trend(records,key,centers):
    from anthropometry_v4 import SIGMA
    values=[]
    for rec in reversed(records):
        row=rec["obs"]
        err=rec.get("sigma",{})
        y=row.get(key)
        sd=err.get(key,SIGMA[key])
        if y is None and key=="breast_difference" and {"bust","underbust"}<=row.keys():
            y=row["bust"]-row["underbust"]
            s1,s2=[err.get(k,SIGMA[k]) for k in ("bust","underbust")]
            sd=np.sqrt(s1*s1+s2*s2-s1*s2)
        if y is None:continue
        if values and values[0][0]-rec["month"]>(366./(365.2425/12) if key in ("hip","waist") else 12.):break
        expected=centers(rec,key)
        if expected is None:continue
        values.append((rec["month"],y,sd,expected,rec["state"]))
        if len(values)>=8:break
    if not values:return None
    last,y,sd,base,state=values[0]
    single=MeasurementTrend(last,y,state,None,0.,0.,sd)
    if len(values)<2 or last-values[-1][0]<7/(365.2425/12):return single
    t,obs,errors,expected=np.array([v[:4] for v in values],float).T
    t=t-last
    e=obs-expected
    # Generalised least squares with the existing short-range error correlation.
    corr=.65*np.exp(-np.abs(t[:,None]-t[None,:])/.75)+.35*np.eye(len(t))
    cov=errors[:,None]*corr*errors[None,:]
    X=np.column_stack([np.ones(len(t)),t])
    A=X.T@np.linalg.solve(cov,X)
    v=np.linalg.inv(A)
    coef=v@X.T@np.linalg.solve(cov,e)
    resid=e-X@coef
    variance=v[1,1]*max(1.,float(resid@np.linalg.solve(cov,resid))/max(1,len(t)-2))
    # Weak prior on unmodelled drift, in units of one reference error per four months.
    # A sensitivity assumption. Not another update of the tissue ensemble.
    prior=SIGMA[key]/4.
    # Two timestamps cannot identify the scatter around a personal slope.
    # Reduce residual extrapolation on sparse hip/waist journals only.
    if key in ("hip","waist") and len(t)<4:
        # Keep short intervals unchanged. Taper from six months to one year.
        gap=float(np.clip((-t[1]-6.)/6.,0.,1.))
        prior*=1.-gap*(1.-4./(8.-len(t)))
    reliability=prior**2/(variance+prior**2)
    slope=float(3.*prior*np.tanh(reliability*coef[1]/(3.*prior)))
    innovation=0.
    if key in ("hip","waist"):
        # Estimate latent level and slope together with the same prior.
        # Limit the innovation to one typical measurement error. Suppress
        # smoothing for precise last measurements and distant histories.
        level=coef[0]+v[0,1]/v[1,1]*(slope-coef[1])
        cap=min(float(sd),float(SIGMA[key]))
        innovation=float(cap*np.tanh((e[0]-level)/cap))
    return MeasurementTrend(last,y,state,slope,float(np.sqrt(variance*reliability)),float(reliability),sd,innovation)
