"""Estimate group residuals on a single reference. No per-user recentering."""
import json,sys,numpy as np
from pathlib import Path
engine=Path(__file__).resolve().parents[1]/'src/engine'
sys.path[:0]=[str(engine),str(engine/'model')]
from trajectory import JournalModel
def fit_vat():
    # Calibrate on a separate standardised body-composition profile.
    # Solve analytically on the same simulated abdominal pool in all trials.
    m=JournalModel(dict(age=28,height_cm=178.6,reference_weight_kg=79.),n=8000,seed=45,disable=['residual','vat'])
    a,i=m.predict(dict(hrt_months=0.,elapsed_months=0.,weight_kg=79.))
    b,j=m.predict(dict(hrt_months=12.,elapsed_months=12.,weight_kg=81.34))
    pool=b['fat_vat']+b['fat_abdominal_sat']
    # Recover the pre-gain abdominal share by repeating the neutral branch.
    m.vat_gain59=False
    neutral,_=m.predict(dict(hrt_months=12.,elapsed_months=12.,weight_kg=81.34))
    v=neutral['fat_vat']/pool
    q=b['fat_vat']/pool
    inv_odds=(1.-q)/q
    slope=np.exp(.28*m.gh+.22*m.Z[:,178])/np.maximum(.15,1.-v)
    lo,hi=-1.,1.
    for _ in range(45):
        x=(lo+hi)/2
        y=pool/(1.+inv_odds*np.exp(-x*slope))/a['fat_vat']
        if np.median(y[i&j])<.99:lo=x
        else:hi=x
    return x

def fit_reference():
    contrast=fit_vat()
    JournalModel.reference63={'vatContrast':contrast}
    m=JournalModel(dict(age=29,height_cm=178.8,reference_weight_kg=74.5),n=8000,seed=45,disable=['residual'])
    def run(t,w=74.5):
        return m.predict(dict(hrt_months=t,elapsed_months=t,weight_kg=w,training_months=0))
    base,i=run(0)
    early,j=run(6)
    end,k=run(12,74.5*(1+2.34/79))
    step=74.5*.025
    left,u=run(0,74.5-step)
    right,v=run(0,74.5+step)
    out={'vatContrast':contrast}
    for name,center in [('waist',.70),('hip',.53)]:
        slope=float(np.median((right[name]-left[name])[u&v])/(2*step))
        out[name]=dict(slope=float(.5*np.clip(center-slope,-.36,.36)),
            early=float(np.median((early[name]-base[name])[i&j])),
            annual=float(np.median((end[name]-base[name])[i&k])))
    return out

if __name__=="__main__":
    out=fit_reference()
    print(out)
    target=engine/'model/reference63.json'
    if '--write' in sys.argv:target.write_text(json.dumps(out,indent=2)+'\n')
    else:
        data=json.loads(target.read_text())
        for key in out:
            if key=='vatContrast':assert np.isclose(data[key],out[key])
            else:
                for name,value in out[key].items():assert np.isclose(data[key][name],value,rtol=1.e-5)
