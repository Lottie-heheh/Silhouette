"""Geometry research layer for V4.4. No new required or optional inputs.
Existing navel breadth/depth can now be supplied at follow-up.
Dynamic shape similarity is an explicitly neutral structural assumption, NOT empirically validated.
"""
from pathlib import Path
import json, numpy as np
import anthropometry_v44 as previous
from geometry_v45 import ellipse,section

class Model(previous.Model):
    def predict(self,state):
        out,valid=super().predict(state)
        if not getattr(self,'sections59',None) and 'waist_breadth_navel' in self.extra0 and 'waist_depth_navel' in self.extra0:
            b=self.extra0['waist_breadth_navel'];d=self.extra0['waist_depth_navel'];c=self.C0['abdomen']
            # Preserve the person's sampled baseline geometry, including the survey/protocol factor.
            q=c/ellipse(b,d);aspect=b/d
            width,depth=section(out['abdomen'],aspect,q)
            out['waist_breadth_navel']=width;out['waist_depth_navel']=depth
            # Diagnostic only, area of an equivalent ellipse, not MRI tissue area.
            out['navel_equivalent_ellipse_area_cm2']=np.pi*width*depth/4
            out['navel_shape_factor']=q;out['navel_aspect_ratio']=aspect
            valid&=np.isfinite(width)&np.isfinite(depth)&(width>0)&(depth>0)
        return out,valid
    def summarize(self,state,keys=None):
        r=super().summarize(state,keys)
        r['warnings']+=['V4.5: navel breadth/depth follow the predicted abdomen via constant individual shape factor and aspect ratio; longitudinal assumption, no validated shape change. Core circumference/tissue forecasts unchanged.']
        return r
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
 print(json.dumps({'forecasts':[m.summarize(s,obj.get('keys')) for s in obj.get('forecasts',[{}])],'latent':m.latent_summary()},indent=2))
