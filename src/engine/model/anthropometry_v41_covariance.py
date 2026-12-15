"""Research-only conditional anthropometry calibration. No population data bundled.
Fit each dataset and recorded sex stratum separately; do not infer gender identity.
Usage: python anthropometry_v41_covariance.py --help
Dependencies numpy pandas scipy. Raw files must be downloaded separately.
"""
import argparse, json, hashlib
from pathlib import Path
import numpy as np
from numeric_v50 import normal_quantile

A1={'age':'AGE-ANSUR88','height_cm':'STATURE','weight_kg':'WEIGHT','bust':'CHEST_CIRC','underbust':'CHEST_CIRC-BELOW_BUST_','waist':'WAIST_CIRC_NATURAL','abdomen':'WAIST_CIRC-OMPHALION','hip':'BUTTOCK_CIRC','shoulder_width':'BIDELTOID_BRTH','shoulder_girth':'SHOULDER_CIRC','biacromial':'BIACROMIAL_BRTH','hip_breadth':'HIP_BRTH','chest_breadth':'CHEST_BRTH','chest_depth':'CHEST_DEPTH','buttock_depth':'BUTT_DEPTH','thigh_proximal':'THIGH_CIRC-PROXIMAL','waist_breadth_navel':'WAIST_BRTH_OMPHALION','waist_depth_navel':'WAIST_DEPTH-OMPHALION','sitting_height':'SITTING_HT','wrist':'WRIST_CIRC-STYLION'}
A2={'age':'Age','height_cm':'stature','weight_kg':'weightkg','bust':'chestcircumference','abdomen':'waistcircumference','hip':'buttockcircumference','shoulder_width':'bideltoidbreadth','biacromial':'biacromialbreadth','hip_breadth':'hipbreadth','chest_breadth':'chestbreadth','chest_depth':'chestdepth','buttock_depth':'buttockdepth','thigh_proximal':'thighcircumference','waist_breadth_navel':'waistbreadth','waist_depth_navel':'waistdepth','sitting_height':'sittingheight','wrist':'wristcircumference'}
CONTROLS=['age','height_cm','weight_kg']
# Published aggregate correlations, not estimated by this script from raw records.
PUBLISHED={
 'ansur1_female_table1':{'names':['height_cm','weight_kg','waist_unspecified','thigh_unspecified','chest_depth'],'controls':2,'source':'https://www.diva-portal.org/smash/get/diva2%3A946373/FULLTEXT01.pdf#page=30','R':[[1,.53,.19,.26,.16],[.53,1,.82,.88,.76],[.19,.82,1,.71,.80],[.26,.88,.71,1,.66],[.16,.76,.80,.66,1]]},
 'ansur1_male_nber_table5':{'names':['height_cm','bmi','whr','chest_shoulder_ratio','chest_height_ratio'],'controls':2,'source':'https://www.nber.org/system/files/working_papers/w8843/w8843.pdf#page=15','R':[[1,.015,-.063,-.013,-.246],[.015,1,.390,.694,.849],[-.063,.390,1,.460,.534],[-.013,.694,.460,1,.787],[-.246,.849,.534,.787,1]]}}

def corr(c):
    d=np.sqrt(np.diag(c));return c/np.outer(d,d)
def published():
    out={}
    for key,p in PUBLISHED.items():
        r=np.array(p['R']); k=p['controls']; c=r[k:,k:]-r[k:,:k]@np.linalg.solve(r[:k,:k],r[:k,k:]); assert np.linalg.eigvalsh(r).min()>0 and np.linalg.eigvalsh(c).min()>0
        out[key]={**p,'conditional_covariance_in_marginal_sd_units':c.tolist(),'partial_correlation':corr(c).tolist(),'conditional_sd_fraction':np.sqrt(c.diagonal()).tolist()}
    return out

def ansur(path,version):
    import pandas as pd
    raw=pd.read_csv(path,sep='\t' if version==1 else ',',encoding='cp1252',low_memory=False)
    mapping=A1 if version==1 else A2
    # The supplied files must be the documented original unit files: mm, 0.1 kg.
    if not all(mapping[k] in raw for k in CONTROLS):raise ValueError('Missing source control columns')
    d=pd.DataFrame({k:pd.to_numeric(raw[v],errors='coerce')/(1 if k=='age' else 10) for k,v in mapping.items() if v in raw})
    d=d.where(d>0);d['survey_weight']=1.;return d

