const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync(process.argv[2],"utf8");
const app = html.match(/<script type="module" id="offline-app">([\s\S]*?)<\/script>/)[1];
const enMeta = JSON.parse(html.match(/<script type="application\/json" id="offline-meta-en">([\s\S]*?)<\/script>/)[1]);
const enSources = JSON.parse(html.match(/<script type="application\/json" id="offline-sources-en">([\s\S]*?)<\/script>/)[1]);
const welcome = app.slice(0,app.indexOf("const releaseLanguage = await runWelcome();"));
assert.match(html, /<template id="offline-shell-en">[\s\S]*?Profile & plans/);
assert.match(app,/if \(releaseLanguage === "en"\) \{[\s\S]*?Continue measurement trend/);
assert.match(app,/Intl.NumberFormat\("en-GB"/);
assert.equal(enMeta.bust.label,"Bust");
assert.equal(enMeta.hip.unit,"cm");
assert.ok(!/[А-Яа-яЁё]/u.test(JSON.stringify(enMeta)));
assert.ok(enSources.primary.some(source=>source.title.includes("progesterone")));
assert.ok(!/[А-Яа-яЁё]/u.test(JSON.stringify(enSources.primary)));
const elements = new Map();
for (const id of ["release-welcome","welcome-language","welcome-manifest",
  "welcome-manifest-title","welcome-manifest-text","welcome-back","welcome-continue"]) {
  elements.set(id,{focus(){this.focused=true;},setAttribute(key,value){this[key]=value;}});
}
const modal = elements.get("release-welcome");
modal.showModal = () => {modal.open=true;};
modal.close = () => {modal.open=false;};
const choices = ["ru","en"].map(language=>({dataset:{language},focus(){this.focused=true;}}));
elements.get("welcome-language").querySelectorAll=()=>choices;
const storage = new Map();
const context = vm.createContext({document:{getElementById:id=>elements.get(id)},
  localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,val)=>storage.set(key,val)}});
vm.runInContext(welcome,context);
const title = elements.get("welcome-manifest-title");
const message = elements.get("welcome-manifest-text");
const next = elements.get("welcome-continue");
(async()=>{
  const first = context.runWelcome();
  assert.equal(modal.open,true);
  choices[0].onclick();
  assert.equal(title.textContent,"Манифест");
  assert.ok(message.textContent.startsWith("Дорогие подруги, я создала этот кусок нейрослопа"));
  assert.ok(message.textContent.endsWith("Я старалась, веселитесь"));
  assert.equal(next.textContent,"Продолжить");
  elements.get("welcome-back").onclick();
  choices[1].onclick();
  assert.equal(title.textContent,"Manifesto");
  assert.equal(next.textContent,"Continue");
  assert.match(message.textContent,/AI slop/);
  next.onclick();
  assert.equal(await first,"en");
  assert.equal(modal.open,false);
  assert.equal(await context.runWelcome(),"en");
  assert.equal(modal.open,false);
  const reopened = context.runWelcome(true);
  choices[0].onclick();
  next.onclick();
  assert.equal(await reopened,"ru");
  assert.equal(await context.runWelcome(),"ru");
  console.log("Language choice, both manifestos, Continue, subsequent open and translated metadata verified.");
})().catch(error=>{console.error(error);process.exitCode=1;});
