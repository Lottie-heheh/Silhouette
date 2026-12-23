/* Run actual storage, download and import handlers. Synthetic data only.
   DOM, disk and prompts use memory doubles. The normal journal also passes
   through the real embedded forecast worker. Large fixture tests I/O only. */
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const html=fs.readFileSync(process.argv[2]||"docs/index.html","utf8");
const get=id=>html.split('id="'+id+'">')[1].split('</script>')[0];
const script=get('offline-app');
const crypto=require('node:crypto');
assert.ok(html.includes("'sha256-"+crypto.createHash('sha256').update(script).digest('base64')+"'"));
for(const token of ["connect-src 'none'","form-action 'none'","base-uri 'none'","worker-src blob:"])assert.ok(html.includes(token));
assert.ok(!/\b(fetch|sendBeacon|XMLHttpRequest|WebSocket|EventSource)\s*\(/.test(script));
assert.ok(!/<(?:script|iframe|img|link)\b[^>]+(?:src|href)="(?:https?:)?\/\//i.test(html));
let messages=[];
const ctx=vm.createContext({console, Blob, Response, Headers, Request, ReadableStream, DecompressionStream,
  URL, TextEncoder, TextDecoder, setTimeout, clearTimeout, queueMicrotask, atob, btoa,
  structuredClone, AbortSignal, AbortController, DOMException, crypto:crypto.webcrypto, performance,
  location:new URL("blob:https://example.invalid/worker"),navigator:{userAgent:"Chrome",hardwareConcurrency:4},
  postMessage: result=>messages.push(result),importScripts:()=>assert.fail('Remote script')},
  {codeGeneration:{strings:false,wasm:true}});
ctx.self=ctx;
vm.runInContext(get('offline-worker'),ctx);
async function calculate(d){
 await ctx.onmessage({data:{id:messages.length,body:JSON.stringify({...d,keys:['waist','hip']})}});
 const msg=messages.at(-1); if(msg.status!==200)throw Error(msg.value.error);
 assert.ok(Number.isFinite(msg.value.points.at(-1).values.hip[1]));
}
function make(en){
 const meta=JSON.parse(get(en?'offline-meta-en':'offline-meta'));
 const start='const key = "silhouette-anthropometry-v1";';
 const pos=en?script.lastIndexOf(start):script.indexOf(start);
 const code=script.slice(pos,script.indexOf('const guide =',pos))+'\n'+script.slice(script.indexOf('function backup()',pos),script.indexOf('// Shared UI.',pos));
 const state={stored:null,quota:false,yes:true,full:true,click:false};
 const controls={'#import-status':{}};const dialog={querySelector:id=>controls[id]??={},close(){}};
 const localStorage={getItem:()=>state.stored,setItem:(k,v)=>{if(state.quota)throw Error('quota');state.stored=v}};
 const document={body:{append(){}},createElement:()=>({click(){state.click=true;assert.equal(this.download,"silhouette-journal.json")},remove(){}})};
 const url={createObjectURL:b=>{state.blob=b;return 'blob:local'},revokeObjectURL(){}};
 const api=Function("meta","englishRelease","dialog","localStorage","document","URL","setTimeout","confirm","calculate",code+
  '\nlet data=blank(),metric,result,activeScenario;function modal(){} function route(){} function notice(){} backup();return {demo,blank,validate,save,read:()=>load(meta),get:()=>data,set:d=>{data=d}}')(
  meta,en,dialog,localStorage,document,url,()=>{},()=>state.yes,async d=>{if(state.full)await calculate(d)});
 const upload=async file=>{controls['#import-status'].textContent='';await controls['#import'].onchange({target:{files:[file]}});return controls['#import-status'].textContent};
 const download=()=>{state.click=false;controls['#export'].onclick();assert.ok(state.click);assert.equal(state.blob.type,'application/json');return state.blob};
 return {api,state,meta,upload,download};
}
(async()=>{
 await ctx.onmessage({data:{assets:JSON.parse(get('offline-assets'))}});
 assert.equal(messages[0]?.ready,true);
 const ru=make(false),en=make(true);
 for(const [a,b] of [[ru,en],[en,ru]]){
  const d=a.api.demo();delete d.example;d.profile.forecastOrigin=d.visits[2].date;
  const keys=d.visitFields=Object.keys(a.meta).filter(k=>a.meta[k].sigma);assert.equal(keys.length,44);
  d.profile.neverTrained=true;d.profile.trainingDate=d.profile.referenceDate;
  d.visits[0].trainingMonths=2;
  d.scenario.familyShift=.5;
  d.visits[2].repeats={waist:[81,81.1,81.2],hip:[99.1,99.1]};
  const badRepeat=structuredClone(d);
  badRepeat.visits[2].repeats.waist=[1,2];
  assert.throws(()=>a.api.validate(badRepeat,a.meta));
  d.visits[2].sigma={hip:.8};d.visits[1].fields=['hip','waist','hrtMonths'];d.visits[1].hrtMonths=3;
  const old=a.api.demo();
  delete old.scenario.progesteroneStartMonth;delete old.scenario.progesteroneBasis;
  old.scenario.progesteronePct=0;old.scenario.progesterone=false;
  assert.equal(a.api.validate(old,a.meta).scenario.progesteronePct,16.5);
  old.scenario.progesterone=true;assert.equal(a.api.validate(old,a.meta).scenario.progesteronePct,0);
  old.scenario.progesteronePct=23;
  assert.equal(a.api.validate(old,a.meta).scenario.progesteroneBasis,'plateau');
  d.scenario.progesterone=true;d.scenario.progesteroneStartMonth=8.5;d.scenario.progesteronePct=21;
  d.scenario.weightSchedule=[{month:3,weight:75.5}];d.scenario.trainingSchedule=[{month:2,rate:.4}];
  d.savedScenarios=[{name:'План • test 🥂',settings:{...d.scenario,weightMode:"schedule"}}];
  a.api.set(d);const blob=a.download();assert.deepEqual(JSON.parse(await blob.text()),d);
  assert.equal(await b.upload(blob),'');assert.deepEqual(b.api.read(),a.api.validate(d,a.meta));
  assert.deepEqual(b.api.get(),b.api.read());assert.deepEqual(JSON.parse(await b.download().text()),b.api.read());
  assert.equal(b.api.read().profile.neverTrained,true);
  assert.equal(b.api.read().visits[0].trainingMonths,2);
  assert.equal(b.api.read().profile.trainingDate,d.profile.referenceDate);
  const prev=b.state.stored;
  const broken=structuredClone(d);broken.profile.height=500;
  for(const file of [new Blob(['{']),new Blob(['{}']),new Blob([JSON.stringify(broken)]),new Blob([' '.repeat(8*1024*1024+1)])]){
   assert.ok(await b.upload(file));assert.equal(b.state.stored,prev);assert.deepEqual(b.api.get(),JSON.parse(prev));
  }
  b.state.yes=false;await b.upload(new Blob([JSON.stringify(a.api.blank())]));b.state.yes=true;
  b.state.quota=true;assert.ok(await b.upload(new Blob([JSON.stringify(a.api.blank())])));b.state.quota=false;
  assert.equal(b.state.stored,prev);assert.deepEqual(b.api.get(),JSON.parse(prev));
  const large=a.api.blank();large.visits=Array.from({length:400},(_,i)=>({date:new Date(Date.UTC(2020,0,i+1)).toISOString().slice(0,10),weight:80,fields:keys,obs:Object.fromEntries(keys.map(k=>[k,81.25253])),sigma:Object.fromEntries(keys.map(k=>[k,1.2203]))}));
  a.api.set(large);
  for(const file of [a.download(),new Blob([JSON.stringify(large,null,2)])]){
   assert.ok(file.size>1024*1024);assert.equal(await b.upload(file),'');assert.deepEqual(b.api.read(),large);console.log('PASS 400 x 44',file.size);
  }
  console.log('PASS Blob → JSON → import → storage → reload, invalid, cancel and quota');
 }
})().catch(err=>{console.error(err.message.slice(0,300));process.exitCode=1});
