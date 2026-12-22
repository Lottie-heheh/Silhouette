"""Equivalent transverse sections, not additional compartments of mass."""
import json
from pathlib import Path
import numpy as np
from geometry_v45 import ellipse,section
from torso_v51 import reference_fractions,profile_shares,PROFILE_FILE,evaluate_curve
FIT=json.loads(Path(__file__).with_name("section59.json").read_text())
GRID=json.loads(PROFILE_FILE.read_text())
LEVEL={"waist":.25,"abdomen":.6,"waist_nhanes":1.}
SHAPE={"hip":("hip_breadth","buttock_depth"),"abdomen":("waist_breadth_navel","waist_depth_navel")}
# A band of local tissue can be represented as an area per cm of axial length.
# No integration over unobserved lengths and no addition of overlapping planes.
class Sections:
    def __init__(self,m):
        self.off=getattr(m,'off63',())
        self.prior={}
        h=m.height/1.788
        fat=np.log(np.maximum(m.F0,.1)/19.1/h)
        w=np.log(m.C0['waist_nhanes']/85/h)
        def estimate(key):
            a,b,c,d,e=FIT[key]
            return np.exp(a+b*fat+c*np.log(h)+d*(min(m.age,59)-28)/20+e*w)
        sat,vat=estimate("DXXSATA"),estimate("DXXVFATA")
        self.shares=profile_shares(reference_fractions(GRID,m.age,m.height,'male'))
        at_crest=evaluate_curve(self.shares,1.)
        for k in m.rows:
            if k=='shoulder_width':continue
            base=m.C0[k]
            typ='hip' if k in ('hip','upper_hip') else 'abdomen'
            a,b=FIT[typ]
            aspect=np.exp(a+b*np.log(base/(100*h))+.09*m.Z[:,128 if typ=='hip' else 126])
            q=np.full_like(base,1.025)
            if k=='abdomen':
                aspect=np.exp(np.log(1.38)+.13*m.Z[:,126])
                q=np.exp(np.log(1.025)+.045*m.Z[:,127])
            if k in SHAPE:
                br,dp=SHAPE[k]
                if br in m.extra0 and dp in m.extra0:
                    u,v=m.extra0[br],m.extra0[dp]
                    mix=m.reference_weights['ansur']
                    aspect=aspect**(1-mix)*(u/v)**mix
                    q=q**(1-mix)*(base/ellipse(u,v))**mix
            u,v=section(base,aspect,q)
            A=np.pi*u*v/4
            fractions=m.geom[k]
            f=fractions[:,1]
            vis=np.zeros_like(A)
            if k in LEVEL:
                # The crest ROI and standing ellipse do not have identical protocols.
                # CIRC upper/lower profile transports their ratio across levels.
                scale=evaluate_curve(self.shares,LEVEL[k])/at_crest
                s,vv=sat*scale[0],vat*scale[1]
                frac=(s+vv)/A
                # Preserve residual anatomy smoothly at the edges of support.
                frac=np.minimum(frac,.57)+.18*np.tanh(np.maximum(frac-.57,0.)/.18)
                # Reduce transfer away from the actual measurement level.
                # Preserve the old local prior on both amount and composition.
                blend=0. if 'abdomen_map' in self.off else .8*LEVEL[k]
                legacy_vat={"waist":.15,"abdomen":.20,"waist_nhanes":.15}[k]
                vis=blend*frac*vv/(s+vv)+(1-blend)*f*legacy_vat
                f=blend*frac+(1-blend)*f
            rest=(1-f)/(1-fractions[:,1])
            muscle=rest*fractions[:,2]
            soft=rest*fractions[:,3]
            fixed=rest*fractions[:,0]
            self.prior[k]=(A,aspect,q,A*(f-vis),A*vis,A*muscle,A*soft,A*fixed)
    def shifts(self,tilt):
        if not np.any(tilt):return {}
        alt=self.shares*np.exp(np.asarray(tilt)[:,None]*np.array([.5,0.,-.5]))
        alt/=alt.sum(axis=1,keepdims=True)
        return {k:evaluate_curve(alt,z)/evaluate_curve(self.shares,z) for k,z in LEVEL.items()}
    def predict(self,k,ratio,atomic,mr,other,out,shifts):
        A,r,q,s0,v0,m0,o0,fixed=self.prior[k]
        if k in LEVEL:
            a,b,c=shifts.get(k,(1.,1.,1.))
            sat=s0*atomic[:,1]*a
            vat=v0*atomic[:,2]*b
            mr=mr*c
        else:
            sat=s0*ratio
            vat=v0
        muscle=m0*mr
        residual=fixed+o0*other
        area=sat+vat+muscle+residual
        # Cross-sectional allometry is only a weak prior for within-person change.
        # Apply half the observed slope to the scale change, preserving aspect at t=0.
        growth=np.sqrt(np.maximum(area/A,1.e-10))
        beta=FIT['hip' if k in ('hip','upper_hip') else 'abdomen'][1] if k in (*LEVEL,'hip','upper_hip') else 0.
        if 'shape' in self.off:beta=0.
        aspect=r*growth**(.5*beta)
        depth=np.sqrt(np.maximum(4*area/(np.pi*aspect),1.e-10))
        breadth=aspect*depth
        out[k]=q*ellipse(breadth,depth)
        for label,x in [('sat',sat),('vat',vat),('muscle',muscle),('other',residual),('total',area)]:
            out[k+'_'+label+'_cm2']=x
        out[k+'_section_breadth']=breadth
        out[k+'_section_depth']=depth
        out[k+'_raw_cm']=out[k]
        if k in SHAPE:
            br,dp=SHAPE[k]
            out[br],out[dp]=breadth,depth
        if k=='abdomen':
            out.update(navel_equivalent_ellipse_area_cm2=area,navel_aspect_ratio=aspect,navel_shape_factor=q)
        if k in LEVEL:
            prefix={'waist':'minimum','waist_nhanes':'crest','abdomen':'navel'}[k]
            out[prefix+'_outer_area_cm2']=area
            out[prefix+'_nonadipose_area_cm2']=muscle+residual
            out[prefix+'_sat_area_cm2']=sat
            out[prefix+'_vat_area_cm2']=vat
            out[prefix+'_adipose_area_cm2']=sat+vat
            out[prefix+'_log_vat_sat']=np.log(np.maximum(vat,1.e-10)/np.maximum(sat,1.e-10))
        return (area>0)&(sat>=0)&(vat>=0)&(muscle>0)&(residual>0)
