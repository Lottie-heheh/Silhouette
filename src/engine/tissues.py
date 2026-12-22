"""Mechanisms with explicit intermediate quantities. Do not fit from tape outcomes here."""
from pathlib import Path
import numpy as np,json
from anthropometry_v44 import GROUPS,normalize,to7,transport

REG=json.loads((Path(__file__).parent/'model/regions63.json').read_text())
def init_regions(m):
    # Initial fractions only. No longitudinal extrapolation of DXA regressions.
    h=m.height/1.788
    x=np.column_stack([np.ones(m.n),np.log(np.maximum(.1,m.F0)/19.1/h),
        np.full(m.n,np.log(h)),np.full(m.n,(min(m.age,59)-28)/20),
        np.log(m.C0['waist_nhanes']/85/h)])
    z=x@np.array(REG['B'])+m.Z[:,110:113]@np.array(REG['C']).T
    target=normalize(np.column_stack([np.exp(z),np.ones(m.n)]))
    # No out-of-cycle benefit from a conditional arm share. Keep mean
    # arm fraction with correlated residual variation, rebalance the rest.
    arm=np.clip(.119+target[:,2]-normalize(np.column_stack([np.exp(x@np.array(REG['B'])),np.ones(m.n)]))[:,2],.03,.30)
    target[:,2]=0
    target=normalize(target)*(1-arm[:,None])
    target[:,2]=arm
    transfer=.5/(1+(max(0,m.age-59)/6)**2)
    if 'baseline' in m.off63:transfer=0.
    for j,g in enumerate(GROUPS):
        transport(m.atomic0,(1-transfer)*m.atomic0[:,g].sum(1)+transfer*target[:,j],list(g))
    m.s0=to7(m.atomic0)
    # DXA relative lean response, not a muscle mass equation. Apply only
    # as a relative weighting to the muscle portion of the systemic change.
    rel=np.array([.02,.02,.03,.04,.06,.03])
    m.leanShares63=normalize(m.ms0*rel) if 'lean_map' not in m.off63 else m.ms0
    m.regional_status='Partially pooled NHANES regional baseline. Internal subdepots remain hypotheses.'

def allocation(m,F,F0,h,ageyears,weight_only_fat):
    # Enforce total fat conservation before applying any regional preference.
    a=m.atomic0
    r=np.maximum(weight_only_fat,1.e-10)/F0
    loss=np.minimum(1.,r)
    if 'weight_map' in m.off63:loss=np.ones_like(r)
    beta=.20-.10*np.clip(h,0,1)
    p=a.copy()
    p[:,[0,1,3]]*=loss[:,None]**beta[:,None]
    vat=a[:,2]*loss**(.30*np.exp(.40*m.Z[:,117]))
    p[:,2]=0.
    p=normalize(p)*(1-vat[:,None])
    p[:,2]=vat
    # Compositional changes depend only on contrasts. Identical growth
    # everywhere has zero redistribution, even with heterogeneous gains.
    broad=np.column_stack([p[:,i].sum(1) for i in GROUPS])
    systemic=np.exp(.35*m.gh[:,None]+.20*m.Z[:,118:122])
    c=np.array([1.21,1.42,1.33,1.28])
    g=h if 'regional' not in m.off63 else np.zeros_like(h)
    targets=normalize(broad*np.exp(g[:,None]*systemic*np.log(c/1.28)))
    local=np.array([1.,1.18/1.21,1.,1.34/1.21,1.34/1.42,1.,1.,1.])
    # VAT fraction within the trunk has its own contrast. Never apply
    # trunk growth, VAT shift and the old uncentred VAT factor together.
    p*=np.exp(g[:,None]*np.log(local)*m.hfat_response[:,[0,1,2,3,3,4,5,6]])
    # The android ROI covers more than one depot. Treat its contrast
    # as a proxy for the common abdominal envelope before splitting it.
    p[:,2]*=np.exp(g*np.log(1.18/1.21)*m.hfat_response[:,1])
    for i,inds in enumerate(GROUPS):transport(p,targets[:,i],list(inds))
    pool=p[:,1]+p[:,2]
    v=p[:,2]/pool
    delta=m.age_vat_rate*ageyears
    if 'weight_map' not in m.off63 and getattr(m,'vat_gain59',True):
        delta=delta+.25*np.tanh(2.*np.maximum(np.log(r),0.))
    if 'vat' not in m.off63:
        delta=delta+h*m.vatContrast63*np.exp(.28*m.gh+.22*m.Z[:,178])
    v=1./(1.+((1.-v)/v)*np.exp(-delta/np.maximum(.15,1-v)))
    p[:,1]=pool*(1-v)
    p[:,2]=pool*v
    return to7(F[:,None]*p),F[:,None]*p/(F0[:,None]*a)

def regional_clock(m,t):
    # Smooth bounded onset with a person-specific timing and shape.
    rate=m.calibration56['rate']*np.exp(.4*m.Z[:,129])
    k=1.45+.30*np.tanh(m.Z[:,179])
    return np.expm1(-rate*(t/6.)**k)/np.expm1(-rate*2**k)

def muscle_change(m,available,hm):
    # Attenuate extrapolation after year one, leaving systemic lean fixed.
    beyond=np.maximum(hm-1.,0.)
    damp=1.-.75*beyond/(1.+beyond)
    return (available*m.hmuscle_share*damp)[:,None]*m.leanShares63

def arm_circumference(m,base,rf,rm):
    # Half of the static DXA elasticity and half of the section model.
    # Their weighted geometric mean equals the measured baseline at rf=rm=1.
    af,am=REG['arm'][1:3]
    blend=0. if 'arm' in m.off63 else .5
    scale=np.sqrt(np.maximum(.01,.25+.3*rf+.45*rm))
    return base*scale**(1-blend)*np.maximum(.01,rf)**(af*blend)*np.maximum(.01,rm)**(am*blend)
