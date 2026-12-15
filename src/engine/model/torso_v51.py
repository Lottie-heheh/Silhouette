"""Conserved 3-coefficient torso profile and distinct circumference operators."""
import argparse
import json
from pathlib import Path

import numpy as np

from spatial_v50 import read_grid

TISSUES = ("SAT", "VAT", "Muscle")
PROFILE_FILE = Path(__file__).with_name("circ_profile_v51.json")
DENSITY_KG_PER_L = np.array([.90,.90,1.05])
NAVEL = .60
CREST = 1.
BASE_MIN = .25


def build_reference(path):
    ages = (*range(20,81,5),83)
    heights = tuple(round(n/100,2) for n in range(140,209,4))
    data = read_grid(path, ages=ages, heights=heights)
    def fraction(age,height,sex,tissue):
        key=(age,height,sex,tissue)
        return (data[(*key,"Upper Abdomen")]["median_native"] /
                data[(*key,"Abdomen")]["median_native"])
    return {
        "source":"Jung et al., doi:10.1148/radiol.251939; CIRC public prediction grids",
        "ages":ages, "heights_m":heights, "tissues":TISSUES,
        "upper_over_abdomen":{
            sex:[[[fraction(a,h,sex,t) for t in TISSUES] for h in heights] for a in ages]
            for sex in ("male","female")
        },
    }


def reference_fractions(grid,age,height,sex):
    ages=grid["ages"]
    heights=grid["heights_m"]
    values=np.asarray(grid["upper_over_abdomen"][sex])
    by_age=np.array([[np.interp(height,heights,v[:,i]) for i in range(len(TISSUES))]
                     for v in values])
    return np.array([np.interp(age,ages,by_age[:,i]) for i in range(len(TISSUES))])


def profile_shares(fractions):
    """Match the proxy upper-half content with a fixed mid-profile coefficient."""
    middle=np.full_like(fractions,.32)
    upper=np.clip((fractions-.125-.375*middle)/.75,.001,.679)
    return np.column_stack((upper,middle,1.-middle-upper))


def evaluate_curve(coefficients, z):
    return (coefficients[...,0]*(1-z)**2 + coefficients[...,1]*2*z*(1-z)
            + coefficients[...,2]*z*z)


def minimum(coefficients):
    a,b,c=np.moveaxis(coefficients,-1,0)
    curvature=a-2*b+c
    vertex=np.divide(a-b,curvature,out=np.zeros_like(a),where=curvature>0)
    edge=np.where(a<=c,0.,1.)
    z=np.where(curvature>0,np.clip(vertex,0.,1.),edge)
    return z,evaluate_curve(coefficients,z)


class Torso:
    """Area in cm², axial length in cm, regional tissue masses in kg."""
    def __init__(self, circumference, height, masses, shares):
        self.length = .16*height*100
        self.shares = shares
        natural = circumference["waist"]
        minimum_area = natural**2/(4*np.pi)
        navel_slope = np.clip(circumference["abdomen"]/natural-1,.025,.22)
        curvature = minimum_area*((1+navel_slope)**2-1)/(NAVEL-BASE_MIN)**2
        curvature = np.minimum(curvature,.85*minimum_area/(BASE_MIN*(1-BASE_MIN)))
        # Bernstein coefficients of A_min + curvature*(z - BASE_MIN)^2.
        self.reference_area = minimum_area[:,None]+curvature[:,None]*[
            BASE_MIN**2, BASE_MIN**2-BASE_MIN, (1-BASE_MIN)**2]
        unscaled = self.tissue_areas(np.maximum(0.,masses),shares)
        total = unscaled.sum(axis=1)
        # One participation fraction per person preserves the shape and leaves
        # a positive, fixed residual cross-section. Remaining mass stays outside.
        ratio = np.divide(.65*self.reference_area,total,
                          out=np.ones_like(total),where=total>0.)
        self.participation = np.clip(ratio.min(axis=1),0.,1.)
        self.fixed_area = self.reference_area - unscaled.sum(axis=1)*self.participation[:,None]
        # Anchor the three tape operators to their own reference scale.
        _, minimum_ref=minimum(self.reference_area)
        self.factors={
            "waist":natural / np.sqrt(4*np.pi*minimum_ref),
            "abdomen":circumference["abdomen"] / np.sqrt(4*np.pi*evaluate_curve(self.reference_area,NAVEL)),
            "waist_nhanes":circumference["waist_nhanes"] / np.sqrt(4*np.pi*evaluate_curve(self.reference_area,CREST)),
        }

    def tissue_areas(self,masses,shares):
        # The integral of each Bernstein basis is length/3.
        return masses[:,:,None]*3000*shares/(self.length*DENSITY_KG_PER_L[None,:,None])

    def predict(self,masses, tilt=(0.,0.,0.)):
        weights=self.shares*np.exp(np.asarray(tilt)[:,None]*np.array([.5,0.,-.5]))
        weights=weights/weights.sum(axis=1,keepdims=True)
        segment=masses*self.participation[:,None]
        tissue_area=self.tissue_areas(segment,weights)
        area=self.fixed_area+tissue_area.sum(axis=1)
        z,natural=minimum(area)
        sites={"waist":natural,"abdomen":evaluate_curve(area,NAVEL),
               "waist_nhanes":evaluate_curve(area,CREST)}
        circumferences={k:self.factors[k]*np.sqrt(4*np.pi*np.maximum(v,0))
                        for k,v in sites.items()}
        return circumferences, z, area, tissue_area, masses-segment


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive",type=Path)
    print(json.dumps(build_reference(parser.parse_args().archive),indent=2))
