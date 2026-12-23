const fs=require("node:fs"),assert=require("node:assert/strict");
const html=fs.readFileSync(process.argv[2]||"docs/index.html","utf8");
const part=id=>html.split('id="'+id+'">')[1].split('</script>')[0];
const ref=JSON.parse(part("offline-score-reference"));
const source=fs.readFileSync("src/score7.mjs","utf8");
assert.equal(part("offline-app").split(source).length,3);
const {indexCalibration,scoreCurve,makeIndexSet,SCORE_TERMS}=Function(source+";return {indexCalibration,scoreCurve,makeIndexSet,SCORE_TERMS}")();
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,[a,b]);
const cal=indexCalibration(ref.ansur1);
assert.deepEqual(SCORE_TERMS.map(t=>t.weight),[.40,.18,.42]);
const sample={waist:79,hip:99,shoulder_girth:107,bust:96,underbust:83};
const score=x=>cal.project({...sample,...x}).mid;
for(const [k,sign] of Object.entries({waist:-1,hip:1,shoulder_girth:-1,bust:1,underbust:-1})){
  assert.ok((score({[k]:sample[k]+1})-score({}))*sign>0);
  assert.equal(cal.project({...sample,[k]:0}),null);
}
close(score({}),score({weight_kg:92,shoulder_width:41}));
close(score({}),score(Object.fromEntries(Object.entries(sample).map(([k,v])=>[k,v*10]))));
close(scoreCurve(1),.8*Math.tanh(1)+.2);
assert.ok(scoreCurve(3)-scoreCurve(2)<scoreCurve(1)-scoreCurve(0));
assert.ok(scoreCurve(6)>scoreCurve(5));
ref.ansur1.groups.forEach((g,i)=>{
  const sums=[0,0,0];
  for(const row of g){
    const x=Object.fromEntries(ref.ansur1.keys.map((k,j)=>[k,row[j+1]]));
    const {parts,mid}=cal.project(x);
    close(parts.reduce((a,b)=>a+b),mid);
    parts.forEach((v,j)=>sums[j]+=v/g.length);
  }
  sums.forEach((v,j)=>close(v,(2*i-1)*SCORE_TERMS[j].weight));
});
const origin='2026-03-01';
const f={origin,points:[{date:origin,values:Object.fromEntries(Object.entries(sample).map(([k,v])=>[k,[null,v,null]]))}]};
const future={date:'2026-03-02',obs:{bust:122}};
const get=visits=>makeIndexSet(ref,f,{visits}).visual.points;
close(get([])[0].mid,score({}));
delete f.points[0].values.bust;
assert.deepEqual(get([future]),[]);
close(get([{date:origin,obs:{bust:96}},future])[0].mid,score({}));
console.log("PASS Score 7.0 · 3,981 rows, components, scale, saturation, dates and missing values");
