// Run against the actual inlined build. No external modules.
const fs=require("node:fs"), assert=require("node:assert/strict");
const html=fs.readFileSync(process.argv[2]||"docs/index.html","utf8");
const app=html.split('id="offline-app">')[1].split('</script>')[0];
const scopes=app.split("// Shared UI.").slice(1);
assert.equal(scopes.length,2);
for(const source of scopes){
 const cut=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);assert.ok(i>=0&&j>i);return source.slice(i,j)};
 const {suggest7,earlier7}=Function("t7","confirm",
  cut("const date7=","let viewMonths7")+cut("function earlier7","function home7")+
  cut("function suggest7","function wireRepeats7")+";return {suggest7,earlier7}")((a)=>a,()=>false);
 const a={date:"2026-04-01",weight:80},b={date:"2026-04-11",weight:75};
 const rows=[a,{date:"2026-04-03",weight:80,weightSource:"previous"},b];
 assert.equal(suggest7([],"2026-04-03"),null);
 assert.deepEqual(suggest7(rows,"2026-04-05"),{weight:78,source:"between"});
 assert.deepEqual(suggest7(rows,"2026-04-15"),{weight:75,source:"previous"});
 assert.deepEqual(suggest7(rows,"2026-03-31"),{weight:80,source:"next"});
 assert.equal(suggest7([a],a.date),null);
 const profile={age:27,referenceDate:b.date,referenceWeight:b.weight};
 const before={profile,visits:[a]},after=earlier7(before);
 assert.equal(after.visits.length,2);assert.equal(before.visits.length,1);
 assert.equal(after.visits[1].weight,75);assert.equal(after.profile.referenceDate,a.date);
 assert.equal(after.profile.age,27-10/365.25);assert.equal(profile.age,27);
 assert.equal(earlier7({profile,visits:[a,b]}).visits.length,2);
 assert.throws(()=>earlier7({profile,visits:[a,{...b,weight:77}]}));
 assert.throws(()=>earlier7({profile:{...profile,age:18},visits:[a]}));
 assert.ok(source.includes('value="30"')&&source.includes('value="25"'));
}
console.log("PASS bilingual weight interpolation, source isolation, earlier dates and conflict handling");

// A numbered item may have a heading plus several paragraphs in both editions.
// Reserve a gutter on the item, so additional paragraphs remain in normal flow.
const css=html.split('<style>')[1].split('</style>')[0];
const guides=Array.from(app.matchAll(/^const guide = (.*);$/gm),m=>JSON.parse(m[1]));
assert.equal(guides.length,2);
for(const guide of guides){
 const lists=Array.from(guide.matchAll(/<ol class="steps">([\s\S]*?)<\/ol>/g),m=>m[1]);
 assert.equal(lists.length,2);
 for(const list of lists){
  const steps=Array.from(list.matchAll(/<li>([\s\S]*?)<\/li>/g),m=>m[1]);
  assert.ok(steps.length&&steps.some(s=>s.split('<p>').length>2),'Exercise at least one multi-paragraph step per list');
 }
}
assert.match(css,/\.steps\s*>\s*li\s*\{[^}]*padding-inline-start\s*:/);
assert.match(css,/\.steps\s*>\s*li::before\s*\{[^}]*position:\s*absolute/);
assert.doesNotMatch(css,/\.steps\b[^{}]*\{[^}]*grid-row\s*:\s*span\s*\d+/);
console.log("PASS multi-paragraph guides in Russian and English");
