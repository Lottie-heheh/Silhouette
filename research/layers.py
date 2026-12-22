"""Run after fit_body.py. Refits per excluded participant, no personal data saved."""
from pathlib import Path
import numpy as np,sys
# Reuse checked fit functions and input validation, run without --test/--write.
assert len(sys.argv)==2
import fit_body as fit
from fit_reference import fit_reference
from forecast import forecast
import forecast as F
import pandas as pd
out=[]
for who in fit.records:
    if 6 not in who.visits:continue
    a,b,c=[who.visits[m] for m in (0,3,6)]
    fit.JournalModel.calibration56=fit.refit([p for p in fit.records if p.number!=who.number])
    fit.JournalModel.reference63=fit_reference()
    F.cached_key=None
    p=dict(referenceDate='2026-01-01',age=who.age,height=who.height,referenceWeight=a.weight,hrtDate='2026-01-01')
    keys=['waist','hip']
    vis=[dict(date=d,weight=x.weight,obs={k:x.observations[k] for k in keys}) for d,x in zip(['2026-01-01','2026-04-03'],(a,b))]
    for key in keys:
        out.append(['carry',key,abs(b.observations[key]-c.observations[key])])
    for mode in ('mechanistic','structural','trend'):
        r=forecast(dict(profile=p,visits=vis,scenario=dict(tapeMode=mode,horizon=3,weightMode='stable'),keys=keys))
        for key in keys:
            start,end=[r['points'][ix]['values'][key][1] for ix in [0,-1]]
            change=end-start
            assert np.isclose(sum(r['contributions63'][key]['terms'].values()),change)
            if mode=='mechanistic':assert abs(r['contributions63'][key]['terms']['calibration'])<1.e-9
            out.append([mode,key,abs(b.observations[key]+change-c.observations[key])])
    print('.',end='',flush=True)
d=pd.DataFrame(out,columns=['mode','key','absolute'])
print(d.groupby(['mode','key']).absolute.agg(['mean','median','count']).to_string())