def xpt(path):
    import pandas as pd
    return pd.read_sas(path,format='xport',encoding='utf-8')
def nhanes(directory,sex,dxa=False,*,include_id=False):
    import pandas as pd
    root=Path(directory); demo=xpt(root/'DEMO_J.xpt'); bmx=xpt(root/'BMX_J.xpt')
    a=demo.merge(bmx,on='SEQN',validate='one_to_one');a=a[a.RIAGENDR==(1 if sex=='male' else 2)]
    if 'RIDEXPRG' in a:a=a[a.RIDEXPRG.ne(1)]
    if dxa:a=a.merge(xpt(root/'DXX_J.xpt'),on='SEQN',validate='one_to_one')
    d=pd.DataFrame({'age':a.RIDAGEYR,'height_cm':a.BMXHT,'weight_kg':a.BMXWT,'waist_nhanes':a.BMXWAIST,'hip_nhanes':a.BMXHIP,'arm_girth_nhanes':a.BMXARMC,'survey_weight':a.WTMEC2YR})
    if dxa:
        d['fat_pct']=a.DXDTOPF
        d['trunk_fat_share']=a.DXXTRFAT/a.DXDTOFAT
        d['legs_fat_share']=(a.DXXLLFAT+a.DXXRLFAT)/a.DXDTOFAT
        d['arms_fat_share']=(a.DXXLAFAT+a.DXXRAFAT)/a.DXDTOFAT
        d['appendicular_lean_soft_kg']=(a.DXDLALE+a.DXDRALE+a.DXDLLLE+a.DXDRLLE)/1000
        # ALR for mutually exclusive fat regions: all remaining fat is denominator.
        other=1-d[['trunk_fat_share','legs_fat_share','arms_fat_share']].sum(axis=1,min_count=3)
        for k in ('trunk','legs','arms'):
            d[k+'_fat_alr']=np.log(d[k+'_fat_share'].where(d[k+'_fat_share']>0)/other.where(other>0))
        d['fat_logit']=np.log((d.fat_pct/100).where(d.fat_pct>0)/(1-d.fat_pct/100).where(d.fat_pct<100))
        d=d.drop(columns=['fat_pct','trunk_fat_share','legs_fat_share','arms_fat_share'])
    if include_id:d["SEQN"]=a.SEQN
    return d

def ftr(x,degree):
    a,h,w=np.asarray(x).T;z=np.column_stack(((a-30)/15,np.log(h/170),np.log(w/75)))
    return np.column_stack((np.ones(len(z)),z,*([z*z,z[:,0]*z[:,2],z[:,1]*z[:,2]] if degree==2 else [])))
def transform(y,names,inverse=False):
    y=np.array(y,dtype=float,copy=True)
    for j,k in enumerate(names):
        if not (k.endswith('_alr') or k=='fat_logit'):y[...,j]=np.exp(y[...,j]) if inverse else np.log(y[...,j])
    return y

def fit(x,y,w,degree,shrink):
    X=ftr(x,degree); w=w/w.sum(); B=np.linalg.lstsq(X*np.sqrt(w[:,None]),y*np.sqrt(w[:,None]),rcond=None)[0]; e=y-X@B
    C=e.T@(w[:,None]*e); C=(1-shrink)*C+shrink*np.diag(C.diagonal())+np.eye(C.shape[0])*1e-10
    return B,C

def condition(mu,cov,idx,val,error=None):
    """Gaussian conditional in model transformed coordinates. Observations must use same transform.
    error is measurement error covariance, NOT population covariance; independent of true value."""
    cov=np.asarray(cov);mu=np.asarray(mu);idx=np.asarray(idx,dtype=int);val=np.asarray(val)
    if len(idx)==0:return mu,cov
    if len(set(idx.tolist()))!=len(idx):raise ValueError('Duplicate observations')
    v=cov[np.ix_(idx,idx)].copy()
    if error is not None:v+=np.asarray(error)
    gain=np.linalg.solve(v,cov[idx,:]).T
    return mu+gain@(val-mu[idx]),cov-gain@cov[idx,:]

