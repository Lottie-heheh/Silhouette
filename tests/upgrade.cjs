/* Only pass trusted Silhouette HTML releases. Demo input stays in memory. */
const fs = require("node:fs"), assert = require("node:assert/strict");
const read = file => {
  const html = fs.readFileSync(file, "utf8");
  const part = id => html.split('id="'+id+'">')[1].split('</script>')[0];
  const src = part("offline-app");
  const api = Function("document","URL","setTimeout",
    src.slice(src.indexOf("const blank ="),src.indexOf("const guide ="))+
    "\nreturn {demo,validate,exportData}")(
      {body:{append(){}},createElement:()=>({click(){},remove(){}})},
      {createObjectURL:blob=>{api.out=blob;return 'blob:local'}},()=>{});
  api.meta=JSON.parse(part("offline-meta"));
  return api;
};
(async()=>{
  const [current,...previous]=process.argv.slice(2);
  assert.ok(current && previous.length,"node tests/upgrade.cjs docs/index.html <old HTML> ...");
  const cur=read(current);
  for(const name of previous){
    const old=read(name), d=old.demo();
    delete d.example;
    d.visits[0].sigma={waist:.9};
    d.profile.forecastOrigin=d.visits[1].date;
    d.savedScenarios=[{name:"Тест",settings:{...d.scenario,weightSchedule:[{month:2,weight:74}],trainingSchedule:[{month:4,rate:.4}]}}];
    d.visitFields=Object.keys(old.meta).filter(k=>old.meta[k].sigma);
    old.exportData(d);
    const copied=JSON.parse(await old.out.text());
    assert.deepEqual(copied,d);
    const original=old.validate(copied,old.meta);
    const upgraded=cur.validate(JSON.parse(await old.out.text()),cur.meta);
    for(const k of ["profile","visitFields"]) assert.deepEqual(upgraded[k],original[k]);
    assert.equal(upgraded.visits.length,original.visits.length);
    original.visits.forEach((v,i)=>{for(const k of Object.keys(v))assert.deepEqual(upgraded.visits[i][k],v[k],k);});
    function checkPlan(before,after){
      for(const [k,v] of Object.entries(before)){
        const disabledLegacyZero=!("progesteroneStartMonth" in before)&&
          before.progesterone===false&&k==="progesteronePct"&&v===0;
        if(disabledLegacyZero){
          assert.equal(after.progesterone,false);
          assert.equal(after.progesteronePct,16.5);
        } else assert.deepEqual(after[k],v,k);
      }
    }
    checkPlan(original.scenario,upgraded.scenario);
    if(!("progesteroneStartMonth" in original.scenario)){
      for(const pct of [0,12]){
        const test=structuredClone(d);
        Object.assign(test.scenario,{progesterone:true,progesteronePct:pct});
        const migrated=cur.validate(test,cur.meta).scenario;
        assert.equal(migrated.progesterone,true);
        assert.equal(migrated.progesteronePct,pct);
        if(pct)assert.equal(migrated.progesteroneBasis,"plateau");
      }
    }
    assert.equal(upgraded.savedScenarios[0].name,"Тест");
    checkPlan(original.savedScenarios[0].settings,upgraded.savedScenarios[0].settings);
    cur.exportData(upgraded);
    assert.deepEqual(cur.validate(JSON.parse(await cur.out.text()),cur.meta),upgraded);
    console.log("PASS",name,"→ updated journal → JSON");
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
