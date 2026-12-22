"""Finite asymptote, q=0 Weibull limit, q=1 log-logistic. Time in months."""
import numpy as np

def progress(t,delay,tau,k,q):
    u=(np.maximum(t-delay,0.)/tau)**k
    if np.isscalar(q) and q==0:return -np.expm1(-u)
    return -np.expm1(-np.log1p(q*u)/q)

def duration(p,tau,k,q):
    z=-np.log1p(-p)
    return tau*(z if np.isscalar(q) and q==0 else np.expm1(q*z)/q)**(1/k)

def speed(t,delay,tau,k,q):
    x=np.maximum(t-delay,0.)/tau
    u=x**k
    s=-u if np.isscalar(q) and q==0 else -(1+1/q)*np.log1p(q*u)
    return k/tau*x**(k-1)*np.exp(s)

def landmarks(delay,tau,k,q):
    peak=delay+tau*((k-1)/(k+q))**(1/k)
    half=speed(peak,delay,tau,k,q)*.5
    left,right=peak,delay+duration(.999,tau,k,q)
    for _ in range(32):
        mid=(left+right)*.5
        rising=speed(mid,delay,tau,k,q)>half
        left,right=np.where(rising,mid,left),np.where(rising,right,mid)
    return dict(peak=peak,halfSpeed=(left+right)/2,
                t50=delay+duration(.5,tau,k,q),t90=delay+duration(.9,tau,k,q))

def report(model,w,quantile,h):
    if not model.trans:return {}
    def summarize(tau,k,q,cap,delay):
        vals=landmarks(delay,tau,k,q)
        frac=progress(h,delay,tau,k,q)
        vals.update(remaining=cap*(1-frac),rate=cap*speed(h,delay,tau,k,q),fraction=100*frac)
        ans={key:list(map(float,quantile(x,w))) for key,x in vals.items()}
        # Equal-weight valid draws from the deterministic ensemble analysis.
        mask=w>0
        data=progress(np.arange(49)[:,None]/2,delay[mask],tau[mask],k[mask],q[mask])
        if np.all(w[mask]==w[mask][0]):
            ans['path']=np.quantile(data,[.05,.5,.95],axis=1,method='hazen').T.tolist()
        else:
            ans['path']=[quantile(row,w[mask]) for row in data]
        return ans
    paired=[r['month'] for r in model.records if 'breast_difference' in r['obs'] or
            {'bust','underbust'}<=r['obs'].keys()]
    return dict(difference=summarize(model.b_tau,model.shape61,model.tailD,model.bcap,model.onset61),
                volume=summarize(model.vtau,model.shapeV61,model.tailV,model.vcap,model.delayV),
                hrt=h,pairs=len(paired),span=paired[-1]-paired[0] if paired else 0.,
                volumes=sum('breast_volume_ml' in r['obs'] for r in model.records))