def prep(d,names=None,age_min=18,age_max=59):
    if names is None:names=[k for k in d if k not in CONTROLS+['survey_weight']]
    if not names or len(set(names))!=len(names):raise ValueError('No outcomes or duplicate outcomes')
    cols=CONTROLS+names+['survey_weight']; raw=d[cols].replace([np.inf,-np.inf],np.nan).copy(); raw=raw.dropna();raw=raw[raw.age.between(age_min,age_max)&raw.height_cm.between(120,225)&raw.weight_kg.between(30,300)&(raw.survey_weight>0)]
    for k in names:
        if not (k.endswith('_alr') or k=='fat_logit'):raw=raw[raw[k]>0]
    if len(raw)<max(100,10*len(names)):raise ValueError(f'Insufficient complete rows: {len(raw)}')
    return raw[CONTROLS].to_numpy(), transform(raw[names].to_numpy(),names),raw.survey_weight.to_numpy(),names

def evaluate(x,y,w,names,seed=41):
    # Outer untouched 20% within-source holdout; inner validation chooses mean and shrinkage.
    rng=np.random.default_rng(seed); ix=rng.permutation(len(x)); n=int(.8*len(x)); train,test=ix[:n],ix[n:]; cut=int(.8*len(train));a,b=train[:cut],train[cut:]
    def nll(mu,cov,yy,ww):
        e=yy-mu; s,ld=np.linalg.slogdet(cov); assert s>0
        z=np.linalg.solve(cov,e.T).T;return float(np.average(.5*(np.sum(e*z,axis=1)+ld+len(names)*np.log(2*np.pi)),weights=ww))
    trials=[]
    for degree in (1,2):
        for s in (.05,.15,.35,.65,1.):
            B,C=fit(x[a],y[a],w[a],degree,s); trials.append((nll(ftr(x[b],degree)@B,C,y[b],w[b]),degree,s))
    _,degree,s=min(trials);B,C=fit(x[train],y[train],w[train],degree,s);mu=ftr(x[test],degree)@B;diag=np.diag(np.diag(C));truth=transform(y[test],names,True);base=transform(mu,names,True)
    metric=lambda pred,target,ww:float(np.average(np.abs(pred-target),weights=ww))
    out={}
    for j,k in enumerate(names):
        obs=[i for i in range(len(names)) if i!=j];cond=mu[:,j].copy();var=C[j,j]
        if obs:
            gain=np.linalg.solve(C[np.ix_(obs,obs)],C[obs,j]);cond+=(y[test][:,obs]-mu[:,obs])@gain;var-=C[j,obs]@gain
        pred=transform(cond[:,None],[k],True).ravel();se=np.sqrt(max(var,1e-12));cover=np.abs(y[test,j]-cond)<=normal_quantile(.95)*se
        out[k]={'mae_without_other_outcomes':metric(base[:,j],truth[:,j],w[test]),'mae_given_all_other_outcomes':metric(pred,truth[:,j],w[test]),'conditional_90pct_coverage':float(np.average(cover,weights=w[test]))}
    result={'n_train':len(train),'n_test':len(test),'degree':degree,'shrinkage':s,'holdout_joint_nll':nll(mu,C,y[test],w[test]),'holdout_independence_nll_same_mean':nll(mu,diag,y[test],w[test]),'outcomes':out}
    # Refit on all observations only after evaluation, for subsequent reference use.
    B,C=fit(x,y,w,degree,s);return result,{'names':names,'controls':CONTROLS,'transform':'log except *_alr and fat_logit already transformed','degree':degree,'B':B.tolist(),'covariance':C.tolist(),'correlation':corr(C).tolist(),'support_min':x.min(axis=0).tolist(),'support_max':x.max(axis=0).tolist(),'n':len(x),'weighted_effective_n':float(w.sum()**2/(w@w))}

