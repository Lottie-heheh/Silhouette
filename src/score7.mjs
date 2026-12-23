// Silhouette 7.0. Same model for every screen, date, locale and weight scenario.
const INDEX_METHODS={visual:"Score"};
const SCORE_TERMS=[
  {num:"waist",den:"hip",weight:.40},
  {num:"shoulder_girth",den:"hip",weight:.18},
  {num:"bust",den:"underbust",weight:.42}
];
const INDEX_KEYS=[...new Set(SCORE_TERMS.flatMap(t=>[t.num,t.den]))];
const scoreMemo=new WeakMap();
const indexMean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const scoreCurve=z=>.8*Math.tanh(z)+.2*z;
function scoreScale(groups){
  const [a,b]=groups.map(indexMean);
  if(!Number.isFinite(b-a)||Math.abs(b-a)<1e-10) throw Error("Score · ANSUR I");
  return x=>(2*x-a-b)/(b-a);
}
function indexCalibration(ref){
  if(scoreMemo.has(ref))return scoreMemo.get(ref);
  // ref rows start with a row identifier. Both group means receive equal weight.
  const input=ref.groups.map(g=>g.map(row=>Object.fromEntries(INDEX_KEYS.map(k=>[k,row[1+ref.keys.indexOf(k)]]))));
  const terms=SCORE_TERMS.map(({num,den,weight})=>{
    const logRatio=x=>Math.log(x[num]/x[den]);
    const ratios=input.map(g=>g.map(logRatio));
    const z=scoreScale(ratios);
    const curve=v=>scoreCurve(z(v));
    // Re-anchor each term after saturation so its group gap is exactly 2*weight.
    const normalize=scoreScale(ratios.map(g=>g.map(curve)));
    return x=>weight*normalize(curve(logRatio(x)));
  });
  function project(x){
    if(!INDEX_KEYS.every(k=>Number.isFinite(x[k])&&x[k]>0))return null;
    const parts=terms.map(f=>f(x));
    return {parts,mid:parts.reduce((s,v)=>s+v,0)};
  }
  let distributions;
  function fit(){
    distributions??=input.map(g=>{
      const values=g.map(x=>project(x).mid),mu=indexMean(values);
      const sd=Math.sqrt(indexMean(values.map(v=>(v-mu)**2)));
      const rows=values.map(score=>({score,weight:1/g.length})).sort((a,b)=>a.score-b.score);
      return {count:g.length,rows,sd,density:empiricalDensity(rows,sd,g.length)};
    });
    return {distributions};
  }
  const cal={project,fit};
  scoreMemo.set(ref,cal);
  return cal;
}
function makeIndexSet(reference,forecast,person){
  const cal=indexCalibration(reference.ansur1);
  const visits=person.visits.filter(v=>v.date<=forecast.origin).sort((a,b)=>a.date.localeCompare(b.date));
  const last=Object.fromEntries(INDEX_KEYS.map(k=>[k,visits.findLast(v=>v.obs?.[k]>0)?.obs[k]]));
  const needed=new Set(INDEX_KEYS.filter(k=>!last[k]));
  const points=forecast.points.map(({date,values})=>{
    const row={};
    for(const k of INDEX_KEYS){
      const v=values[k]?.[1];
      if(!(Number.isFinite(v)&&v>0))needed.add(k);
      row[k]=Number.isFinite(v)&&v>0?v:last[k];
    }
    const value=cal.project(row);
    return value?{date,...value}:null;
  });
  return {needed:[...needed],visual:{points:points.every(Boolean)?points:[],fit:cal.fit}};
}
