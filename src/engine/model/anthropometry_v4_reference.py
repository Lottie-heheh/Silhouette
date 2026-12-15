"""Published marginal reference anchors; not individual longitudinal growth curves.
NHANES male/female categories are proxies for cis populations, not verified gender identity.
Tables 1,3,5,7,11,12,13,14: doi:10.15620/cdc/174595 (2025).
DXA group percentiles and means: NASEM 2023 DRI Energy, Appendix L tables L-13/14.
"""
import numpy as np
# age bands represented by midpoints for optional descriptive interpolation only.
AGES=np.array([16.5,18.5,24.5,34.5,44.5,54.5,64.5,74.5])
# [height cm, weight kg, waist at iliac crest, maximum hip] median by published age band.
MALE=np.array([[174.4,74.0,81.3,99.2],[174.4,72.3,81.9,98.2],[176.1,83.7,93.4,103.0],[176.4,87.1,98.6,104.7],[176.2,88.4,101.5,104.3],[174.5,87.8,104.3,103.7],[175.0,86.9,104.5,103.0],[172.7,86.6,106.6,103.2]])
FEMALE=np.array([[161.1,59.7,78.6,96.6],[162.1,63.7,80.7,99.2],[163.3,68.9,85.3,104.4],[162.8,75.0,93.1,108.1],[162.0,74.8,95.7,107.4],[160.8,78.5,100.8,108.3],[160.4,74.3,99.6,108.0],[157.9,71.7,98.9,106.4]])
# P25 & P75, not standard errors of group mean. Used as rough dispersions, not normality claims.
M25=np.array([[169.6,60,73.4,90.6],[169.0,62.6,75.5,90.6],[171.3,72.2,82.6,96.2],[171.3,77.1,90.0,98.5],[171.1,78.5,92.2,98.8],[169.0,76.8,94.2,97.4],[169.9,76.0,95.5,96.9],[167.5,74.5,97.3,96.8]])
M75=np.array([[179.7,85.7,93.9,105.5],[181.2,86.3,97.3,107.1],[181.0,98.2,106.1,110.1],[180.9,101.5,109.9,111.2],[182.6,107.7,114.0,113.3],[179.0,102.0,114.8,110.6],[179.8,99.0,113.1,109.3],[176.9,96.5,117.1,110.5]])
F25=np.array([[156.0,51.6,71.1,89.5],[156.2,52.7,71.4,91.1],[158.4,59.4,77.2,96.6],[158.2,63.1,83.9,99.9],[156.3,63.9,85.2,99.5],[156.4,65.2,88.4,99.6],[155.4,63.3,88.8,99.2],[153.2,62.0,89.1,98.7]])
F75=np.array([[166.2,71.6,89.8,104.4],[167.0,82.6,92.4,110.0],[168.2,82.9,98.5,113.7],[167.4,93.3,108.8,120.0],[166.3,90.6,109.2,120.9],[166.1,95.5,112.6,121.3],[165.1,89.9,110.4,119.2],[162.3,82.4,109.4,116.1]])
BF_AGES=[16,24.5,40.5,55]
BF_MEAN={'cis_man':[23.5,25.5,27.8,27.9],'cis_woman':[34.7,36.7,38.9,40.3]}
BF={'cis_man':[21.1,25.0,27.6,28.1],'cis_woman':[34.1,37.5,39.6,41.3]}
BF25={'cis_man':[17.3,19.8,24.3,24.5],'cis_woman':[29.8,31.0,35.1,36.8]}
BF75={'cis_man':[28.5,31.0,31.3,31.2],'cis_woman':[39.8,41.8,43.4,44.3]}
def dxa_band(age):
    return 0 if age<19 else 1 if age<31 else 2 if age<51 else 3

KEYS=['height_cm','weight_kg','waist_nhanes','hip']
def population_reference(cohort,age,interpolate=False):
    if cohort not in BF: raise ValueError('NHANES does not identify a transgender cohort; use trans reference separately.')
    if not 16<=age<80:raise ValueError('reference age range 16–79')
    arr,l,u=(MALE,M25,M75) if cohort=='cis_man' else (FEMALE,F25,F75)
    i=0 if age<18 else 1 if age<20 else min(7,2+int((age-20)//10))
    val=lambda a: np.array([np.interp(age,AGES,a[:,j]) for j in range(4)]) if interpolate else a[i]
    return {'cohort':cohort,'age_years':age,'age_band':['16–17','18–19','20–29','30–39','40–49','50–59','60–69','70–79'][i], 'median':dict(zip(KEYS,val(arr).tolist())), 'p25':dict(zip(KEYS,val(l).tolist())), 'p75':dict(zip(KEYS,val(u).tolist())), 'fat_pct_group_mean':BF_MEAN[cohort][dxa_band(age)] if age<60 else None,'fat_pct_group_median':BF[cohort][dxa_band(age)] if age<60 else None,'fat_pct_group_iqr':[BF25[cohort][dxa_band(age)],BF75[cohort][dxa_band(age)]] if age<60 else None, 'note':'NHANES sex categories, proxy for cis; marginal cross-sectional references, not paired observations or growth trajectories. DXA marginal age means and percentiles from a separate survey.'}

def adolescent_reference(cohort,age):
    if not 16<=age<18:raise ValueError('adolescent reference ages 16–17')
    if cohort in BF:return population_reference(cohort,age)
    if cohort!='trans_woman':raise ValueError('unknown cohort')
    return {'cohort':cohort,'age_years':age,'median':None,'observed_history_cohorts':{'Boogers_2024':{'n_trans_girls':168,'suppression_36_months_lean_z_change':[-1.13,-1.29,-.98],'suppression_36_months_fat_z_change':[1.06,.90,1.23],'gaht_12_months_lean_z_change':[-.19,-.36,-.03],'gaht_36_months_fat_z_change':[-.02,-.20,.16],'gaht_36_months_fat_pct_mean_sd':[29.4,8.4],'gaht_36_months_bmi_mean_se':[22.3,.4],'source':'https://doi.org/10.1210/clinem/dgad750','note':'Group outcomes after prior suppression; z scores relative to sex registered at birth; first value is mean change, followed by 95% CI. Not a forecast at age 16.'}},'comparison_references':{k:population_reference(k,age) for k in BF},'required_history':['measured stature and weight','pubertal stage and skeletal maturity if clinically available','timing of any puberty suppression','timing of GAHT','serial growth and DXA if available'],'note':'No representative trans adolescent medians or validated joint individual trajectories. Do not substitute adult GAHT or adult weight-loss model. Natural maturation, suppression, estradiol and growth are separate processes. Observed adolescent group data support separate history strata, not interpolation from adults.'}


def observed_growth(records):
    """Descriptive growth velocity from measured heights. Does not predict future adult height."""
    records=sorted(records,key=lambda r:r['age_years'])
    if not records or any(not 16<=float(r['age_years'])<=22 for r in records):raise ValueError('Measured youth growth ages 16–22 only')
    out=[]
    for r in records:
        h=float(r['height_cm']); a=float(r['age_years'])
        if not np.isfinite(h) or not 100<h<230:raise ValueError('invalid height')
        out.append({'age_years':a,'height_cm':h})
    for i in range(1,len(out)):
        dt=out[i]['age_years']-out[i-1]['age_years']
        if dt<=0:raise ValueError('distinct dates required')
        out[i]['observed_height_velocity_cm_per_year']=(out[i]['height_cm']-out[i-1]['height_cm'])/dt
        if dt<.25:out[i]['warning']='Short interval; measurement error can dominate annualized velocity.'
    return out