def predict_reference(model,age,height_cm,weight_kg,observations=None,error_sd=None):
    """Independent static statistical reference, not a second causal effect in v4.
    observations and error_sd in original units for girths/lengths. ALR/logit are
    accepted only in their documented transformed coordinates, not raw shares.
    Returns marginal conditional medians and 90% intervals; no extrapolation
    outside the observed marginal bounding box without explicit redesign.
    """
    x=np.array([age,height_cm,weight_kg],dtype=float)
    if not np.all(np.isfinite(x)) or np.any(x<model['support_min']) or np.any(x>model['support_max']):raise ValueError('Outside marginal training support; joint support may be narrower still')
    names=model['names']; mu=(ftr(x[None,:],model['degree'])@np.asarray(model['B']))[0]; cov=np.asarray(model['covariance'])
    observations=observations or {};error_sd=error_sd or {}; idx=[];val=[];err=[]
    for k,v in observations.items():
        if k not in names:raise ValueError('Unknown measure or incompatible protocol: '+k)
        sd=float(error_sd.get(k,0.));v=float(v)
        if not np.isfinite(v) or not np.isfinite(sd) or sd<0:raise ValueError('Invalid observation or error')
        special=k.endswith('_alr') or k=='fat_logit'
        if not special and v<=0:raise ValueError('Positive measurements required')
        idx.append(names.index(k));val.append(v if special else np.log(v));err.append(sd if special else sd/v)
    mu,cov=condition(mu,cov,idx,val,np.diag(np.square(err)))
    delta=normal_quantile(.95)*np.sqrt(np.maximum(0,np.diag(cov)))
    arr=transform(np.stack((mu-delta,mu,mu+delta)),names,True)
    # Fat logit -> bounded percentage; composition ALRs stay on log-ratio scale.
    if 'fat_logit' in names:
        j=names.index('fat_logit');arr[:,j]=100/(1+np.exp(-arr[:,j]))
    return {'interval_type':'conditional marginal P05/P50/P95; Gaussian approximation; ALRs on log-ratio scale','values':dict(zip(names,arr.T.tolist())),'warning':'Static reference only; marginal support check is not a joint density check.'}

def demo():
    rng=np.random.default_rng(42);n=2500;x=np.column_stack((rng.uniform(18,55,n),rng.normal(170,7,n),rng.uniform(48,100,n))); z=rng.multivariate_normal([0,0,0],[[.02,.012,-.006],[.012,.025,-.003],[-.006,-.003,.015]],n); y=ftr(x,1)@np.array([[4.4,4.6,3.8],[.04,.02,0],[.8,1.0,1.1],[.5,.4,.15]])+z
    report,model=evaluate(x,y,np.ones(n),['waist','hip','shoulder_width']);assert report['holdout_joint_nll']<report['holdout_independence_nll_same_mean']; c=np.array(model['covariance']); assert np.linalg.eigvalsh(c).min()>0
    m=np.zeros(3); cm,cv=condition(m,c,[0],[.1],np.array([[.001]]));assert cv[1,1]<=c[1,1] and np.linalg.eigvalsh(cv).min()>0
    pred=predict_reference(model,30,170,75,{'waist':80},{'waist':1}); assert pred['values']['hip'][0]<pred['values']['hip'][2]
    return {'status':'SYNTHETIC SOFTWARE TEST, NOT EMPIRICAL VALIDATION','report':report,'published_aggregate_calculations':published()}

def sha(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--source',choices=['ansur1','ansur2','nhanes','nhanes-dxa','published','synthetic'],required=True);p.add_argument('--path');p.add_argument('--sex',choices=['male','female']);p.add_argument('--age-min',type=float,default=18);p.add_argument('--age-max',type=float,default=59);p.add_argument('--outcomes',nargs='+');p.add_argument('--output',required=True);a=p.parse_args()
    if a.source=='published':r=published()
    elif a.source=='synthetic':r=demo()
    else:
        if not a.path or not a.sex:p.error('raw source requires --path and --sex')
        if a.source.startswith('ansur'):d=ansur(a.path,int(a.source[-1]));files=[Path(a.path)]
        else:
            d=nhanes(a.path,a.sex,a.source=='nhanes-dxa');files=[Path(a.path)/f for f in (['DEMO_J.xpt','BMX_J.xpt']+(['DXX_J.xpt'] if a.source=='nhanes-dxa' else []))]
        x,y,w,names=prep(d,a.outcomes,a.age_min,a.age_max);report,model=evaluate(x,y,w,names);r={'source':a.source,'recorded_sex_stratum':a.sex,'files_sha256':{f.name:sha(f) for f in files},'n_input':len(d),'n_complete':len(x),'age_filter':[a.age_min,a.age_max],'validation':report,'model':model,'limitations':'Complete-case, within-source random holdout; survey weights used for point fitting only, not design-based uncertainty; selection/nonresponse may bias estimates. ANSUR II waist is navel; NHANES waist is iliac site; no longitudinal or transgender inference.'}
    Path(a.output).write_text(json.dumps(r,indent=2,ensure_ascii=False,allow_nan=False))
if __name__=='__main__':main()
