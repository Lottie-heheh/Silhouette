"""V5.1 core and optional, cross-section-based torso research branch."""
import argparse
from copy import deepcopy
import json
from pathlib import Path

import numpy as np

from anthropometry_v4 import M_NAMES, SIGMA, at12
from anthropometry_v50 import Model as V50
from geometry_v45 import ellipse, section
from reference_support_v51 import read_support, support
from torso_v51 import PROFILE_FILE, Torso, profile_shares, reference_fractions

TRAINING = {"training_months", "training_fraction"}
TIME = {"age_years","elapsed_months","hrt_months","training_months"}
NAVAL_KEYS = ("waist_breadth_navel","waist_depth_navel")


class Model(V50):
    continuous_support = True

    def __init__(self, profile=None, n=30000, seed=20261208, *paths,
                 geometry="legacy", narrow_reference_taper=False, **kwargs):
        if isinstance(n,bool) or int(n)!=n or n<1:
            raise ValueError("n must be a positive integer")
        if geometry not in ("legacy","profile","profile_tilt"):
            raise ValueError("geometry must be legacy, profile or profile_tilt")
        if geometry!="legacy" and "waist" in (kwargs.get("site_parameters") or {}):
            raise ValueError("Choose either local torso geometry or the V5.0 waist residual")
        self._raw_visits=()
        self.narrow_reference_taper=narrow_reference_taper
        self.geometry=geometry
        self._joint_support=read_support()
        self._circ=json.loads(PROFILE_FILE.read_text()) if geometry!="legacy" else None
        super().__init__(profile,n,seed,*paths,**kwargs)
        journal_start=float(self.profile.get("journal_start_age",self.age))
        if not np.isfinite(journal_start) or not self.age<=journal_start<=79.:
            raise ValueError("Invalid journal start age")

    def reference_point(self, source, sex, model, point):
        key="nhanes" if source=="regional" else source
        fitted,weight=support(model,self._joint_support[key+"_"+sex],point,narrow=self.narrow_reference_taper)
        self.reference_weights[source]=weight
        return fitted,weight

    def _init_prior(self):
        self.reference_weights={"ansur":0.,"nhanes":0.,"regional":0.}
        super()._init_prior()
        self._torso_muscle=self.rows["waist"][-1]
        # Auxiliary DXA outputs remain physically bounded. Preserve ordinary
        # predictions and only attenuate saturation near the whole-body limit.
        if self.dxa0:
            limit=np.maximum(self.L0-self.BMC0,1e-10)
            fraction=self.dxa0["appendicular_lean_soft_kg"]/limit
            self.dxa0["appendicular_lean_soft_kg"]=limit*np.where(
                fraction<=.9,fraction,.9+.1*np.tanh((fraction-.9)/.1))
        if self._circ is not None:
            sex="female" if self.female else "male"
            fractions=reference_fractions(self._circ,self.age,self.height,sex)
            tissue=np.column_stack((self.F0*self.s0[:,1],self.F0*self.s0[:,2],
                                   self.M0*self.ms0[:,self._torso_muscle]))
            self._torso=Torso(self.C0,self.height,tissue,profile_shares(fractions))

    def _revision_records(self):
        return self._raw_visits

    def _revision_options(self):
        return {"geometry":self.geometry,"narrow_reference_taper":self.narrow_reference_taper}

    def weight_anchor(self,age,h):
        for record in reversed(self.records):
            state=record["state"]
            if state["age_years"]<=age+1e-9 and state["hrt_months"]<=h+1e-9:
                return state
        return None

    def resolve(self,state):
        resolved=dict(state)
        if self.records and not TIME.intersection(state):
            last=self.records[-1]["state"]
            inherited = ("age_years","hrt_months","height_cm","menopause_transition_years")
            if not TRAINING.intersection(state):
                inherited += tuple(TRAINING)
            for key in inherited:
                if key in last:
                    resolved.setdefault(key,last[key])
            if "weight_kg" in state or "bmi" in state:
                return resolved
            resolved["weight_kg"]=last["weight_kg"]
        elif self.records and ("age_years" in state or "elapsed_months" in state):
            age=float(state["age_years"]) if "age_years" in state else self.age+float(state["elapsed_months"])/12
            preceding=next((r["state"] for r in reversed(self.records)
                            if r["state"]["age_years"]<=age+1e-9),None)
            if preceding is not None:
                resolved.setdefault("hrt_months",preceding["hrt_months"])
                if not TRAINING.intersection(state):
                    for key in TRAINING&preceding.keys():
                        resolved[key]=preceding[key]
        return resolved

    def torso_tilt(self, state):
        if self.geometry=="profile_tilt" and self.trans:
            return (-.25*float(at12(float(state.get("hrt_months",0.)),8.)),0.,0.)
        return (0.,0.,0.)

    def torso_outputs(self, out, z, cross_section, tissue):
        pass

    def predict(self,state):
        resolved=self.resolve(state)
        out, valid = super().predict(resolved)
        if getattr(self,"sections59",None):
            if self._circ is not None:
                masses=np.column_stack((out["fat_abdominal_sat"],out["fat_vat"],out["muscle_core"]))
                _,z,_,_,_=self._torso.predict(masses,self.torso_tilt(resolved))
                out["waist_minimum_position_fraction"]=z
            return out,valid
        if self._circ is not None:
            masses=np.column_stack((out["fat_abdominal_sat"],out["fat_vat"],
                                    out["muscle_"+M_NAMES[self._torso_muscle]]))
            tilt=self.torso_tilt(resolved)
            sites,z,area,tissue,_=self._torso.predict(masses,tilt)
            valid &= np.all(np.isfinite(area)&(area>0),axis=1)
            out.update(sites)
            out["waist_minimum_position_fraction"]=z
            self.torso_outputs(out,z,area,tissue)
            out["wh_ratio"]=np.divide(out["waist"],out["hip"],
                                     out=np.full(self.n,np.nan),where=out["hip"]>0)
        # The fitted navel dimensions are blended into an explicit shape prior
        # on the same perimeter, including beyond the ANSUR support boundary.
        weight=self.reference_weights["ansur"]
        log_ratio=np.log(1.38)+.13*self.Z[:,126]
        log_q=np.log(1.025)+.045*self.Z[:,127]
        if weight>0 and all(k in self.extra0 for k in NAVAL_KEYS):
            b,d=(self.extra0[k] for k in NAVAL_KEYS)
            log_ratio=(1-weight)*log_ratio+weight*np.log(b/d)
            empirical_circumference=self.C0["abdomen"]
            log_q=(1-weight)*log_q+weight*np.log(empirical_circumference/ellipse(b,d))
        aspect,q=np.exp(log_ratio),np.exp(log_q)
        width,depth=section(out["abdomen"],aspect,q)
        out.update(waist_breadth_navel=width,waist_depth_navel=depth,navel_aspect_ratio=aspect,
                   navel_shape_factor=q,navel_equivalent_ellipse_area_cm2=np.pi*width*depth/4)
        return out, valid&(width>0)&(depth>0)

    def update(self, record, smc=True):
        item=deepcopy(record)
        month=float(item["month"])
        if not np.isfinite(month) or month<0:
            raise ValueError("invalid journal month")
        age=float(self.profile.get("journal_start_age",self.age))+month/12
        state=item["state"]
        if "age_years" in state and not np.isclose(float(state["age_years"]),age,rtol=0.,atol=.1/12):
            raise ValueError("visit age and journal month disagree")
        state["age_years"]=age
        if "elapsed_months" in state:
            expected=12*(age-self.age)
            if not np.isclose(float(state["elapsed_months"]),expected,rtol=0.,atol=.1):
                raise ValueError("elapsed months and journal month disagree")
            state["elapsed_months"]=expected
        last=self.records[-1]["state"] if self.records else {}
        supplied=TRAINING.intersection(state)
        if not supplied:
            prior=TRAINING.intersection(last)
            if prior:
                state.update({k:last[k] for k in prior})
            else:
                state["training_months"]=0.
        state.setdefault("hrt_months",last.get("hrt_months",0.))
        for key in {"hrt_months",*TRAINING}&state.keys():
            if state[key] is None or not np.isfinite(float(state[key])):
                raise ValueError(f"{key} must have a finite numeric value if specified")
            state[key]=float(state[key])
        if ("training_months" in state and "training_months" in last
                and float(state["training_months"])<float(last["training_months"])):
            raise ValueError("cumulative equivalent training months cannot decrease")
        for key, raw in item["obs"].items():
            value=float(raw)
            if (not np.isfinite(value) or (key!="breast_difference" and value<=0.)
                    or (key=="fat_pct" and value>=100.)):
                raise ValueError(f"invalid observation: {key}")
        if "weight_kg" not in state or not np.isfinite(float(state["weight_kg"])):
            raise ValueError("journal visit requires a finite measured weight")
        item["month"]=month
        result=super().update(item,smc)
        self._raw_visits += (deepcopy(record),)
        return result

    def summarize(self,state,keys=None):
        resolved=self.resolve(state)
        output=super().summarize(resolved,keys)
        output["warnings"]=[w for w in output["warnings"] if not
                            w.startswith(("Age >59: DXA","V4.5: navel breadth"))]
        elapsed=max(float(resolved.get("hrt_months",0.)),float(resolved.get("training_months") or 0.))
        forecast_age=float(resolved.get("age_years",self.age+float(resolved.get("elapsed_months",elapsed))/12))
        if self.age>59 or forecast_age>59:
            output["warnings"].append("Age >59: empirical support diminishes; longitudinal aging priors unvalidated.")
        output["empirical_reference_weights"]=dict(self.reference_weights)
        output["torso_geometry"]=self.geometry
        if self.geometry!="legacy":
            output["warnings"].append("Experimental conserved torso profile; longitudinal spatial geometry is unvalidated.")
        return output


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scenario",type=Path)
    parser.add_argument("--geometry",choices=["legacy","profile","profile_tilt"],default="legacy")
    args=parser.parse_args()
    task=json.loads(args.scenario.read_text())
    model=Model(task.get("profile"),task.get("n",10000),task.get("seed",43),geometry=args.geometry)
    for record in task.get("observations",[]):
        model.update(record)
    print(json.dumps({"forecasts":[model.summarize(s,task.get("keys"))
                                  for s in task.get("forecasts",[{}])],
                      "latent":model.latent_summary()},indent=2,allow_nan=False))
