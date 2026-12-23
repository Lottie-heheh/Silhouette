/* Exercise the embedded WebAssembly using the browser-worker branch of Pyodide. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const {webcrypto} = require("node:crypto");

const html = fs.readFileSync(process.argv[2],"utf8");
const fixture = process.argv[3] && JSON.parse(fs.readFileSync(process.argv[3],"utf8"));
function embedded(id) {
  const match = html.match(new RegExp('<script[^>]*id="'+id+'">([\\s\\S]*?)</script>'));
  assert.ok(match,id);
  return match[1];
}
const messages = [];
const context = vm.createContext({
  console, Blob, Response, Headers, Request, ReadableStream, DecompressionStream,
  URL, TextEncoder, TextDecoder, setTimeout, clearTimeout, queueMicrotask, atob, btoa,
  structuredClone, AbortSignal, AbortController, DOMException, crypto:webcrypto, performance, location:new URL("blob:https://example.invalid/worker"),
  navigator:{userAgent:"Chrome",hardwareConcurrency:4},
  postMessage: result=>messages.push(result),
  importScripts: url=>{ throw new Error("Unexpected script request: " + url); }
}, {codeGeneration:{strings:false,wasm:true}});
context.self = context;
const code=embedded("offline-worker").replace('return json.dumps(forecast(json.loads(serialized)),',
 'import forecast as engine\n        payload=json.loads(serialized)\n        engine.SEED=payload.pop("trial_seed",45)\n        return json.dumps(forecast(payload),');
assert.ok(code.includes("engine.SEED"));
vm.runInContext(code, context, {filename:"release-worker.js"});
const assets = JSON.parse(embedded("offline-assets"));
async function suite(run,log){
 const require=(ok,label)=>{if(!ok)throw Error(label)};
 const keys='weight_kg fat_kg lean_kg fat_pct waist hip wh_ratio bust underbust breast_difference breast_volume_ml'.split(' ');
 const examples=[
   [22,162,54,{waist:73,hip:92,bust:86,underbust:78,abdomen:80,shoulder_girth:97,shoulder_width:41}],
   [29,179,75,{waist:84,hip:99,bust:94,underbust:89}],
   [39,187,94,{waist:94,hip:108,bust:105,underbust:97}]];
 let runs=0;
 const diff=(a,b)=>Math.abs(a-b)<1e-6;
 for(const [age,height,w,obs] of examples){
   const date='2026-01-01',profile={age,height,referenceWeight:w,referenceDate:date,hrtDate:date};
   const visits=[{date,weight:w,obs}];
   async function trial(scenario={},extra={},seed=45){
     const result=await run({profile,visits,keys,scenario:{horizon:24,trainingRate:0,...scenario},...extra},seed);
     runs++;
     for(const [key,c] of Object.entries(result.contributions63)){
        const d=result.points.at(-1).values[key][1]-result.points[0].values[key][1];
        require(diff(Object.values(c.terms).reduce((a,b)=>a+b,0),d),'accounting '+key);
     }
     const series=result.points.map(p=>{
       const v={};
       for(const key of extra.keys||keys){
         const q=p.values[key];
         require(q?.length===3 && q.every(Number.isFinite) && q[0]<=q[1] && q[1]<=q[2],key+' quantiles');
         v[key]=q[1]
       }
       if(!extra.keys){
         require(diff(v.fat_kg+v.lean_kg,v.weight_kg)&&diff(v.fat_pct,100*v.fat_kg/v.weight_kg),'mass');
         require(diff(v.bust-v.underbust,v.breast_difference)&&diff(v.wh_ratio,v.waist/v.hip),'derived');
         require(v.fat_pct>0&&v.fat_pct<100&&v.waist>0&&v.hip>0,'range')
       }
       return v
     });
     require(series.length>=13,'grid');
     return series
   }
   const base=await trial(),last=base.at(-1),first=base[0];
   require(diff(first.waist,obs.waist)&&diff(first.hip,obs.hip),'initial tape');
   require(base.every(p=>diff(p.weight_kg,w)),'stable');
   const prog={progesterone:true,progesteronePct:30};
   const on=await trial(prog),off=await trial({...prog,progesteronePct:0});
   require(on.slice(0,9).every((p,i)=>diff(p.bust,base[i].bust)),'early onset');
   require(diff(off.at(-1).bust,last.bust)&&on.at(-1).bust>last.bust&&on.at(-1).breast_volume_ml>last.breast_volume_ml,'scenario');
   require(diff((await trial(prog,{keys:['bust']})).at(-1).bust,on.at(-1).bust),'metric selection');
   const stopped=await trial({...prog,continueHrt:false});
   require(diff(stopped[0].bust,stopped.at(-1).bust),'no exposure');
   const up=(await trial({weightMode:'target',targetWeight:w+4})).at(-1);
   const down=(await trial({weightMode:'target',targetWeight:w-4})).at(-1);
   require(down.waist<last.waist&&last.waist<up.waist,'weight direction');
   const path=await trial({weightMode:'schedule',weightSchedule:[{month:6,weight:w+2},{month:18,weight:w-2}],trainingSchedule:[{month:8,rate:.6},{month:15,rate:.2}]});
   require(diff(path[3].weight_kg,w+2)&&diff(path.at(-1).weight_kg,w-2),'schedule');
   const t=(await trial({trainingRate:.55})).at(-1);
   const low=(await trial({trainingRate:.55,futureFocus:'lower'})).at(-1);
   require(low.hip>t.hip&&low.fat_pct>t.fat_pct,'training');
   const multi=[...visits,{date:'2026-04-01',weight:w,obs:{hip:obs.hip+1}},{date:'2026-05-01',weight:w+1,obs:{}}];
   const timed=await trial({weightMode:'model'},{visits:multi});
   require(diff(timed[0].weight_kg,w+1)&&Math.abs(timed[1].weight_kg-w-1)<2,'weight anchor');
   const trend=await trial({horizon:12},{visits:multi.slice(0,2)});
   require(trend[1].hip>trend[0].hip,'recent trajectory');
   if(height===179){
     const spatial=await trial({spatial:'neutral'});
     require(diff(spatial[0].hip,obs.hip),'spatial');
     require(spatial.every((v,i)=>diff(v.waist,base[i].waist)&&diff(v.hip,base[i].hip)),'neutral geometry');
     const areas=await trial({},{keys:['hip_total_cm2','hip_sat_cm2','hip_muscle_cm2','hip_other_cm2','hip_breadth','buttock_depth','waist_vat_cm2','abdomen_sat_cm2']});
     require(areas.every(v=>v.hip_total_cm2>v.hip_muscle_cm2 && v.hip_breadth>0 && v.buttock_depth>0 && v.waist_vat_cm2>0),'local sections');
     const hid=await trial({},{profile:{...profile,forecastOrigin:date},visits:multi});
     require(diff(hid.at(-1).waist,last.waist)&&diff(hid.at(-1).hip,last.hip),'future leakage');
     const proxy=await trial({},{profile:{...profile,referenceWeight:null}});
     require(diff(proxy.at(-1).fat_pct,last.fat_pct),'reference weight');
     const gap=await trial({horizon:12},{visits:[...visits,{date:'2026-01-09',weight:w,obs:{hip:obs.hip+2}}]});
     require(Math.abs(gap[1].hip-gap[0].hip)<1,'short interval');
     const dxa=await trial({},{visits:[{date,weight:w,obs:{fat_pct:25,waist:obs.waist}}]});
     require(Math.abs(dxa[0].fat_pct-25)<5,'direct composition');
   }
   const seedResults=[base[6]];
   for(const seed of [11,21,31,41,51])seedResults.push((await trial({},{},seed))[6]);
   const spread=k=>Math.max(...seedResults.map(p=>p[k]))-Math.min(...seedResults.map(p=>p[k]));
   log(height+' см, '+w+' кг · 0 → 12 мес. '+['fat_pct','waist','hip','bust'].map(k=>k+' '+first[k].toFixed(2)+' → '+base[6][k].toFixed(2)).join('  '));
   log('Размах по 6 выборкам, п.п. и см · '+spread('fat_pct').toFixed(2)+' / '+spread('waist').toFixed(2));
   require(spread('fat_pct')<3 && spread('waist')<2,'unstable ensemble')
 }
 log('Проверено сценариев · '+runs)
}


(async()=>{
  await context.onmessage({data:{assets}});
  assert.equal(messages[0]?.ready,true,JSON.stringify(messages[0]));
  const run=async (o,seed)=>{
    await context.onmessage({data:{id:messages.length,body:JSON.stringify({...o,trial_seed:seed})}});
    const msg=messages.at(-1);
    assert.equal(msg.status,200,JSON.stringify(msg.value.error));
    return msg.value;
  };
  const rawApp=embedded("offline-app");
  const check62=rawApp.slice(rawApp.indexOf('async function evaluate62'),rawApp.indexOf('function showForecast()'));
  const api62=Function('pick','fmt',check62+'\nreturn {evaluate62,renderTiming62}')((a,b)=>a,n=>String(n));
  const records=fixture||{profile:{referenceDate:"2025-01-01",hrtDate:"2025-01-01",referenceWeight:75,age:26,height:178},scenario:{},visits:['01-01','02-05','03-30'].map((m,i)=>({date:'2025-'+m,weight:75,obs:{bust:90+i,underbust:85}}))};
  const subset=records.visits.filter(v=>v.obs.bust!=null&&v.obs.underbust!=null).map(v=>({date:v.date,mid:v.obs.bust-v.obs.underbust}));
  const k62="breast_difference";
  const f62=await run({...records,keys:[k62,"bust","underbust","breast_volume_ml"]},45);
  const panel=api62.renderTiming62(f62.timing62);
  assert.ok(!/NaN|undefined|Infinity/.test(panel)&&panel.includes('90%')&&panel.split('<svg').length===3);
  assert.ok(f62.timing62.pairs===subset.length);
  const errors=await api62.evaluate62(records,subset,k62,{aborted:false},(i,n)=>{},async (v,_,keys)=>{
    assert.ok(v.visits.length<records.visits.length);
    return await run({...v,keys},45);
  });
  const n62=Math.min(13,subset.length);
  assert.equal(errors.length,n62*(n62-1)/2);
  console.log("Timing panel and replay passed",errors.length);
  if(fixture){
    for(const group of [errors.filter(x=>x.next),errors.filter(x=>x.days>=30),errors]){
      console.log(group.length,...['error','baseline'].map(k=>group.reduce((s,x)=>s+Math.abs(x[k]),0)/group.length));
    }
    for(const key of ['difference','volume']){
      const {path,...rest}=f62.timing62[key];console.log(key,JSON.stringify(rest));
    }
    console.log(JSON.stringify(f62.points.at(-1)));
    return;
  }
  const direct=await run({...records,scenario:{...records.scenario,tapeMode:'mechanistic'},keys:['waist','hip','bust']},45);
  for(const key of ['waist','hip']){
    assert.ok(Math.abs(direct.contributions63[key].terms.calibration)<1e-8);
    assert.ok(!('journal' in direct.contributions63[key].terms));
  }
  for(const en of [false,true]){
    const label=JSON.parse(embedded(en?"offline-meta-en":"offline-meta"));
    const render=Function('pick','fmt','meta','fmtUnits','acc',check62+'\nreturn renderTissues63')((a,b)=>en?b:a,n=>String(n),label,k=>label[k].unit,s=>s);
    for(const k of ['waist','hip','bust']){
        const html=render(direct.contributions63[k],k);
        assert.ok(html.includes('component63')&&!/NaN|undefined|Infinity/.test(html));
        if(en)assert.ok(!/[А-Яа-яЁё]/u.test(html));
    }
  }
  console.log('PASS tissue-only mode and both contribution panels');
  await suite(run,console.log);
  for(const en of [false,true]){
  const raw=embedded("offline-app");
  const source=en?raw.slice(raw.indexOf('} else {\n',raw.indexOf('Не удалось открыть модель. Обнови страницу'))):raw;
  const piece=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);assert.ok(i>=0&&j>i,a);return source.slice(i,j)};
  const check=piece("const INDEX_METHODS","async function renderScore")+piece('const time = date','function plotBase7')+piece('const blank =','const guide =')+piece('const tabs =','const statusElement')+piece('function hero(', 'function route()')+piece("function renderProfile()", "function demoBanner()")+piece('const FORECAST_INDICES','function renderForecast(){')+piece('function keysForForecast','async function loadScoreReference');
  const ref=JSON.parse(embedded("offline-score-reference"));
  const meta=JSON.parse(embedded(en?"offline-meta-en":"offline-meta"));
  const api=Function("reference","meta","englishRelease",check+'\nconst loadScoreReference=async()=>reference;const data=demo(),metric="visual";for(const [k,label] of Object.entries(FORECAST_INDICES))meta[k]={label,group:"Индексы"};return {addIndices,makeIndexSet,demo,INDEX_KEYS,INDEX_METHODS,FORECAST_INDICES,forecastGroups,renderProfile,validate,keysForForecast,scoreDensityPlot,scoreCopy,interpolateScore};')(ref,meta,en);
  const fields=[...api.renderProfile().matchAll(/name="(.*?)"/g)].map(m=>m[1]);
  for(const name of ["referenceDate","age","height","referenceWeight","forecastOrigin","hrtDate","continueHrt","progesterone","progesteroneStartMonth","progesteronePct","weightMode","targetWeight","neverTrained","trainingDate","trainingFocus","pastTrainingRate","futureFocus","trainingRate"]) assert.equal(fields.filter(n=>n===name).length,1,name);
  const groups=api.forecastGroups(); console.log(Object.keys(groups))
  assert.ok(groups[en?"Overview":"Основные"].includes("shoulder_girth")&&groups[en?"Overview":"Основные"].includes("shoulder_width"));
  assert.equal(groups[en?"Indices":"Индексы"].length,1);
  assert.equal(new Set(Object.values(groups).flat()).size,Object.keys(meta).filter(k=>meta[k].group!==(en?"Spatial model":"Пространственная модель")).length);
  const keys=api.keysForForecast().filter(k=>!api.FORECAST_INDICES[k]);
  const data=api.validate(JSON.parse(JSON.stringify(api.demo())),meta);
  assert.equal(data.visits.length,4);
  if(!en){
    const past=structuredClone(data);
    past.profile.trainingDate=past.profile.referenceDate;
    past.visits.at(-1).trainingMonths=4;
    const history=async (profile,trainingRate,visits=past.visits)=>run({
      profile,visits,keys:["hip","waist"],scenario:{...past.scenario,trainingRate,horizon:6}
    },45);
    const off={...past.profile,neverTrained:true};
    const zero=await history(off,0);
    assert.ok(zero.points.every(p=>p.trainingMonths===0));
    const future=await history(off,.5);
    assert.equal(future.trainingMonths,0);
    assert.ok(Math.abs(future.points.at(-1).trainingMonths-3)<.03);
    assert.equal((await history(past.profile,0)).trainingMonths,4);
    assert.equal((await history({...off,trainingDate:"2024-01-01"},0,[])).trainingMonths,0);
    const futureOnly=await history({...off,trainingDate:"2027-07-01"},.5);
    assert.equal(futureOnly.points.at(-1).trainingMonths,future.points.at(-1).trainingMonths);
    console.log("PASS no prior training, explicit months, date, empty history, future training and restoration");
    const base=data.visits.at(-1).weight;
    const sc={...data.scenario,weightMode:"target",targetWeight:base-6,planMonths:12,trainingRate:.55,progesterone:true,progesteroneStartMonth:9};
    for (const horizon of [3,12,24]){
      const f=await run({...data,scenario:{...sc,horizon},keys},45);
      const end=f.points.at(-1);
      assert.ok(Math.abs(end.values.weight_kg[1]-(base-6*Math.min(1,horizon/12)))<1e-6);
      if(horizon===24){const after=f.points.filter(p=>Date.parse(p.date)-Date.parse(f.origin)>=365*86400000); assert.ok(after.length>=7&&after.every(p=>Math.abs(p.values.weight_kg[1]-(base-6))<1e-6));}
      const quick=await run({...data,scenario:{...sc,horizon,endpointsOnly:true},keys},45);
      assert.deepEqual(quick.points.at(-1).values,end.values);
      const a=api.makeIndexSet(ref,f,data,true).visual.points.at(-1).mid;
      const b=api.makeIndexSet(ref,quick,data,true).visual.points.at(-1).mid;
      assert.ok(Math.abs(a-b)<1e-8);
    }
    console.log("PASS independent plan duration and endpoint scores");
  }
  for(const mode of [0,1,2,3]){
    if(mode===1){data.profile.forecastOrigin=data.visits[1].date;data.scenario.weightMode="target";data.scenario.targetWeight=82;data.scenario.trainingRate=.7;}
    if(mode===2){data.profile.forecastOrigin="";data.scenario.futureFocus="lower";data.scenario.weightMode="stable";Object.assign(data.visits[3].obs,{shoulder_girth:109,hip_breadth:35,chest_breadth:31,sitting_height:90});}
    if(mode===3){data.visits=[];data.scenario.horizon=1;}
    const f=await run({...data,keys},45);
    await api.addIndices(f,data);
    for(const k of Object.keys(api.FORECAST_INDICES)) assert.ok(f.points.every(p=>Number.isFinite(p.values[k][1])),k);
    const fromScore=await run({...data,keys:[...new Set([...api.INDEX_KEYS,...Object.values(ref).flatMap(r=>r.keys)])]},45);
    {
      const set=api.makeIndexSet(ref,fromScore,data);
      for(const k of Object.keys(api.INDEX_METHODS)){
        assert.equal(set[k].points.length,f.points.length,k);
        const fit=set[k].fit();
        fit.distributions.forEach((g,i)=>assert.ok(Math.abs(g.rows.reduce((s,r)=>s+r.score*r.weight,0)-(2*i-1))<1e-8));
        const svg=api.scoreDensityPlot(fit,set[k].points[0].mid,set[k].points,api.scoreCopy[en?"en":"ru"]);
        assert.ok(!/NaN|Infinity|undefined/.test(svg));
        set[k].points.forEach((p,i)=>assert.ok(Math.abs(f.points[i].values[k][1]-p.mid)<1e-9,k));
      }
      set.visual.points.forEach(({mid,parts})=>assert.ok(Math.abs(mid-parts.reduce((a,b)=>a+b,0))<1e-10));
    }
    console.log("OK",en?"en":"ru",mode, f.points.length);
  }
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
