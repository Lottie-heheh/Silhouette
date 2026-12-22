const manifestText = {
  ru: {
    title: "Манифест",
    body: "Дорогие подруги, я создала этот кусок нейрослопа ради того, чтобы была опция посмотреть хоть на какую то модель своего прекрасного будущего как транс женщины, при разной доле стараний и везения, и прикинуть к какому вес-тренировки балансу вам необходимо стремиться. Я не имею представления как работает под капотом данная шайтан статистическая машина, но я старалась собрать как можно больше эмпирики и приблизить структурную модель к современному(и моему) пониманию физиологии. Не воспринимайте медианный прогноз как вашу неотвратимую судьбу, практически невозможно по ограниченному пулу данных дать хороший персонализированный прогноз. Я старалась, веселитесь",
    back: "Выбрать язык",
    next: "Продолжить"
  },
  en: {
    title: "Manifesto",
    body: "Dear friends, I made this piece of AI slop so you could see at least some kind of model of your beautiful future as trans women, with different amounts of effort and luck, and get a rough sense of what balance between weight and training you might want to aim for. I have no idea how this infernal statistics machine works under the hood, but I tried to gather as much empirical evidence as I could and bring the structural model closer to the current (and my own) understanding of physiology. Please don’t take the median forecast as your inevitable fate. With such a limited pool of data, it’s practically impossible to make a good personalized forecast. I tried my best. Have fun!",
    back: "Choose language",
    next: "Continue"
  }
};

async function runWelcome(force = false) {
  const key = "silhouette-release-welcome-v1";
  try {
    const stored = localStorage.getItem(key);
    if (!force && Object.hasOwn(manifestText, stored)) return stored;
  } catch {
    // When browser storage is unavailable, the next opening shows the welcome again.
  }

  const modal = document.getElementById("release-welcome");
  const languagePanel = document.getElementById("welcome-language");
  const textPanel = document.getElementById("welcome-manifest");
  const title = document.getElementById("welcome-manifest-title");
  const body = document.getElementById("welcome-manifest-text");
  const back = document.getElementById("welcome-back");
  const next = document.getElementById("welcome-continue");
  const choices = [...languagePanel.querySelectorAll("[data-language]")];
  languagePanel.hidden = false;
  textPanel.hidden = true;
  modal.setAttribute("aria-labelledby","welcome-language-title");
  let language;
  for (const choice of choices) {
    choice.onclick = () => {
      language = choice.dataset.language;
      const message = manifestText[language];
      textPanel.lang = language;
      title.textContent = message.title;
      body.textContent = message.body;
      back.textContent = message.back;
      next.textContent = message.next;
      languagePanel.hidden = true;
      textPanel.hidden = false;
      modal.setAttribute("aria-labelledby","welcome-manifest-title");
      title.focus();
    };
  }
  back.onclick = () => {
    textPanel.hidden = true;
    languagePanel.hidden = false;
    modal.setAttribute("aria-labelledby","welcome-language-title");
    choices.find(choice=>choice.dataset.language===language).focus();
  };
  modal.oncancel = event => event.preventDefault();
  return new Promise(resolve => {
    next.onclick = () => {
      try { localStorage.setItem(key,language); } catch { /* Continue without storage. */ }
      modal.close();
      resolve(language);
    };
    modal.showModal();
    choices[0].focus();
  });
}

const releaseLanguage = await runWelcome();
document.documentElement.lang = releaseLanguage;

if (releaseLanguage === "en") {
  const shell = document.getElementById("release-app-shell");
  const translated = document.getElementById("offline-shell-en");
  shell.replaceChildren(translated.content.cloneNode(true));
}
const languageButton=document.getElementById("release-language-button");
let unsaved=false;
document.addEventListener("input",event=>{
  if(event.target.closest("#main form, #dialog form"))unsaved=true;
});
document.addEventListener("submit",()=>{unsaved=false;});
window.addEventListener("hashchange",()=>{unsaved=false;});
languageButton.onclick=async()=>{
  if(unsaved&&!confirm(releaseLanguage==="ru"?"При смене языка несохранённые изменения пропадут. Продолжить?":"Switching languages will discard unsaved changes. Continue?"))return;
  const selection=await runWelcome(true);
  if(selection===releaseLanguage)return;
  try {
    if(localStorage.getItem("silhouette-release-welcome-v1")===selection){location.reload();return;}
  } catch {}
  alert(releaseLanguage==="ru"?"Браузер блокирует сохранение языка. Обнови страницу и выбери язык при открытии.":"The browser is blocking saved preferences. Reload and select a language on the welcome screen.");
};

/* Same request contract as the HTTP edition, backed by an offline worker. */
const embedded = id => JSON.parse(document.getElementById(id).textContent);
const englishRelease = releaseLanguage === "en";
const offlineMeta = embedded(englishRelease ? "offline-meta-en" : "offline-meta");
const offlineSources = embedded(englishRelease ? "offline-sources-en" : "offline-sources");
const offlineErrors = englishRelease ? embedded("offline-errors-en") : [];
function localizedError(value) {
  if (!englishRelease || !value.error) return value;
  let error = value.error;
  for (const [source, translated] of offlineErrors) error = error.replaceAll(source,translated);
  if (/[А-Яа-яЁё]/u.test(error)) error = "Check your dates, measurements, and scenario values.";
  return {...value,error};
}
let worker, workerURL, workerFailure, sequence = 0;
const pending = new Map();

function failWorker(message) {
  workerFailure = (englishRelease ? "Could not start the browser calculation: " : "Не удалось запустить расчёт внутри браузера: ") + message;
  worker?.terminate();
  worker = null;
  if (workerURL) URL.revokeObjectURL(workerURL);
  for (const {resolve} of pending.values()) resolve({status:500,value:{error:workerFailure}});
  pending.clear();
}

function startWorker() {
  const tag = document.getElementById("offline-worker");
  const source = new Blob([tag.textContent], {type:"text/javascript"});
  workerURL = URL.createObjectURL(source);
  worker = new Worker(workerURL);
  worker.addEventListener("error", event=>failWorker(event.message || (englishRelease ? "background worker error" : "ошибка фонового процесса")));
  worker.onmessage = ({data}) => {
    if (data.ready) {
      URL.revokeObjectURL(workerURL);
      return;
    }
    if (data.fatal) { failWorker(data.fatal); return; }
    const job = pending.get(data.id);
    pending.delete(data.id);
    if (job) job.resolve(data);
  };
  worker.postMessage({assets:embedded("offline-assets")});
}

function forecastInWorker(body, signal) {
  if (signal?.aborted) return Promise.reject(signal.reason);
  if (!worker && !workerFailure) {
    try { startWorker(); }
    catch (error) { failWorker(error.message); }
  }
  if (workerFailure) return Promise.resolve({status:500,value:{error:workerFailure}});
  const id = ++sequence;
  return new Promise((resolve,reject) => {
    const cancel = () => {
      pending.delete(id);
      reject(signal.reason);
    };
    signal?.addEventListener("abort", cancel, {once:true});
    pending.set(id, {resolve: answer => {
      signal?.removeEventListener("abort", cancel);
      resolve(answer);
    }});
    worker.postMessage({id,body});
  });
}

async function offlineFetch(path, options = {}) {
  if (path === "/score-reference.json") return Response.json(embedded("offline-score-reference"));
  if (path === "/api/meta") return Response.json(offlineMeta);
  if (path === "/sources.json") {
    const docs = embedded("offline-docs");
    return Response.json({...offlineSources, docs:offlineSources.docs.map(([title,url]) => {
      const file = new Blob([docs[url]], {type:"text/plain;charset=utf-8"});
      return [title, URL.createObjectURL(file)];
    })});
  }
  if (path === "/api/forecast" && options.method === "POST") {
    const {status,value} = await forecastInWorker(options.body, options.signal);
    return Response.json(localizedError(value), {status});
  }
  return Response.json({error:englishRelease ? "This resource is unavailable offline." : "Ресурс отсутствует в офлайн-версии."}, {status:404});
}

if(releaseLanguage==="ru"){
const scoreDot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const vector = n => Array(n).fill(0);

function referenceMoments(rows, columns, dimension) {
  const values = rows.filter(row => columns.every(i => Number.isFinite(row[i])))
    .map(row => ({weight: row[0], x: columns.map(i => row[i])}));
  const weight = values.reduce((sum, row) => sum + row.weight, 0);
  const weight2 = values.reduce((sum, row) => sum + row.weight ** 2, 0);
  const effective = weight ** 2 / weight2;
  if (effective <= dimension + 2 || !Number.isFinite(effective)) return null;
  const mean = vector(dimension);
  for (const row of values) row.x.forEach((v, i) => { mean[i] += v * row.weight / weight; });
  const cov = Array.from({length: dimension}, () => vector(dimension));
  for (const row of values) {
    const residual = row.x.map((v, i) => v - mean[i]);
    const factor = row.weight / (weight - weight2 / weight);
    residual.forEach((a, i) => residual.forEach((b, j) => { cov[i][j] += factor * a * b; }));
  }
  return {values, weight, effective, mean, cov};
}

// Solve a symmetric positive definite system by a diagonally scaled Cholesky factorization.
function scoreSolve(cov, rhs) {
  const n = rhs.length;
  const sd = rhs.map((_, i) => Math.sqrt(cov[i][i]));
  const lower = rhs.map(() => vector(n));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      const value = cov[i][j] / (sd[i] * sd[j]) - scoreDot(lower[i], lower[j]);
      if (i === j && !(value > 1e-10)) return null;
      lower[i][j] = i === j ? Math.sqrt(value) : value / lower[j][j];
    }
  }
  const y = vector(n);
  const x = vector(n);
  for (let i = 0; i < n; i++) y[i] = (rhs[i] / sd[i] - scoreDot(lower[i], y)) / lower[i][i];
  for (let i = n - 1; i >= 0; i--) {
    let residual = y[i];
    for (let j = i + 1; j < n; j++) residual -= lower[j][i] * x[j];
    x[i] = residual / lower[i][i];
  }
  return x.map((v, i) => v / sd[i]);
}

function scoreAuc(male, female) {
  let total = 0, strictlyBelow = 0, first = 0;
  for (const row of female) {
    while (first < male.length && male[first].score < row.score) strictlyBelow += male[first++].weight;
    let tied = 0;
    for (let i = first; i < male.length && male[i].score === row.score; i++) tied += male[i].weight;
    total += row.weight * (strictlyBelow + tied / 2);
  }
  return total;
}

function empiricalDensity(rows, deviation, effective) {
  const bandwidth = Math.max(.02, 1.06 * deviation * effective ** -.2);
  const denominator = bandwidth * Math.sqrt(2 * Math.PI);
  return x => rows.reduce((sum, row) =>
    sum + row.weight * Math.exp(-.5 * ((x - row.score) / bandwidth) ** 2), 0) / denominator;
}


// Join already aligned columns from build_score_reference (one row per NHANES participant).
function combineReferences(ref) {
  const keys=[...new Set(Object.values(ref).flatMap(c=>c.keys))];
  const base=ref.nhanes;
  let index=0;
  const groups=base.groups.map(rows=>rows.map(row=>[...row,...base.scanColumns[index++]]));
  if(index!==base.scanColumns.length) throw Error("NHANES record mismatch");
  return {keys, studies:[ref.ansur1,ref.ansur2,{keys:ref.dxa.keys,groups}]};
}

function protocolBlocks(study,fields,controls) {
  const columns=fields.map(k=>study.keys.indexOf(k)+1);
  const controlColumns=controls.map(k=>study.keys.indexOf(k)+1);
  const patterns=new Map();
  study.groups.forEach((rows,sex)=>{
    for (const row of rows) {
      if(!controlColumns.every(i=>i>0 && row[i]>0)) continue;
      const ids=columns.flatMap((col,j)=>col && row[col]>0 ? [j] : []);
      if(!ids.length)continue;
      const key=ids.join(",");
      if(!patterns.has(key))patterns.set(key,{ids,groups:[[],[]]});
      patterns.get(key).groups[sex].push([row[0],...ids.map(j=>Math.log(row[columns[j]])),...controlColumns.map(i=>Math.log(row[i]))]);
    }
  });
  const result=[];
  for(const {ids,groups} of patterns.values()){
    const n=ids.length,size=n+controls.length;
    const raw=groups.map(rows=>referenceMoments(rows,Array.from({length:size},(_,i)=>i+1),size));
    if(raw.includes(null))continue;
    const pooled=raw[0].cov.map((row,i)=>row.map((v,j)=>(v+raw[1].cov[i][j])/2));
    const controlCov=pooled.slice(n).map(row=>row.slice(n));
    const slopes=pooled.slice(0,n).map(row=>scoreSolve(controlCov,row.slice(n)));
    if(slopes.includes(null))continue;
    const residual=x=>slopes.map((beta,i)=>x[i]-scoreDot(beta,x.slice(n)));
    const [a,b]=raw.map(g=>residual(g.mean));
    const mid=a.map((v,i)=>(v+b[i])/2);
    const scale=slopes.map((beta,i)=>Math.sqrt(Math.max(1e-10,pooled[i][i]-scoreDot(beta,pooled[i].slice(n)))));
    const standard=x=>residual(x).map((v,i)=>(v-mid[i])/scale[i]);
    const gap=b.map((v,i)=>(v-a[i])/scale[i]);
    const count=groups[0].length+groups[1].length;
    const samples=raw.map(g=>g.values.map(row=>({x:standard(row.x),weight:row.weight/g.weight})));
    result.push({ids,raw,count,standard,gap,samples});
  }
  return result;
}

// One regularised Fisher direction for the entire reference. Each observation
// contributes only its own measured features. Protocol shares match for both groups.
function fitReferenceScore(cohort,fields,controls) {
  if(!fields.length)return null;
  const studies=cohort.studies||[cohort];
  const blocks=studies.flatMap(s=>protocolBlocks(s,fields,controls));
  const n=fields.length,total=blocks.reduce((sum,b)=>sum+b.count,0);
  if(!total)return null;
  const cov=Array.from({length:n},()=>vector(n)),gap=vector(n);
  for(const block of blocks){
    const {ids,samples}=block;
    block.share=block.count/total;
    ids.forEach((id,i)=>gap[id]+=block.share*block.gap[i]);
    samples.forEach((rows,sex)=>{
      const sign=sex===0?-.5:.5;
      for(const row of rows){
        const w=.5*block.share*row.weight;
        const residual=row.x.map((v,i)=>v-sign*block.gap[i]);
        for(let i=0;i<ids.length;i++){
          const target=cov[ids[i]],factor=residual[i]*w;
          for(let j=0;j<ids.length;j++)target[ids[j]]+=factor*residual[j];
        }
      }
    });
  }
  cov.forEach((row,i)=>row[i]+=.10);
  const direction=scoreSolve(cov,gap);
  if(!direction)return null;
  const distance=scoreDot(direction,gap);
  if(!(distance>=.25))return null;
  const axis=direction.map(v=>2*v/distance);
  const apply=(block,x)=>block.ids.reduce((s,id,i)=>s+axis[id]*x[i],0);
  const project=(x,values)=>{
    if(![...x,...values].every(v=>Number.isFinite(v)&&v>0))return null;
    const logs=values.map(Math.log);
    return blocks.reduce((sum,b)=>sum+b.share*apply(b,b.standard([...b.ids.map(id=>Math.log(x[id])),...logs])),0);
  };
  const distributions=[0,1].map(sex=>{
    const rows=blocks.flatMap(b=>b.samples[sex].map(row=>({
      score:apply(b,row.x),weight:row.weight*b.share
    }))).sort((a,b)=>a.score-b.score);
    const sd=Math.sqrt(rows.reduce((sum,r)=>sum+r.weight*(r.score-(sex?1:-1))**2,0));
    const effective=1/rows.reduce((sum,r)=>sum+r.weight**2,0);
    return {rows,sd,count:rows.length,density:empiricalDensity(rows,sd,effective)};
  });
  const ranges=controls.map((_,j)=>blocks.flatMap(b=>b.raw.map(g=>{
    const values=g.values.map(r=>r.x[b.ids.length+j]);
    return [Math.min(...values),Math.max(...values)];
  })));
  const outside=values=>controls.filter((_,i)=>ranges[i].some(([lo,hi])=>Math.log(values[i])<lo || Math.log(values[i])>hi));
  return {project,distributions,outside,auc:scoreAuc(...distributions.map(g=>g.rows)),
    used:new Set(blocks.flatMap(b=>b.ids.map(i=>fields[i])))};
}

function interpolateScore(points, date) {
  const end = points.findIndex(point => point.date >= date);
  if (end < 0 || !points.length) return null;
  const right = points[end];
  if (right.date === date) return right.mid;
  if (end === 0) return null;
  const left = points[end - 1];
  if (left.mid == null || right.mid == null) return null;
  const t = (Date.parse(date) - Date.parse(left.date)) / (Date.parse(right.date) - Date.parse(left.date));
  return left.mid + t * (right.mid - left.mid);
}



// All five share one set of people. Never reconstruct individual covariance from marginal tables.
const INDEX_METHODS={
  mean4:"Среднее четырёх", silhouette:"Силуэт", extended:"Расширенный силуэт",
  morph:"Морфология · LDA", nonlinear:"Нелинейный индекс"
};
const INDEX_KEYS="height_cm weight_kg age_years bmi bust underbust waist abdomen hip upper_hip shoulder_width shoulder_girth biacromial hip_breadth chest_breadth chest_depth buttock_depth thigh_proximal waist_breadth_navel waist_depth_navel sitting_height wrist".split(" ");
const indexText={
  mean4:"Среднее четырёх новых индексов на общей шкале. Каждый даёт 25%. Исходный score исключён. В расчёт входит экспериментальный нелинейный индекс.",
  silhouette:"Silhouette Score. Талия / ягодицы −40%, обхват плеч / ягодицы −35%, грудь / под грудью +25%. Веса заданы как гипотеза.",
  extended:"Extended Silhouette Score. Талия / ягодицы −30%, ширина плеч / ширина бёдер −25%, грудь / под грудью +20%, под грудью / рост −10%, длина ног / рост +10%, верхние бёдра / талия +5%. Веса заданы как гипотеза.",
  morph:"Morphological Score. Линейный дискриминантный анализ учитывает различия средних и ковариацию мерок внутри групп. По умолчанию поправка удаляет линейную связь с возрастом, ростом и ИМТ.",
  nonlinear:"Nonlinear Perceptual Score. Экспериментальная формула учитывает совместное влияние груди и грудной клетки, плеч и таза. Данных о том, как люди оценивают изображения, в обучении нет."
};
let ldaAdjusted=true, selectedIndex="mean4";
const indexMean=a=>a.reduce((s,v)=>s+v,0)/a.length;
function indexStats(a){
  const mean=indexMean(a);
  return {mean,sd:Math.sqrt(indexMean(a.map(x=>(x-mean)**2)))};
}
function indexRatios(x){
  return [x.waist/x.hip,x.shoulder_girth/x.hip,x.bust/x.underbust,x.shoulder_width/x.hip_breadth,
    x.underbust/x.height_cm,1-x.sitting_height/x.height_cm,x.upper_hip/x.waist,x.chest_breadth/x.height_cm];
}
function indexLda(groups,fields,adjust){
  const controls=adjust?["age_years","height_cm","bmi"]:[];
  const keys=[...controls,...fields], n=controls.length;
  const [a,b]=groups.map(g=>referenceMoments(g.map(x=>[1,...keys.map(k=>x[k])]),keys.map((_,i)=>i+1),keys.length));
  const cov=a.cov.map((row,i)=>row.map((v,j)=>
    (v*(a.weight-1)+b.cov[i][j]*(b.weight-1))/(a.weight+b.weight-2)));
  const cc=cov.slice(0,n).map(row=>row.slice(0,n));
  const slope=fields.map((_,i)=>n?scoreSolve(cc,cov[n+i].slice(0,n)):[]);
  const residual=v=>slope.map((s,i)=>v[i+n]-scoreDot(s,v));
  const within=slope.map((s,i)=>fields.map((_,j)=>
    (cov[n+i][n+j]-scoreDot(s,cov[n+j]))*(i===j?1.01:1)));
  const w=scoreSolve(within,residual(b.mean.map((v,i)=>v-a.mean[i])));
  if(!w) throw Error("Для этих мерок не удалось оценить коэффициенты LDA.");
  return x=>scoreDot(w,residual(keys.map(k=>x[k])));
}
function indexCalibration(ref,fields,adjust,missing=[]){
  const groups=ref.groups.map((g,j)=>g.map((row,i)=>{
    const x=Object.fromEntries(ref.keys.map((k,c)=>[k,row[c+1]]));
    x.age_years=ref.ages[j][i]; x.bmi=x.weight_kg/(x.height_cm/100)**2;
    x.upper_hip=(x.abdomen+x.hip)/2;
    return x;
  }));
  const all=groups.flat();
  // Estimate width elasticities within each group; never use the group label
  // of a user. A common regression intercept is applied to missing widths.
  function widthModel(num,den){
    const log=x=>Math.log(x[den]/x.height_cm),out=x=>Math.log(x[num]/x.height_cm);
    let xy=0,xx=0;
    for(const g of groups){
      const a=indexMean(g.map(log)),b=indexMean(g.map(out));
      for(const row of g){xy+=(log(row)-a)*(out(row)-b);xx+=(log(row)-a)**2;}
    }
    const slope=xy/xx;
    const intercept=indexMean(all.map(row=>out(row)-slope*log(row)));
    return {slope,estimate:x=>x.height_cm*Math.exp(intercept+slope*log(x))};
  }
  const proxy={hip_breadth:widthModel("hip_breadth","hip"),chest_breadth:widthModel("chest_breadth","underbust")};
  const sitting=indexMean(all.map(row=>row.sitting_height/row.height_cm));
  proxy.sitting_height={slope:0,estimate:x=>x.height_cm*sitting};
  for(const k of missing)for(const x of all)x[k]=proxy[k].estimate(x);
  const ratios=all.map(indexRatios);
  const stats=ratios[0].map((_,i)=>indexStats(ratios.map(r=>r[i])));
  const lda=indexLda(groups,fields,adjust);
  function raw(x){
    const [w,s,b,p,u,l,h,c]=indexRatios(x).map((v,i)=>stats[i].sd<1e-8?0:(v-stats[i].mean)/stats[i].sd);
    const t=Math.tanh;
    return {silhouette:-.4*w-.35*s+.25*b,extended:-.3*w-.25*p+.2*b-.1*u+.1*l+.05*h,
      morph:lda(x),nonlinear:-.35*t(w)-.25*t(p)*(1+.12*t(s))+.28*t(b)*(1-.18*t(c))-.12*t(s)};
  }
  const scores=groups.map(g=>g.map(raw));
  const bounds=Object.keys(scores[0][0]).map(k=>[k,...scores.map(g=>indexMean(g.map(x=>x[k])))]);
  function normalize(r){
    const out=Object.fromEntries(bounds.map(([k,a,b])=>[k,(2*r[k]-a-b)/(b-a)]));
    out.mean4=indexMean(Object.values(out));
    return out;
  }
  const normalized=scores.map(g=>g.map(normalize));

  return {normalized,project:x=>normalize(raw(x)),proxy};
}
function makeIndexSet(reference,forecast,person,adjust){
  const ref=reference.ansur1;
  const visits=person.visits.filter(v=>v.date<=forecast.origin).sort((a,b)=>a.date.localeCompare(b.date));
  const last=k=>visits.filter(v=>v.obs?.[k]>0).at(-1);
  const valid=k=>forecast.points.every(p=>p.values[k]?.[1]>0);
  const secondary=["waist_depth_navel","waist_breadth_navel"];
  const fields=ref.keys.filter(k=>["height_cm","weight_kg"].includes(k)?!adjust:
    secondary.includes(k)?!!last(k):valid(k)||!!last(k));

  const proxies={hip_breadth:"hip",chest_breadth:"underbust",sitting_height:"height_cm"};
  const missing=Object.keys(proxies).filter(k=>!valid(k)&&!last(k));
  const cal=indexCalibration(ref,fields,adjust,missing);
  const needed=new Set();
  const timeline=forecast.points.map(p=>{
    const x=Object.fromEntries(INDEX_KEYS.map(k=>[k,p.values[k]?.[1]]));
    x.height_cm ||= person.profile.height;
    x.age_years ||= Number(person.profile.age)+(Date.parse(p.date)-Date.parse(person.profile.referenceDate))/31557600000;
    x.bmi=x.weight_kg/(x.height_cm/100)**2;
    for(const k of ref.keys){
      if(valid(k)||proxies[k]) continue;
      if(last(k)) x[k]=last(k).obs[k];
    }
    for(const [k,base] of Object.entries(proxies)){
      if(valid(k)) continue;
      const v=last(k);
      if(!v){needed.add(k);x[k]=cal.proxy[k].estimate(x);}
      else if(k==="sitting_height") x[k]=v.obs[k];
      else x[k]=v.obs[k]*(x[base]/(v.obs[base]||forecast.points[0].values[base][1]))**cal.proxy[k].slope;
    }
    if(!last("upper_hip")||!x.upper_hip){x.upper_hip=(x.hip+x.abdomen)/2;needed.add("upper_hip");}
    return {date:p.date,scores:cal.project(x)};
  });
  const result={fields,needed:[...needed],elasticity:cal.proxy.hip_breadth.slope};
  for(const k of Object.keys(INDEX_METHODS)){
    const points=timeline.map(({date,scores})=>({date,mid:scores[k]}));
    result[k]={points:points.every(p=>Number.isFinite(p.mid))?points:[],fit(){
      const distributions=cal.normalized.map(g=>{
        const values=g.map(r=>r[k]),{sd}=indexStats(values);
        const rows=values.map(score=>({score,weight:1/g.length})).sort((a,b)=>a.score-b.score);
        return {count:g.length,rows,sd,density:empiricalDensity(rows,sd,g.length)};
      });
      return {distributions,auc:scoreAuc(...distributions.map(g=>g.rows))};
    }};
  }
  return result;
}
function indexHelp(set,meta){
  return `<p>Общая база новых индексов — 3 981 человек из ANSUR I (1988). Это военная выборка США. В остальных наборах нет полного сочетания мерок. Средние мужской и женской групп равны −1 и +1. Значения могут выходить за эти границы. Шкала не измеряет идентичность или эффективность ГТ.</p>
  <p>Отношения стандартизированы по всей выборке. Знак показывает направление связи. Для каждой даты берём медианы отдельных мерок. Между датами индексы меняются линейно.</p>
  <p>Длина ног приближённо равна росту за вычетом роста сидя. В ANSUR I верхний обхват бёдер заменён средним обхватов живота и ягодиц. Если личной мерки верхних бёдер нет, используем то же приближение. Если ширину бёдер приходится восстанавливать по обхвату, используется связь из ANSUR I. При постоянном росте изменение обхвата на 1% даёт примерно ${fmt(set.elasticity,2)}% изменения ширины. Это поперечная зависимость, её перенос во времени остаётся гипотезой. При отсутствии мерки ширины или роста сидя одинаковое приближение применяется и к тебе, и к референсным группам. Если рост сидя неизвестен, вклад длины ног нейтрален. Прочие разовые мерки без прогноза фиксируются на последнем значении.</p>
  ${Object.values(indexText).map(t=>`<p>${t}</p>`).join("")}
  <p>Мерки LDA · ${set.fields.map(k=>meta[k].label).join(", ")}. Для устойчивости к диагонали ковариации добавлен 1% дисперсии каждого признака. AUC описывает разделение групп на той же выборке, на которой построена шкала.</p>
  <p>В нелинейной формуле T — гиперболический тангенс стандартизированного отношения. Коэффициенты заданы вручную. Формула равна −0,35 T(талия/ягодицы) − 0,25 T(ширина плеч/ширина бёдер) × [1 + 0,12 T(обхват плеч/ягодицы)] + 0,28 T(грудь/под грудью) × [1 − 0,18 T(ширина грудной клетки/рост)] − 0,12 T(обхват плеч/ягодицы).</p>`;
}


const scoreNames = {
  ansur1: "ANSUR I · 1988",
  ansur2: "ANSUR II · 2010–2012",
  nhanes: "NHANES · 2017–2018",
  dxa: "NHANES · DXA · 2017–2018",
};
const scoreSources = {
  ansur1: ["https://www.openlab.psu.edu/datasets/ansur/"],
  ansur2: ["https://www.openlab.psu.edu/datasets/ansur2/"],
  nhanes: ["https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/BMX_J.htm"],
  dxa: ["https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/DXX_J.htm",
        "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/DXXAG_J.htm"],
};

const scorePreferences = {source:"combined", height:true, weight:true, excluded:new Set(["fat_pct","bone_mineral_kg","waist_breadth_navel","waist_depth_navel","appendicular_lean_soft_kg","android_gynoid_fat_ratio","dxa_vat_kg"])};

const scoreCopy = {
  ru: {
    title: "Антропометрический score",
    intro: "Посмотри, где мерки из прогноза находятся относительно двух референсных групп.",
    forecast: "К прогнозам",
    loading: "Загружаем прогноз и выборки…",
    date: "Дата прогноза",
    reference: "Референсная выборка",
    height: "Сравнивать при одинаковом росте",
    combined: "Общая · ANSUR I + II и NHANES",
    weight: "Учитывать вес на каждой дате",
    fields: "Мерки, которые входят в score",
    missing: "Без прогноза на всём горизонте",
    male: "Мужская выборка",
    female: "Женская выборка",
    marker: "Твой прогноз",
    densities: "Распределения на выбранную дату",
    change: "Как меняется score",
    details: "Score по датам прогноза",
    source: "Источники выбранной выборки",
    mainSource: "Протокол и данные",
    regionalSource: "Региональные данные DXA",
    method: "Как считается score",
    notes: "Мерки на каждой дате сравниваются по одной шкале Фишера с регуляризацией. Средние двух групп равны −1 и +1. Промежуточные точки интерполируются. Это описание пропорций. Значение может выходить за обе границы.",
    conditions: "Рост и вес используются только для поправки на размер тела. Если поставить галочку, из логарифма каждой мерки вычитается типичная зависимость от выбранного параметра на эту дату. Изменения пропорций по-прежнему влияют на score.",
    scope: "Общая выборка объединяет два обследования военнослужащих ANSUR и гражданское обследование NHANES. Данные DXA присоединены к записям NHANES без дубликатов. Вклад каждого протокола зависит от числа подходящих записей. Внутри NHANES учитываются обследовательные веса. Вклад отсутствующей мерки равен нулю. По умолчанию исключены состав тела и восстановленные размеры сечения живота, чтобы не считать их отдельными прямыми замерами. Малые группы с неполным набором данных могут выпадать. Сравнение не измеряет результативность ГТ.",
    invalid: "Для выбранных мерок шкала неустойчива или группы слишком слабо разделяются. Попробуй добавить мерки или убрать фиксацию.",
    empty: "Выбери хотя бы одну мерку, чтобы построить шкалу.",
    auc: "Разделение групп (AUC)",
    weak: "Распределения сильно перекрываются. Score по этому набору мерок трудно интерпретировать.",
    outside: "За пределами наблюдаемого диапазона хотя бы одной группы",
    noData: "Выбери референс и мерки, чтобы построить график.",
    trends: "Динамика score по датам прогноза",
    axis: "Score",
    analogy: "Методика Bonepill",
  },
  en: {
    title: "Anthropometric score",
    intro: "See where your forecast measurements fall relative to two reference groups.",
    forecast: "Forecast settings",
    loading: "Loading forecasts and reference data…",
    date: "Forecast date",
    reference: "Reference dataset",
    height: "Compare at the same height",
    combined: "Combined · ANSUR I + II and NHANES",
    weight: "Adjust for weight on each date",
    fields: "Measurements included in the score",
    missing: "No forecast across the full period",
    male: "Male reference group",
    female: "Female reference group",
    marker: "Your forecast",
    densities: "Distributions on the selected date",
    change: "Score over time",
    details: "Scores on forecast dates",
    source: "Sources for this dataset",
    mainSource: "Protocol and data",
    regionalSource: "Regional DXA data",
    method: "How the score is calculated",
    notes: "A single regularised Fisher scale compares the available measurements. The two group means are −1 and +1. Intermediate dates use linear interpolation. Values can lie beyond both anchors.",
    conditions: "Height and weight are used only for size adjustment. When enabled, the model removes the typical log-linear relationship between each measurement and the selected control on each date. Proportion changes can still change the score.",
    scope: "The combined reference pools two US military surveys with civilian NHANES records. DXA results are linked to NHANES without duplicate participants. Each protocol contributes by eligible sample count, with survey weights within NHANES. Missing measurements contribute zero. Small incomplete subgroups may be omitted. This comparison does not measure HRT effectiveness.",
    invalid: "The scale is unstable or the groups are too close for these measurements. Try including more measurements or removing a control.",
    empty: "Select at least one measurement to build the scale.",
    auc: "Group separation (AUC)",
    weak: "The distributions overlap substantially. Scores based on these measurements are hard to interpret.",
    outside: "Outside the observed range of at least one group",
    noData: "Select a dataset and measurements to draw the chart.",
    trends: "Score trajectory by forecast date",
    axis: "Score",
    analogy: "Bonepill methodology",
  },
};

const scoreSeriesColors = ["#83b9ff", "#f0a8cb"];

function scoreDensityPlot(fit, selected, points, copy) {
  const width = 720, height = 265;
  const left = 37, right = 683, top = 22, bottom = 222;
  const [male, female] = fit.distributions;
  const min = Math.min(-1 - 4 * male.sd, 1 - 4 * female.sd, ...points.map(p => p.mid - .15));
  const max = Math.max(-1 + 4 * male.sd, 1 + 4 * female.sd, ...points.map(p => p.mid + .15));
  const step = (max - min) / 160;
  const samples = Array.from({length:161}, (_, i) => min + step * i);
  const curves = fit.distributions.map(group => samples.map(group.density));
  const peak = Math.max(...curves.flat()) * 1.06;
  const x = value => left + (value - min) / (max - min) * (right - left);
  const y = value => bottom - value / peak * (bottom - top);
  const round = n => n.toFixed(2);
  const fitTicks = [-1, 0, 1].map(value =>
    `<path d="M${round(x(value))} ${top}V${bottom}" class="score-gridline"/>
    <text x="${round(x(value))}" y="${bottom + 21}" text-anchor="middle">${value === -1 ? "−1" : value === 1 ? "+1" : "0"}</text>`).join("");
  const curvesHTML = curves.map((values, i) => {
    const line = values.map((value, j) => `${j ? "L" : "M"}${round(x(samples[j]))} ${round(y(value))}`).join("");
    return `<path d="${line}L${right} ${bottom}H${left}Z" fill="${scoreSeriesColors[i]}" fill-opacity=".17"/>
      <path d="${line}" stroke="${scoreSeriesColors[i]}" stroke-width="2.5" fill="none"/>`;
  }).join("");
  return `<svg class="score-density" viewBox="0 0 ${width} ${height}" role="img" aria-label="${copy.densities}">
    <path d="M${left} ${bottom}H${right}" class="score-gridline"/>${fitTicks}${curvesHTML}
    <path class="score-marker" data-score-marker d="M${round(x(selected))} ${top}V${bottom}"/>
    <text x="${left}" y="${height - 6}">${copy.axis}</text></svg>`;
}

async function renderScore(root, options) {
  const {meta, hero, banner, signal, readReference, calculate, selectedDate} = options;
  const copy = scoreCopy[document.documentElement.lang === "en" ? "en" : "ru"];
  root.innerHTML = hero(copy.title, copy.intro, `<a href="#forecast" class="button">${copy.forecast}</a>`) + banner +
    `<section class="card score-status" role="status">${copy.loading}</section>`;
  const status = root.querySelector(".score-status");
  let reference, forecast, scoreKeys;
  try {
    const raw = await readReference();
    reference = {combined:combineReferences(raw),...raw};
    if (signal.aborted) return;
    scoreKeys=[...new Set([...INDEX_KEYS,...Object.values(reference).flatMap(cohort => cohort.keys)])];
    forecast=await calculate(scoreKeys,signal);
    if (signal.aborted) return;
  } catch (error) {
    if (!signal.aborted) status.textContent = error.message;
    return;
  }

  status.outerHTML = `<div class="stack score-layout">
    <section class="card score-controls">
      <div class="score-inputs">
        <label class="field"><span>Метод оценки</span><select id="score-method"><option value="legacy">Исходный score · 5.4</option>${Object.entries(INDEX_METHODS).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select></label>
        <label class="field"><span>${copy.reference}</span><select id="score-reference">
          ${Object.entries({combined:copy.combined,...scoreNames}).map(([id, name]) => `<option value="${id}">${name}</option>`).join("")}</select></label>
        <label class="field"><span>${copy.date}</span><input id="score-date" type="date" required></label>
      </div>
      <label class="check" id="adjust-line"><input type="checkbox" id="lda-adjust"> Учесть возраст, рост и ИМТ в LDA</label>
      <p class="hint" id="index-description"></p>
      <div id="method-values"></div>
      <div class="score-controls-checks">
        <label class="check"><input id="score-height" type="checkbox" checked> ${copy.height}</label>
        <label class="check"><input id="score-weight" type="checkbox"> ${copy.weight}</label>
      </div>
      <details><summary>${copy.fields}</summary><div id="score-fields" class="score-fields"></div><p id="score-missing" class="hint"></p></details>
    </section>
    <section class="card chart-card">
      <header class="chart-head"><div><h2>${copy.densities}</h2><p id="score-subtitle"></p></div>
        <div class="score-value" id="score-value" aria-live="polite">—</div></header>
      <div id="score-density"></div>
      <p class="hint" id="position56"></p>
      <div class="legend score-legend">
        <span><i style="background:${scoreSeriesColors[0]}"></i>${copy.male} <b id="score-male"></b></span>
        <span><i style="background:${scoreSeriesColors[1]}"></i>${copy.female} <b id="score-female"></b></span>
        <span><i class="score-marker-key"></i>${copy.marker}</span>
      </div>
      <p class="hint" id="score-fit-note"></p>
      <p class="hint" id="score-warning" role="status"></p>
    </section>
    <section class="card chart-card">
      <header class="chart-head"><div><h2>${copy.change}</h2></div></header>
      <div class="chart-stage"><canvas role="img" aria-label="${copy.trends}"></canvas><div class="chart-tip" hidden></div></div>
      <div class="legend" id="scenario-colors"></div>
      <div id="comparison56" aria-live="polite"></div>
      <details><summary>${copy.details}</summary><div id="score-table" class="table-wrap"></div></details>
    </section>
    <section class="prose"><details id="new-notes"><summary>Формулы, мерки и ограничения</summary><div id="new-help"></div></details><details id="old-notes"><summary>${copy.method}</summary>
      <p>${copy.notes}</p><p>${copy.conditions}</p><p>${copy.scope}</p>
      <p><a href="https://bonepill.io/about" target="_blank" rel="noopener noreferrer">${copy.analogy}</a></p></details>
      <p id="score-sources"></p>
    </section>
  </div>`;
  const get = id => root.querySelector("#" + id);
  const method=get("score-method");
  if(Object.hasOwn(INDEX_METHODS,options.method)||options.method==="legacy") selectedIndex=options.method;
  method.value=selectedIndex;
  let cache;
  get("lda-adjust").checked=ldaAdjusted;
  get("lda-adjust").onchange=e=>{ldaAdjusted=e.target.checked;cache=null;refit()};
  method.onchange=()=>{selectedIndex=method.value;refit()};
  get("method-values").onclick=e=>{
    const button=e.target.closest("[data-index]");
    if(button){method.value=button.dataset.index;method.onchange();}
  };
  const date = get("score-date");
  const source = get("score-reference");
  const heights = get("score-height");
  const weights = get("score-weight");
  const origin = forecast.points[0];
  const last = forecast.points.at(-1);
  const med = (point, key) => point.values[key]?.[1];
  date.min = origin.date;
  date.max = last.date;
  date.value = selectedDate >= date.min && selectedDate <= date.max ? selectedDate : date.max;
  heights.disabled = !Number.isFinite(med(origin, "height_cm"));
  heights.checked = !heights.disabled && scorePreferences.height;
  weights.disabled = !Number.isFinite(med(origin, "weight_kg"));
  weights.checked = !weights.disabled && scorePreferences.weight;
  source.value = scorePreferences.source;
  const {excluded} = scorePreferences;
  let points = [], fitted, controls56=[], fields56=[], alternatives=[], variants=[], comparisonError="";
  const s56=options.person.scenario;
  const plans=[];
  if(s56.weightMode!=="stable"){
    const kg=origin.values.weight_kg[1];
    const held=s56.weightMode==="schedule"?{weightMode:"schedule",weightSchedule:s56.weightSchedule.map(t=>({...t,weight:kg}))}:{weightMode:"stable"};
    plans.push({label:"При стартовом весе",effect:"План веса",color:"#a7e4c4",settings:held});
  }
  if(s56.trainingRate>0||s56.trainingSchedule.some(t=>t.rate>0)){
    plans.push({label:"Без новых тренировок",effect:"Тренировки",color:"#83b9ff",settings:{trainingRate:0,trainingSchedule:s56.trainingSchedule.map(t=>({...t,rate:0}))}});
  }
  function refreshComparisons(){
    alternatives=variants.map(v=>{
      const series=method.value==="legacy"?v.f.points.map(p=>({date:p.date,mid:fitted?.project(fields56.map(k=>med(p,k)),controls56.map(k=>med(p,k)))})):
        v.results[Number(ldaAdjusted)][method.value].points;
      return {...v,points:series};
    }).filter(v=>v.points.length&&v.points.every(p=>Number.isFinite(p.mid)));
  }
  function describe(value){
    const show=n=>n==null?"—":(n>0?"+":"")+fmt(n,3);
    const at=(f,k)=>interpolateScore(f.points.map(p=>({date:p.date,mid:med(p,k)})),date.value);
    const box=get("comparison56");
    get("scenario-colors").innerHTML=alternatives.length?[{label:"Мой план",color:"#cfb1ff"},...alternatives].map(v=>`<span><i style="background:${v.color}"></i>${v.label}</span>`).join(""):"";
    get("position56").textContent="";
    if(value==null){box.innerHTML="";return;}
    const female=fitted.distributions[1];
    const rank=female.rows.reduce((t,r)=>t+(r.score<value?r.weight:r.score===value ? .5*r.weight : 0),0)*100;
    const label=rank>99.9?">99,9":rank<.1?"<0,1":fmt(rank,1);
    get("position56").textContent=(method.value==="legacy"&&source.value==="combined"?"В общей базе разные наборы мерок, поэтому персональный процентиль не показан.":`Доля женской группы с меньшим значением индекса — ${label}%.`)+" +1 — среднее женской группы. Это не максимум и не вероятность того, как тебя воспримут.";
    const metrics=["weight_kg","fat_pct","waist","hip","shoulder_girth","shoulder_width","bust","underbust"];
    const row=(name,x,others,digits=2)=>`<tr><td>${name}</td><td>${fmt(x,digits)}</td>${others.map(n=>`<td>${fmt(n,digits)}</td>`).join("")}</tr>`;
    box.innerHTML=`<h3>Из чего складывается изменение</h3><p class="hint">${dateLabel(date.value,true)} · С начала прогноза ${show(value-points[0].mid)}</p>
      ${alternatives.length?`<div class="cards">${alternatives.map(v=>`<div class="stat"><small>${v.effect} · разница</small><strong>${show(value-interpolateScore(v.points,date.value))}</strong></div>`).join("")}</div>`:""}
      <p class="hint">${comparisonError||(!plans.length?"Задай другой вес или тренировки в планах, чтобы увидеть сравнение.":variants.length<plans.length?"Пересчитываем сравнение…":"Каждая разница равна значению по твоему плану минус вариант с одним изменённым условием. Влияния пересекаются, складывать их нельзя.")}</p>
      <div class="table-wrap"><table><thead><tr><th>Показатель</th><th>На старте</th><th>Мой план</th>${alternatives.map(v=>`<th>${v.label}</th>`).join("")}</tr></thead><tbody>
      ${row("Индекс",points[0].mid,[value,...alternatives.map(v=>interpolateScore(v.points,date.value))],3)}
      ${metrics.map(k=>row(meta[k].label+" · "+meta[k].unit,med(origin,k),[at(forecast,k),...alternatives.map(v=>at(v.f,k))])).join("")}</tbody></table></div>
      <p class="hint">Обхват плеч измеряют вокруг обеих рук и корпуса на уровне дельтовидных мышц. Для ширины плеч нужны крайние наружные точки этих мышц. Ширину между костными точками вводи в отдельное поле.</p>`;
  }
  const chart = attachChart(root.querySelector("canvas"), root.querySelector(".chart-tip"), () => ({
    series:[{label:copy.marker, points},...alternatives], unit:"", placeholder:copy.noData, selectedDate:date.value,
  }));
  signal.addEventListener("abort", () => chart.destroy(), {once:true});

  function updateDate() {
    if (!date.validity.valid) return;
    const value = fitted ? interpolateScore(points, date.value) : null;
    get("score-value").textContent = value == null ? "—" : (value > 0 ? "+" : "") + fmt(value, 3);
    get("score-subtitle").textContent = dateLabel(date.value, true);
    get("score-density").innerHTML = value == null ? "" : scoreDensityPlot(fitted, value, points, copy);
    get("method-values").innerHTML=method.value==="legacy"?"":Object.entries(INDEX_METHODS).map(([k,v])=>{
      const series=cache[k].points;
      const n=series.length?interpolateScore(series,date.value):null;
      return `<button type="button" aria-pressed="${method.value===k}" data-index="${k}"><small>${v}</small><strong>${n==null?"—":fmt(n,3)}</strong></button>`;
    }).join("");
    describe(value);chart.draw();
  }
  function refit() {
    const k=method.value, isNew=k!=="legacy";
    for(const el of [source.parentElement,root.querySelector(".score-controls-checks"),get("score-fields").closest("details"),get("old-notes")]) el.hidden=isNew;
    get("adjust-line").hidden=!(k==="mean4"||k==="morph");
    get("new-notes").hidden=!isNew;
    get("index-description").hidden=!isNew;
    if(isNew){
      cache ||= makeIndexSet(reference,forecast,options.person,ldaAdjusted);
      points=cache[k].points;
      fitted=points.length?cache[k].fit():null;
      get("index-description").textContent=indexText[k];
      get("new-help").innerHTML=indexHelp(cache,meta);
      get("score-male").textContent="(n = 1 773)";
      get("score-female").textContent="(n = 2 208)";
      get("score-fit-note").textContent=fitted?`ANSUR I · Средние групп −1 и +1 · AUC на исходной выборке ${fmt(fitted.auc,3)}`:"Недостаточно данных для индекса.";
      const used=cache.needed.filter(f=>k==="mean4"||k==="extended"&&f!=="chest_breadth"||k==="nonlinear"&&["chest_breadth","hip_breadth"].includes(f));
      get("score-warning").textContent=(used.length?"Приближённо оценены "+used.map(f=>meta[f].label.toLowerCase()).join(", ")+". ":"")+
        (["mean4","extended"].includes(k)?"В референсе верхний обхват бёдер приближённо оценён по животу и ягодицам. ":"")+"Индекс не определяет, как тебя воспринимают люди.";
      get("score-sources").innerHTML=`<a href="${scoreSources.ansur1[0]}" target="_blank" rel="noopener noreferrer">ANSUR I · 1988</a> · 3 981 человек. Только здесь есть совместные мерки груди, под грудью и ширины бёдер.`;
      finishScore();return;
    }
    const cohort = reference[source.value];
    const available = cohort.keys.filter(key => forecast.points.every(point => Number.isFinite(med(point, key)) && med(point,key)>0));
    const controls = [];
    if (heights.checked) controls.push("height_cm");
    if (weights.checked) controls.push("weight_kg");
    const choices = available.filter(key => !["height_cm","weight_kg"].includes(key));
    const fields = choices.filter(key => !excluded.has(key));
    get("score-fields").innerHTML = choices.map(key =>
      `<label class="check"><input type="checkbox" value="${key}" ${excluded.has(key) ? "" : "checked"}> ${meta[key].label}</label>`).join("");
    const missing = cohort.keys.filter(key => !available.includes(key));
    get("score-missing").textContent = missing.length ? `${copy.missing} · ${missing.map(key => meta[key].label).join(", ")}` : "";
    const urls = source.value==="combined" ? Object.values(scoreSources).flat() : scoreSources[source.value];
    get("score-sources").innerHTML = `${copy.source} · ${urls.map((url, i) =>
      `<a href="${url}" target="_blank" rel="noopener noreferrer">${source.value==="combined" ? ["ANSUR I","ANSUR II","NHANES","DXA","DXA · AG"][i] : i ? copy.regionalSource : copy.mainSource}</a>`).join(" · ")}`;
    fields56=fields;controls56=controls;
    fitted = fitReferenceScore(cohort, fields, controls);
    const cv = p=>controls.map(k=>med(p,k));
    const fv = p=>fields.map(k=>med(p,k));
    points = fitted ? forecast.points.map(p=>({date:p.date,mid:fitted.project(fv(p),cv(p))})) : [];
    get("score-male").textContent = fitted ? `(n = ${fmt(fitted.distributions[0].count, 0)})` : "";
    get("score-female").textContent = fitted ? `(n = ${fmt(fitted.distributions[1].count, 0)})` : "";
    get("score-fit-note").textContent = fitted ? `${copy.auc} · ${fmt(fitted.auc, 5)}` : "";
    const warnings = [];
    if (!fitted) warnings.push(fields.length ? copy.invalid : copy.empty);
    if (fitted?.auc < .75) warnings.push(copy.weak);
    if (fitted && fields.includes("bust") &&
        fitted.project(fv(origin).map((v,i)=>v+Number(fields[i]==="bust")),cv(origin)) < fitted.project(fv(origin),cv(origin))) {
      warnings.push(document.documentElement.lang === "en"
        ? "With these correlated measurements, increasing bust alone lowers this score. It does not measure treatment progress."
        : "При этом сочетании связанных мерок увеличение только обхвата груди снижает score. Оценивать по нему успех ГТ нельзя.");
    }
    const outside = fitted ? [...new Set(forecast.points.flatMap(p=>fitted.outside(cv(p))))] : [];
    if(outside.length) warnings.push(copy.outside+" · "+outside.map(k=>meta[k].label).join(", "));
    const unavailable = fitted ? fields.filter(k=>!fitted.used.has(k)) : [];
    if(unavailable.length) warnings.push((document.documentElement.lang==="en" ? "Insufficient data" : "Недостаточно данных")+" · "+unavailable.map(k=>meta[k].label).join(", "));
    get("score-warning").textContent = warnings.join(" ");
    finishScore();
  }
  function finishScore(){
    refreshComparisons();
    get("score-table").innerHTML = points.length ? `<table><thead><tr><th>${copy.date}</th><th>${copy.axis}</th></tr></thead>
      <tbody>${points.map(point => `<tr><td><button class="button score-date-link" data-date="${point.date}">${dateLabel(point.date,true)}</button></td><td>${fmt(point.mid,3)}</td></tr>`).join("")}</tbody></table>` : "";
    // A settings change should redraw using the most recent valid date.
    if (!date.validity.valid) date.value = date.max;
    updateDate();
  }

  source.onchange = () => { scorePreferences.source = source.value; refit(); };
  weights.onchange = () => { scorePreferences.weight = weights.checked; refit(); };
  heights.onchange = () => { scorePreferences.height = heights.checked; refit(); };
  date.oninput = updateDate;
  get("score-fields").onchange = ({target}) => {
    if (target.checked) excluded.delete(target.value);
    else excluded.add(target.value);
    const key = target.value;
    refit();
    get("score-fields").querySelector(`[value="${key}"]`)?.focus();
  };
  get("score-table").onclick = ({target}) => {
    const button = target.closest("[data-date]");
    if (button) { date.value = button.dataset.date; updateDate(); }
  };
  refit();
  for(const plan of plans){
    try{
      const f=await calculate(scoreKeys,signal,plan.settings);
      if(signal.aborted)return;
      const results=[false,true].map(adj=>makeIndexSet(reference,f,options.person,adj));
      variants.push({...plan,f,results});
    }catch(error){
      if(signal.aborted)return;
      comparisonError="Часть вариантов недоступна на выбранном горизонте.";
    }
    refreshComparisons();updateDate();
  }
}

/** Draw exact model quantiles and recorded measurements on a common date axis. */
const time = date => Date.parse(date + "T00:00:00Z");
const fmt = (n, digits = 1) => n == null ? "—" : new Intl.NumberFormat("ru", {maximumFractionDigits: digits}).format(n);
const dateLabel = (date, full = false) => new Intl.DateTimeFormat("ru", {
  day: full ? "numeric" : undefined, month: "short", year: "numeric", timeZone: "UTC"
}).format(new Date(time(date)));

function attachChart(canvas, tooltip, data) {
  let hit = [];
  let colors = ["#cfb1ff", "#f3a8cd", "#a7e4c4", "#91c5ff", "#ffcb98"];
  function draw() {
    const {series, unit, interval, placeholder, selectedDate} = data();
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr; canvas.height = height * dpr;
    const c = canvas.getContext("2d");
    c.scale(dpr, dpr);
    const all = series.flatMap(line => line.points).filter(p => p.mid != null && Number.isFinite(p.mid));
    const area = {left: 52, right: width - 16, top: 21, bottom: height - 33};
    hit = [];
    c.font = "11px system-ui, sans-serif";
    if (!all.length) {
      c.fillStyle = "#b7adbf"; c.textAlign = "center"; c.textBaseline = "middle";
      const words = placeholder.split(" ");
      const rows = [""];
      for (const word of words) {
        const last = rows.length - 1;
        if (c.measureText(rows[last] + " " + word).width > width - 44) rows.push(word);
        else rows[last] += (rows[last] ? " " : "") + word;
      }
      rows.forEach((row, i) => c.fillText(row, width / 2, height / 2 + (i - (rows.length - 1) / 2) * 17));
      return;
    }
    const dates = all.map(p => time(p.date));
    const minX = Math.min(...dates), maxX = Math.max(...dates);
    let minY = Infinity, maxY = -Infinity;
    for (const row of all) {
      minY = Math.min(minY, (interval ? row.lo : null) ?? row.mid);
      maxY = Math.max(maxY, (interval ? row.hi : null) ?? row.mid);
    }
    const spread = maxY - minY || Math.max(Math.abs(minY) * .06, .2);
    minY -= spread * .12; maxY += spread * .12;
    const xx = date => maxX === minX ? (area.left + area.right) / 2 : area.left + (time(date) - minX) / (maxX - minX) * (area.right - area.left);
    const yy = value => area.bottom - (value - minY) / (maxY - minY) * (area.bottom - area.top);
    c.textAlign = "right"; c.textBaseline = "middle";
    for (let i = 0; i <= 4; i++) {
      const value = minY + (maxY - minY) * i / 4;
      const y = yy(value);
      c.strokeStyle = "#302b3a"; c.lineWidth = 1;
      c.beginPath(); c.moveTo(area.left, y); c.lineTo(area.right, y); c.stroke();
      c.fillStyle = "#a398ae"; c.fillText(fmt(value, spread < .02 ? 4 : spread < 2 ? 2 : 1), area.left - 8, y);
    }
    c.textAlign = "center"; c.textBaseline = "top";
    const ticks = minX === maxX ? 1 : width < 410 ? 3 : 5;
    for (let i = 0; i < ticks; i++) {
      const fraction = ticks === 1 ? 0 : i / (ticks - 1);
      const day = new Date(minX + (maxX - minX) * fraction).toISOString().slice(0, 10);
      const label = dateLabel(day, maxX - minX < 91 * 86400000);
      const half = c.measureText(label).width / 2 + 3;
      c.fillText(label, Math.max(half, Math.min(xx(day), width - half)), area.bottom + 11);
    }
    if (selectedDate && time(selectedDate) >= minX && time(selectedDate) <= maxX) {
      c.strokeStyle = "#ddd3e5"; c.setLineDash([4, 5]); c.lineWidth = 1;
      c.beginPath(); c.moveTo(xx(selectedDate), area.top); c.lineTo(xx(selectedDate), area.bottom); c.stroke();
      c.setLineDash([]);
    }
    series.forEach((line, index) => {
      const points = line.points.filter(p => p.mid != null && Number.isFinite(p.mid));
      if (!points.length) return;
      const color = line.color ?? colors[index % colors.length];
      const band = points.filter(p => p.lo != null && p.hi != null);
      if (interval && band.length > 1) {
        c.beginPath(); band.forEach((p, i) => i ? c.lineTo(xx(p.date), yy(p.hi)) : c.moveTo(xx(p.date), yy(p.hi)));
        [...band].reverse().forEach(p => c.lineTo(xx(p.date), yy(p.lo)));
        c.closePath(); c.fillStyle = "#b18fef36"; c.fill();
      }
      c.beginPath(); c.strokeStyle = color; c.lineWidth = line.observed ? 1.5 : 2.5;
      if (line.observed) c.setLineDash([4, 4]);
      points.forEach((p, i) => i ? c.lineTo(xx(p.date), yy(p.mid)) : c.moveTo(xx(p.date), yy(p.mid)));
      c.stroke(); c.setLineDash([]);
      points.forEach(p => {
        const x = xx(p.date), y = yy(p.mid);
        if (line.observed || points.length === 1) {
          c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fillStyle = color; c.fill();
        }
        hit.push({x, y, p, color, label:line.label, unit});
      });
    });
  }
  function hover(event) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const nearest = hit.reduce((best, item) => {
      const distance = Math.hypot(item.x - x, item.y - y);
      return distance < best.distance ? {distance, item} : best;
    }, {distance: 28}).item;
    tooltip.hidden = !nearest;
    if (!nearest) return;
    const {p,label,unit} = nearest;
    tooltip.textContent = `${dateLabel(p.date, true)} · ${label}: ${fmt(p.mid, 2)} ${unit}`;
    tooltip.style.left = `${Math.max(3, Math.min(nearest.x + 10, rect.width - tooltip.offsetWidth - 3))}px`;
    tooltip.style.top = `${Math.max(2, nearest.y - 34)}px`;
  }
  canvas.addEventListener("pointermove", hover);
  canvas.addEventListener("pointerleave", () => { tooltip.hidden = true; });
  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  return {draw, destroy: () => observer.disconnect()};
}

const key = "silhouette-anthropometry-v1";
const blank = () => ({
  version: 1,
  profile: {referenceDate:"", age:"", height:"", referenceWeight:"", hrtDate:"", trainingFocus:"balanced", trainingDate:"", pastTrainingRate:.5, forecastOrigin:""},
  visits: [],
  visitFields: [],
  savedScenarios: [],
  scenario: {horizon:12, weightMode:"stable", targetWeight:"", continueHrt:true, continueTraining:false,
    familyShift:0, spatial:"", tapeMode:"trend", band:"latent", futureFocus:"inherit", trainingRate:0, trainingSchedule:[], weightSchedule:[],
    progesterone:false, progesteronePct:16.5, progesteroneStartMonth:18, progesteroneBasis:"year"},
});
const demo = () => ({
  ...blank(), example:true,
  profile: {referenceDate:"2026-03-08", age:26, height:177, referenceWeight:76, hrtDate:"2026-03-08", trainingFocus:"lower", trainingDate:"", pastTrainingRate:.5, forecastOrigin:""},
  visits: [
    {date:"2026-03-08", weight:76, obs:{waist:81.8, hip:95.9, bust:91.2, underbust:86.3}},
    {date:"2026-06-08", weight:76.9, obs:{waist:81.5, hip:97.8, bust:94.1, underbust:86.2}},
    {date:"2026-09-08", weight:77.2, obs:{waist:81.1, hip:99.1, bust:96.5, underbust:86.0}},
    {date:"2026-12-08", weight:77.4, obs:{waist:81.2, hip:100.0, bust:98.0, underbust:86.1}},
  ],
});
function scenarioFrom(input = {}) {
  const scenario = blank().scenario;
  for (const key of Object.keys(scenario)) {
    const value = input[key];
    if (typeof value === typeof scenario[key] || key === "targetWeight" && typeof value === "number") scenario[key] = value;
  }
  // Earlier journals stored zero even for plans where this option had never been used.
  if(![-1,-.5,0,.5,1].includes(scenario.familyShift)) scenario.familyShift=0;
  const old=!Object.hasOwn(input,"progesteroneStartMonth");
  if(old && !input.progesterone && !input.progesteronePct) scenario.progesteronePct=16.5;
  if(!Number.isFinite(scenario.progesteroneStartMonth)||scenario.progesteroneStartMonth<0||scenario.progesteroneStartMonth>732) scenario.progesteroneStartMonth=18;
  if(!Number.isFinite(scenario.progesteronePct)||scenario.progesteronePct<0||scenario.progesteronePct>100) scenario.progesteronePct=16.5;
  scenario.progesteroneBasis=input.progesteroneBasis==="plateau"||(old && input.progesteronePct>0)?"plateau":"year";
  if (!["inherit","lower","balanced"].includes(scenario.futureFocus)) scenario.futureFocus="inherit";
  if (!Object.hasOwn(input, "trainingRate") && input.continueTraining) scenario.trainingRate = .5;
  if (input.tapeMode === "structural" && !Object.hasOwn(input, "trainingSchedule")) scenario.tapeMode = "trend";
  for (const [key, value] of [["trainingSchedule","rate"],["weightSchedule","weight"]]) {
    scenario[key] = Array.isArray(input[key])
      ? input[key].filter(item => item && Number.isFinite(item.month) && Number.isFinite(item[value]))
          .slice(0,24).map(item=>({month:item.month,[value]:item[value]})) : [];
  }
  return scenario;
}
function visitFieldsFrom(fields, metadata) {
  return Array.isArray(fields) ? [...new Set(fields.filter(key =>
    typeof key === "string" && (["height","hrtMonths","trainingMonths"].includes(key) ||
      Object.hasOwn(metadata,key) && metadata[key].sigma)))] : [];
}
function validate(data, metadata) {
  if (data?.version !== 1 || typeof data.profile !== "object" || data.profile === null || Array.isArray(data.profile) ||
      !Array.isArray(data.visits) || data.visits.length > 400 ||
      typeof data.scenario !== "object" || data.scenario === null || Array.isArray(data.scenario)) {
    throw new Error("Это не резервная копия Силуэта версии 1.");
  }
  const v = blank();
  for (const key of Object.keys(v.profile)) {
    const input = data.profile[key];
    if (typeof input === "number" || typeof input === "string") v.profile[key] = input;
  }
  v.scenario = scenarioFrom(data.scenario);
  v.visitFields = visitFieldsFrom(data.visitFields, metadata);
  const names = new Set();
  if (Array.isArray(data.savedScenarios)) {
    for (const entry of data.savedScenarios.slice(0,20)) {
      if (!entry || typeof entry.name !== "string" || !entry.settings || typeof entry.settings !== "object") continue;
      const name = entry.name.trim().slice(0,60);
      if (!name || names.has(name)) continue;
      names.add(name);
      v.savedScenarios.push({name, settings:scenarioFrom(entry.settings)});
    }
  }
  const seen = new Set();
  for (const visit of data.visits) {
    if (!visit || !/^\d{4}-\d{2}-\d{2}$/.test(visit.date) || seen.has(visit.date)
        || !Number.isFinite(visit.weight) || visit.weight <= 0 ||
        !visit.obs || typeof visit.obs!=="object" || Array.isArray(visit.obs) || !Object.values(visit.obs).every(Number.isFinite)) {
      throw new Error("Проверьте даты, вес и мерки в резервной копии.");
    }
    if (Object.keys(visit.obs).some(k => !metadata[k]?.sigma)) throw new Error("В резервной копии есть неизвестная мерка.");
    seen.add(visit.date);
    const copy = {date:visit.date, weight:visit.weight, obs:{...visit.obs}};
    for (const k of ["height", "hrtMonths", "trainingMonths"]) {
      if (Number.isFinite(visit[k])) copy[k] = visit[k];
    }
    if(visit.repeats!=null){
      const repeats={};
      for(const [k,r] of Object.entries(visit.repeats)){
        if(!Object.hasOwn(copy.obs,k)||!["cm","см"].includes(metadata[k]?.unit)||
           !Array.isArray(r)||r.length<2||r.length>30||!r.every(x=>Number.isFinite(x)&&Math.abs(x)<=10000&&(k==="breast_difference"||x>0))||
           Math.abs(r.reduce((a,b)=>a+b,0)/r.length-copy.obs[k])>.0001)
          throw Error(englishRelease?"Check repeated measurements.":"Проверь повторы измерений.");
        repeats[k]=r;
      }
      copy.repeats=repeats;
    }
    copy.fields = visitFieldsFrom(visit.fields, metadata);
    copy.sigma = Object.fromEntries(Object.entries(visit.sigma ?? {}).filter(([k,val]) => metadata[k]?.sigma && Number.isFinite(val) && val > 0));
    v.visits.push(copy);
  }
  v.visits.sort((a,b) => a.date.localeCompare(b.date));
  if (!v.visits.some(visit=>visit.date === v.profile.forecastOrigin)) v.profile.forecastOrigin = "";
  if (data.example === true) v.example = true;
  return v;
}
function load(metadata) {
  let raw;
  try { raw = localStorage.getItem(key); }
  catch { return blank(); }
  if (!raw) return demo();
  try { return validate(JSON.parse(raw), metadata); }
  catch { return blank(); }
}
function save(data) { localStorage.setItem(key, JSON.stringify(data)); }
function exportData(data) {
  const blob = new Blob([JSON.stringify(data)], {type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "silhouette-journal.json"; a.hidden=true; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

const guide = "@@guide-ru@@";
const escape = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function referenceLink(item) {
  return `<a href="${escape(item.url)}" target="_blank" rel="noopener noreferrer">${escape(item.title)} ↗</a>`;
}
const pick=(ru,en)=>englishRelease?en:ru;
function renderSources(data) {
  const groups=[...new Set(data.primary.map(r=>r.group))];
  const link=([title,url])=>referenceLink({title,url});
  const [report,...archive]=data.docs;
  return `<section class="card reader">
  <h2>${pick("Как проверяли 6.3","How version 6.3 was tested")}</h2>
  <p>${pick("Проверили 13 механизмов в трёх планах и отдельно сравнили вклад тканей, групповой калибровки и журнала. По 21 участнице средняя абсолютная ошибка на три месяца при неизменном весе составила 2,10 см для талии и 2,24 см для бёдер. Для бёдер повтор последней мерки дал меньшую среднюю ошибку.","We tested 13 mechanisms under three plans and compared tissue, group and journal effects. Across 21 participants, three-month mean absolute errors at constant planned weight were 2.10 cm for waist and 2.24 cm for hips. Repeating the last hip measurement gave a lower mean error.")}</p>
  <p>${link(report)}</p>
  <details><summary>${pick("Отчёты прошлых версий, данные и лицензии","Earlier reports, data and licences")}</summary>
  <p class="hint">${pick("Документы открываются без сети и сохранены на языке оригинала.","These documents open offline in their original languages. Earlier research reports are in Russian.")}</p>
  <ul>${archive.map(item=>`<li>${link(item)}</li>`).join("")}</ul></details></section>
  <section class="card">
  <h2>${pick("Исследования и наборы данных","Publications and datasets")}</h2>
  <p>${pick("Под каждой ссылкой указано, какую часть модели помогает проверить источник. Некоторые статьи описывают одних и тех же людей. Для перехода на внешний сайт нужен интернет.","Each note explains what the source contributes. Some papers cover the same participants. External links require internet access.")}</p>
  <label class="field">${pick("Поиск по автору, теме, году или DOI","Search by author, topic, year or DOI")}<input type="search" id="ref-search" placeholder="${pick('Например, бёдра, МРТ или Yaish','Try hips, MRI or Yaish')}"></label>
  <div id="found-count" class="hint" role="status"></div></section>
  ${groups.map(group=>`<section class="card ref-group"><h2>${escape(group)}</h2>${data.primary.filter(x=>x.group===group).map(it=>`<article class="ref-row"><span class="ref-date">${escape(it.date)}</span><div>${referenceLink(it)}<p>${escape(it.role)}</p><small>${escape(it.url.includes('doi.org/')?'DOI '+it.url.split('doi.org/')[1]:new URL(it.url).hostname)}</small></div></article>`).join("")}</section>`).join("")}
  <section class="card ref-group"><details id="ref-index"><summary>${pick("Дополнительные ссылки из документации","Additional links from the documentation")}</summary>
  <ul>${data.additional.map(item=>`<li class="ref-row">${referenceLink(item)}<small>${escape(item.url)}</small></li>`).join("")}</ul></details></section>`;
}
function wireSources(){
 const input=document.getElementById("ref-search"), scope=document.getElementById("source-list");
 const simple=s=>s.toLowerCase().replaceAll("ё","е").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 const items=[...scope.querySelectorAll(".ref-row")].map(el=>[el,simple([el.closest("section").querySelector("h2,summary").textContent,el.textContent,el.querySelector("a").href].join(" "))]);
 function filter(){
   const terms=simple(input.value.trim()).split(/\s+/);
   let count=0;
   for(const [el,text] of items){el.hidden=!terms.every(term=>text.includes(term));if(!el.hidden) count++;}
   for(const g of scope.querySelectorAll(".ref-group"))g.hidden=!g.querySelector(".ref-row:not([hidden])");
   document.getElementById("ref-index").open=!!input.value.trim();
   document.getElementById("found-count").textContent=pick("Найдено ссылок","Matching links")+" · "+count+" / "+items.length;
 }
 input.addEventListener("input",filter);filter();
}


const main = document.querySelector("main");
const dialog = document.querySelector("#dialog");
const tabs = ["waist", "hip", "bust", "underbust", "shoulder_girth", "shoulder_width", "weight_kg", "fat_pct"];
const tapeKeys = ["waist", "hip", "abdomen", "waist_nhanes"];
const pages = {forecast:"Прогнозы", journal:"Анкеты", profile:"Личные данные и планы", score:"Антропометрический score", guide:"Руководство", sources:"Источники"};
const fmtUnits = key => meta[key].unit;
const acc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};
const chartHTML = `<div class="chart-stage"><canvas role="img"></canvas><div class="chart-tip" hidden></div></div>`;
const statusElement = document.querySelector("#toast");
let statusTimer, page, chart, result, request, requestToken = 0, metric = "waist";
let journalMetrics = ["waist", "hip", "bust"], sourceCache;
let meta, data, activeScenario = "", scoreReference;

function notice(text) {
  statusElement.textContent = text; statusElement.hidden = false;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { statusElement.hidden = true; }, 3500);
}
function persist() {
  result = null;
  try { save(data); }
  catch { notice("Хранилище браузера недоступно. Скачайте резервную копию перед закрытием."); }
}
function hero(title, description, button = "") {
  return `<div class="hero"><div><h1>${title}</h1><p>${description}</p></div>${button}</div>`;
}
function field(name, label, value, attrs = "", note = "") {
  return `<label class="field"><span>${acc(label)}</span><input name="${acc(name)}" value="${acc(value)}" ${attrs}>${note ? `<small>${acc(note)}</small>` : ""}</label>`;
}
function select(name, label, value, options) {
  return `<label class="field"><span>${acc(label)}</span><select name="${name}">${options.map(([k,v]) => `<option value="${acc(k)}" ${value === k ? "selected" : ""}>${acc(v)}</option>`).join("")}</select></label>`;
}
function check(name, label, value) {
  return `<label class="field check"><input type="checkbox" name="${name}" ${value ? "checked" : ""}> ${label}</label>`;
}
function numberInput(form, name) {
  const input = form.elements[name];
  return !input || input.value === "" ? undefined : input.valueAsNumber;
}
function metricOptions(include) {
  const groups = new Map();
  for (const [key, info] of Object.entries(meta)) {
    if (!include(key, info)) continue;
    if (!groups.has(info.group)) groups.set(info.group, []);
    groups.get(info.group).push([key, info.label + (info.unit ? ` · ${info.unit}` : "")]);
  }
  return [...groups].map(([group, entries]) =>
    `<optgroup label="${acc(group)}">${entries.map(([key,label]) =>
      `<option value="${key}" ${metric === key && page === "forecast" ? "selected" : ""}>${acc(label)}</option>`).join("")}</optgroup>`).join("");
}
let checkTask62;
function route() {
  checkTask62?.abort();checkTask62=null;
  const [next, selectedDate, method] = location.hash.slice(1).split("/");
  page = Object.hasOwn(pages, next) ? next : "forecast";
  request?.abort(); requestToken++; chart?.destroy(); chart = null;
  document.querySelector("#breadcrumb").textContent = "Личное пространство / " + pages[page];
  document.querySelectorAll("nav a").forEach(a => {
    if (a.dataset.page === page) a.setAttribute("aria-current","page");
    else a.removeAttribute("aria-current");
  });
  document.title = `${pages[page]} · Силуэт`;
  if (page === "forecast") renderForecast();
  if (page === "journal") renderJournal();
  if (page === "profile") renderProfilePage();
  if (page === "score") {
    request = new AbortController();
    renderScore(main, {meta, hero, banner:demoBanner(), selectedDate, method,person:data, signal:request.signal,
      calculate:(keys, signal, override={}) => calculate({...data,scenario:{...data.scenario,...override}}, signal, keys), readReference:loadScoreReference});
    main.querySelector("#start-own")?.addEventListener("click", () => confirmOwn());
  }
  if (page === "guide") main.innerHTML = guide;
  if (page === "sources") {
    main.innerHTML = hero("Источники", "Какие данные использует «Силуэт» и где проверить расчёты.") +
      '<section class="prose" id="source-list" aria-live="polite"></section>';
    showSources();
  }
}

function renderProfile() {
  const p = data.profile;
  const origins = [["","Последняя анкета автоматически"], ...[...data.visits].reverse().map(v =>
    [v.date, `${dateLabel(v.date,true)} · ${fmt(v.weight,1)} кг`])];
  const s=data.scenario;
  return `<form id="plan-form" class="stack personal">
    <section class="card"><header><h2><i>01</i> Исходные данные</h2><p>Возраст и вес относятся к исходной дате. Прогноз начинается с выбранной анкеты.</p></header>
    <div class="form"><div class="fields">
    ${field("referenceDate","Дата исходных данных",p.referenceDate,'type="date" required',"Дата не позже начала ГТ и первой анкеты.")}
${field("age","Возраст на исходную дату, лет",p.age,'type="number" step="any" min="18" max="70" required')}
${field("height","Рост, см",p.height,'type="number" step="any" min="130" max="220" required')}
${field("referenceWeight","Исходный вес, кг",p.referenceWeight,'type="number" step="any" min="20" max="350"',"Можно пропустить, если вес до ГТ неизвестен.")}
    </div>${select("forecastOrigin","Анкета, от которой строится прогноз",p.forecastOrigin ?? "",origins)}
    <p class="hint">В расчёт входят только анкеты до выбранной даты включительно. Сроки планов считаются от неё.</p></div></section>
    <section class="card"><header><h2><i>02</i> Гормональная терапия</h2></header>
      <div class="form"><div class="fields">${field("hrtDate","Дата начала ГТ",p.hrtDate,'type="date"',"Если даты нет, месяцы ГТ можно вписать в анкетах.")}<div class="stack">${check("continueHrt","Продолжение ГТ",s.continueHrt)}${check("progesterone","Сценарий с прогестероном",s.progesterone)}</div></div>
      <div id="progesterone-options" data-basis="${s.progesteroneBasis === "plateau" ? "plateau" : "year"}">
        ${field("progesteroneStartMonth","Через сколько месяцев ГТ начать",s.progesteroneStartMonth,'type="number" min="0" max="732" step="any" required',"0 — с первого дня ГТ. Срок отсчитывается от начала ГТ, даже если ты ведёшь журнал давно.")}
        <p class="hint" data-early hidden>Старт до года ГТ в этом исследовании не проверяли.</p>
        <p class="hint" data-neutral hidden>Сейчас прибавка равна нулю. Изменить её можно ниже.</p>
        <details class="prog-discussion"><summary>Дискуссионно</summary>
          <p data-year-note class="hint">За ориентир взяты 16,5% — среднее двух оценок из исследования Amsterdam UMC при прежней дозе эстрадиола. Эффекта может и не быть. Процент относится к объёму, перевод в сантиметры приблизительный.</p>
          <p data-legacy hidden class="hint">Сохранена прежняя настройка для плато. При смене месяца старта она пересчитается в прибавку за первый год.</p>
          <label class="field"><span data-pct-label data-year="Прибавка к объёму одной груди через год, %" data-plateau="Прибавка к объёму одной груди на плато, %">Прибавка к объёму одной груди через год, %</span>
            <input name="progesteronePct" type="number" min="0" max="100" step="any" required value="${acc(s.progesteronePct)}">
            <small>0% отключает прибавку. Это настройка прогноза, не рекомендация по лечению.</small></label>
          <button type="button" class="button subtle" data-restore>Вернуть 16,5% за год</button>
        </details>
      </div>
    </div></section>
    <section class="card"><header><h2><i>03</i> Вес</h2></header>
    <div class="form">${select("weightMode","Траектория веса",s.weightMode,[["stable","Вес стартовой анкеты"],["target","Заданный вес к концу прогноза"],["schedule","Вес по месяцам"],["model","Условная траектория модели"]])}
        <div id="target-weight">${field("targetWeight","Вес к концу, кг",s.targetWeight,'type="number" step="any" min="20" max="350" required')}</div>
        <div id="weight-plan"><p class="hint">Между точками вес меняется плавно. После последней точки сохраняется её значение.</p>${planEditor("weight",s.weightSchedule)}</div>
</div></section>
    <section class="card"><header><h2><i>04</i> Тренировки</h2></header>
    <div class="form"><h3>До начала прогноза</h3><div class="fields">${field("trainingDate","Дата начала тренировок",p.trainingDate,'type="date"',"Накопленный стаж также можно указать в анкете.")}${select("trainingFocus","Фокус тренировок до прогноза",p.trainingFocus,[["balanced","Всё тело"],["lower","Нижняя часть тела"]])}${field("pastTrainingRate","Средний темп тренировок до прогноза",p.pastTrainingRate ?? .5,'type="number" step="any" min="0" max="1" required',"1 — один эквивалентный месяц за календарный, 0,5 — половина.")}
    </div><h3>В будущем</h3><div class="fields">${select("futureFocus","Фокус в будущем",s.futureFocus ?? "inherit",[["inherit","Как до прогноза"],["balanced","Всё тело"],["lower","Нижняя часть тела"]])}${field("trainingRate","Темп на старте прогноза",s.trainingRate,'type="number" min="0" max="1" step="any" required',"0 — пауза, 0,5 — полмесяца стажа за месяц, 1 — полный месяц. Это условный темп прогресса. Число подходов и рабочие веса задаются отдельно от модели.")}</div><p class="hint">Фокус на низ даёт основной стимул ягодицам и ногам. Для рук и верха корпуса остаётся 12% от условного локального максимума. Выбор действует с начала прогноза.</p>${planEditor("training",s.trainingSchedule)}
    </div></section>
    <div class="actions plan-save"><button class="button primary" type="submit">Сохранить данные и планы</button><a href="#forecast">К прогнозам</a></div>
    </form>`;
}
const planRows = {
  training:{key:"rate",label:"Новый темп от 0 до 1",unit:'min="0" max="1"',add:"Добавить этап тренировок"},
  weight:{key:"weight",label:"Вес, кг",unit:'min="20" max="350"',add:"Добавить точку веса"}
};
function planRow(kind, stage) {
  const config = planRows[kind];
  return `<div class="training-stage">
    ${field("stageMonth","Через сколько месяцев",stage.month,'type="number" min="0.01" max="60" step="any" required')}
    ${field(config.key,config.label,stage[config.key],`type="number" step="any" required ${config.unit}`)}
    <button class="button subtle remove-stage" type="button" aria-label="Удалить точку">×</button></div>`;
}
function planEditor(kind, stages) {
  return `<div class="plan-editor" data-kind="${kind}">
    <div class="plan-rows">${stages.map(stage=>planRow(kind,stage)).join("")}</div>
    <button class="button add-stage" type="button">${planRows[kind].add}</button></div>`;
}
function demoBanner() {
  return data.example ? '<p class="message demo-banner">Открыт демонстрационный журнал с вымышленными данными. <button class="button subtle" id="start-own">Создать мой журнал</button></p>' : "";
}
function renderProfilePage() {
  main.innerHTML = hero("Личные данные и планы", "Задай исходную точку и условия, которые будут действовать в текущем сценарии.") +
    demoBanner() + renderProfile();
  main.querySelector("#start-own")?.addEventListener("click",()=>confirmOwn());
  const form = main.querySelector("#plan-form");
  const controls = form.elements;
  const progArea=form.querySelector("#progesterone-options");
  const progDetails=progArea.querySelector("details");
  const percentage=controls.progesteronePct;
  const startMonth=controls.progesteroneStartMonth;
  function refreshProg(){
    const legacy=progArea.dataset.basis==="plateau";
    progArea.querySelector("[data-legacy]").hidden=!legacy;
    progArea.querySelector("[data-year-note]").hidden=legacy;
    const label=progArea.querySelector("[data-pct-label]");
    label.textContent=legacy?label.dataset.plateau:label.dataset.year;
    progArea.querySelector("[data-early]").hidden=!(startMonth.value!=="" && startMonth.valueAsNumber<12);
    progArea.querySelector("[data-neutral]").hidden=percentage.valueAsNumber!==0;
  }
  progArea.querySelector("[data-restore]").onclick=()=>{
    percentage.value="16.5"; progArea.dataset.basis="year";
    percentage.dispatchEvent(new Event("input",{bubbles:true}));
  };
  percentage.oninvalid=()=>{progDetails.open=true;};
  percentage.oninput=refreshProg;
  startMonth.oninput=()=>{
    if(progArea.dataset.basis==="plateau"){
      percentage.value=String(Math.round(percentage.valueAsNumber*(1-Math.exp(-2))*100)/100);
      progArea.dataset.basis="year";
      progDetails.open=true;
    }
    refreshProg();
  };
  refreshProg();
  function showPlanFields() {
    for (const [id, active] of [["target-weight",controls.weightMode.value==="target"],
      ["weight-plan",controls.weightMode.value==="schedule"],["progesterone-options",controls.progesterone.checked]]) {
      const area = form.querySelector("#"+id);
      area.hidden = !active;
      area.querySelectorAll("input,button").forEach(element=>element.disabled=!active);
    }
  }
  form.onchange = showPlanFields;
  showPlanFields();
  for (const editor of form.querySelectorAll(".plan-editor")) {
    const kind = editor.dataset.kind;
    editor.querySelector(".add-stage").onclick = () => {
      const rows = editor.querySelector(".plan-rows");
      if (rows.children.length >= 24) { notice("Можно добавить до 24 точек."); return; }
      rows.insertAdjacentHTML("beforeend",planRow(kind,{month:"",[planRows[kind].key]:""}));
      rows.lastElementChild.querySelector("input").focus();
    };
    editor.querySelector(".plan-rows").onclick = event => {
      const button = event.target.closest(".remove-stage");
      if (button) button.closest(".training-stage").remove();
    };
  }
  function stages(kind) {
    const key = planRows[kind].key;
    return [...form.querySelectorAll(`[data-kind=${kind}] .training-stage`)].flatMap(row => {
      const month = row.querySelector("[name=stageMonth]").valueAsNumber;
      const value = row.querySelector(`[name=${key}]`).valueAsNumber;
      return Number.isFinite(month) && Number.isFinite(value) ? [{month,[key]:value}] : [];
    }).sort((a,b)=>a.month-b.month);
  }
  form.onsubmit = async event => {
    event.preventDefault();
    const scenario = {...data.scenario, weightMode:controls.weightMode.value,
      targetWeight:numberInput(form,"targetWeight") ?? "", weightSchedule:stages("weight"),
      futureFocus:controls.futureFocus.value, trainingRate:numberInput(form,"trainingRate"), trainingSchedule:stages("training"),
      continueHrt:controls.continueHrt.checked, progesterone:controls.progesterone.checked,
      progesteronePct:numberInput(form,"progesteronePct") ?? 16.5,
      progesteroneStartMonth:numberInput(form,"progesteroneStartMonth") ?? 18,
      progesteroneBasis:progArea.dataset.basis};
    const error = scenario.weightMode === "schedule" && !scenario.weightSchedule.length
      ? "Добавь хотя бы одну точку веса."
      : [scenario.weightSchedule,scenario.trainingSchedule].some(points=>new Set(points.map(p=>p.month)).size < points.length)
        ? "У точек в одном плане должны быть разные месяцы." : "";
    if (error) { notice(error); return; }
    const candidate = {...data, scenario, profile:{
      referenceDate:form.elements.referenceDate.value, hrtDate:form.elements.hrtDate.value,
      forecastOrigin:form.elements.forecastOrigin.value, age:numberInput(form,"age"), height:numberInput(form,"height"),
      referenceWeight:numberInput(form,"referenceWeight") ?? "", trainingFocus:form.elements.trainingFocus.value,
      trainingDate:form.elements.trainingDate.value, pastTrainingRate:numberInput(form,"pastTrainingRate") }};
    if(data.example && ["height","age","referenceDate","referenceWeight"].some(k=>String(candidate.profile[k])!==String(data.profile[k]))){
      if(!confirm("Изменилась исходная точка примера. Создать личный журнал с этими данными и планами без вымышленных анкет?")) return;
      candidate.example=false;candidate.visits=[];candidate.profile.forecastOrigin="";
    }
    await commit(candidate,form,"Данные и планы сохранены");
  };
}
function renderForecastSettings() {
  const s = data.scenario;
  return `<section class="card"><header><h2>Сценарии</h2><p>Сохрани набор планов и настроек, чтобы переключаться между вариантами.</p></header>
    <div class="form">
      ${select("savedScenario","Загрузить сохранённый сценарий","",[["","Выбрать сценарий"],...data.savedScenarios.map((entry,i)=>[String(i),entry.name])])}
      <div class="actions"><button class="button" id="save-scenario" type="button">Сохранить текущий</button><button class="button subtle danger" id="delete-scenario" type="button" disabled>Удалить</button></div>
      <p class="hint">Вес: ${{stable:"постоянный",target:"цель к концу",schedule:"по точкам",model:"траектория модели"}[s.weightMode] ?? "—"}. Тренировки: ${fmt(s.trainingRate,2)} с начала прогноза${s.trainingSchedule.length ? " и дополнительные этапы" : ""}. ${s.progesterone ? "Включён сценарий прогестерона." : ""}</p>
      <p class="hint">Фокус в будущем · ${(s.futureFocus === "inherit" || !s.futureFocus ? data.profile.trainingFocus : s.futureFocus) === "lower" ? "Нижняя часть тела" : "Всё тело"}</p>
      <a href="#profile">Изменить будущие планы</a>
    </div>
  </section>
  <details class="advanced"><summary>Дополнительные параметры расчёта</summary>
    <form class="form" id="model-settings">
      ${select("familyShift",pick("Семейный сценарий роста груди · эксперимент","Family scenario for breast development · experimental"),String(s.familyShift??0),
        [["0",pick("Без поправки","Off")],["-0.5",pick("Ниже среднего · −0,5 SD","Below average · −0.5 SD")],["0.5",pick("Выше среднего · +0,5 SD","Above average · +0.5 SD")],["-1",pick("Ниже среднего · −1 SD","Below average · −1 SD")],["1",pick("Выше среднего · +1 SD","Above average · +1 SD")]])}
      <small class="hint">${pick("Сдвиг исходного распределения на выбранную долю стандартного отклонения. Связь с мерками родственниц не установлена. Для основного прогноза оставь без поправки.","Shifts the prior by the chosen fraction of a standard deviation. The link to relatives’ measurements is unknown. Leave off for the main forecast.")}</small>
      ${select("tapeMode","Прогноз обхватов",s.tapeMode,[["trend","Продолжить траекторию замеров"],["mechanistic","Ткани и геометрия без поправок к меркам"],["structural","Ткани и геометрия с групповой поправкой"],["weight","Последняя мерка + эффект веса"],["full","Последняя мерка + полный эффект"]])}
      ${select("band","Интервал на графике",s.band,[["latent","Оценка параметра"],["measurement","Будущий замер (по журналу)"]])}
      ${select("spatial","Пространственная геометрия",s.spatial,[["","Основная модель"],["neutral","Профиль без сдвига"],["sat_lower","Подкожный жир ниже"],["vat_upper","Висцеральный жир выше"],["counterflow","Разнонаправленный сдвиг"],["reverse","Обратный сценарий"]])}
    </form></details>`;
}
function setupForecastSettings() {
  const saved = main.querySelector("[name=savedScenario]");
  const remove = main.querySelector("#delete-scenario");
  saved.value = activeScenario;
  remove.disabled = saved.value === "";
  const form = main.querySelector("#model-settings");
  form.onchange = () => {
    const {tapeMode, band, spatial} = form.elements;
    Object.assign(data.scenario, {familyShift:Number(form.elements.familyShift.value),tapeMode:tapeMode.value, band:band.value, spatial:spatial.value});
    if (!data.scenario.spatial && meta[metric].group === "Пространственная модель") metric = "waist";
    persist(); renderForecast();
  };
  saved.onchange = () => {
    if (saved.value === "") { remove.disabled = true; activeScenario = ""; return; }
    activeScenario = saved.value;
    const entry = data.savedScenarios[Number(activeScenario)];
    data.scenario = scenarioFrom(entry.settings);
    persist(); renderForecast(); notice(`Сценарий «${entry.name}» загружен`);
  };
  main.querySelector("#save-scenario").onclick = () => {
    const current = activeScenario === "" ? "" : data.savedScenarios[Number(activeScenario)].name;
    modal("Сохранить сценарий", `<form class="form">
      ${field("scenarioName","Название сценария",current,'type="text" maxlength="60" required')}
      <button class="button primary" type="submit">Сохранить</button></form>`);
    dialog.querySelector("form").onsubmit = event => {
      event.preventDefault();
      const name = event.target.elements.scenarioName.value.trim();
      if (!name) return;
      let index = data.savedScenarios.findIndex(entry=>entry.name===name);
      if (index >= 0 && !confirm(`Обновить сценарий «${name}» текущими настройками?`)) return;
      if (index < 0 && data.savedScenarios.length >= 20) { notice("Можно сохранить до 20 сценариев."); return; }
      if (index < 0) index = data.savedScenarios.length;
      data.savedScenarios[index] = {name,settings:scenarioFrom(data.scenario)};
      activeScenario = String(index);
      persist(); dialog.close(); renderForecast(); notice("Сценарий сохранён");
    };
  };
  remove.onclick = () => {
    if (activeScenario === "" || !confirm("Удалить сохранённый сценарий? Текущие параметры останутся в прогнозе.")) return;
    data.savedScenarios.splice(Number(activeScenario),1);
    activeScenario = "";
    persist(); renderForecast(); notice("Сценарий удалён");
  };
}

const FORECAST_INDICES={...INDEX_METHODS,legacy:"Исходный score · 5.4"};
const legacyKeys=["waist_nhanes","arm_girth_nhanes","fat_pct","bone_mineral_kg","appendicular_lean_soft_kg","android_gynoid_fat_ratio","dxa_vat_kg"];
let showBand=false, shelf="Основные";
function forecastGroups(){
  const groups={"Основные":tabs,"Индексы":Object.keys(FORECAST_INDICES)};
  for(const [k,v] of Object.entries(meta)){
    if(tabs.includes(k)||FORECAST_INDICES[k]||(!data.scenario.spatial&&v.group==="Пространственная модель")) continue;
    const label=({"Основные обхваты":"Обхваты","Линейные размеры":"Размеры","Региональный жир":"Жир","Региональные мышцы":"Мышцы","Расчётные показатели":"Расчётные","Пространственная модель":"Геометрия"})[v.group]||v.group;
    (groups[label]??=[]).push(k);
  }
  return groups;
}
async function addIndices(current,person){
  const set=makeIndexSet(await loadScoreReference(),current,person,ldaAdjusted);
  for(const k of Object.keys(INDEX_METHODS)){
    current.points.forEach((p,i)=>{p.values[k]=[null,set[k].points[i]?.mid??null,null]});
  }
  current.approx=set.needed;
  const raw=await loadScoreReference();
  const cohort=scorePreferences.source==="combined"?combineReferences(raw):raw[scorePreferences.source];
  const available=cohort.keys.filter(k=>current.points.every(p=>p.values[k]?.[1]>0));
  const controls=["height_cm","weight_kg"].filter((k,i)=>available.includes(k)&&(i?scorePreferences.weight:scorePreferences.height));
  const fields=available.filter(k=>!["height_cm","weight_kg"].includes(k)&&!scorePreferences.excluded.has(k));
  const fit=fitReferenceScore(cohort,fields,controls);
  for(const p of current.points){
    const value=k=>p.values[k]?.[1];
    p.values.legacy=[null,fit?.project(fields.map(value),controls.map(value))??null,null];
  }
}
function renderForecast(){
  const s=data.scenario;
  if(!s.spatial && meta[metric].group==="Пространственная модель") metric="waist";
  const groups=forecastGroups();
  shelf=Object.keys(groups).find(g=>groups[g].includes(metric))||"Основные";
  result=null;
  main.innerHTML=hero("Прогнозы","Выбери группу, показатель и срок от стартовой анкеты.",'<a href="#profile" class="button">Изменить планы</a>')+demoBanner()+
    `<div class="stack"><section class="card chart-card outlook">
    <div id="shelves" aria-label="Группа показателей">${Object.keys(groups).map(g=>`<button data-group="${g}">${g}</button>`).join("")}</div>
    <div class="tabs" id="metric-row" aria-label="Показатели"></div>
    <header class="chart-head"><div><h2 id="metric-title"></h2><p id="chart-subtitle"></p></div>
    <div class="range" aria-label="Срок прогноза">${[1,3,6,12,24,36,60].map(h=>`<button data-horizon="${h}" aria-pressed="${s.horizon===h}">${h} мес.</button>`).join("")}</div></header>
    <div class="cards" id="forecast-stats"></div>
    ${chartHTML}
    <div class="legend"><span><i></i><b id="trace-name"></b></span><span id="observed-label"><i class="point"></i>Личные замеры</span>
      <label id="interval-wrap" class="check"><input type="checkbox" id="interval-check" ${showBand?"checked":""}>Показать интервал P5–P95</label>
      <label id="adjust-wrap" class="check"><input type="checkbox" id="forecast-adjust" ${ldaAdjusted?"checked":""}>Учесть возраст, рост и ИМТ в LDA</label>
      <span id="held-label" hidden><i style="background:#a7e4c4"></i><b id="held-text"></b></span>
      <a id="open-score"></a></div>
    <p class="hint" id="index-hint"></p>
    <details id="structure63" hidden><summary>${pick("Из чего складывается изменение","What drives the change")}</summary><div id="parts63"></div></details>
    <details class="personal61" id="timing-box62" hidden><summary>${pick("Грудь · когда замедляется рост","Breasts · when growth slows")}</summary><div id="timing62"></div></details>
    <details class="personal61"><summary>${pick("Как журнал повлиял на прогноз","How the journal informed the forecast")}</summary><div id="personal61"></div></details>
    <details class="personal61" id="check62" hidden><summary>${pick("Проверка по прошлым замерам","Test against past measurements")}</summary>
    <p class="hint">${pick("До 13 последних дат выбранной мерки. Для каждой точки прогноз строится только по известным тогда меркам. Вес остаётся постоянным, ГАНТ продолжается, новые тренировки и прогестерон отключены. Режимы тканей проверяются по изменению от последней мерки. Для остальных режимов проверяется продолжение траектории замеров. База сравнения — последняя мерка.","Up to 13 recent dates for this metric. At each origin only earlier and current readings are used. Weight stays constant, GAHT continues, new training and progesterone are off. Tissue modes use the change since the last reading. Other modes test the measurement trend. The baseline repeats the last value.")}</p>
    <button id="check-run62" type="button"></button><div id="check-result62" role="status"></div></details>
    <p id="forecast-status" class="status-line" role="status"></p>
    <details><summary>Значения по датам</summary><div id="quantile-table" class="table-wrap"></div></details>
    </section>
    <details class="card scenarios"><summary>Сохранённые сценарии</summary>${renderForecastSettings()}</details>
    <p class="hint">Исследовательская модель для взрослых. <a href="#guide">Как читать прогноз</a></p></div>`;
  main.querySelector("#start-own")?.addEventListener("click",()=>confirmOwn());
  setupForecastSettings();
  main.querySelectorAll("[data-horizon]").forEach(b=>b.onclick=()=>{
    s.horizon=+b.dataset.horizon;
    main.querySelectorAll("[data-horizon]").forEach(x=>x.setAttribute("aria-pressed",x===b));
    result=null;showForecast();persist();updateForecast();
  });
  const row=main.querySelector("#metric-row");
  function paintShelf(){
    main.querySelectorAll("[data-group]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.group===shelf));
    row.innerHTML=groups[shelf].map(k=>`<button data-metric="${k}" aria-pressed="${metric===k}">${acc(meta[k].label)}</button>`).join("");
  }
  main.querySelectorAll("[data-group]").forEach(b=>b.onclick=()=>{
    if(shelf===b.dataset.group)return;
    shelf=b.dataset.group;paintShelf();selectMetric(groups[shelf][0]);
  });
  row.onclick=e=>{if(e.target.dataset.metric) selectMetric(e.target.dataset.metric)};
  main.querySelector("#interval-check").onchange=e=>{showBand=e.target.checked;showForecast()};
  main.querySelector("#forecast-adjust").onchange=async e=>{
    ldaAdjusted=e.target.checked;
    if(result){const target=result;await addIndices(target,data);if(target.held)await addIndices(target.held,data);if(target===result)showForecast();}
  };
  paintShelf();chart?.destroy();
  chart=attachChart(main.querySelector("canvas"),main.querySelector(".chart-tip"),forecastChart);
  showForecast();updateForecast();
}
function selectMetric(key){
  metric=key;
  main.querySelectorAll("[data-metric]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.metric===key));
  showForecast();
  if(!result?.points[0]?.values?.[key])updateForecast();
}

function actual(key) {
  const cutoff = page === "forecast" && data.profile.forecastOrigin;
  return data.visits.filter(v => !cutoff || v.date <= cutoff).flatMap(v => {
    let n = key === "weight_kg" ? v.weight : key === "height_cm" ? v.height : v.obs[key];
    if (key === "breast_difference" && n == null && v.obs.bust != null && v.obs.underbust != null) n = v.obs.bust - v.obs.underbust;
    if (key === "wh_ratio" && v.obs.waist != null && v.obs.hip) n = v.obs.waist/v.obs.hip;
    return n == null ? [] : [{date:v.date, mid:n}];
  });
}
function displayValues(row) {
  const latent = row.values[metric] ?? [null,null,null];
  if (showBand && data.scenario.band === "measurement" && row.measurement[metric]) return row.measurement[metric];
  return latent;
}
function forecastChart() {
  const trace = result?.points.map(row => {
    const [lo,mid,hi] = displayValues(row); return {date:row.date,lo,mid,hi};
  }) ?? [];
  return {unit:fmtUnits(metric), interval:showBand&&!FORECAST_INDICES[metric], placeholder:result?"Для этой мерки нет прогнозной динамики.":data.profile.height?"Подготовка прогноза…":"Заполни личные данные, чтобы построить прогноз.",
    series:[{label:"Личные замеры", color:"#f3a8cd", observed:true, points:actual(metric)},
            {label:"Прогноз", color:"#cfb1ff", points:trace},
            ...(FORECAST_INDICES[metric]&&result?.held?[{label:"При стартовом весе",color:"#a7e4c4",points:result.held.points.map(p=>({date:p.date,mid:p.values[metric]?.[1]}))}]:[])]};
}
async function evaluate62(source,series,key,signal,notify,run){
  const events=series.slice().sort((a,b)=>a.date.localeCompare(b.date)).slice(-13);
  const errors=[];
  for(let i=0;i<events.length-1;i++){
    if(signal.aborted)return [];
    const start=events[i],days=v=>(Date.parse(v.date)-Date.parse(start.date))/86400000;
    const month=v=>days(v)*12/365.2425;
    const future=events.slice(i+1).filter(v=>month(v)<=60);
    if(!future.length)continue;
    notify(i+1,events.length-1);
    // Dates only. No weights, repeats, values or options from held-out visits.
    const input={profile:{...source.profile,forecastOrigin:""},visits:source.visits.filter(v=>v.date<=start.date),
      scenario:{...source.scenario,horizon:Math.max(1,Math.ceil(month(future.at(-1)))),weightMode:"stable",
      weightSchedule:[],continueHrt:true,progesterone:false,trainingRate:0,continueTraining:false,
      tapeMode:["mechanistic","structural"].includes(source.scenario.tapeMode)?source.scenario.tapeMode:"trend",trainingSchedule:future.map(v=>({month:month(v),rate:0}))}};
    const r=await run(input,signal,[key]);
    for(const v of future){
      let pred=r.points.find(p=>p.date===v.date)?.values[key]?.[1];
      if(input.scenario.tapeMode!=="trend"&&Number.isFinite(pred)){
        const level=r.points[0]?.values[key]?.[1];
        if(!Number.isFinite(level))continue;
        pred+=start.mid-level;
      }
      if(Number.isFinite(pred))errors.push({days:days(v),error:pred-v.mid,baseline:start.mid-v.mid,next:v===future[0]});
    }
  }
  return errors;
}
function setupCheck62(el){
  const section=el("check62"),btn=el("check-run62"),out=el("check-result62");
  const values=actual(metric);
  section.hidden=!!FORECAST_INDICES[metric]||values.length<2||metric==="weight_kg"||metric==="height_cm"||!result;
  if(section._key===metric&&section._model===result)return;
  checkTask62?.abort();checkTask62=null;
  section._key=metric;section._model=result;
  const title=pick("Проверить","Check")+" · "+meta[metric].label;
  btn.textContent=title;out.textContent="";
  btn.onclick=async()=>{
    if(checkTask62){checkTask62.abort();checkTask62=null;btn.textContent=title;out.textContent="";return;}
    const task=checkTask62=new AbortController(),key=metric;
    btn.textContent=pick("Остановить","Stop");
    const notify=(n,total)=>{out.textContent=pick("Пересчёт по датам","Replaying dates")+" · "+n+" / "+total;};
    try{
      const err=await evaluate62(data,values,key,task.signal,notify,calculate);
      if(task.signal.aborted)return;
      if(!err.length){out.textContent=pick("Нет доступных пар дат в пределах пяти лет.","No eligible pairs within five years.");return;}
      const groups=[[pick("Следующая мерка","Next reading"),r=>r.next],[pick("До 30 дней","Under 30 days"),r=>r.days<30],
        [pick("30–89 дней","30–89 days"),r=>r.days>=30&&r.days<90],[pick("От 90 дней","90+ days"),r=>r.days>=90],
        [pick("Все пары","All pairs"),()=>true]];
      const rows=groups.map(([label,filter])=>{
        const a=err.filter(filter);
        if(!a.length)return "";
        const avg=f=>fmt(a.reduce((s,r)=>s+f(r),0)/a.length,key==="wh_ratio"?3:2);
        return "<tr><td>"+label+"</td><td>"+a.length+"</td><td>"+avg(r=>Math.abs(r.error))+"</td><td>"+avg(r=>Math.abs(r.baseline))+"</td><td>"+avg(r=>r.error)+"</td></tr>";
      }).join("");
      out.innerHTML='<div class="table-wrap"><table><thead><tr>'+[pick("Горизонт","Horizon"),"N",pick("Модель","Model"),pick("Последняя мерка","Last value"),pick("Смещение","Bias")].map(x=>"<th>"+x+"</th>").join("")+'</tr></thead><tbody>'+rows+'</tbody></table></div><p class="hint">'+
       pick("Средняя абсолютная ошибка","Mean absolute error")+" · "+acc(fmtUnits(key))+". "+pick("Меньше — точнее. Отрицательное смещение означает занижение. Пары дат пересекаются. Сроки за пределами журнала здесь не проверяются.","Lower is better. Negative bias indicates underprediction. Pairs overlap. Horizons beyond the journal have not been tested.")+"</p>";
    }catch(e){if(!task.signal.aborted)out.textContent=e.message;}
    finally{if(checkTask62===task){checkTask62=null;btn.textContent=title;}}
  };
}
function renderTissues63(v,key){
  const names={
    fatAmount:pick("Общее изменение жира","Overall fat change"),
    allocation:pick("Распределение жира и профиль сечения","Fat distribution and section profile"),
    muscle:pick("Мышцы в сечении","Muscle in section"),
    other:pick("Остальные ткани","Other tissues"),
    shape:pick("Изменение формы сечения","Section shape"),
    underbust:pick("Обхват под грудью","Underbust"),
    tape:pick("Базовый рост разницы обхватов","Baseline difference growth"),
    projection:pick("Проекция прироста объёма","Projection of volume gain"),
    fatGeometry:pick("Влияние регионального жира на разницу","Regional fat effect on difference"),
    localFat:pick("Жировая часть объёма","Fat volume"),
    nonfat:pick("Нежировая часть объёма","Nonfat volume"),
    weight:pick("Разделение изменения веса","Weight partition"),
    system:pick("Системная рекомпозиция","Systemic recomposition"),
    training:pick("Тренировки","Training"),
    remaining:pick("Изменения без прямой прибавки от тренировок","Change excluding direct training gain"),
    age:pick("Возрастной компонент","Age component"),
    localGeometry:pick("Геометрия и местные ткани","Geometry and local tissues"),
    calibration:pick("Групповая поправка к обхвату","Group tape correction"),
    journal:pick("Временная динамика и чувствительность к весу","Temporary trend and weight response"),
    scenario:pick("Сценарий прогестерона","Progesterone scenario"),
    alignment:pick("Привязка мерок и переход к медиане","Anchoring and conversion to median")
  };
  const n=x=>(x>0?"+":"")+fmt(x,Math.abs(x)<.1?3:2);
  const items=Object.entries(v.terms).filter(([k,x])=>Math.abs(x)>=.0005);
  const maximum=Math.max(.001,...items.map(([,x])=>Math.abs(x)));
  const u=acc(fmtUnits(key));
  const rows=items.map(([k,x])=>{
    const len=49*Math.abs(x)/maximum;
    const style="width:"+len+"%;left:"+(x<0?50-len:50)+"%;background:"+(x<0?"#c9a6ff":"#82dfc4");
    return '<div class="component63"><span>'+names[k]+'</span><span class="meter63" aria-hidden="true"><i style="'+style+'"></i></span><b>'+n(x)+'</b></div>';
  }).join("");
  const reversed=v.structure*v.total<0&&Math.abs(v.total)>.005&&Math.abs(v.structure)>.005;
  return '<p><b>'+acc(meta[key].label)+'</b> · '+pick("от начала до конца прогноза","from forecast origin to end")+' · '+u+'</p>'+
    (rows||'<p>'+pick("Заметных изменений нет.","No appreciable change.")+'</p>')+
    '<p class="totals63">'+pick("По тканям и геометрии","Tissue and geometry model")+' <b>'+n(v.structure)+' '+u+'</b> · '+pick("На графике","Chart")+' <b>'+n(v.total)+' '+u+'</b></p>'+
    (reversed?'<p>'+pick("После поправок направление изменения меняется. Проверь допущения и сравни с режимом без поправок к меркам.","Adjustments reverse the direction. Check the assumptions and compare with the mode without tape corrections.")+'</p>':'')+
    '<p class="hint">'+pick("Вклады усреднены по общим допустимым траекториям. Журнал также уточняет сами параметры тканей. Привязка учитывает стартовые мерки, выбранный режим и разницу между средними и медианами. Это разложение расчёта. Оно не устанавливает биологическую причину.","Contributions are averaged over jointly valid trajectories. The journal also informs tissue parameters. Alignment accounts for starting readings, the selected mode and differences between means and medians. This accounting cannot establish biological causation.")+'</p>';
}
function renderTiming62(t){
  if(!t?.difference)return "";
  const month=pick("мес.","mo"), unit=pick("см","cm"), volume=pick("мл","mL");
  const val=(a,n=1)=>'<b>'+fmt(a[1],n)+'</b> <small>('+fmt(a[0],n)+'–'+fmt(a[2],n)+')</small>';
  const items=[
    ["peak",pick("Пик скорости","Peak rate")],
    ["t50",pick("50% прироста","50% of gain")],
    ["halfSpeed",pick("Скорость упала до половины пиковой","Rate down to half of peak")],
    ["t90",pick("90% прироста · условное плато","90% of gain · near plateau")]];
  const rows=items.map(([key,label])=>'<tr><td>'+label+'</td><td>'+val(t.difference[key])+'</td><td>'+val(t.volume[key])+'</td></tr>').join("");
  const chart=(key,label,col)=>{
    const a=t[key], points=a.path, x=i=>36+i*356/(points.length-1),y=z=>129-113*z;
    const line=j=>points.map((r,i)=>x(i).toFixed(2)+','+y(r[j]).toFixed(2));
    const text=pick("Доля модельного прироста","Share of modelled gain");
    const tick=[0,6,12,18,24].map(m=>'<text x="'+x(m*2)+'" y="146" text-anchor="middle">'+m+'</text>').join('');
    const grid=[0,50,90].map(z=>'<text x="29" y="'+(y(z/100)+4)+'" text-anchor="end">'+z+'%</text><path d="M36 '+y(z/100)+'h356" stroke="currentColor" opacity=".23" stroke-dasharray="3 4"/>').join('');
    const now=t.hrt>24?'':'<path d="M'+x(t.hrt*2)+' 14V129" stroke="currentColor" stroke-dasharray="3 3"/>';
    return '<div><strong style="color:'+col+'">'+label+'</strong><svg viewBox="0 0 405 155" width="100%" role="img" aria-label="'+label+' · '+text+'" style="display:block;font:12px system-ui;fill:currentColor">'+grid+tick+
      '<polygon points="'+line(0).concat(line(2).reverse()).join(' ')+'" fill="'+col+'" opacity=".14"/>'+
      '<polyline points="'+line(1).join(' ')+'" fill="none" stroke="'+col+'" stroke-width="2.6"/>'+now+'</svg>'+
      '<div class="hint">'+pick("Остаток базовой кривой","Remaining baseline gain")+' · '+val(a.remaining)+' '+(key==='difference'?unit:volume)+'<br>'+
      pick("Темп на старте прогноза","Rate at forecast origin")+' · '+val(a.rate,2)+' '+(key==='difference'?unit:volume)+'/'+month+'</div></div>';
  };
  const diff=pick("Разница обхватов","Bust minus underbust"), vol=pick("Объём одной груди","Volume per breast");
  return '<p>'+pick("Месяцы от начала ГАНТ при её продолжении. Кривые показывают долю базового прироста. Линия — медиана, заливка и скобки — P5–P95 модели.","Months from the start of continued GAHT. Curves show the fraction of baseline gain. Lines show medians, shading and parentheses show model P5–P95.")+'</p>'+
    '<p class="hint">'+pick("Старт прогноза","Forecast origin")+' · '+fmt(t.hrt,1)+' '+month+' · '+pick("Парных замеров или разниц","Pairs or differences")+' · '+t.pairs+' ('+fmt(t.span,1)+' '+month+') · '+pick("Замеров объёма","Volume readings")+' · '+t.volumes+'</p>'+
    '<div class="curves62">'+chart("difference",diff,"#c9a6ff")+chart("volume",vol,"#82dfc4")+'</div>'+
    '<div class="table-wrap"><table><thead><tr><th>'+pick("Срок от начала ГАНТ","Time from GAHT start")+', '+month+'</th><th>'+diff+'</th><th>'+vol+'</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    '<p class="hint">'+pick("В пике скорость начинает снижаться. Порог 90% — условный ориентир. Грудь может меняться и позже. Проекция объёма на разницу, вес, временные отклонения и сценарий прогестерона учитываются на основном графике отдельно.","Growth begins to slow at peak speed. The 90% threshold is a convention. Breast development can continue. The main chart also includes the volume projection, weight, temporary trends and the progesterone scenario.")+
    (t.volumes?'':pick(" В журнале нет прямых измерений объёма. Его сроки в основном заданы групповой кривой."," No volume readings are available. Volume timing largely reflects group assumptions."))+'</p>';
}
function showForecast(){
  const el=id=>main.querySelector("#"+id);
  if(!el("forecast-stats"))return;
  const idx=!!FORECAST_INDICES[metric],band=!idx&&showBand,unit=fmtUnits(metric);
  const pts=result?.points||[],end=pts.at(-1),start=pts[0];
  const first=start?displayValues(start)[1]:null,last=end?displayValues(end)[1]:null;
  const held=idx?result?.held?.points.at(-1)?.values[metric]?.[1]:null;
  el("held-label").hidden=held==null;
  el("held-text").textContent=held==null?"":"При стартовом весе · "+fmt(held,3);
  const delta=last==null||first==null?null:last-first;
  const number=v=>v==null?"—":`${fmt(v,idx?3:2)} ${unit}`;
  const labels=[["На старте",number(first)],[`Через ${data.scenario.horizon} мес.`,number(last)],["Изменение",(delta>0?"+":"")+number(delta)]];
  el("forecast-stats").innerHTML=labels.map(([l,v])=>`<div class="stat"><small>${l}</small><strong>${v}</strong></div>`).join("");
  el("metric-title").textContent=meta[metric].label;
  setupCheck62(el);
  const parts=result?.contributions63?.[metric];
  el("structure63").hidden=!parts;
  el("parts63").innerHTML=parts?renderTissues63(parts,metric):"";
  const box=el("timing-box62");
  if(box){
    const t=result?.timing62;
    box.hidden=!(t?.difference && data.profile.hrtDate);
    if(!box.hidden && box._source!==t){el("timing62").innerHTML=renderTiming62(t);box._source=t;}
  }
  const detail=el("personal61");
  if(detail){
    const err=result?.errors61?.[metric], param=result?.individual61||{};
    const scale=pick("мес.","mo"), cm=pick("см","cm");
    const rows=[
      ["capacity",pick("Амплитуда базовой кривой без проекции объёма","Baseline difference amplitude before projection"),cm],
      ["timescale",pick("Время достижения 63% прироста после начала роста","Time to 63% after onset"),scale],
      ["onset",pick("Задержка роста разницы обхватов","Difference onset delay"),scale],
      ["shape",pick("Форма кривой груди","Breast curve shape"),""],
      ["volumeCapacity",pick("Прирост объёма одной груди до плато","Volume gain per breast at plateau"),pick("мл","mL")],
      ["volumeTime",pick("Время до 63% прироста объёма после задержки","Time to 63% volume gain after delay"),scale],
      ["fatTime",pick("Параметр времени изменения жировой массы","Fat response time parameter"),scale],
      ["leanTime",pick("Параметр времени безжировой массы","Lean response time parameter"),scale],
      ["trainingTime",pick("Временной масштаб тренировок","Training timescale"),scale]];
    let note=err?pick("Последний замер","Latest reading")+" · "+acc(meta[metric].label)+" · σ "+fmt(err.used,2)+" "+cm+
      (err.manual?pick(" (задана вручную)"," (manual)"):"")+"<br>"+pick("Повторов в этой анкете","Readings in this entry")+" · "+err.count+
      " &nbsp; "+pick("Разброс повтора с учётом журнала","Pooled repeat SD")+" · "+fmt(err.repeat,2)+" "+cm+
      "<br>"+pick("При одном замере в другой день","One reading on another day")+" · σ "+fmt(err.single,2)+" "+cm:"";
    const velocity=result?.rates61?.[metric];
    if(velocity!=null)note+="<br>"+pick("Временная скорость на последнюю дату","Temporary rate at last observation")+" · "+fmt(velocity,3)+" "+acc(meta[metric].unit)+"/"+scale;
    detail.innerHTML=(note?"<p>"+note+"</p>":"")+
      '<p class="hint">'+pick("Оценки скрытых параметров по всем доступным анкетам. Диапазон P5–P95 показывает неопределённость модели. Параметры, о которых мало данных, остаются близки к групповым. Потенциал включает уже прошедший рост.","Latent estimates from all available entries. P5–P95 reflects model uncertainty. Weakly observed traits remain close to the prior. Growth potential includes past growth.")+'</p>'+
      '<div class="table-wrap"><table><thead><tr><th>'+pick("Параметр","Parameter")+'</th><th>'+pick('До журнала','Prior')+'</th><th>P50</th><th>P5–P95</th></tr></thead><tbody>'+
      rows.filter(([k])=>param[k]).map(([k,label,u])=>`<tr><td>${label} ${u}</td><td>${fmt(result.prior61[k][1],2)}</td><td>${fmt(param[k][1],2)}</td><td>${fmt(param[k][0],2)} – ${fmt(param[k][2],2)}</td></tr>`).join("")+'</tbody></table></div>';
  }
  el("interval-wrap").hidden=idx;
  el("adjust-wrap").hidden=!(metric==="mean4"||metric==="morph");
  el("observed-label").hidden=idx||!actual(metric).length;
  el("trace-name").textContent=idx?"Индекс по прогнозным меркам":"Медиана прогноза";
  el("chart-subtitle").textContent=start&&last==null?"Для этой мерки нет прогноза на выбранный срок.":start?dateLabel(start.date,true)+" — "+dateLabel(end.date,true):"";
  const url=d=>`#score/${d}${idx?"/"+metric:""}`;
  el("open-score").hidden=!idx||!end;
  if(end){el("open-score").href=url(end.date);el("open-score").textContent="Разобрать изменения →";}
  el("index-hint").hidden=!idx&&!band;
  el("index-hint").textContent=metric==="legacy"?"Исходная шкала 5.4 · "+(scoreNames[scorePreferences.source]||"Общая выборка ANSUR I, ANSUR II и NHANES")+". Состав мерок и поправки можно изменить в разделе score.":idx?indexText[metric]+" Шкала ANSUR I от среднего мужской группы (−1) до среднего женской (+1) допускает выход за эти границы."+(["mean4","extended","nonlinear"].includes(metric)?" Часть пропорций оценена приближённо. В разделе score можно отделить влияние веса и тренировок.":""):
    (data.scenario.band==="measurement"&&end?.measurement[metric]?"С учётом погрешности будущего замера. ":"")+"Полоса показывает ориентировочный 90%-й диапазон модели. Точность для конкретного человека не установлена.";
  main.querySelector("canvas").setAttribute("aria-label",`Прогноз · ${meta[metric].label}`);
  el("quantile-table").innerHTML=last==null?'<p class="hint">Значений пока нет.</p>':
    `<table><thead><tr><th>Дата</th>${band?"<th>P5</th>":""}<th>${idx?"Индекс":"Медиана"}</th>${band?"<th>P95</th>":""}<th>Score</th></tr></thead><tbody>${pts.map(p=>`<tr><td>${dateLabel(p.date,true)}</td>${(band?displayValues(p):[displayValues(p)[1]]).map(v=>`<td>${number(v)}</td>`).join("")}<td><a href="${url(p.date)}">Распределения</a></td></tr>`).join("")}</tbody></table>`;
  chart?.draw();
}

function reportStatus(text, error = false) {
  const element = main.querySelector("#forecast-status");
  if (element) {
    element.textContent = text; element.classList.toggle("error", error);
  }
}
function keysForForecast() {
  return [...new Set([...tabs, ...legacyKeys, ...INDEX_KEYS, ...tapeKeys, "breast_difference", "lean_soft_kg", "muscle_kg", metric])];
}
async function loadScoreReference() {
  if (!scoreReference) {
    const response = await offlineFetch("/score-reference.json");
    if (!response.ok) throw new Error("Не удалось загрузить референсные выборки.");
    scoreReference = await response.json();
  }
  return scoreReference;
}
async function calculate(candidate, signal, keys = keysForForecast()) {
  const response = await offlineFetch("/api/forecast", {method:"POST", headers:{"Content-Type":"application/json"},
    signal, body:JSON.stringify({profile:candidate.profile, visits:candidate.visits, scenario:candidate.scenario, keys:keys.filter(key => !FORECAST_INDICES[key] && (candidate.scenario.spatial || meta[key].group !== "Пространственная модель"))})});
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}
let debounce;
function updateForecast() {
  request?.abort(); clearTimeout(debounce);
  const token = ++requestToken;
  if (!data.profile.age || !data.profile.height || !data.profile.referenceDate) {
    reportStatus("Добавь исходную дату, возраст и рост во вкладке «Личные данные и планы»."); return;
  }
  if (data.scenario.weightMode === "target" && !data.scenario.targetWeight) {
    reportStatus("Укажи будущий вес, чтобы пересчитать сценарий."); return;
  }
  reportStatus("Пересчитываем сценарий…");
  debounce = setTimeout(async () => {
    if (page !== "forecast" || token !== requestToken) return;
    request = new AbortController();
    try {
      const current = await calculate(data, request.signal);
      if (token !== requestToken || page !== "forecast") return;
      await addIndices(current,data);
      if (token !== requestToken || page !== "forecast") return;
      result = current;
      showForecast();
      const parts = [`Старт прогноза — ${dateLabel(current.origin,true)} · Анкет с мерками — ${current.modelVisits} · Измерений — ${current.observations}.`];
      if (current.compositionSupport<.95) parts.push("Возраст, рост или ИМТ выходят за основной диапазон небольшой когорты. Поправка к доле жира ослаблена.");
      if (current.trainingMonths || current.points.at(-1)?.trainingMonths)
        parts.push(`Эквивалентный стаж тренировок — ${fmt(current.trainingMonths,2)} → ${fmt(current.points.at(-1)?.trainingMonths,2)} мес.`);
      if (!data.profile.referenceWeight) parts.push(`Опорный вес модели: ${fmt(current.referenceWeightUsed)} кг.`);
      if (Object.keys(current.historyOnly).length) parts.push("Часть мерок доступна только в журнале или на опорном визите.");
      if (current.minimumMass < .9) parts.push("Часть вариантов вышла за пределы модели. Интервал может быть менее надёжным.");

      if (data.scenario.progesterone) {
        const d=current.points.at(-1).hrtMonths-current.progesteroneStart;
        parts.push(`Прогестерон · старт через ${fmt(current.progesteroneStart,2)} мес. ГТ. `+
          (d<=0?"За выбранный срок прибавки ещё нет.":`Сценарная поправка к объёму одной груди на конец прогноза +${fmt(current.progesteroneVolumePct,2)}%. `+
          (current.points[0].hrtMonths>current.progesteroneStart?"Прошедшее время уже учтено.":"")));
      }
      if(data.scenario.familyShift)parts.push(pick("Включён экспериментальный семейный сценарий.","Experimental family scenario enabled."));
      if (current.ess < 100) parts.push("Небольшое число подходящих траекторий: проверь мерки и их погрешности.");
      if (data.scenario.spatial) parts.push("Пространственный сценарий экспериментальный.");
      reportStatus(parts.join(" "));
      if(data.scenario.weightMode!=="stable"){
        const sc=data.scenario;
        const heldPlan=sc.weightMode==="schedule"?{weightSchedule:sc.weightSchedule.map(t=>({...t,weight:current.points[0].values.weight_kg[1]}))}:{weightMode:"stable"};
        try{
          const control=await calculate({...data,scenario:{...sc,...heldPlan}},request.signal);
          if(token!==requestToken||page!=="forecast")return;
          await addIndices(control,data);
          if(token!==requestToken||page!=="forecast")return;
          current.held=control;showForecast();
        }catch(e){if(token===requestToken&&e.name!=="AbortError")reportStatus(parts.join(" ")+" Сравнение при стартовом весе недоступно.");}
      }
    } catch (error) {
      if (error.name !== "AbortError" && token === requestToken) { result = null; showForecast(); reportStatus(error.message, true); }
    }
  }, 250);
}
async function commit(candidate, form, success) {
  const status = form.querySelector(".form-error") ?? document.createElement("p");
  status.className = "form-error message error"; status.setAttribute("role","alert"); status.hidden = true;
  if (!status.parentNode) form.append(status);
  const button = form.querySelector("[type=submit]");
  button.disabled = true;
  try {
    if (candidate.profile.age && candidate.profile.height && candidate.profile.referenceDate) {
      await calculate({...candidate, profile:{...candidate.profile,forecastOrigin:""}, scenario:{...candidate.scenario, weightMode:"stable", horizon:1}});
    }
    try {save(candidate);} catch {
      throw new Error(englishRelease?"Could not save your changes. Check browser storage and try again.":"Изменения не сохранены. Проверь доступ к хранилищу браузера и попробуй снова.");
    }
    result=null; data = candidate; if (dialog.open) dialog.close(); route(); notice(success);
  } catch (error) {
    status.hidden = false; status.textContent = error.message;
  } finally { button.disabled = false; }
}
function renderJournal() {
  const selected = journalMetrics[0];
  const unit = meta[selected]?.unit;
  main.innerHTML = hero("Анкеты", "Одна анкета на дату. Добавляй к основным полям те мерки, которые нужны для этого замера.",
    '<button id="add-journal" class="button primary">＋ Новая анкета</button>') +
    `<div class="stack">
    <section class="card chart-card"><header class="chart-head"><div><h2>Динамика замеров</h2><p>До пяти показателей с одинаковыми единицами на одном графике.</p></div></header>
      <div class="tabs">${tabs.map(k =>
        `<button data-history="${k}" aria-pressed="${journalMetrics.includes(k)}">${acc(meta[k].label)}</button>`).join("")}</div>
      <div class="metric-picker">${journalMetrics.map(k => `<button data-remove="${k}" aria-label="Убрать ${acc(meta[k].label)}">${acc(meta[k].label)} ×</button>`).join("")}</div>
      <label class="field metric-select"><span>Добавить показатель на график</span><select id="history-select"><option value="">Выбрать</option>${metricOptions((k, info) => info.sigma || ["weight_kg","height_cm","wh_ratio"].includes(k))}</select></label>
      ${chartHTML}
      <p class="status-line" id="history-status" role="status">${acc(unit ? "Единицы оси: " + unit : "Безразмерные показатели")}</p>
    </section>
    <section class="card"><header class="chart-head"><div><h2>Заполненные анкеты</h2><p>${data.visits.length} записей${data.example ? " · демонстрационный журнал" : ""}</p></div></header>
      ${data.visits.length ? `<div class="table-wrap"><table aria-label="Заполненные анкеты"><thead><tr><th>Дата</th><th>Вес, кг</th>
        ${journalMetrics.filter(k=>k !== "weight_kg").map(k => `<th>${acc(meta[k].label)}</th>`).join("")}<th>Все мерки</th><th></th></tr></thead>
        <tbody>${[...data.visits].reverse().map(v => `<tr><td>${dateLabel(v.date,true)}</td><td>${fmt(v.weight,2)}</td>
          ${journalMetrics.filter(k=>k !== "weight_kg").map(k => `<td>${fmt(actual(k).find(p=>p.date===v.date)?.mid,2)}</td>`).join("")}
          <td>${Object.keys(v.obs).length}</td><td><button class="button" data-edit="${acc(v.date)}">Открыть</button></td></tr>`).join("")}</tbody></table></div>`
          : '<p class="empty">Добавь измерения первого визита.</p>'}
    </section></div>`;
  const canvas = main.querySelector("canvas");
  canvas.setAttribute("aria-label","График выбранных фактических мерок. Полная таблица ниже.");
  chart?.destroy();
  chart = attachChart(canvas, main.querySelector(".chart-tip"), () => ({
    series:journalMetrics.map(k=>({label:meta[k].label, observed:true, points:actual(k)})),
    unit:unit ?? "", interval:false, placeholder:"Для выбранных показателей пока нет записей."
  }));
  function toggle(key) {
    if (!key) return;
    if (journalMetrics.includes(key)) {
      if (journalMetrics.length > 1) journalMetrics = journalMetrics.filter(k=>k!==key);
    } else if (unit !== meta[key].unit) journalMetrics = [key];
    else if (journalMetrics.length < 5) journalMetrics.push(key);
    else { notice("Выбрано пять метрик. Убери одну, чтобы добавить другую."); return; }
    renderJournal();
  }
  main.querySelectorAll("[data-history], [data-remove]").forEach(b=>b.onclick=()=>toggle(b.dataset.history ?? b.dataset.remove));
  main.querySelector("#history-select").onchange = e=>toggle(e.target.value);
  main.querySelector("#add-journal").onclick = () => data.example ? confirmOwn(true) : editVisit();
  main.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editVisit(data.visits.find(v=>v.date===b.dataset.edit)));
}
function modal(title, content) {
  if (dialog.open) dialog.close();
  dialog.innerHTML = `<div class="dialog-head"><h2 id="modal-title">${title}</h2><button class="button subtle close-dialog" type="button" aria-label="Закрыть">✕</button></div>${content}`;
  dialog.setAttribute("aria-labelledby","modal-title");
  dialog.querySelector(".close-dialog").onclick = ()=>dialog.close();
  dialog.showModal();
}
function confirmOwn(journal = false) {
  modal("Создать свой журнал", '<p>Сейчас открыт пример. Начни с чистого журнала, чтобы сохранить собственные даты и мерки.</p><div class="actions"><button id="reset-demo" class="button primary">Создать мой журнал</button></div>');
  dialog.querySelector("#reset-demo").onclick = () => {
    data = blank(); metric = "waist"; activeScenario = ""; persist(); dialog.close();
    if (journal) { renderJournal(); editVisit(); }
    else if (page === "profile") { renderProfilePage(); main.querySelector("#plan-form input")?.focus(); }
    else location.hash = "profile";
  };
}
function editVisit(old) {
  if (data.example && !old) { confirmOwn(true); return; }
  const starter = old ?? {date:today(), obs:{}, sigma:{}};
  const common = ["waist", "hip", "bust", "underbust", "shoulder_girth"];
  const viewOnly = Boolean(data.example);
  const extraState = {
    height:["Рост на дату анкеты, см",'type="number" step="any" min="130" max="220"'],
    hrtMonths:["Накопленные месяцы ГТ",'type="number" step="any" min="0"'],
    trainingMonths:["Стаж в эквивалентных месяцах тренировок",'type="number" step="any" min="0" max="600"']
  };
  const enabled = new Set([...(old ? starter.fields ?? [] : data.visitFields),
    ...Object.keys(starter.obs), ...Object.keys(extraState).filter(key=>starter[key] != null)]
    .filter(key=>!common.includes(key)));
  function extraField(key) {
    const row = extraState[key];
    return `<div class="extra-field" data-field-key="${key}">
      ${row ? field(key,row[0],starter[key],row[1]) : observationField(key)}
      ${viewOnly ? "" : `<button class="button subtle remove-field" type="button" aria-label="Убрать поле ${acc(row?.[0] ?? meta[key].label)}">×</button>`}</div>`;
  }
  function observationField(k) {
    const m = meta[k];
    const label = m.label + (m.unit ? `, ${m.unit}` : "");
    if(["см","cm"].includes(m.unit))return field("obs:"+k,label,starter.repeats?.[k]?.join(" ")??starter.obs[k],
       'type="text" autocomplete="off" spellcheck="false"',m.tip);
    return field("obs:"+k,label,starter.obs[k],"type=\"number\" step=\"any\"" + (k === "breast_difference" ? "" : ' min="0.00001"'),m.tip);
  }
  modal(old ? "Анкета замеров" : "Новая анкета",
    `<form class="form" id="visit-form">
       ${viewOnly ? '<p class="message">Демонстрационная запись. Для ввода своих данных создай отдельный журнал.</p>' : ''}
       <div class="fields">
         ${field("date","Дата визита",starter.date,'type="date" required')}
         ${field("weight","Вес, кг",starter.weight,'type="number" step="any" min="20" max="350" required')}
       </div>
       <p class="hint">${pick("В полях в сантиметрах можно записать одно число или до 30 повторов через пробел, например 85,1 85,4 85,2. В журнал попадут среднее и исходные значения.","For centimetres enter a single value or up to 30 readings separated by spaces, e.g. 85.1 85.4 85.2. The journal stores the mean and the raw readings.")}</p>
       <div class="fields">${common.map(observationField).join("")}</div>
       <fieldset><legend>Дополнительные поля</legend>
         <div class="fields" id="extra-fields">${[...enabled].map(extraField).join("")}</div>
         ${viewOnly ? "" : `<label class="field add-field"><span>Добавить поле</span><select id="extra-picker"></select></label>
           <label class="field check"><input type="checkbox" name="rememberFields"> Запомнить этот набор для новых анкет</label>`}
       </fieldset>
       <details><summary>Погрешности замеров</summary>
         <p class="hint">Оставь пустым для автоматической оценки. Подсказка даёт базовую σ одного замера. Введённая вручную σ относится ко всей сессии и имеет приоритет.</p><div class="fields" id="sigma-fields"></div>
       </details>
       <p id="draft-preview" class="hint" role="status"></p>
       <div class="actions">${viewOnly ? '<button type="button" id="own-from-visit" class="button primary">Создать мой журнал</button>' :
         `<button class="button primary" type="submit">Сохранить анкету</button>
           ${old ? '<button class="button danger" id="delete-visit" type="button">Удалить анкету</button>' : ""}`}</div>
    </form>`);
  const form = dialog.querySelector("form");
  if (viewOnly) {
    form.querySelectorAll("input").forEach(i=>i.readOnly=true);
    form.querySelector("#own-from-visit").onclick = () => confirmOwn(page === "journal");
    form.onsubmit = e => e.preventDefault();
    return;
  }
  const picker = form.querySelector("#extra-picker");
  const extraContainer = form.querySelector("#extra-fields");
  function refreshPicker() {
    picker.innerHTML = '<option value="">Выбрать дополнительное поле</option>' +
      '<optgroup label="Рост и накопленные месяцы">' +
      Object.entries(extraState).filter(([key])=>!enabled.has(key)).map(([key,[label]])=>
        `<option value="${key}">${acc(label)}</option>`).join("") + '</optgroup>' +
      metricOptions((key,info)=>info.sigma && !common.includes(key) && !enabled.has(key));
    picker.value = "";
  }
  refreshPicker();
  picker.onchange = () => {
    const key = picker.value;
    if (!key || enabled.has(key)) return;
    enabled.add(key);
    extraContainer.insertAdjacentHTML("beforeend",extraField(key));
    extraContainer.lastElementChild.querySelector("input").focus();
    refreshPicker();
    refreshPreview();
  };
  extraContainer.onclick = event => {
    const button = event.target.closest(".remove-field");
    if (!button) return;
    const row = button.closest("[data-field-key]");
    if (row.querySelector("input").value && !confirm("Убрать заполненное поле из этой анкеты?")) return;
    const key = row.dataset.fieldKey;
    enabled.delete(key);
    row.remove();
    refreshPicker();
    refreshPreview();
    picker.focus();
  };
  const sigmas = {...starter.sigma};
  function showSigmas() {
    const container = form.querySelector("#sigma-fields");
    const keys = Object.keys(meta).filter(k=>meta[k].sigma && Boolean(form.elements.namedItem("obs:"+k)?.value));
    if (keys.join(",") === container.dataset.keys) return;
    container.querySelectorAll("input").forEach(i=>{ sigmas[i.name.slice(6)] = i.value; });
    container.dataset.keys = keys.join(",");
    container.innerHTML = keys.map(k=>field("sigma:"+k, meta[k].label, sigmas[k],
      'type="number" min="0.00001" step="any"', `Базовая σ · ${fmt(meta[k].sigma,3)} ${meta[k].unit}`)).join("");
  }
  function draft() {
    const visit = {date:form.elements.date.value, weight:numberInput(form,"weight"), obs:{}, sigma:{}, fields:[...enabled]};
    for (const key of ["height","hrtMonths","trainingMonths"]) {
      const n = numberInput(form,key);
      if (n !== undefined) visit[key] = n;
    }
    for (const key of Object.keys(meta).filter(k=>meta[k].sigma)) {
      const entry=form.elements.namedItem("obs:"+key);
      let n;
      if(entry?.type==="text"){
        if(!entry.value.trim())continue;
        const raw=entry.value.trim().split(/[\s;]+/);
        const series=raw.map(x=>Number(x.replace(",",".")));
        if(raw.length>30||raw.some(x=>!/^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(x))||
           series.some(x=>!Number.isFinite(x)||Math.abs(x)>10000||(key!=="breast_difference"&&x<=0)))
          throw Error(meta[key].label+pick(" · проверь числа и раздели повторы пробелом."," · check the numbers and separate readings with spaces."));
        n=series.reduce((a,b)=>a+b,0)/series.length;
        if(series.length>1)(visit.repeats??={})[key]=series;
      }else n=numberInput(form,"obs:"+key);
      if (n !== undefined) {
        visit.obs[key] = n;
        const sigmaField = form.elements.namedItem("sigma:"+key);
        if (sigmaField?.value) visit.sigma[key] = sigmaField.valueAsNumber;
      }
    }
    if (data.visits.some(v=>v.date===visit.date && v.date!==old?.date)) throw new Error("На эту дату уже есть визит. Открой его, чтобы добавить мерки.");
    const profile = old?.date && data.profile.forecastOrigin === old.date
      ? {...data.profile,forecastOrigin:visit.date} : data.profile;
    return {...data, profile, visitFields:form.elements.rememberFields.checked ? [...enabled] : data.visitFields,
      visits:[...data.visits.filter(v=>v.date!==old?.date),visit].sort((a,b)=>a.date.localeCompare(b.date))};
  }
  const preview = form.querySelector("#draft-preview");
  let timer, revision = 0, pending;
  function refreshPreview() {
    showSigmas();
    clearTimeout(timer);
    pending?.abort();
    const id = ++revision;
    if (!data.profile.age || !data.profile.height || !data.profile.referenceDate) {
      preview.textContent = "Для прогноза по журналу заполни профиль во вкладке «Личные данные и планы»."; return;
    }
    if (!form.checkValidity()) { preview.textContent = "Укажи дату и вес, чтобы увидеть предварительный прогноз."; return; }
    preview.textContent = "Пересчитываем предварительный прогноз…";
    timer = setTimeout(async () => {
      if (!form.isConnected || !dialog.open) return;
      pending = new AbortController();
      try {
        const candidate = draft();
        const value = await calculate(candidate, pending.signal);
        if(FORECAST_INDICES[metric]) await addIndices(value,candidate);
        const unit = fmtUnits(metric);
        if (form.isConnected && dialog.open && id === revision) {
          const median = value.points.at(-1)?.values[metric]?.[1];
          preview.textContent = `${meta[metric].label} через ${candidate.scenario.horizon} мес. · ${fmt(median,2)} ${unit}. В журнале будет ${value.observations} мерок.`;
        }
      } catch (e) {
        if (e.name !== "AbortError" && id === revision) preview.textContent = e.message;
      }
    }, 500);
  }
  form.oninput = refreshPreview;
  showSigmas();
  form.onsubmit = async e => {
    e.preventDefault();
    clearTimeout(timer); pending?.abort(); revision++;
    try { await commit(draft(), form, "Анкета сохранена"); }
    catch (error) { preview.textContent = error.message; }
  };
  form.querySelector("#delete-visit")?.addEventListener("click", () => {
    if (!confirm("Удалить этот визит вместе со всеми его мерками?")) return;
    data.visits = data.visits.filter(v=>v.date!==old.date);
    if (data.profile.forecastOrigin === old.date) data.profile.forecastOrigin = "";
    persist(); dialog.close(); route(); notice("Анкета удалена");
  });
}
async function showSources() {
  try {
    sourceCache ??= await offlineFetch("/sources.json").then(r=>r.json());
    if (page === "sources") { main.querySelector("#source-list").innerHTML = renderSources(sourceCache); wireSources(); }
  } catch {
    if (page === "sources") main.querySelector("#source-list").textContent = "Не удалось открыть реестр источников.";
  }
}
function backup() {
  modal("Данные и резервные копии", `<div class="prose">
    <p>Профиль, журнал и сценарии хранятся в текущем браузере на этом устройстве. Сервер не получает анкеты. Для переноса на другой адрес или устройство скачай JSON. Файл содержит личные данные без шифрования.</p>
    <div class="actions"><button id="export" class="button primary">Скачать JSON</button>
      <label class="field">Открыть резервную копию<input id="import" type="file" accept=".json,application/json"></label></div>
    <p id="import-status" role="status"></p>
    <div class="actions"><button id="clear" class="button danger">Очистить журнал и профиль</button>
      <button id="demo" class="button">Открыть пример</button></div></div>`);
  dialog.querySelector("#export").onclick = ()=>exportData(data);
  dialog.querySelector("#import").onchange = async e => {
    const file = e.target.files[0]; if (!file) return; e.target.value="";
    try {
      if (file.size > 8*1024*1024) throw new Error("Размер резервной копии должен быть до 8 МиБ.");
      let contents;
      try { contents=JSON.parse((await file.text()).replace(/^\uFEFF/,"")); }
      catch {throw new Error(englishRelease?"Cannot read this JSON file. Your journal is unchanged.":"Не удалось прочитать JSON. Текущий журнал сохранён без изменений.");}
      const imported = validate(contents, meta);
      if (!confirm("Заменить текущий профиль и журнал резервной копией?")) return;
      if (imported.profile.age && imported.profile.height && imported.profile.referenceDate) {
        await calculate({...imported, scenario:{...imported.scenario, weightMode:"stable", horizon:1, spatial:""}});
      }
      try {save(imported);} catch {
        throw new Error(englishRelease?"Your browser could not save this backup. The previous journal is unchanged. Check available space and storage permissions.":"Браузер не смог сохранить копию. Прежний журнал остался без изменений. Проверь свободное место и доступ к хранилищу.");
      }
      result=null; data = imported; metric="waist"; activeScenario=""; dialog.close(); route(); notice("Резервная копия восстановлена");
    } catch (error) { dialog.querySelector("#import-status").textContent = error.message; }
  };
  dialog.querySelector("#clear").onclick = () => {
    if (!confirm("Очистить профиль и все визиты в этом браузере?")) return;
    data = blank(); metric="waist"; activeScenario=""; persist(); dialog.close(); route(); notice("Журнал очищен");
  };
  dialog.querySelector("#demo").onclick = () => {
    if (!data.example && (data.visits.length || data.profile.referenceDate) &&
        !confirm("Заменить текущие данные демонстрационным примером? Сначала можешь скачать копию.")) return;
    data = demo(); metric="waist"; activeScenario=""; persist(); dialog.close(); route(); notice("Демонстрационный журнал открыт");
  };
}
try {
  meta = await offlineFetch("/api/meta").then(r=>r.json());
  meta.shoulder_girth.tip="Лента вокруг обоих плеч по наиболее выступающим точкам, руки свободно опущены. Не путай с обхватом грудной клетки.";
  meta.shoulder_width.tip="По прямой между наружными краями дельтовидных мышц. Для ширины по костным точкам выбери биакромиальную ширину.";
  meta.sitting_height.tip="От поверхности сиденья до макушки. Используется для оценки относительной длины ног.";
  data = load(meta);
  for(const [k,label] of Object.entries(FORECAST_INDICES))meta[k]={label,unit:"",group:"Индексы"};
  document.querySelector("#backup-button").onclick = backup;
  window.addEventListener("hashchange", route);
  route();
} catch (error) {
  main.textContent = "Не удалось открыть модель. Обнови страницу в современном браузере.";
}

} else {
const scoreDot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const vector = n => Array(n).fill(0);

function referenceMoments(rows, columns, dimension) {
  const values = rows.filter(row => columns.every(i => Number.isFinite(row[i])))
    .map(row => ({weight: row[0], x: columns.map(i => row[i])}));
  const weight = values.reduce((sum, row) => sum + row.weight, 0);
  const weight2 = values.reduce((sum, row) => sum + row.weight ** 2, 0);
  const effective = weight ** 2 / weight2;
  if (effective <= dimension + 2 || !Number.isFinite(effective)) return null;
  const mean = vector(dimension);
  for (const row of values) row.x.forEach((v, i) => { mean[i] += v * row.weight / weight; });
  const cov = Array.from({length: dimension}, () => vector(dimension));
  for (const row of values) {
    const residual = row.x.map((v, i) => v - mean[i]);
    const factor = row.weight / (weight - weight2 / weight);
    residual.forEach((a, i) => residual.forEach((b, j) => { cov[i][j] += factor * a * b; }));
  }
  return {values, weight, effective, mean, cov};
}

// Solve a symmetric positive definite system by a diagonally scaled Cholesky factorization.
function scoreSolve(cov, rhs) {
  const n = rhs.length;
  const sd = rhs.map((_, i) => Math.sqrt(cov[i][i]));
  const lower = rhs.map(() => vector(n));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      const value = cov[i][j] / (sd[i] * sd[j]) - scoreDot(lower[i], lower[j]);
      if (i === j && !(value > 1e-10)) return null;
      lower[i][j] = i === j ? Math.sqrt(value) : value / lower[j][j];
    }
  }
  const y = vector(n);
  const x = vector(n);
  for (let i = 0; i < n; i++) y[i] = (rhs[i] / sd[i] - scoreDot(lower[i], y)) / lower[i][i];
  for (let i = n - 1; i >= 0; i--) {
    let residual = y[i];
    for (let j = i + 1; j < n; j++) residual -= lower[j][i] * x[j];
    x[i] = residual / lower[i][i];
  }
  return x.map((v, i) => v / sd[i]);
}

function scoreAuc(male, female) {
  let total = 0, strictlyBelow = 0, first = 0;
  for (const row of female) {
    while (first < male.length && male[first].score < row.score) strictlyBelow += male[first++].weight;
    let tied = 0;
    for (let i = first; i < male.length && male[i].score === row.score; i++) tied += male[i].weight;
    total += row.weight * (strictlyBelow + tied / 2);
  }
  return total;
}

function empiricalDensity(rows, deviation, effective) {
  const bandwidth = Math.max(.02, 1.06 * deviation * effective ** -.2);
  const denominator = bandwidth * Math.sqrt(2 * Math.PI);
  return x => rows.reduce((sum, row) =>
    sum + row.weight * Math.exp(-.5 * ((x - row.score) / bandwidth) ** 2), 0) / denominator;
}


// Join already aligned columns from build_score_reference (one row per NHANES participant).
function combineReferences(ref) {
  const keys=[...new Set(Object.values(ref).flatMap(c=>c.keys))];
  const base=ref.nhanes;
  let index=0;
  const groups=base.groups.map(rows=>rows.map(row=>[...row,...base.scanColumns[index++]]));
  if(index!==base.scanColumns.length) throw Error("NHANES record mismatch");
  return {keys, studies:[ref.ansur1,ref.ansur2,{keys:ref.dxa.keys,groups}]};
}

function protocolBlocks(study,fields,controls) {
  const columns=fields.map(k=>study.keys.indexOf(k)+1);
  const controlColumns=controls.map(k=>study.keys.indexOf(k)+1);
  const patterns=new Map();
  study.groups.forEach((rows,sex)=>{
    for (const row of rows) {
      if(!controlColumns.every(i=>i>0 && row[i]>0)) continue;
      const ids=columns.flatMap((col,j)=>col && row[col]>0 ? [j] : []);
      if(!ids.length)continue;
      const key=ids.join(",");
      if(!patterns.has(key))patterns.set(key,{ids,groups:[[],[]]});
      patterns.get(key).groups[sex].push([row[0],...ids.map(j=>Math.log(row[columns[j]])),...controlColumns.map(i=>Math.log(row[i]))]);
    }
  });
  const result=[];
  for(const {ids,groups} of patterns.values()){
    const n=ids.length,size=n+controls.length;
    const raw=groups.map(rows=>referenceMoments(rows,Array.from({length:size},(_,i)=>i+1),size));
    if(raw.includes(null))continue;
    const pooled=raw[0].cov.map((row,i)=>row.map((v,j)=>(v+raw[1].cov[i][j])/2));
    const controlCov=pooled.slice(n).map(row=>row.slice(n));
    const slopes=pooled.slice(0,n).map(row=>scoreSolve(controlCov,row.slice(n)));
    if(slopes.includes(null))continue;
    const residual=x=>slopes.map((beta,i)=>x[i]-scoreDot(beta,x.slice(n)));
    const [a,b]=raw.map(g=>residual(g.mean));
    const mid=a.map((v,i)=>(v+b[i])/2);
    const scale=slopes.map((beta,i)=>Math.sqrt(Math.max(1e-10,pooled[i][i]-scoreDot(beta,pooled[i].slice(n)))));
    const standard=x=>residual(x).map((v,i)=>(v-mid[i])/scale[i]);
    const gap=b.map((v,i)=>(v-a[i])/scale[i]);
    const count=groups[0].length+groups[1].length;
    const samples=raw.map(g=>g.values.map(row=>({x:standard(row.x),weight:row.weight/g.weight})));
    result.push({ids,raw,count,standard,gap,samples});
  }
  return result;
}

// One regularised Fisher direction for the entire reference. Each observation
// contributes only its own measured features. Protocol shares match for both groups.
function fitReferenceScore(cohort,fields,controls) {
  if(!fields.length)return null;
  const studies=cohort.studies||[cohort];
  const blocks=studies.flatMap(s=>protocolBlocks(s,fields,controls));
  const n=fields.length,total=blocks.reduce((sum,b)=>sum+b.count,0);
  if(!total)return null;
  const cov=Array.from({length:n},()=>vector(n)),gap=vector(n);
  for(const block of blocks){
    const {ids,samples}=block;
    block.share=block.count/total;
    ids.forEach((id,i)=>gap[id]+=block.share*block.gap[i]);
    samples.forEach((rows,sex)=>{
      const sign=sex===0?-.5:.5;
      for(const row of rows){
        const w=.5*block.share*row.weight;
        const residual=row.x.map((v,i)=>v-sign*block.gap[i]);
        for(let i=0;i<ids.length;i++){
          const target=cov[ids[i]],factor=residual[i]*w;
          for(let j=0;j<ids.length;j++)target[ids[j]]+=factor*residual[j];
        }
      }
    });
  }
  cov.forEach((row,i)=>row[i]+=.10);
  const direction=scoreSolve(cov,gap);
  if(!direction)return null;
  const distance=scoreDot(direction,gap);
  if(!(distance>=.25))return null;
  const axis=direction.map(v=>2*v/distance);
  const apply=(block,x)=>block.ids.reduce((s,id,i)=>s+axis[id]*x[i],0);
  const project=(x,values)=>{
    if(![...x,...values].every(v=>Number.isFinite(v)&&v>0))return null;
    const logs=values.map(Math.log);
    return blocks.reduce((sum,b)=>sum+b.share*apply(b,b.standard([...b.ids.map(id=>Math.log(x[id])),...logs])),0);
  };
  const distributions=[0,1].map(sex=>{
    const rows=blocks.flatMap(b=>b.samples[sex].map(row=>({
      score:apply(b,row.x),weight:row.weight*b.share
    }))).sort((a,b)=>a.score-b.score);
    const sd=Math.sqrt(rows.reduce((sum,r)=>sum+r.weight*(r.score-(sex?1:-1))**2,0));
    const effective=1/rows.reduce((sum,r)=>sum+r.weight**2,0);
    return {rows,sd,count:rows.length,density:empiricalDensity(rows,sd,effective)};
  });
  const ranges=controls.map((_,j)=>blocks.flatMap(b=>b.raw.map(g=>{
    const values=g.values.map(r=>r.x[b.ids.length+j]);
    return [Math.min(...values),Math.max(...values)];
  })));
  const outside=values=>controls.filter((_,i)=>ranges[i].some(([lo,hi])=>Math.log(values[i])<lo || Math.log(values[i])>hi));
  return {project,distributions,outside,auc:scoreAuc(...distributions.map(g=>g.rows)),
    used:new Set(blocks.flatMap(b=>b.ids.map(i=>fields[i])))};
}

function interpolateScore(points, date) {
  const end = points.findIndex(point => point.date >= date);
  if (end < 0 || !points.length) return null;
  const right = points[end];
  if (right.date === date) return right.mid;
  if (end === 0) return null;
  const left = points[end - 1];
  if (left.mid == null || right.mid == null) return null;
  const t = (Date.parse(date) - Date.parse(left.date)) / (Date.parse(right.date) - Date.parse(left.date));
  return left.mid + t * (right.mid - left.mid);
}



// All five share one set of people. Never reconstruct individual covariance from marginal tables.
const INDEX_METHODS={
  mean4:"Four-index average", silhouette:"Silhouette", extended:"Extended silhouette",
  morph:"Morphology · LDA", nonlinear:"Nonlinear index"
};
const INDEX_KEYS="height_cm weight_kg age_years bmi bust underbust waist abdomen hip upper_hip shoulder_width shoulder_girth biacromial hip_breadth chest_breadth chest_depth buttock_depth thigh_proximal waist_breadth_navel waist_depth_navel sitting_height wrist".split(" ");
const indexText={
  mean4:"Each of the four indices contributes 25%, including the experimental nonlinear index. The original score is excluded.",
  silhouette:"Silhouette score. Waist/hips −40%, shoulder girth/hips −35%, bust/underbust +25%. The weights are assumptions.",
  extended:"Extended silhouette score. Waist/hips −30%, shoulder width/hip width −25%, bust/underbust +20%, underbust/height −10%, leg length/height +10%, upper hips/waist +5%. The weights are assumptions.",
  morph:"Morphology score. Linear discriminant analysis uses differences between group means and correlations within groups. By default, the model adjusts for age, height and BMI.",
  nonlinear:"Nonlinear index. An experimental formula combines bust and rib cage measurements, shoulders and hips. It has not been trained on human ratings."
};
let ldaAdjusted=true, selectedIndex="mean4";
const indexMean=a=>a.reduce((s,v)=>s+v,0)/a.length;
function indexStats(a){
  const mean=indexMean(a);
  return {mean,sd:Math.sqrt(indexMean(a.map(x=>(x-mean)**2)))};
}
function indexRatios(x){
  return [x.waist/x.hip,x.shoulder_girth/x.hip,x.bust/x.underbust,x.shoulder_width/x.hip_breadth,
    x.underbust/x.height_cm,1-x.sitting_height/x.height_cm,x.upper_hip/x.waist,x.chest_breadth/x.height_cm];
}
function indexLda(groups,fields,adjust){
  const controls=adjust?["age_years","height_cm","bmi"]:[];
  const keys=[...controls,...fields], n=controls.length;
  const [a,b]=groups.map(g=>referenceMoments(g.map(x=>[1,...keys.map(k=>x[k])]),keys.map((_,i)=>i+1),keys.length));
  const cov=a.cov.map((row,i)=>row.map((v,j)=>
    (v*(a.weight-1)+b.cov[i][j]*(b.weight-1))/(a.weight+b.weight-2)));
  const cc=cov.slice(0,n).map(row=>row.slice(0,n));
  const slope=fields.map((_,i)=>n?scoreSolve(cc,cov[n+i].slice(0,n)):[]);
  const residual=v=>slope.map((s,i)=>v[i+n]-scoreDot(s,v));
  const within=slope.map((s,i)=>fields.map((_,j)=>
    (cov[n+i][n+j]-scoreDot(s,cov[n+j]))*(i===j?1.01:1)));
  const w=scoreSolve(within,residual(b.mean.map((v,i)=>v-a.mean[i])));
  if(!w) throw Error("Unable to estimate LDA coefficients for these measurements.");
  return x=>scoreDot(w,residual(keys.map(k=>x[k])));
}
function indexCalibration(ref,fields,adjust,missing=[]){
  const groups=ref.groups.map((g,j)=>g.map((row,i)=>{
    const x=Object.fromEntries(ref.keys.map((k,c)=>[k,row[c+1]]));
    x.age_years=ref.ages[j][i]; x.bmi=x.weight_kg/(x.height_cm/100)**2;
    x.upper_hip=(x.abdomen+x.hip)/2;
    return x;
  }));
  const all=groups.flat();
  // Estimate width elasticities within each group; never use the group label
  // of a user. A common regression intercept is applied to missing widths.
  function widthModel(num,den){
    const log=x=>Math.log(x[den]/x.height_cm),out=x=>Math.log(x[num]/x.height_cm);
    let xy=0,xx=0;
    for(const g of groups){
      const a=indexMean(g.map(log)),b=indexMean(g.map(out));
      for(const row of g){xy+=(log(row)-a)*(out(row)-b);xx+=(log(row)-a)**2;}
    }
    const slope=xy/xx;
    const intercept=indexMean(all.map(row=>out(row)-slope*log(row)));
    return {slope,estimate:x=>x.height_cm*Math.exp(intercept+slope*log(x))};
  }
  const proxy={hip_breadth:widthModel("hip_breadth","hip"),chest_breadth:widthModel("chest_breadth","underbust")};
  const sitting=indexMean(all.map(row=>row.sitting_height/row.height_cm));
  proxy.sitting_height={slope:0,estimate:x=>x.height_cm*sitting};
  for(const k of missing)for(const x of all)x[k]=proxy[k].estimate(x);
  const ratios=all.map(indexRatios);
  const stats=ratios[0].map((_,i)=>indexStats(ratios.map(r=>r[i])));
  const lda=indexLda(groups,fields,adjust);
  function raw(x){
    const [w,s,b,p,u,l,h,c]=indexRatios(x).map((v,i)=>stats[i].sd<1e-8?0:(v-stats[i].mean)/stats[i].sd);
    const t=Math.tanh;
    return {silhouette:-.4*w-.35*s+.25*b,extended:-.3*w-.25*p+.2*b-.1*u+.1*l+.05*h,
      morph:lda(x),nonlinear:-.35*t(w)-.25*t(p)*(1+.12*t(s))+.28*t(b)*(1-.18*t(c))-.12*t(s)};
  }
  const scores=groups.map(g=>g.map(raw));
  const bounds=Object.keys(scores[0][0]).map(k=>[k,...scores.map(g=>indexMean(g.map(x=>x[k])))]);
  function normalize(r){
    const out=Object.fromEntries(bounds.map(([k,a,b])=>[k,(2*r[k]-a-b)/(b-a)]));
    out.mean4=indexMean(Object.values(out));
    return out;
  }
  const normalized=scores.map(g=>g.map(normalize));

  return {normalized,project:x=>normalize(raw(x)),proxy};
}
function makeIndexSet(reference,forecast,person,adjust){
  const ref=reference.ansur1;
  const visits=person.visits.filter(v=>v.date<=forecast.origin).sort((a,b)=>a.date.localeCompare(b.date));
  const last=k=>visits.filter(v=>v.obs?.[k]>0).at(-1);
  const valid=k=>forecast.points.every(p=>p.values[k]?.[1]>0);
  const secondary=["waist_depth_navel","waist_breadth_navel"];
  const fields=ref.keys.filter(k=>["height_cm","weight_kg"].includes(k)?!adjust:
    secondary.includes(k)?!!last(k):valid(k)||!!last(k));

  const proxies={hip_breadth:"hip",chest_breadth:"underbust",sitting_height:"height_cm"};
  const missing=Object.keys(proxies).filter(k=>!valid(k)&&!last(k));
  const cal=indexCalibration(ref,fields,adjust,missing);
  const needed=new Set();
  const timeline=forecast.points.map(p=>{
    const x=Object.fromEntries(INDEX_KEYS.map(k=>[k,p.values[k]?.[1]]));
    x.height_cm ||= person.profile.height;
    x.age_years ||= Number(person.profile.age)+(Date.parse(p.date)-Date.parse(person.profile.referenceDate))/31557600000;
    x.bmi=x.weight_kg/(x.height_cm/100)**2;
    for(const k of ref.keys){
      if(valid(k)||proxies[k]) continue;
      if(last(k)) x[k]=last(k).obs[k];
    }
    for(const [k,base] of Object.entries(proxies)){
      if(valid(k)) continue;
      const v=last(k);
      if(!v){needed.add(k);x[k]=cal.proxy[k].estimate(x);}
      else if(k==="sitting_height") x[k]=v.obs[k];
      else x[k]=v.obs[k]*(x[base]/(v.obs[base]||forecast.points[0].values[base][1]))**cal.proxy[k].slope;
    }
    if(!last("upper_hip")||!x.upper_hip){x.upper_hip=(x.hip+x.abdomen)/2;needed.add("upper_hip");}
    return {date:p.date,scores:cal.project(x)};
  });
  const result={fields,needed:[...needed],elasticity:cal.proxy.hip_breadth.slope};
  for(const k of Object.keys(INDEX_METHODS)){
    const points=timeline.map(({date,scores})=>({date,mid:scores[k]}));
    result[k]={points:points.every(p=>Number.isFinite(p.mid))?points:[],fit(){
      const distributions=cal.normalized.map(g=>{
        const values=g.map(r=>r[k]),{sd}=indexStats(values);
        const rows=values.map(score=>({score,weight:1/g.length})).sort((a,b)=>a.score-b.score);
        return {count:g.length,rows,sd,density:empiricalDensity(rows,sd,g.length)};
      });
      return {distributions,auc:scoreAuc(...distributions.map(g=>g.rows))};
    }};
  }
  return result;
}
function indexHelp(set,meta){
  return `<p>The four indices use 3,981 people in ANSUR I, a 1988 US military survey. The other datasets lack the full set of measurements. Male and female means are −1 and +1. Values can extend beyond these points. The scale cannot measure identity or treatment success.</p>
  <p>Ratios are standardised across the sample. The sign indicates direction. Indices use the median of each measurement on each forecast date and linear interpolation between dates.</p>
  <p>Leg length is approximated by standing height minus sitting height. For ANSUR I, upper hip girth is the average of abdominal and hip girths. The same estimate is used if your upper hip measurement is missing. Where hip width has to be inferred from girth, the fallback relationship comes from ANSUR I. At a fixed height, a 1% change in girth corresponds to about ${fmt(set.elasticity,2)}% change in width. Applying a relationship between people to change over time is an assumption. If sitting height is unknown, the leg length contribution is neutral. One-off measurements without a forecast stay at their last recorded values.</p>
  ${Object.values(indexText).map(t=>`<p>${t}</p>`).join("")}
  <p>LDA measurements · ${set.fields.map(k=>meta[k].label).join(", ")}. To stabilise the estimate, the model adds 1% of each variable’s variance to the covariance diagonal. AUC describes separation within the same sample used to construct the scale.</p>
  <p>T is the hyperbolic tangent of each standardised ratio. The experimental formula uses manually chosen coefficients. −0.35 T(waist/hips) − 0.25 T(shoulder width/hip width) × [1 + 0.12 T(shoulder girth/hips)] + 0.28 T(bust/underbust) × [1 − 0.18 T(chest width/height)] − 0.12 T(shoulder girth/hips).</p>`;
}


const scoreNames = {
  ansur1: "ANSUR I · 1988",
  ansur2: "ANSUR II · 2010–2012",
  nhanes: "NHANES · 2017–2018",
  dxa: "NHANES · DXA · 2017–2018",
};
const scoreSources = {
  ansur1: ["https://www.openlab.psu.edu/datasets/ansur/"],
  ansur2: ["https://www.openlab.psu.edu/datasets/ansur2/"],
  nhanes: ["https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/BMX_J.htm"],
  dxa: ["https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/DXX_J.htm",
        "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/DXXAG_J.htm"],
};

const scorePreferences = {source:"combined", height:true, weight:true, excluded:new Set(["fat_pct","bone_mineral_kg","waist_breadth_navel","waist_depth_navel","appendicular_lean_soft_kg","android_gynoid_fat_ratio","dxa_vat_kg"])};

const scoreCopy = {
  en: {
    title: "Anthropometric score",
    intro: "See where your forecast measurements fall relative to two reference groups.",
    forecast: "Forecast settings",
    loading: "Loading forecasts and reference data…",
    date: "Forecast date",
    reference: "Reference dataset",
    height: "Compare at the same height",
    combined: "Combined · ANSUR I + II and NHANES",
    weight: "Adjust for weight on each date",
    fields: "Measurements included in the score",
    missing: "No forecast across the full period",
    male: "Male reference group",
    female: "Female reference group",
    marker: "Your forecast",
    densities: "Distributions on the selected date",
    change: "Score over time",
    details: "Scores on forecast dates",
    source: "Sources for this dataset",
    mainSource: "Protocol and data",
    regionalSource: "Regional DXA data",
    method: "How the score is calculated",
    notes: "A single regularised Fisher scale compares the available measurements. The two group means are −1 and +1. Intermediate dates use linear interpolation. Values can lie beyond both anchors.",
    conditions: "Height and weight are used only for size adjustment. When enabled, the model removes the typical log-linear relationship between each measurement and the selected control on each date. Proportion changes can still change the score.",
    scope: "The combined reference pools two US military surveys with civilian NHANES records. DXA results are linked to NHANES without duplicate participants. Each protocol contributes by eligible sample count, with survey weights within NHANES. Missing measurements contribute zero. Small incomplete subgroups may be omitted. This comparison does not measure HRT effectiveness.",
    invalid: "The scale is unstable or the groups are too close for these measurements. Try including more measurements or removing a control.",
    empty: "Select at least one measurement to build the scale.",
    auc: "Group separation (AUC)",
    weak: "The distributions overlap substantially. Scores based on these measurements are hard to interpret.",
    outside: "Outside the observed range of at least one group",
    noData: "Select a dataset and measurements to draw the chart.",
    trends: "Score trajectory by forecast date",
    axis: "Score",
    analogy: "Bonepill methodology",
  },
};

const scoreSeriesColors = ["#83b9ff", "#f0a8cb"];

function scoreDensityPlot(fit, selected, points, copy) {
  const width = 720, height = 265;
  const left = 37, right = 683, top = 22, bottom = 222;
  const [male, female] = fit.distributions;
  const min = Math.min(-1 - 4 * male.sd, 1 - 4 * female.sd, ...points.map(p => p.mid - .15));
  const max = Math.max(-1 + 4 * male.sd, 1 + 4 * female.sd, ...points.map(p => p.mid + .15));
  const step = (max - min) / 160;
  const samples = Array.from({length:161}, (_, i) => min + step * i);
  const curves = fit.distributions.map(group => samples.map(group.density));
  const peak = Math.max(...curves.flat()) * 1.06;
  const x = value => left + (value - min) / (max - min) * (right - left);
  const y = value => bottom - value / peak * (bottom - top);
  const round = n => n.toFixed(2);
  const fitTicks = [-1, 0, 1].map(value =>
    `<path d="M${round(x(value))} ${top}V${bottom}" class="score-gridline"/>
    <text x="${round(x(value))}" y="${bottom + 21}" text-anchor="middle">${value === -1 ? "−1" : value === 1 ? "+1" : "0"}</text>`).join("");
  const curvesHTML = curves.map((values, i) => {
    const line = values.map((value, j) => `${j ? "L" : "M"}${round(x(samples[j]))} ${round(y(value))}`).join("");
    return `<path d="${line}L${right} ${bottom}H${left}Z" fill="${scoreSeriesColors[i]}" fill-opacity=".17"/>
      <path d="${line}" stroke="${scoreSeriesColors[i]}" stroke-width="2.5" fill="none"/>`;
  }).join("");
  return `<svg class="score-density" viewBox="0 0 ${width} ${height}" role="img" aria-label="${copy.densities}">
    <path d="M${left} ${bottom}H${right}" class="score-gridline"/>${fitTicks}${curvesHTML}
    <path class="score-marker" data-score-marker d="M${round(x(selected))} ${top}V${bottom}"/>
    <text x="${left}" y="${height - 6}">${copy.axis}</text></svg>`;
}

async function renderScore(root, options) {
  const {meta, hero, banner, signal, readReference, calculate, selectedDate} = options;
  const copy = scoreCopy[document.documentElement.lang === "en" ? "en" : "ru"];
  root.innerHTML = hero(copy.title, copy.intro, `<a href="#forecast" class="button">${copy.forecast}</a>`) + banner +
    `<section class="card score-status" role="status">${copy.loading}</section>`;
  const status = root.querySelector(".score-status");
  let reference, forecast, scoreKeys;
  try {
    const raw = await readReference();
    reference = {combined:combineReferences(raw),...raw};
    if (signal.aborted) return;
    scoreKeys=[...new Set([...INDEX_KEYS,...Object.values(reference).flatMap(cohort => cohort.keys)])];
    forecast=await calculate(scoreKeys,signal);
    if (signal.aborted) return;
  } catch (error) {
    if (!signal.aborted) status.textContent = error.message;
    return;
  }

  status.outerHTML = `<div class="stack score-layout">
    <section class="card score-controls">
      <div class="score-inputs">
        <label class="field"><span>Scoring method</span><select id="score-method"><option value="legacy">Original score · 5.4</option>${Object.entries(INDEX_METHODS).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select></label>
        <label class="field"><span>${copy.reference}</span><select id="score-reference">
          ${Object.entries({combined:copy.combined,...scoreNames}).map(([id, name]) => `<option value="${id}">${name}</option>`).join("")}</select></label>
        <label class="field"><span>${copy.date}</span><input id="score-date" type="date" required></label>
      </div>
      <label class="check" id="adjust-line"><input type="checkbox" id="lda-adjust"> Adjust LDA for age, height and BMI</label>
      <p class="hint" id="index-description"></p>
      <div id="method-values"></div>
      <div class="score-controls-checks">
        <label class="check"><input id="score-height" type="checkbox" checked> ${copy.height}</label>
        <label class="check"><input id="score-weight" type="checkbox"> ${copy.weight}</label>
      </div>
      <details><summary>${copy.fields}</summary><div id="score-fields" class="score-fields"></div><p id="score-missing" class="hint"></p></details>
    </section>
    <section class="card chart-card">
      <header class="chart-head"><div><h2>${copy.densities}</h2><p id="score-subtitle"></p></div>
        <div class="score-value" id="score-value" aria-live="polite">—</div></header>
      <div id="score-density"></div>
      <p class="hint" id="position56"></p>
      <div class="legend score-legend">
        <span><i style="background:${scoreSeriesColors[0]}"></i>${copy.male} <b id="score-male"></b></span>
        <span><i style="background:${scoreSeriesColors[1]}"></i>${copy.female} <b id="score-female"></b></span>
        <span><i class="score-marker-key"></i>${copy.marker}</span>
      </div>
      <p class="hint" id="score-fit-note"></p>
      <p class="hint" id="score-warning" role="status"></p>
    </section>
    <section class="card chart-card">
      <header class="chart-head"><div><h2>${copy.change}</h2></div></header>
      <div class="chart-stage"><canvas role="img" aria-label="${copy.trends}"></canvas><div class="chart-tip" hidden></div></div>
      <div class="legend" id="scenario-colors"></div>
      <div id="comparison56" aria-live="polite"></div>
      <details><summary>${copy.details}</summary><div id="score-table" class="table-wrap"></div></details>
    </section>
    <section class="prose"><details id="new-notes"><summary>Formulas, measurements and limitations</summary><div id="new-help"></div></details><details id="old-notes"><summary>${copy.method}</summary>
      <p>${copy.notes}</p><p>${copy.conditions}</p><p>${copy.scope}</p>
      <p><a href="https://bonepill.io/about" target="_blank" rel="noopener noreferrer">${copy.analogy}</a></p></details>
      <p id="score-sources"></p>
    </section>
  </div>`;
  const get = id => root.querySelector("#" + id);
  const method=get("score-method");
  if(Object.hasOwn(INDEX_METHODS,options.method)||options.method==="legacy") selectedIndex=options.method;
  method.value=selectedIndex;
  let cache;
  get("lda-adjust").checked=ldaAdjusted;
  get("lda-adjust").onchange=e=>{ldaAdjusted=e.target.checked;cache=null;refit()};
  method.onchange=()=>{selectedIndex=method.value;refit()};
  get("method-values").onclick=e=>{
    const button=e.target.closest("[data-index]");
    if(button){method.value=button.dataset.index;method.onchange();}
  };
  const date = get("score-date");
  const source = get("score-reference");
  const heights = get("score-height");
  const weights = get("score-weight");
  const origin = forecast.points[0];
  const last = forecast.points.at(-1);
  const med = (point, key) => point.values[key]?.[1];
  date.min = origin.date;
  date.max = last.date;
  date.value = selectedDate >= date.min && selectedDate <= date.max ? selectedDate : date.max;
  heights.disabled = !Number.isFinite(med(origin, "height_cm"));
  heights.checked = !heights.disabled && scorePreferences.height;
  weights.disabled = !Number.isFinite(med(origin, "weight_kg"));
  weights.checked = !weights.disabled && scorePreferences.weight;
  source.value = scorePreferences.source;
  const {excluded} = scorePreferences;
  let points = [], fitted, controls56=[], fields56=[], alternatives=[], variants=[], comparisonError="";
  const s56=options.person.scenario;
  const plans=[];
  if(s56.weightMode!=="stable"){
    const kg=origin.values.weight_kg[1];
    const held=s56.weightMode==="schedule"?{weightMode:"schedule",weightSchedule:s56.weightSchedule.map(t=>({...t,weight:kg}))}:{weightMode:"stable"};
    plans.push({label:"At starting weight",effect:"Weight plan",color:"#a7e4c4",settings:held});
  }
  if(s56.trainingRate>0||s56.trainingSchedule.some(t=>t.rate>0)){
    plans.push({label:"No further training",effect:"Training",color:"#83b9ff",settings:{trainingRate:0,trainingSchedule:s56.trainingSchedule.map(t=>({...t,rate:0}))}});
  }
  function refreshComparisons(){
    alternatives=variants.map(v=>{
      const series=method.value==="legacy"?v.f.points.map(p=>({date:p.date,mid:fitted?.project(fields56.map(k=>med(p,k)),controls56.map(k=>med(p,k)))})):
        v.results[Number(ldaAdjusted)][method.value].points;
      return {...v,points:series};
    }).filter(v=>v.points.length&&v.points.every(p=>Number.isFinite(p.mid)));
  }
  function describe(value){
    const show=n=>n==null?"—":(n>0?"+":"")+fmt(n,3);
    const at=(f,k)=>interpolateScore(f.points.map(p=>({date:p.date,mid:med(p,k)})),date.value);
    const box=get("comparison56");
    get("scenario-colors").innerHTML=alternatives.length?[{label:"My plan",color:"#cfb1ff"},...alternatives].map(v=>`<span><i style="background:${v.color}"></i>${v.label}</span>`).join(""):"";
    get("position56").textContent="";
    if(value==null){box.innerHTML="";return;}
    const female=fitted.distributions[1];
    const rank=female.rows.reduce((t,r)=>t+(r.score<value?r.weight:r.score===value ? .5*r.weight : 0),0)*100;
    const label=rank>99.9?">99,9":rank<.1?"<0,1":fmt(rank,1);
    get("position56").textContent=(method.value==="legacy"&&source.value==="combined"?"The pooled datasets cover different measurements, so there is no personal percentile.":`Share of the female reference group with a lower index — ${label}%.`)+" +1 is the female group mean. It is neither a maximum nor a probability of how others will perceive you.";
    const metrics=["weight_kg","fat_pct","waist","hip","shoulder_girth","shoulder_width","bust","underbust"];
    const row=(name,x,others,digits=2)=>`<tr><td>${name}</td><td>${fmt(x,digits)}</td>${others.map(n=>`<td>${fmt(n,digits)}</td>`).join("")}</tr>`;
    box.innerHTML=`<h3>What changes the score?</h3><p class="hint">${dateLabel(date.value,true)} · Since the forecast start ${show(value-points[0].mid)}</p>
      ${alternatives.length?`<div class="cards">${alternatives.map(v=>`<div class="stat"><small>${v.effect} · difference</small><strong>${show(value-interpolateScore(v.points,date.value))}</strong></div>`).join("")}</div>`:""}
      <p class="hint">${comparisonError||(!plans.length?"Change the planned weight or training to compare scenarios.":variants.length<plans.length?"Updating comparison…":"Each difference compares your plan with one alternative. The effects overlap and cannot be added up.")}</p>
      <div class="table-wrap"><table><thead><tr><th>Metric</th><th>At the start</th><th>My plan</th>${alternatives.map(v=>`<th>${v.label}</th>`).join("")}</tr></thead><tbody>
      ${row("Index",points[0].mid,[value,...alternatives.map(v=>interpolateScore(v.points,date.value))],3)}
      ${metrics.map(k=>row(meta[k].label+" · "+meta[k].unit,med(origin,k),[at(forecast,k),...alternatives.map(v=>at(v.f,k))])).join("")}</tbody></table></div>
      <p class="hint">Measure shoulder girth around both arms and your torso at the deltoids. For shoulder width, use the outermost points of the deltoids. Record the distance between bony landmarks separately.</p>`;
  }
  const chart = attachChart(root.querySelector("canvas"), root.querySelector(".chart-tip"), () => ({
    series:[{label:copy.marker, points},...alternatives], unit:"", placeholder:copy.noData, selectedDate:date.value,
  }));
  signal.addEventListener("abort", () => chart.destroy(), {once:true});

  function updateDate() {
    if (!date.validity.valid) return;
    const value = fitted ? interpolateScore(points, date.value) : null;
    get("score-value").textContent = value == null ? "—" : (value > 0 ? "+" : "") + fmt(value, 3);
    get("score-subtitle").textContent = dateLabel(date.value, true);
    get("score-density").innerHTML = value == null ? "" : scoreDensityPlot(fitted, value, points, copy);
    get("method-values").innerHTML=method.value==="legacy"?"":Object.entries(INDEX_METHODS).map(([k,v])=>{
      const series=cache[k].points;
      const n=series.length?interpolateScore(series,date.value):null;
      return `<button type="button" aria-pressed="${method.value===k}" data-index="${k}"><small>${v}</small><strong>${n==null?"—":fmt(n,3)}</strong></button>`;
    }).join("");
    describe(value);chart.draw();
  }
  function refit() {
    const k=method.value, isNew=k!=="legacy";
    for(const el of [source.parentElement,root.querySelector(".score-controls-checks"),get("score-fields").closest("details"),get("old-notes")]) el.hidden=isNew;
    get("adjust-line").hidden=!(k==="mean4"||k==="morph");
    get("new-notes").hidden=!isNew;
    get("index-description").hidden=!isNew;
    if(isNew){
      cache ||= makeIndexSet(reference,forecast,options.person,ldaAdjusted);
      points=cache[k].points;
      fitted=points.length?cache[k].fit():null;
      get("index-description").textContent=indexText[k];
      get("new-help").innerHTML=indexHelp(cache,meta);
      get("score-male").textContent="(n = 1 773)";
      get("score-female").textContent="(n = 2 208)";
      get("score-fit-note").textContent=fitted?`ANSUR I · Group means −1 and +1 · AUC on the original sample ${fmt(fitted.auc,3)}`:"Insufficient data for this index.";
      const used=cache.needed.filter(f=>k==="mean4"||k==="extended"&&f!=="chest_breadth"||k==="nonlinear"&&["chest_breadth","hip_breadth"].includes(f));
      get("score-warning").textContent=(used.length?"Estimated measurements "+used.map(f=>meta[f].label.toLowerCase()).join(", ")+". ":"")+
        (["mean4","extended"].includes(k)?"The reference uses abdominal and hip girths to estimate upper hip girth. ":"")+"The index cannot predict how other people will see you.";
      get("score-sources").innerHTML=`<a href="${scoreSources.ansur1[0]}" target="_blank" rel="noopener noreferrer">ANSUR I · 1988</a> · 3,981 people. Only this dataset includes bust, underbust and hip width together.`;
      finishScore();return;
    }
    const cohort = reference[source.value];
    const available = cohort.keys.filter(key => forecast.points.every(point => Number.isFinite(med(point, key)) && med(point,key)>0));
    const controls = [];
    if (heights.checked) controls.push("height_cm");
    if (weights.checked) controls.push("weight_kg");
    const choices = available.filter(key => !["height_cm","weight_kg"].includes(key));
    const fields = choices.filter(key => !excluded.has(key));
    get("score-fields").innerHTML = choices.map(key =>
      `<label class="check"><input type="checkbox" value="${key}" ${excluded.has(key) ? "" : "checked"}> ${meta[key].label}</label>`).join("");
    const missing = cohort.keys.filter(key => !available.includes(key));
    get("score-missing").textContent = missing.length ? `${copy.missing} · ${missing.map(key => meta[key].label).join(", ")}` : "";
    const urls = source.value==="combined" ? Object.values(scoreSources).flat() : scoreSources[source.value];
    get("score-sources").innerHTML = `${copy.source} · ${urls.map((url, i) =>
      `<a href="${url}" target="_blank" rel="noopener noreferrer">${source.value==="combined" ? ["ANSUR I","ANSUR II","NHANES","DXA","DXA · AG"][i] : i ? copy.regionalSource : copy.mainSource}</a>`).join(" · ")}`;
    fields56=fields;controls56=controls;
    fitted = fitReferenceScore(cohort, fields, controls);
    const cv = p=>controls.map(k=>med(p,k));
    const fv = p=>fields.map(k=>med(p,k));
    points = fitted ? forecast.points.map(p=>({date:p.date,mid:fitted.project(fv(p),cv(p))})) : [];
    get("score-male").textContent = fitted ? `(n = ${fmt(fitted.distributions[0].count, 0)})` : "";
    get("score-female").textContent = fitted ? `(n = ${fmt(fitted.distributions[1].count, 0)})` : "";
    get("score-fit-note").textContent = fitted ? `${copy.auc} · ${fmt(fitted.auc, 5)}` : "";
    const warnings = [];
    if (!fitted) warnings.push(fields.length ? copy.invalid : copy.empty);
    if (fitted?.auc < .75) warnings.push(copy.weak);
    if (fitted && fields.includes("bust") &&
        fitted.project(fv(origin).map((v,i)=>v+Number(fields[i]==="bust")),cv(origin)) < fitted.project(fv(origin),cv(origin))) {
      warnings.push(document.documentElement.lang === "en"
        ? "With these correlated measurements, increasing bust alone lowers this score. It does not measure treatment progress."
        : "For this combination of related measurements, increasing bust alone lowers the score. It does not measure HRT success.");
    }
    const outside = fitted ? [...new Set(forecast.points.flatMap(p=>fitted.outside(cv(p))))] : [];
    if(outside.length) warnings.push(copy.outside+" · "+outside.map(k=>meta[k].label).join(", "));
    const unavailable = fitted ? fields.filter(k=>!fitted.used.has(k)) : [];
    if(unavailable.length) warnings.push((document.documentElement.lang==="en" ? "Insufficient data" : "Insufficient data")+" · "+unavailable.map(k=>meta[k].label).join(", "));
    get("score-warning").textContent = warnings.join(" ");
    finishScore();
  }
  function finishScore(){
    refreshComparisons();
    get("score-table").innerHTML = points.length ? `<table><thead><tr><th>${copy.date}</th><th>${copy.axis}</th></tr></thead>
      <tbody>${points.map(point => `<tr><td><button class="button score-date-link" data-date="${point.date}">${dateLabel(point.date,true)}</button></td><td>${fmt(point.mid,3)}</td></tr>`).join("")}</tbody></table>` : "";
    // A settings change should redraw using the most recent valid date.
    if (!date.validity.valid) date.value = date.max;
    updateDate();
  }

  source.onchange = () => { scorePreferences.source = source.value; refit(); };
  weights.onchange = () => { scorePreferences.weight = weights.checked; refit(); };
  heights.onchange = () => { scorePreferences.height = heights.checked; refit(); };
  date.oninput = updateDate;
  get("score-fields").onchange = ({target}) => {
    if (target.checked) excluded.delete(target.value);
    else excluded.add(target.value);
    const key = target.value;
    refit();
    get("score-fields").querySelector(`[value="${key}"]`)?.focus();
  };
  get("score-table").onclick = ({target}) => {
    const button = target.closest("[data-date]");
    if (button) { date.value = button.dataset.date; updateDate(); }
  };
  refit();
  for(const plan of plans){
    try{
      const f=await calculate(scoreKeys,signal,plan.settings);
      if(signal.aborted)return;
      const results=[false,true].map(adj=>makeIndexSet(reference,f,options.person,adj));
      variants.push({...plan,f,results});
    }catch(error){
      if(signal.aborted)return;
      comparisonError="Some comparisons are unavailable over this time period.";
    }
    refreshComparisons();updateDate();
  }
}

/** Draw exact model quantiles and recorded measurements on a common date axis. */
const time = date => Date.parse(date + "T00:00:00Z");
const fmt = (n, digits = 1) => n == null ? "—" : new Intl.NumberFormat("en-GB", {maximumFractionDigits: digits}).format(n);
const dateLabel = (date, full = false) => new Intl.DateTimeFormat("en-GB", {
  day: full ? "numeric" : undefined, month: "short", year: "numeric", timeZone: "UTC"
}).format(new Date(time(date)));

function attachChart(canvas, tooltip, data) {
  let hit = [];
  let colors = ["#cfb1ff", "#f3a8cd", "#a7e4c4", "#91c5ff", "#ffcb98"];
  function draw() {
    const {series, unit, interval, placeholder, selectedDate} = data();
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr; canvas.height = height * dpr;
    const c = canvas.getContext("2d");
    c.scale(dpr, dpr);
    const all = series.flatMap(line => line.points).filter(p => p.mid != null && Number.isFinite(p.mid));
    const area = {left: 52, right: width - 16, top: 21, bottom: height - 33};
    hit = [];
    c.font = "11px system-ui, sans-serif";
    if (!all.length) {
      c.fillStyle = "#b7adbf"; c.textAlign = "center"; c.textBaseline = "middle";
      const words = placeholder.split(" ");
      const rows = [""];
      for (const word of words) {
        const last = rows.length - 1;
        if (c.measureText(rows[last] + " " + word).width > width - 44) rows.push(word);
        else rows[last] += (rows[last] ? " " : "") + word;
      }
      rows.forEach((row, i) => c.fillText(row, width / 2, height / 2 + (i - (rows.length - 1) / 2) * 17));
      return;
    }
    const dates = all.map(p => time(p.date));
    const minX = Math.min(...dates), maxX = Math.max(...dates);
    let minY = Infinity, maxY = -Infinity;
    for (const row of all) {
      minY = Math.min(minY, (interval ? row.lo : null) ?? row.mid);
      maxY = Math.max(maxY, (interval ? row.hi : null) ?? row.mid);
    }
    const spread = maxY - minY || Math.max(Math.abs(minY) * .06, .2);
    minY -= spread * .12; maxY += spread * .12;
    const xx = date => maxX === minX ? (area.left + area.right) / 2 : area.left + (time(date) - minX) / (maxX - minX) * (area.right - area.left);
    const yy = value => area.bottom - (value - minY) / (maxY - minY) * (area.bottom - area.top);
    c.textAlign = "right"; c.textBaseline = "middle";
    for (let i = 0; i <= 4; i++) {
      const value = minY + (maxY - minY) * i / 4;
      const y = yy(value);
      c.strokeStyle = "#302b3a"; c.lineWidth = 1;
      c.beginPath(); c.moveTo(area.left, y); c.lineTo(area.right, y); c.stroke();
      c.fillStyle = "#a398ae"; c.fillText(fmt(value, spread < .02 ? 4 : spread < 2 ? 2 : 1), area.left - 8, y);
    }
    c.textAlign = "center"; c.textBaseline = "top";
    const ticks = minX === maxX ? 1 : width < 410 ? 3 : 5;
    for (let i = 0; i < ticks; i++) {
      const fraction = ticks === 1 ? 0 : i / (ticks - 1);
      const day = new Date(minX + (maxX - minX) * fraction).toISOString().slice(0, 10);
      const label = dateLabel(day, maxX - minX < 91 * 86400000);
      const half = c.measureText(label).width / 2 + 3;
      c.fillText(label, Math.max(half, Math.min(xx(day), width - half)), area.bottom + 11);
    }
    if (selectedDate && time(selectedDate) >= minX && time(selectedDate) <= maxX) {
      c.strokeStyle = "#ddd3e5"; c.setLineDash([4, 5]); c.lineWidth = 1;
      c.beginPath(); c.moveTo(xx(selectedDate), area.top); c.lineTo(xx(selectedDate), area.bottom); c.stroke();
      c.setLineDash([]);
    }
    series.forEach((line, index) => {
      const points = line.points.filter(p => p.mid != null && Number.isFinite(p.mid));
      if (!points.length) return;
      const color = line.color ?? colors[index % colors.length];
      const band = points.filter(p => p.lo != null && p.hi != null);
      if (interval && band.length > 1) {
        c.beginPath(); band.forEach((p, i) => i ? c.lineTo(xx(p.date), yy(p.hi)) : c.moveTo(xx(p.date), yy(p.hi)));
        [...band].reverse().forEach(p => c.lineTo(xx(p.date), yy(p.lo)));
        c.closePath(); c.fillStyle = "#b18fef36"; c.fill();
      }
      c.beginPath(); c.strokeStyle = color; c.lineWidth = line.observed ? 1.5 : 2.5;
      if (line.observed) c.setLineDash([4, 4]);
      points.forEach((p, i) => i ? c.lineTo(xx(p.date), yy(p.mid)) : c.moveTo(xx(p.date), yy(p.mid)));
      c.stroke(); c.setLineDash([]);
      points.forEach(p => {
        const x = xx(p.date), y = yy(p.mid);
        if (line.observed || points.length === 1) {
          c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fillStyle = color; c.fill();
        }
        hit.push({x, y, p, color, label:line.label, unit});
      });
    });
  }
  function hover(event) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const nearest = hit.reduce((best, item) => {
      const distance = Math.hypot(item.x - x, item.y - y);
      return distance < best.distance ? {distance, item} : best;
    }, {distance: 28}).item;
    tooltip.hidden = !nearest;
    if (!nearest) return;
    const {p,label,unit} = nearest;
    tooltip.textContent = `${dateLabel(p.date, true)} · ${label}: ${fmt(p.mid, 2)} ${unit}`;
    tooltip.style.left = `${Math.max(3, Math.min(nearest.x + 10, rect.width - tooltip.offsetWidth - 3))}px`;
    tooltip.style.top = `${Math.max(2, nearest.y - 34)}px`;
  }
  canvas.addEventListener("pointermove", hover);
  canvas.addEventListener("pointerleave", () => { tooltip.hidden = true; });
  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  return {draw, destroy: () => observer.disconnect()};
}

const key = "silhouette-anthropometry-v1";
const blank = () => ({
  version: 1,
  profile: {referenceDate:"", age:"", height:"", referenceWeight:"", hrtDate:"", trainingFocus:"balanced", trainingDate:"", pastTrainingRate:.5, forecastOrigin:""},
  visits: [],
  visitFields: [],
  savedScenarios: [],
  scenario: {horizon:12, weightMode:"stable", targetWeight:"", continueHrt:true, continueTraining:false,
    familyShift:0, spatial:"", tapeMode:"trend", band:"latent", futureFocus:"inherit", trainingRate:0, trainingSchedule:[], weightSchedule:[],
    progesterone:false, progesteronePct:16.5, progesteroneStartMonth:18, progesteroneBasis:"year"},
});
const demo = () => ({
  ...blank(), example:true,
  profile: {referenceDate:"2026-03-08", age:26, height:177, referenceWeight:76, hrtDate:"2026-03-08", trainingFocus:"lower", trainingDate:"", pastTrainingRate:.5, forecastOrigin:""},
  visits: [
    {date:"2026-03-08", weight:76, obs:{waist:81.8, hip:95.9, bust:91.2, underbust:86.3}},
    {date:"2026-06-08", weight:76.9, obs:{waist:81.5, hip:97.8, bust:94.1, underbust:86.2}},
    {date:"2026-09-08", weight:77.2, obs:{waist:81.1, hip:99.1, bust:96.5, underbust:86.0}},
    {date:"2026-12-08", weight:77.4, obs:{waist:81.2, hip:100.0, bust:98.0, underbust:86.1}},
  ],
});
function scenarioFrom(input = {}) {
  const scenario = blank().scenario;
  for (const key of Object.keys(scenario)) {
    const value = input[key];
    if (typeof value === typeof scenario[key] || key === "targetWeight" && typeof value === "number") scenario[key] = value;
  }
  // Earlier journals stored zero even for plans where this option had never been used.
  if(![-1,-.5,0,.5,1].includes(scenario.familyShift)) scenario.familyShift=0;
  const old=!Object.hasOwn(input,"progesteroneStartMonth");
  if(old && !input.progesterone && !input.progesteronePct) scenario.progesteronePct=16.5;
  if(!Number.isFinite(scenario.progesteroneStartMonth)||scenario.progesteroneStartMonth<0||scenario.progesteroneStartMonth>732) scenario.progesteroneStartMonth=18;
  if(!Number.isFinite(scenario.progesteronePct)||scenario.progesteronePct<0||scenario.progesteronePct>100) scenario.progesteronePct=16.5;
  scenario.progesteroneBasis=input.progesteroneBasis==="plateau"||(old && input.progesteronePct>0)?"plateau":"year";
  if (!["inherit","lower","balanced"].includes(scenario.futureFocus)) scenario.futureFocus="inherit";
  if (!Object.hasOwn(input, "trainingRate") && input.continueTraining) scenario.trainingRate = .5;
  if (input.tapeMode === "structural" && !Object.hasOwn(input, "trainingSchedule")) scenario.tapeMode = "trend";
  for (const [key, value] of [["trainingSchedule","rate"],["weightSchedule","weight"]]) {
    scenario[key] = Array.isArray(input[key])
      ? input[key].filter(item => item && Number.isFinite(item.month) && Number.isFinite(item[value]))
          .slice(0,24).map(item=>({month:item.month,[value]:item[value]})) : [];
  }
  return scenario;
}
function visitFieldsFrom(fields, metadata) {
  return Array.isArray(fields) ? [...new Set(fields.filter(key =>
    typeof key === "string" && (["height","hrtMonths","trainingMonths"].includes(key) ||
      Object.hasOwn(metadata,key) && metadata[key].sigma)))] : [];
}
function validate(data, metadata) {
  if (data?.version !== 1 || typeof data.profile !== "object" || data.profile === null || Array.isArray(data.profile) ||
      !Array.isArray(data.visits) || data.visits.length > 400 ||
      typeof data.scenario !== "object" || data.scenario === null || Array.isArray(data.scenario)) {
    throw new Error("This is not a Silhouette version 1 backup.");
  }
  const v = blank();
  for (const key of Object.keys(v.profile)) {
    const input = data.profile[key];
    if (typeof input === "number" || typeof input === "string") v.profile[key] = input;
  }
  v.scenario = scenarioFrom(data.scenario);
  v.visitFields = visitFieldsFrom(data.visitFields, metadata);
  const names = new Set();
  if (Array.isArray(data.savedScenarios)) {
    for (const entry of data.savedScenarios.slice(0,20)) {
      if (!entry || typeof entry.name !== "string" || !entry.settings || typeof entry.settings !== "object") continue;
      const name = entry.name.trim().slice(0,60);
      if (!name || names.has(name)) continue;
      names.add(name);
      v.savedScenarios.push({name, settings:scenarioFrom(entry.settings)});
    }
  }
  const seen = new Set();
  for (const visit of data.visits) {
    if (!visit || !/^\d{4}-\d{2}-\d{2}$/.test(visit.date) || seen.has(visit.date)
        || !Number.isFinite(visit.weight) || visit.weight <= 0 ||
        !visit.obs || typeof visit.obs!=="object" || Array.isArray(visit.obs) || !Object.values(visit.obs).every(Number.isFinite)) {
      throw new Error("Check the dates, weight, and measurements in the backup.");
    }
    if (Object.keys(visit.obs).some(k => !metadata[k]?.sigma)) throw new Error("The backup contains an unknown measurement.");
    seen.add(visit.date);
    const copy = {date:visit.date, weight:visit.weight, obs:{...visit.obs}};
    for (const k of ["height", "hrtMonths", "trainingMonths"]) {
      if (Number.isFinite(visit[k])) copy[k] = visit[k];
    }
    if(visit.repeats!=null){
      const repeats={};
      for(const [k,r] of Object.entries(visit.repeats)){
        if(!Object.hasOwn(copy.obs,k)||!["cm","см"].includes(metadata[k]?.unit)||
           !Array.isArray(r)||r.length<2||r.length>30||!r.every(x=>Number.isFinite(x)&&Math.abs(x)<=10000&&(k==="breast_difference"||x>0))||
           Math.abs(r.reduce((a,b)=>a+b,0)/r.length-copy.obs[k])>.0001)
          throw Error(englishRelease?"Check repeated measurements.":"Проверь повторы измерений.");
        repeats[k]=r;
      }
      copy.repeats=repeats;
    }
    copy.fields = visitFieldsFrom(visit.fields, metadata);
    copy.sigma = Object.fromEntries(Object.entries(visit.sigma ?? {}).filter(([k,val]) => metadata[k]?.sigma && Number.isFinite(val) && val > 0));
    v.visits.push(copy);
  }
  v.visits.sort((a,b) => a.date.localeCompare(b.date));
  if (!v.visits.some(visit=>visit.date === v.profile.forecastOrigin)) v.profile.forecastOrigin = "";
  if (data.example === true) v.example = true;
  return v;
}
function load(metadata) {
  let raw;
  try { raw = localStorage.getItem(key); }
  catch { return blank(); }
  if (!raw) return demo();
  try { return validate(JSON.parse(raw), metadata); }
  catch { return blank(); }
}
function save(data) { localStorage.setItem(key, JSON.stringify(data)); }
function exportData(data) {
  const blob = new Blob([JSON.stringify(data)], {type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "silhouette-journal.json"; a.hidden=true; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

const guide = "@@guide-en@@";
const escape = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function referenceLink(item) {
  return `<a href="${escape(item.url)}" target="_blank" rel="noopener noreferrer">${escape(item.title)} ↗</a>`;
}
const pick=(ru,en)=>englishRelease?en:ru;
function renderSources(data) {
  const groups=[...new Set(data.primary.map(r=>r.group))];
  const link=([title,url])=>referenceLink({title,url});
  const [report,...archive]=data.docs;
  return `<section class="card reader">
  <h2>${pick("Как проверяли 6.3","How version 6.3 was tested")}</h2>
  <p>${pick("Проверили 13 механизмов в трёх планах и отдельно сравнили вклад тканей, групповой калибровки и журнала. По 21 участнице средняя абсолютная ошибка на три месяца при неизменном весе составила 2,10 см для талии и 2,24 см для бёдер. Для бёдер повтор последней мерки дал меньшую среднюю ошибку.","We tested 13 mechanisms under three plans and compared tissue, group and journal effects. Across 21 participants, three-month mean absolute errors at constant planned weight were 2.10 cm for waist and 2.24 cm for hips. Repeating the last hip measurement gave a lower mean error.")}</p>
  <p>${link(report)}</p>
  <details><summary>${pick("Отчёты прошлых версий, данные и лицензии","Earlier reports, data and licences")}</summary>
  <p class="hint">${pick("Документы открываются без сети и сохранены на языке оригинала.","These documents open offline in their original languages. Earlier research reports are in Russian.")}</p>
  <ul>${archive.map(item=>`<li>${link(item)}</li>`).join("")}</ul></details></section>
  <section class="card">
  <h2>${pick("Исследования и наборы данных","Publications and datasets")}</h2>
  <p>${pick("Под каждой ссылкой указано, какую часть модели помогает проверить источник. Некоторые статьи описывают одних и тех же людей. Для перехода на внешний сайт нужен интернет.","Each note explains what the source contributes. Some papers cover the same participants. External links require internet access.")}</p>
  <label class="field">${pick("Поиск по автору, теме, году или DOI","Search by author, topic, year or DOI")}<input type="search" id="ref-search" placeholder="${pick('Например, бёдра, МРТ или Yaish','Try hips, MRI or Yaish')}"></label>
  <div id="found-count" class="hint" role="status"></div></section>
  ${groups.map(group=>`<section class="card ref-group"><h2>${escape(group)}</h2>${data.primary.filter(x=>x.group===group).map(it=>`<article class="ref-row"><span class="ref-date">${escape(it.date)}</span><div>${referenceLink(it)}<p>${escape(it.role)}</p><small>${escape(it.url.includes('doi.org/')?'DOI '+it.url.split('doi.org/')[1]:new URL(it.url).hostname)}</small></div></article>`).join("")}</section>`).join("")}
  <section class="card ref-group"><details id="ref-index"><summary>${pick("Дополнительные ссылки из документации","Additional links from the documentation")}</summary>
  <ul>${data.additional.map(item=>`<li class="ref-row">${referenceLink(item)}<small>${escape(item.url)}</small></li>`).join("")}</ul></details></section>`;
}
function wireSources(){
 const input=document.getElementById("ref-search"), scope=document.getElementById("source-list");
 const simple=s=>s.toLowerCase().replaceAll("ё","е").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 const items=[...scope.querySelectorAll(".ref-row")].map(el=>[el,simple([el.closest("section").querySelector("h2,summary").textContent,el.textContent,el.querySelector("a").href].join(" "))]);
 function filter(){
   const terms=simple(input.value.trim()).split(/\s+/);
   let count=0;
   for(const [el,text] of items){el.hidden=!terms.every(term=>text.includes(term));if(!el.hidden) count++;}
   for(const g of scope.querySelectorAll(".ref-group"))g.hidden=!g.querySelector(".ref-row:not([hidden])");
   document.getElementById("ref-index").open=!!input.value.trim();
   document.getElementById("found-count").textContent=pick("Найдено ссылок","Matching links")+" · "+count+" / "+items.length;
 }
 input.addEventListener("input",filter);filter();
}


const main = document.querySelector("main");
const dialog = document.querySelector("#dialog");
const tabs = ["waist", "hip", "bust", "underbust", "shoulder_girth", "shoulder_width", "weight_kg", "fat_pct"];
const tapeKeys = ["waist", "hip", "abdomen", "waist_nhanes"];
const pages = {forecast:"Forecasts", journal:"Measurements", profile:"Profile & plans", score:"Anthropometric score", guide:"Guide", sources:"Sources"};
const fmtUnits = key => meta[key].unit;
const acc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};
const chartHTML = `<div class="chart-stage"><canvas role="img"></canvas><div class="chart-tip" hidden></div></div>`;
const statusElement = document.querySelector("#toast");
let statusTimer, page, chart, result, request, requestToken = 0, metric = "waist";
let journalMetrics = ["waist", "hip", "bust"], sourceCache;
let meta, data, activeScenario = "", scoreReference;

function notice(text) {
  statusElement.textContent = text; statusElement.hidden = false;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { statusElement.hidden = true; }, 3500);
}
function persist() {
  result = null;
  try { save(data); }
  catch { notice("Browser storage is unavailable. Download a backup before closing."); }
}
function hero(title, description, button = "") {
  return `<div class="hero"><div><h1>${title}</h1><p>${description}</p></div>${button}</div>`;
}
function field(name, label, value, attrs = "", note = "") {
  return `<label class="field"><span>${acc(label)}</span><input name="${acc(name)}" value="${acc(value)}" ${attrs}>${note ? `<small>${acc(note)}</small>` : ""}</label>`;
}
function select(name, label, value, options) {
  return `<label class="field"><span>${acc(label)}</span><select name="${name}">${options.map(([k,v]) => `<option value="${acc(k)}" ${value === k ? "selected" : ""}>${acc(v)}</option>`).join("")}</select></label>`;
}
function check(name, label, value) {
  return `<label class="field check"><input type="checkbox" name="${name}" ${value ? "checked" : ""}> ${label}</label>`;
}
function numberInput(form, name) {
  const input = form.elements[name];
  return !input || input.value === "" ? undefined : input.valueAsNumber;
}
function metricOptions(include) {
  const groups = new Map();
  for (const [key, info] of Object.entries(meta)) {
    if (!include(key, info)) continue;
    if (!groups.has(info.group)) groups.set(info.group, []);
    groups.get(info.group).push([key, info.label + (info.unit ? ` · ${info.unit}` : "")]);
  }
  return [...groups].map(([group, entries]) =>
    `<optgroup label="${acc(group)}">${entries.map(([key,label]) =>
      `<option value="${key}" ${metric === key && page === "forecast" ? "selected" : ""}>${acc(label)}</option>`).join("")}</optgroup>`).join("");
}
let checkTask62;
function route() {
  checkTask62?.abort();checkTask62=null;
  const [next, selectedDate, method] = location.hash.slice(1).split("/");
  page = Object.hasOwn(pages, next) ? next : "forecast";
  request?.abort(); requestToken++; chart?.destroy(); chart = null;
  document.querySelector("#breadcrumb").textContent = "Personal workspace / " + pages[page];
  document.querySelectorAll("nav a").forEach(a => {
    if (a.dataset.page === page) a.setAttribute("aria-current","page");
    else a.removeAttribute("aria-current");
  });
  document.title = `${pages[page]} · Silhouette`;
  if (page === "forecast") renderForecast();
  if (page === "journal") renderJournal();
  if (page === "profile") renderProfilePage();
  if (page === "score") {
    request = new AbortController();
    renderScore(main, {meta, hero, banner:demoBanner(), selectedDate, method,person:data, signal:request.signal,
      calculate:(keys, signal, override={}) => calculate({...data,scenario:{...data.scenario,...override}}, signal, keys), readReference:loadScoreReference});
    main.querySelector("#start-own")?.addEventListener("click", () => confirmOwn());
  }
  if (page === "guide") main.innerHTML = guide;
  if (page === "sources") {
    main.innerHTML = hero("Sources", "The data behind Silhouette and how the forecasts were tested.") +
      '<section class="prose" id="source-list" aria-live="polite"></section>';
    showSources();
  }
}

function renderProfile() {
  const p = data.profile;
  const origins = [["","Latest entry automatically"], ...[...data.visits].reverse().map(v =>
    [v.date, `${dateLabel(v.date,true)} · ${fmt(v.weight,1)} kg`])];
  const s=data.scenario;
  return `<form id="plan-form" class="stack personal">
    <section class="card"><header><h2><i>01</i> Reference data</h2><p>Enter age and weight as of the reference date. Your forecast starts at the selected entry.</p></header>
    <div class="form"><div class="fields">
    ${field("referenceDate","Reference date",p.referenceDate,'type="date" required',"Use a date no later than HRT start and the first measurement entry.")}
${field("age","Age at reference date, years",p.age,'type="number" step="any" min="18" max="70" required')}
${field("height","Height, cm",p.height,'type="number" step="any" min="130" max="220" required')}
${field("referenceWeight","Reference weight, kg",p.referenceWeight,'type="number" step="any" min="20" max="350"',"Leave blank if your pre-HRT weight is unknown.")}
    </div>${select("forecastOrigin","Entry used as the forecast start",p.forecastOrigin ?? "",origins)}
    <p class="hint">Only entries up to and including that date are used. Plan dates are relative to it.</p></div></section>
    <section class="card"><header><h2><i>02</i> Hormone therapy</h2></header>
      <div class="form"><div class="fields">${field("hrtDate","HRT start date",p.hrtDate,'type="date"',"If you do not know the date, you can enter elapsed months on HRT in individual entries.")}<div class="stack">${check("continueHrt","Continue HRT",s.continueHrt)}${check("progesterone","Progesterone scenario",s.progesterone)}</div></div>
      <div id="progesterone-options" data-basis="${s.progesteroneBasis === "plateau" ? "plateau" : "year"}">
        ${field("progesteroneStartMonth","Months on HRT before starting",s.progesteroneStartMonth,'type="number" min="0" max="732" step="any" required',"0 means starting with HRT. Count from the start of HRT, even if your journal begins later.")}
        <p class="hint" data-early hidden>This study did not test starting before one year of HRT.</p>
        <p class="hint" data-neutral hidden>The current increase is zero. You can change it below.</p>
        <details class="prog-discussion"><summary>Open to debate</summary>
          <p data-year-note class="hint">The default of 16.5% averages two estimates from Amsterdam UMC at unchanged estradiol. There may be no added effect. The percentage applies to volume. Conversion to centimetres is approximate.</p>
          <p data-legacy hidden class="hint">This saved plan uses the original plateau setting. Changing the start month converts it to the equivalent first-year increase.</p>
          <label class="field"><span data-pct-label data-year="Extra volume per breast after one year, %" data-plateau="Extra volume per breast at plateau, %">Extra volume per breast after one year, %</span>
            <input name="progesteronePct" type="number" min="0" max="100" step="any" required value="${acc(s.progesteronePct)}">
            <small>0% removes the extra growth. This setting is a scenario assumption, not treatment advice.</small></label>
          <button type="button" class="button subtle" data-restore>Reset to 16.5% at one year</button>
        </details>
      </div>
    </div></section>
    <section class="card"><header><h2><i>03</i> Weight</h2></header>
    <div class="form">${select("weightMode","Weight trajectory",s.weightMode,[["stable","Weight at the forecast start"],["target","Target weight at the end of the forecast"],["schedule","Weight milestones by month"],["model","Modelled weight trajectory"]])}
        <div id="target-weight">${field("targetWeight","End weight, kg",s.targetWeight,'type="number" step="any" min="20" max="350" required')}</div>
        <div id="weight-plan"><p class="hint">Weight changes linearly between milestones and stays at the final milestone thereafter.</p>${planEditor("weight",s.weightSchedule)}</div>
</div></section>
    <section class="card"><header><h2><i>04</i> Training</h2></header>
    <div class="form"><h3>Before the forecast</h3><div class="fields">${field("trainingDate","Training start date",p.trainingDate,'type="date"',"You can also enter accumulated training time in an individual entry.")}${select("trainingFocus","Training focus before the forecast",p.trainingFocus,[["balanced","Full body"],["lower","Lower body"]])}${field("pastTrainingRate","Average training rate before the forecast",p.pastTrainingRate ?? .5,'type="number" step="any" min="0" max="1" required',"1 equals one equivalent month per calendar month; 0.5 equals half.")}
    </div><h3>During the forecast</h3><div class="fields">${select("futureFocus","Future training focus",s.futureFocus ?? "inherit",[["inherit","Same as before the forecast"],["balanced","Full body"],["lower","Lower body"]])}${field("trainingRate","Training rate at forecast start",s.trainingRate,'type="number" min="0" max="1" step="any" required',"0 pauses progress, 0.5 adds half a month of experience each month, and 1 adds a full month. This estimate does not specify sets or loads.")}</div><p class="hint">Lower-body training primarily targets the glutes and legs. The arms and upper torso receive 12% of the assumed local maximum stimulus. This choice applies from the forecast start.</p>${planEditor("training",s.trainingSchedule)}
    </div></section>
    <div class="actions plan-save"><button class="button primary" type="submit">Save profile and plans</button><a href="#forecast">Go to forecasts</a></div>
    </form>`;
}
const planRows = {
  training:{key:"rate",label:"New rate from 0 to 1",unit:'min="0" max="1"',add:"Add training phase"},
  weight:{key:"weight",label:"Weight, kg",unit:'min="20" max="350"',add:"Add weight milestone"}
};
function planRow(kind, stage) {
  const config = planRows[kind];
  return `<div class="training-stage">
    ${field("stageMonth","Months after start",stage.month,'type="number" min="0.01" max="60" step="any" required')}
    ${field(config.key,config.label,stage[config.key],`type="number" step="any" required ${config.unit}`)}
    <button class="button subtle remove-stage" type="button" aria-label="Remove milestone">×</button></div>`;
}
function planEditor(kind, stages) {
  return `<div class="plan-editor" data-kind="${kind}">
    <div class="plan-rows">${stages.map(stage=>planRow(kind,stage)).join("")}</div>
    <button class="button add-stage" type="button">${planRows[kind].add}</button></div>`;
}
function demoBanner() {
  return data.example ? '<p class="message demo-banner">This demo journal uses fictional data. <button class="button subtle" id="start-own">Create my journal</button></p>' : "";
}
function renderProfilePage() {
  main.innerHTML = hero("Profile & plans", "Set the starting point and assumptions for the current scenario.") +
    demoBanner() + renderProfile();
  main.querySelector("#start-own")?.addEventListener("click",()=>confirmOwn());
  const form = main.querySelector("#plan-form");
  const controls = form.elements;
  const progArea=form.querySelector("#progesterone-options");
  const progDetails=progArea.querySelector("details");
  const percentage=controls.progesteronePct;
  const startMonth=controls.progesteroneStartMonth;
  function refreshProg(){
    const legacy=progArea.dataset.basis==="plateau";
    progArea.querySelector("[data-legacy]").hidden=!legacy;
    progArea.querySelector("[data-year-note]").hidden=legacy;
    const label=progArea.querySelector("[data-pct-label]");
    label.textContent=legacy?label.dataset.plateau:label.dataset.year;
    progArea.querySelector("[data-early]").hidden=!(startMonth.value!=="" && startMonth.valueAsNumber<12);
    progArea.querySelector("[data-neutral]").hidden=percentage.valueAsNumber!==0;
  }
  progArea.querySelector("[data-restore]").onclick=()=>{
    percentage.value="16.5"; progArea.dataset.basis="year";
    percentage.dispatchEvent(new Event("input",{bubbles:true}));
  };
  percentage.oninvalid=()=>{progDetails.open=true;};
  percentage.oninput=refreshProg;
  startMonth.oninput=()=>{
    if(progArea.dataset.basis==="plateau"){
      percentage.value=String(Math.round(percentage.valueAsNumber*(1-Math.exp(-2))*100)/100);
      progArea.dataset.basis="year";
      progDetails.open=true;
    }
    refreshProg();
  };
  refreshProg();
  function showPlanFields() {
    for (const [id, active] of [["target-weight",controls.weightMode.value==="target"],
      ["weight-plan",controls.weightMode.value==="schedule"],["progesterone-options",controls.progesterone.checked]]) {
      const area = form.querySelector("#"+id);
      area.hidden = !active;
      area.querySelectorAll("input,button").forEach(element=>element.disabled=!active);
    }
  }
  form.onchange = showPlanFields;
  showPlanFields();
  for (const editor of form.querySelectorAll(".plan-editor")) {
    const kind = editor.dataset.kind;
    editor.querySelector(".add-stage").onclick = () => {
      const rows = editor.querySelector(".plan-rows");
      if (rows.children.length >= 24) { notice("You can add up to 24 milestones."); return; }
      rows.insertAdjacentHTML("beforeend",planRow(kind,{month:"",[planRows[kind].key]:""}));
      rows.lastElementChild.querySelector("input").focus();
    };
    editor.querySelector(".plan-rows").onclick = event => {
      const button = event.target.closest(".remove-stage");
      if (button) button.closest(".training-stage").remove();
    };
  }
  function stages(kind) {
    const key = planRows[kind].key;
    return [...form.querySelectorAll(`[data-kind=${kind}] .training-stage`)].flatMap(row => {
      const month = row.querySelector("[name=stageMonth]").valueAsNumber;
      const value = row.querySelector(`[name=${key}]`).valueAsNumber;
      return Number.isFinite(month) && Number.isFinite(value) ? [{month,[key]:value}] : [];
    }).sort((a,b)=>a.month-b.month);
  }
  form.onsubmit = async event => {
    event.preventDefault();
    const scenario = {...data.scenario, weightMode:controls.weightMode.value,
      targetWeight:numberInput(form,"targetWeight") ?? "", weightSchedule:stages("weight"),
      futureFocus:controls.futureFocus.value, trainingRate:numberInput(form,"trainingRate"), trainingSchedule:stages("training"),
      continueHrt:controls.continueHrt.checked, progesterone:controls.progesterone.checked,
      progesteronePct:numberInput(form,"progesteronePct") ?? 16.5,
      progesteroneStartMonth:numberInput(form,"progesteroneStartMonth") ?? 18,
      progesteroneBasis:progArea.dataset.basis};
    const error = scenario.weightMode === "schedule" && !scenario.weightSchedule.length
      ? "Add at least one weight milestone."
      : [scenario.weightSchedule,scenario.trainingSchedule].some(points=>new Set(points.map(p=>p.month)).size < points.length)
        ? "Choose a different month for each milestone in a plan." : "";
    if (error) { notice(error); return; }
    const candidate = {...data, scenario, profile:{
      referenceDate:form.elements.referenceDate.value, hrtDate:form.elements.hrtDate.value,
      forecastOrigin:form.elements.forecastOrigin.value, age:numberInput(form,"age"), height:numberInput(form,"height"),
      referenceWeight:numberInput(form,"referenceWeight") ?? "", trainingFocus:form.elements.trainingFocus.value,
      trainingDate:form.elements.trainingDate.value, pastTrainingRate:numberInput(form,"pastTrainingRate") }};
    if(data.example && ["height","age","referenceDate","referenceWeight"].some(k=>String(candidate.profile[k])!==String(data.profile[k]))){
      if(!confirm("You changed the starting point of the example. Create a personal journal with these settings and no example entries?")) return;
      candidate.example=false;candidate.visits=[];candidate.profile.forecastOrigin="";
    }
    await commit(candidate,form,"Profile and plans saved");
  };
}
function renderForecastSettings() {
  const s = data.scenario;
  return `<section class="card"><header><h2>Scenarios</h2><p>Save plans and settings so you can switch between scenarios.</p></header>
    <div class="form">
      ${select("savedScenario","Load a saved scenario","",[["","Choose a scenario"],...data.savedScenarios.map((entry,i)=>[String(i),entry.name])])}
      <div class="actions"><button class="button" id="save-scenario" type="button">Save current</button><button class="button subtle danger" id="delete-scenario" type="button" disabled>Delete</button></div>
      <p class="hint">Weight: ${{stable:"constant",target:"end target",schedule:"by milestones",model:"model trajectory"}[s.weightMode] ?? "—"}. Training: ${fmt(s.trainingRate,2)} from the forecast start${s.trainingSchedule.length ? " and additional phases" : ""}. ${s.progesterone ? "Progesterone scenario enabled." : ""}</p>
      <p class="hint">Future training focus · ${(s.futureFocus === "inherit" || !s.futureFocus ? data.profile.trainingFocus : s.futureFocus) === "lower" ? "Lower body" : "Full body"}</p>
      <a href="#profile">Edit future plans</a>
    </div>
  </section>
  <details class="advanced"><summary>More forecast settings</summary>
    <form class="form" id="model-settings">
      ${select("familyShift",pick("Семейный сценарий роста груди · эксперимент","Family scenario for breast development · experimental"),String(s.familyShift??0),
        [["0",pick("Без поправки","Off")],["-0.5",pick("Ниже среднего · −0,5 SD","Below average · −0.5 SD")],["0.5",pick("Выше среднего · +0,5 SD","Above average · +0.5 SD")],["-1",pick("Ниже среднего · −1 SD","Below average · −1 SD")],["1",pick("Выше среднего · +1 SD","Above average · +1 SD")]])}
      <small class="hint">${pick("Сдвиг исходного распределения на выбранную долю стандартного отклонения. Связь с мерками родственниц не установлена. Для основного прогноза оставь без поправки.","Shifts the prior by the chosen fraction of a standard deviation. The link to relatives’ measurements is unknown. Leave off for the main forecast.")}</small>
      ${select("tapeMode","Circumference forecast",s.tapeMode,[["trend","Continue measurement trend"],["mechanistic","Tissues and geometry without tape corrections"],["structural","Tissues and geometry with group correction"],["weight","Latest measurement + weight effect"],["full","Latest measurement + full effect"]])}
      ${select("band","Chart interval",s.band,[["latent","Parameter estimate"],["measurement","Future measurement (journal-based)"]])}
      ${select("spatial","Spatial geometry",s.spatial,[["","Main model"],["neutral","No spatial shift"],["sat_lower","Subcutaneous fat shifts down"],["vat_upper","Visceral fat shifts up"],["counterflow","Opposing shifts"],["reverse","Reverse shifts"]])}
    </form></details>`;
}
function setupForecastSettings() {
  const saved = main.querySelector("[name=savedScenario]");
  const remove = main.querySelector("#delete-scenario");
  saved.value = activeScenario;
  remove.disabled = saved.value === "";
  const form = main.querySelector("#model-settings");
  form.onchange = () => {
    const {tapeMode, band, spatial} = form.elements;
    Object.assign(data.scenario, {familyShift:Number(form.elements.familyShift.value),tapeMode:tapeMode.value, band:band.value, spatial:spatial.value});
    if (!data.scenario.spatial && meta[metric].group === "Spatial model") metric = "waist";
    persist(); renderForecast();
  };
  saved.onchange = () => {
    if (saved.value === "") { remove.disabled = true; activeScenario = ""; return; }
    activeScenario = saved.value;
    const entry = data.savedScenarios[Number(activeScenario)];
    data.scenario = scenarioFrom(entry.settings);
    persist(); renderForecast(); notice(`Scenario “${entry.name}” loaded`);
  };
  main.querySelector("#save-scenario").onclick = () => {
    const current = activeScenario === "" ? "" : data.savedScenarios[Number(activeScenario)].name;
    modal("Save scenario", `<form class="form">
      ${field("scenarioName","Scenario name",current,'type="text" maxlength="60" required')}
      <button class="button primary" type="submit">Save</button></form>`);
    dialog.querySelector("form").onsubmit = event => {
      event.preventDefault();
      const name = event.target.elements.scenarioName.value.trim();
      if (!name) return;
      let index = data.savedScenarios.findIndex(entry=>entry.name===name);
      if (index >= 0 && !confirm(`Update scenario “${name}” with current settings?`)) return;
      if (index < 0 && data.savedScenarios.length >= 20) { notice("You can save up to 20 scenarios."); return; }
      if (index < 0) index = data.savedScenarios.length;
      data.savedScenarios[index] = {name,settings:scenarioFrom(data.scenario)};
      activeScenario = String(index);
      persist(); dialog.close(); renderForecast(); notice("Scenario saved");
    };
  };
  remove.onclick = () => {
    if (activeScenario === "" || !confirm("Delete the saved scenario? The current forecast keeps its settings.")) return;
    data.savedScenarios.splice(Number(activeScenario),1);
    activeScenario = "";
    persist(); renderForecast(); notice("Scenario deleted");
  };
}

const FORECAST_INDICES={...INDEX_METHODS,legacy:"Original score · 5.4"};
const legacyKeys=["waist_nhanes","arm_girth_nhanes","fat_pct","bone_mineral_kg","appendicular_lean_soft_kg","android_gynoid_fat_ratio","dxa_vat_kg"];
let showBand=false, shelf="Overview";
function forecastGroups(){
  const groups={"Overview":tabs,"Indices":Object.keys(FORECAST_INDICES)};
  for(const [k,v] of Object.entries(meta)){
    if(tabs.includes(k)||FORECAST_INDICES[k]||(!data.scenario.spatial&&v.group==="Spatial model")) continue;
    const label=({"Main circumferences":"Circumferences","Linear dimensions":"Dimensions","Regional fat":"Fat","Regional muscle":"Muscle","Derived metrics":"Derived","Spatial model":"Geometry"})[v.group]||v.group;
    (groups[label]??=[]).push(k);
  }
  return groups;
}
async function addIndices(current,person){
  const set=makeIndexSet(await loadScoreReference(),current,person,ldaAdjusted);
  for(const k of Object.keys(INDEX_METHODS)){
    current.points.forEach((p,i)=>{p.values[k]=[null,set[k].points[i]?.mid??null,null]});
  }
  current.approx=set.needed;
  const raw=await loadScoreReference();
  const cohort=scorePreferences.source==="combined"?combineReferences(raw):raw[scorePreferences.source];
  const available=cohort.keys.filter(k=>current.points.every(p=>p.values[k]?.[1]>0));
  const controls=["height_cm","weight_kg"].filter((k,i)=>available.includes(k)&&(i?scorePreferences.weight:scorePreferences.height));
  const fields=available.filter(k=>!["height_cm","weight_kg"].includes(k)&&!scorePreferences.excluded.has(k));
  const fit=fitReferenceScore(cohort,fields,controls);
  for(const p of current.points){
    const value=k=>p.values[k]?.[1];
    p.values.legacy=[null,fit?.project(fields.map(value),controls.map(value))??null,null];
  }
}
function renderForecast(){
  const s=data.scenario;
  if(!s.spatial && meta[metric].group==="Spatial model") metric="waist";
  const groups=forecastGroups();
  shelf=Object.keys(groups).find(g=>groups[g].includes(metric))||"Overview";
  result=null;
  main.innerHTML=hero("Forecasts","Choose a group, a measurement and how far ahead to look.",'<a href="#profile" class="button">Edit plans</a>')+demoBanner()+
    `<div class="stack"><section class="card chart-card outlook">
    <div id="shelves" aria-label="Metric group">${Object.keys(groups).map(g=>`<button data-group="${g}">${g}</button>`).join("")}</div>
    <div class="tabs" id="metric-row" aria-label="Metrics"></div>
    <header class="chart-head"><div><h2 id="metric-title"></h2><p id="chart-subtitle"></p></div>
    <div class="range" aria-label="Forecast horizon">${[1,3,6,12,24,36,60].map(h=>`<button data-horizon="${h}" aria-pressed="${s.horizon===h}">${h} mo.</button>`).join("")}</div></header>
    <div class="cards" id="forecast-stats"></div>
    ${chartHTML}
    <div class="legend"><span><i></i><b id="trace-name"></b></span><span id="observed-label"><i class="point"></i>Your measurements</span>
      <label id="interval-wrap" class="check"><input type="checkbox" id="interval-check" ${showBand?"checked":""}>Show the P5–P95 range</label>
      <label id="adjust-wrap" class="check"><input type="checkbox" id="forecast-adjust" ${ldaAdjusted?"checked":""}>Adjust LDA for age, height and BMI</label>
      <span id="held-label" hidden><i style="background:#a7e4c4"></i><b id="held-text"></b></span>
      <a id="open-score"></a></div>
    <p class="hint" id="index-hint"></p>
    <details id="structure63" hidden><summary>${pick("Из чего складывается изменение","What drives the change")}</summary><div id="parts63"></div></details>
    <details class="personal61" id="timing-box62" hidden><summary>${pick("Грудь · когда замедляется рост","Breasts · when growth slows")}</summary><div id="timing62"></div></details>
    <details class="personal61"><summary>${pick("Как журнал повлиял на прогноз","How the journal informed the forecast")}</summary><div id="personal61"></div></details>
    <details class="personal61" id="check62" hidden><summary>${pick("Проверка по прошлым замерам","Test against past measurements")}</summary>
    <p class="hint">${pick("До 13 последних дат выбранной мерки. Для каждой точки прогноз строится только по известным тогда меркам. Вес остаётся постоянным, ГАНТ продолжается, новые тренировки и прогестерон отключены. Режимы тканей проверяются по изменению от последней мерки. Для остальных режимов проверяется продолжение траектории замеров. База сравнения — последняя мерка.","Up to 13 recent dates for this metric. At each origin only earlier and current readings are used. Weight stays constant, GAHT continues, new training and progesterone are off. Tissue modes use the change since the last reading. Other modes test the measurement trend. The baseline repeats the last value.")}</p>
    <button id="check-run62" type="button"></button><div id="check-result62" role="status"></div></details>
    <p id="forecast-status" class="status-line" role="status"></p>
    <details><summary>Values by date</summary><div id="quantile-table" class="table-wrap"></div></details>
    </section>
    <details class="card scenarios"><summary>Saved scenarios</summary>${renderForecastSettings()}</details>
    <p class="hint">Research model for adults. <a href="#guide">How to read the forecast</a></p></div>`;
  main.querySelector("#start-own")?.addEventListener("click",()=>confirmOwn());
  setupForecastSettings();
  main.querySelectorAll("[data-horizon]").forEach(b=>b.onclick=()=>{
    s.horizon=+b.dataset.horizon;
    main.querySelectorAll("[data-horizon]").forEach(x=>x.setAttribute("aria-pressed",x===b));
    result=null;showForecast();persist();updateForecast();
  });
  const row=main.querySelector("#metric-row");
  function paintShelf(){
    main.querySelectorAll("[data-group]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.group===shelf));
    row.innerHTML=groups[shelf].map(k=>`<button data-metric="${k}" aria-pressed="${metric===k}">${acc(meta[k].label)}</button>`).join("");
  }
  main.querySelectorAll("[data-group]").forEach(b=>b.onclick=()=>{
    if(shelf===b.dataset.group)return;
    shelf=b.dataset.group;paintShelf();selectMetric(groups[shelf][0]);
  });
  row.onclick=e=>{if(e.target.dataset.metric) selectMetric(e.target.dataset.metric)};
  main.querySelector("#interval-check").onchange=e=>{showBand=e.target.checked;showForecast()};
  main.querySelector("#forecast-adjust").onchange=async e=>{
    ldaAdjusted=e.target.checked;
    if(result){const target=result;await addIndices(target,data);if(target.held)await addIndices(target.held,data);if(target===result)showForecast();}
  };
  paintShelf();chart?.destroy();
  chart=attachChart(main.querySelector("canvas"),main.querySelector(".chart-tip"),forecastChart);
  showForecast();updateForecast();
}
function selectMetric(key){
  metric=key;
  main.querySelectorAll("[data-metric]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.metric===key));
  showForecast();
  if(!result?.points[0]?.values?.[key])updateForecast();
}

function actual(key) {
  const cutoff = page === "forecast" && data.profile.forecastOrigin;
  return data.visits.filter(v => !cutoff || v.date <= cutoff).flatMap(v => {
    let n = key === "weight_kg" ? v.weight : key === "height_cm" ? v.height : v.obs[key];
    if (key === "breast_difference" && n == null && v.obs.bust != null && v.obs.underbust != null) n = v.obs.bust - v.obs.underbust;
    if (key === "wh_ratio" && v.obs.waist != null && v.obs.hip) n = v.obs.waist/v.obs.hip;
    return n == null ? [] : [{date:v.date, mid:n}];
  });
}
function displayValues(row) {
  const latent = row.values[metric] ?? [null,null,null];
  if (showBand && data.scenario.band === "measurement" && row.measurement[metric]) return row.measurement[metric];
  return latent;
}
function forecastChart() {
  const trace = result?.points.map(row => {
    const [lo,mid,hi] = displayValues(row); return {date:row.date,lo,mid,hi};
  }) ?? [];
  return {unit:fmtUnits(metric), interval:showBand&&!FORECAST_INDICES[metric], placeholder:result?"Changes over time are unavailable for this measurement.":data.profile.height?"Preparing your forecast…":"Complete your profile to see a forecast.",
    series:[{label:"Your measurements", color:"#f3a8cd", observed:true, points:actual(metric)},
            {label:"Forecast", color:"#cfb1ff", points:trace},
            ...(FORECAST_INDICES[metric]&&result?.held?[{label:"At starting weight",color:"#a7e4c4",points:result.held.points.map(p=>({date:p.date,mid:p.values[metric]?.[1]}))}]:[])]};
}
async function evaluate62(source,series,key,signal,notify,run){
  const events=series.slice().sort((a,b)=>a.date.localeCompare(b.date)).slice(-13);
  const errors=[];
  for(let i=0;i<events.length-1;i++){
    if(signal.aborted)return [];
    const start=events[i],days=v=>(Date.parse(v.date)-Date.parse(start.date))/86400000;
    const month=v=>days(v)*12/365.2425;
    const future=events.slice(i+1).filter(v=>month(v)<=60);
    if(!future.length)continue;
    notify(i+1,events.length-1);
    // Dates only. No weights, repeats, values or options from held-out visits.
    const input={profile:{...source.profile,forecastOrigin:""},visits:source.visits.filter(v=>v.date<=start.date),
      scenario:{...source.scenario,horizon:Math.max(1,Math.ceil(month(future.at(-1)))),weightMode:"stable",
      weightSchedule:[],continueHrt:true,progesterone:false,trainingRate:0,continueTraining:false,
      tapeMode:["mechanistic","structural"].includes(source.scenario.tapeMode)?source.scenario.tapeMode:"trend",trainingSchedule:future.map(v=>({month:month(v),rate:0}))}};
    const r=await run(input,signal,[key]);
    for(const v of future){
      let pred=r.points.find(p=>p.date===v.date)?.values[key]?.[1];
      if(input.scenario.tapeMode!=="trend"&&Number.isFinite(pred)){
        const level=r.points[0]?.values[key]?.[1];
        if(!Number.isFinite(level))continue;
        pred+=start.mid-level;
      }
      if(Number.isFinite(pred))errors.push({days:days(v),error:pred-v.mid,baseline:start.mid-v.mid,next:v===future[0]});
    }
  }
  return errors;
}
function setupCheck62(el){
  const section=el("check62"),btn=el("check-run62"),out=el("check-result62");
  const values=actual(metric);
  section.hidden=!!FORECAST_INDICES[metric]||values.length<2||metric==="weight_kg"||metric==="height_cm"||!result;
  if(section._key===metric&&section._model===result)return;
  checkTask62?.abort();checkTask62=null;
  section._key=metric;section._model=result;
  const title=pick("Проверить","Check")+" · "+meta[metric].label;
  btn.textContent=title;out.textContent="";
  btn.onclick=async()=>{
    if(checkTask62){checkTask62.abort();checkTask62=null;btn.textContent=title;out.textContent="";return;}
    const task=checkTask62=new AbortController(),key=metric;
    btn.textContent=pick("Остановить","Stop");
    const notify=(n,total)=>{out.textContent=pick("Пересчёт по датам","Replaying dates")+" · "+n+" / "+total;};
    try{
      const err=await evaluate62(data,values,key,task.signal,notify,calculate);
      if(task.signal.aborted)return;
      if(!err.length){out.textContent=pick("Нет доступных пар дат в пределах пяти лет.","No eligible pairs within five years.");return;}
      const groups=[[pick("Следующая мерка","Next reading"),r=>r.next],[pick("До 30 дней","Under 30 days"),r=>r.days<30],
        [pick("30–89 дней","30–89 days"),r=>r.days>=30&&r.days<90],[pick("От 90 дней","90+ days"),r=>r.days>=90],
        [pick("Все пары","All pairs"),()=>true]];
      const rows=groups.map(([label,filter])=>{
        const a=err.filter(filter);
        if(!a.length)return "";
        const avg=f=>fmt(a.reduce((s,r)=>s+f(r),0)/a.length,key==="wh_ratio"?3:2);
        return "<tr><td>"+label+"</td><td>"+a.length+"</td><td>"+avg(r=>Math.abs(r.error))+"</td><td>"+avg(r=>Math.abs(r.baseline))+"</td><td>"+avg(r=>r.error)+"</td></tr>";
      }).join("");
      out.innerHTML='<div class="table-wrap"><table><thead><tr>'+[pick("Горизонт","Horizon"),"N",pick("Модель","Model"),pick("Последняя мерка","Last value"),pick("Смещение","Bias")].map(x=>"<th>"+x+"</th>").join("")+'</tr></thead><tbody>'+rows+'</tbody></table></div><p class="hint">'+
       pick("Средняя абсолютная ошибка","Mean absolute error")+" · "+acc(fmtUnits(key))+". "+pick("Меньше — точнее. Отрицательное смещение означает занижение. Пары дат пересекаются. Сроки за пределами журнала здесь не проверяются.","Lower is better. Negative bias indicates underprediction. Pairs overlap. Horizons beyond the journal have not been tested.")+"</p>";
    }catch(e){if(!task.signal.aborted)out.textContent=e.message;}
    finally{if(checkTask62===task){checkTask62=null;btn.textContent=title;}}
  };
}
function renderTissues63(v,key){
  const names={
    fatAmount:pick("Общее изменение жира","Overall fat change"),
    allocation:pick("Распределение жира и профиль сечения","Fat distribution and section profile"),
    muscle:pick("Мышцы в сечении","Muscle in section"),
    other:pick("Остальные ткани","Other tissues"),
    shape:pick("Изменение формы сечения","Section shape"),
    underbust:pick("Обхват под грудью","Underbust"),
    tape:pick("Базовый рост разницы обхватов","Baseline difference growth"),
    projection:pick("Проекция прироста объёма","Projection of volume gain"),
    fatGeometry:pick("Влияние регионального жира на разницу","Regional fat effect on difference"),
    localFat:pick("Жировая часть объёма","Fat volume"),
    nonfat:pick("Нежировая часть объёма","Nonfat volume"),
    weight:pick("Разделение изменения веса","Weight partition"),
    system:pick("Системная рекомпозиция","Systemic recomposition"),
    training:pick("Тренировки","Training"),
    remaining:pick("Изменения без прямой прибавки от тренировок","Change excluding direct training gain"),
    age:pick("Возрастной компонент","Age component"),
    localGeometry:pick("Геометрия и местные ткани","Geometry and local tissues"),
    calibration:pick("Групповая поправка к обхвату","Group tape correction"),
    journal:pick("Временная динамика и чувствительность к весу","Temporary trend and weight response"),
    scenario:pick("Сценарий прогестерона","Progesterone scenario"),
    alignment:pick("Привязка мерок и переход к медиане","Anchoring and conversion to median")
  };
  const n=x=>(x>0?"+":"")+fmt(x,Math.abs(x)<.1?3:2);
  const items=Object.entries(v.terms).filter(([k,x])=>Math.abs(x)>=.0005);
  const maximum=Math.max(.001,...items.map(([,x])=>Math.abs(x)));
  const u=acc(fmtUnits(key));
  const rows=items.map(([k,x])=>{
    const len=49*Math.abs(x)/maximum;
    const style="width:"+len+"%;left:"+(x<0?50-len:50)+"%;background:"+(x<0?"#c9a6ff":"#82dfc4");
    return '<div class="component63"><span>'+names[k]+'</span><span class="meter63" aria-hidden="true"><i style="'+style+'"></i></span><b>'+n(x)+'</b></div>';
  }).join("");
  const reversed=v.structure*v.total<0&&Math.abs(v.total)>.005&&Math.abs(v.structure)>.005;
  return '<p><b>'+acc(meta[key].label)+'</b> · '+pick("от начала до конца прогноза","from forecast origin to end")+' · '+u+'</p>'+
    (rows||'<p>'+pick("Заметных изменений нет.","No appreciable change.")+'</p>')+
    '<p class="totals63">'+pick("По тканям и геометрии","Tissue and geometry model")+' <b>'+n(v.structure)+' '+u+'</b> · '+pick("На графике","Chart")+' <b>'+n(v.total)+' '+u+'</b></p>'+
    (reversed?'<p>'+pick("После поправок направление изменения меняется. Проверь допущения и сравни с режимом без поправок к меркам.","Adjustments reverse the direction. Check the assumptions and compare with the mode without tape corrections.")+'</p>':'')+
    '<p class="hint">'+pick("Вклады усреднены по общим допустимым траекториям. Журнал также уточняет сами параметры тканей. Привязка учитывает стартовые мерки, выбранный режим и разницу между средними и медианами. Это разложение расчёта. Оно не устанавливает биологическую причину.","Contributions are averaged over jointly valid trajectories. The journal also informs tissue parameters. Alignment accounts for starting readings, the selected mode and differences between means and medians. This accounting cannot establish biological causation.")+'</p>';
}
function renderTiming62(t){
  if(!t?.difference)return "";
  const month=pick("мес.","mo"), unit=pick("см","cm"), volume=pick("мл","mL");
  const val=(a,n=1)=>'<b>'+fmt(a[1],n)+'</b> <small>('+fmt(a[0],n)+'–'+fmt(a[2],n)+')</small>';
  const items=[
    ["peak",pick("Пик скорости","Peak rate")],
    ["t50",pick("50% прироста","50% of gain")],
    ["halfSpeed",pick("Скорость упала до половины пиковой","Rate down to half of peak")],
    ["t90",pick("90% прироста · условное плато","90% of gain · near plateau")]];
  const rows=items.map(([key,label])=>'<tr><td>'+label+'</td><td>'+val(t.difference[key])+'</td><td>'+val(t.volume[key])+'</td></tr>').join("");
  const chart=(key,label,col)=>{
    const a=t[key], points=a.path, x=i=>36+i*356/(points.length-1),y=z=>129-113*z;
    const line=j=>points.map((r,i)=>x(i).toFixed(2)+','+y(r[j]).toFixed(2));
    const text=pick("Доля модельного прироста","Share of modelled gain");
    const tick=[0,6,12,18,24].map(m=>'<text x="'+x(m*2)+'" y="146" text-anchor="middle">'+m+'</text>').join('');
    const grid=[0,50,90].map(z=>'<text x="29" y="'+(y(z/100)+4)+'" text-anchor="end">'+z+'%</text><path d="M36 '+y(z/100)+'h356" stroke="currentColor" opacity=".23" stroke-dasharray="3 4"/>').join('');
    const now=t.hrt>24?'':'<path d="M'+x(t.hrt*2)+' 14V129" stroke="currentColor" stroke-dasharray="3 3"/>';
    return '<div><strong style="color:'+col+'">'+label+'</strong><svg viewBox="0 0 405 155" width="100%" role="img" aria-label="'+label+' · '+text+'" style="display:block;font:12px system-ui;fill:currentColor">'+grid+tick+
      '<polygon points="'+line(0).concat(line(2).reverse()).join(' ')+'" fill="'+col+'" opacity=".14"/>'+
      '<polyline points="'+line(1).join(' ')+'" fill="none" stroke="'+col+'" stroke-width="2.6"/>'+now+'</svg>'+
      '<div class="hint">'+pick("Остаток базовой кривой","Remaining baseline gain")+' · '+val(a.remaining)+' '+(key==='difference'?unit:volume)+'<br>'+
      pick("Темп на старте прогноза","Rate at forecast origin")+' · '+val(a.rate,2)+' '+(key==='difference'?unit:volume)+'/'+month+'</div></div>';
  };
  const diff=pick("Разница обхватов","Bust minus underbust"), vol=pick("Объём одной груди","Volume per breast");
  return '<p>'+pick("Месяцы от начала ГАНТ при её продолжении. Кривые показывают долю базового прироста. Линия — медиана, заливка и скобки — P5–P95 модели.","Months from the start of continued GAHT. Curves show the fraction of baseline gain. Lines show medians, shading and parentheses show model P5–P95.")+'</p>'+
    '<p class="hint">'+pick("Старт прогноза","Forecast origin")+' · '+fmt(t.hrt,1)+' '+month+' · '+pick("Парных замеров или разниц","Pairs or differences")+' · '+t.pairs+' ('+fmt(t.span,1)+' '+month+') · '+pick("Замеров объёма","Volume readings")+' · '+t.volumes+'</p>'+
    '<div class="curves62">'+chart("difference",diff,"#c9a6ff")+chart("volume",vol,"#82dfc4")+'</div>'+
    '<div class="table-wrap"><table><thead><tr><th>'+pick("Срок от начала ГАНТ","Time from GAHT start")+', '+month+'</th><th>'+diff+'</th><th>'+vol+'</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    '<p class="hint">'+pick("В пике скорость начинает снижаться. Порог 90% — условный ориентир. Грудь может меняться и позже. Проекция объёма на разницу, вес, временные отклонения и сценарий прогестерона учитываются на основном графике отдельно.","Growth begins to slow at peak speed. The 90% threshold is a convention. Breast development can continue. The main chart also includes the volume projection, weight, temporary trends and the progesterone scenario.")+
    (t.volumes?'':pick(" В журнале нет прямых измерений объёма. Его сроки в основном заданы групповой кривой."," No volume readings are available. Volume timing largely reflects group assumptions."))+'</p>';
}
function showForecast(){
  const el=id=>main.querySelector("#"+id);
  if(!el("forecast-stats"))return;
  const idx=!!FORECAST_INDICES[metric],band=!idx&&showBand,unit=fmtUnits(metric);
  const pts=result?.points||[],end=pts.at(-1),start=pts[0];
  const first=start?displayValues(start)[1]:null,last=end?displayValues(end)[1]:null;
  const held=idx?result?.held?.points.at(-1)?.values[metric]?.[1]:null;
  el("held-label").hidden=held==null;
  el("held-text").textContent=held==null?"":"At starting weight · "+fmt(held,3);
  const delta=last==null||first==null?null:last-first;
  const number=v=>v==null?"—":`${fmt(v,idx?3:2)} ${unit}`;
  const labels=[["At the start",number(first)],[`In ${data.scenario.horizon} mo.`,number(last)],["Change",(delta>0?"+":"")+number(delta)]];
  el("forecast-stats").innerHTML=labels.map(([l,v])=>`<div class="stat"><small>${l}</small><strong>${v}</strong></div>`).join("");
  el("metric-title").textContent=meta[metric].label;
  setupCheck62(el);
  const parts=result?.contributions63?.[metric];
  el("structure63").hidden=!parts;
  el("parts63").innerHTML=parts?renderTissues63(parts,metric):"";
  const box=el("timing-box62");
  if(box){
    const t=result?.timing62;
    box.hidden=!(t?.difference && data.profile.hrtDate);
    if(!box.hidden && box._source!==t){el("timing62").innerHTML=renderTiming62(t);box._source=t;}
  }
  const detail=el("personal61");
  if(detail){
    const err=result?.errors61?.[metric], param=result?.individual61||{};
    const scale=pick("мес.","mo"), cm=pick("см","cm");
    const rows=[
      ["capacity",pick("Амплитуда базовой кривой без проекции объёма","Baseline difference amplitude before projection"),cm],
      ["timescale",pick("Время достижения 63% прироста после начала роста","Time to 63% after onset"),scale],
      ["onset",pick("Задержка роста разницы обхватов","Difference onset delay"),scale],
      ["shape",pick("Форма кривой груди","Breast curve shape"),""],
      ["volumeCapacity",pick("Прирост объёма одной груди до плато","Volume gain per breast at plateau"),pick("мл","mL")],
      ["volumeTime",pick("Время до 63% прироста объёма после задержки","Time to 63% volume gain after delay"),scale],
      ["fatTime",pick("Параметр времени изменения жировой массы","Fat response time parameter"),scale],
      ["leanTime",pick("Параметр времени безжировой массы","Lean response time parameter"),scale],
      ["trainingTime",pick("Временной масштаб тренировок","Training timescale"),scale]];
    let note=err?pick("Последний замер","Latest reading")+" · "+acc(meta[metric].label)+" · σ "+fmt(err.used,2)+" "+cm+
      (err.manual?pick(" (задана вручную)"," (manual)"):"")+"<br>"+pick("Повторов в этой анкете","Readings in this entry")+" · "+err.count+
      " &nbsp; "+pick("Разброс повтора с учётом журнала","Pooled repeat SD")+" · "+fmt(err.repeat,2)+" "+cm+
      "<br>"+pick("При одном замере в другой день","One reading on another day")+" · σ "+fmt(err.single,2)+" "+cm:"";
    const velocity=result?.rates61?.[metric];
    if(velocity!=null)note+="<br>"+pick("Временная скорость на последнюю дату","Temporary rate at last observation")+" · "+fmt(velocity,3)+" "+acc(meta[metric].unit)+"/"+scale;
    detail.innerHTML=(note?"<p>"+note+"</p>":"")+
      '<p class="hint">'+pick("Оценки скрытых параметров по всем доступным анкетам. Диапазон P5–P95 показывает неопределённость модели. Параметры, о которых мало данных, остаются близки к групповым. Потенциал включает уже прошедший рост.","Latent estimates from all available entries. P5–P95 reflects model uncertainty. Weakly observed traits remain close to the prior. Growth potential includes past growth.")+'</p>'+
      '<div class="table-wrap"><table><thead><tr><th>'+pick("Параметр","Parameter")+'</th><th>'+pick('До журнала','Prior')+'</th><th>P50</th><th>P5–P95</th></tr></thead><tbody>'+
      rows.filter(([k])=>param[k]).map(([k,label,u])=>`<tr><td>${label} ${u}</td><td>${fmt(result.prior61[k][1],2)}</td><td>${fmt(param[k][1],2)}</td><td>${fmt(param[k][0],2)} – ${fmt(param[k][2],2)}</td></tr>`).join("")+'</tbody></table></div>';
  }
  el("interval-wrap").hidden=idx;
  el("adjust-wrap").hidden=!(metric==="mean4"||metric==="morph");
  el("observed-label").hidden=idx||!actual(metric).length;
  el("trace-name").textContent=idx?"Index based on forecast measurements":"Forecast median";
  el("chart-subtitle").textContent=start&&last==null?"No forecast for this measurement over the selected period.":start?dateLabel(start.date,true)+" — "+dateLabel(end.date,true):"";
  const url=d=>`#score/${d}${idx?"/"+metric:""}`;
  el("open-score").hidden=!idx||!end;
  if(end){el("open-score").href=url(end.date);el("open-score").textContent="Explore the changes →";}
  el("index-hint").hidden=!idx&&!band;
  el("index-hint").textContent=metric==="legacy"?"Original 5.4 scale · "+(scoreNames[scorePreferences.source]||"Combined ANSUR I, ANSUR II and NHANES reference")+". You can change the measurements and adjustments on the score page.":idx?indexText[metric]+" On the ANSUR I scale, −1 and +1 mark the male and female group means. Values can fall outside this range."+(["mean4","extended","nonlinear"].includes(metric)?" Some proportions are estimated. The score page lets you compare the effects of weight and training.":""):
    (data.scenario.band==="measurement"&&end?.measurement[metric]?"Includes the estimated error of a future measurement. ":"")+"The shaded area covers the middle 90% of model estimates. Individual accuracy is unknown.";
  main.querySelector("canvas").setAttribute("aria-label",`Forecast · ${meta[metric].label}`);
  el("quantile-table").innerHTML=last==null?'<p class="hint">No values yet.</p>':
    `<table><thead><tr><th>Date</th>${band?"<th>P5</th>":""}<th>${idx?"Index":"Median"}</th>${band?"<th>P95</th>":""}<th>Score</th></tr></thead><tbody>${pts.map(p=>`<tr><td>${dateLabel(p.date,true)}</td>${(band?displayValues(p):[displayValues(p)[1]]).map(v=>`<td>${number(v)}</td>`).join("")}<td><a href="${url(p.date)}">Distributions</a></td></tr>`).join("")}</tbody></table>`;
  chart?.draw();
}

function reportStatus(text, error = false) {
  const element = main.querySelector("#forecast-status");
  if (element) {
    element.textContent = text; element.classList.toggle("error", error);
  }
}
function keysForForecast() {
  return [...new Set([...tabs, ...legacyKeys, ...INDEX_KEYS, ...tapeKeys, "breast_difference", "lean_soft_kg", "muscle_kg", metric])];
}
async function loadScoreReference() {
  if (!scoreReference) {
    const response = await offlineFetch("/score-reference.json");
    if (!response.ok) throw new Error("Could not load the reference datasets.");
    scoreReference = await response.json();
  }
  return scoreReference;
}
async function calculate(candidate, signal, keys = keysForForecast()) {
  const response = await offlineFetch("/api/forecast", {method:"POST", headers:{"Content-Type":"application/json"},
    signal, body:JSON.stringify({profile:candidate.profile, visits:candidate.visits, scenario:candidate.scenario, keys:keys.filter(key => !FORECAST_INDICES[key] && (candidate.scenario.spatial || meta[key].group !== "Spatial model"))})});
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}
let debounce;
function updateForecast() {
  request?.abort(); clearTimeout(debounce);
  const token = ++requestToken;
  if (!data.profile.age || !data.profile.height || !data.profile.referenceDate) {
    reportStatus("Enter the reference date, age, and height under “Profile & plans”."); return;
  }
  if (data.scenario.weightMode === "target" && !data.scenario.targetWeight) {
    reportStatus("Enter a future weight to recalculate the scenario."); return;
  }
  reportStatus("Calculating the scenario…");
  debounce = setTimeout(async () => {
    if (page !== "forecast" || token !== requestToken) return;
    request = new AbortController();
    try {
      const current = await calculate(data, request.signal);
      if (token !== requestToken || page !== "forecast") return;
      await addIndices(current,data);
      if (token !== requestToken || page !== "forecast") return;
      result = current;
      showForecast();
      const parts = [`Start: ${dateLabel(current.origin,true)}. Using ${current.modelVisits} entries with measurements and ${current.observations} measurements.`];
      if (current.compositionSupport<.95) parts.push("Your age, height or BMI is outside the main range of the small study group. The model gives less weight to its body fat adjustment.");
      if (current.trainingMonths || current.points.at(-1)?.trainingMonths)
        parts.push(`Equivalent training experience — ${fmt(current.trainingMonths,2)} → ${fmt(current.points.at(-1)?.trainingMonths,2)} mo.`);
      if (!data.profile.referenceWeight) parts.push(`Model reference weight: ${fmt(current.referenceWeightUsed)} kg.`);
      if (Object.keys(current.historyOnly).length) parts.push("Some measurements are available only in the journal or at the reference entry.");
      if (current.minimumMass < .9) parts.push("Some outcomes fell outside the model’s bounds. The interval may be less reliable.");

      if (data.scenario.progesterone) {
        const d=current.points.at(-1).hrtMonths-current.progesteroneStart;
        parts.push(`Progesterone · starts after ${fmt(current.progesteroneStart,2)} months of HRT. `+
          (d<=0?"No added effect within this horizon.":`Scenario adjustment to volume per breast at the end of the forecast +${fmt(current.progesteroneVolumePct,2)}%. `+
          (current.points[0].hrtMonths>current.progesteroneStart?"Elapsed time is already accounted for.":"")));
      }
      if(data.scenario.familyShift)parts.push(pick("Включён экспериментальный семейный сценарий.","Experimental family scenario enabled."));
      if (current.ess < 100) parts.push("Few trajectories fit the data. Check your measurements and their estimated errors.");
      if (data.scenario.spatial) parts.push("The spatial scenario is experimental.");
      reportStatus(parts.join(" "));
      if(data.scenario.weightMode!=="stable"){
        const sc=data.scenario;
        const heldPlan=sc.weightMode==="schedule"?{weightSchedule:sc.weightSchedule.map(t=>({...t,weight:current.points[0].values.weight_kg[1]}))}:{weightMode:"stable"};
        try{
          const control=await calculate({...data,scenario:{...sc,...heldPlan}},request.signal);
          if(token!==requestToken||page!=="forecast")return;
          await addIndices(control,data);
          if(token!==requestToken||page!=="forecast")return;
          current.held=control;showForecast();
        }catch(e){if(token===requestToken&&e.name!=="AbortError")reportStatus(parts.join(" ")+" A comparison at starting weight is unavailable.");}
      }
    } catch (error) {
      if (error.name !== "AbortError" && token === requestToken) { result = null; showForecast(); reportStatus(error.message, true); }
    }
  }, 250);
}
async function commit(candidate, form, success) {
  const status = form.querySelector(".form-error") ?? document.createElement("p");
  status.className = "form-error message error"; status.setAttribute("role","alert"); status.hidden = true;
  if (!status.parentNode) form.append(status);
  const button = form.querySelector("[type=submit]");
  button.disabled = true;
  try {
    if (candidate.profile.age && candidate.profile.height && candidate.profile.referenceDate) {
      await calculate({...candidate, profile:{...candidate.profile,forecastOrigin:""}, scenario:{...candidate.scenario, weightMode:"stable", horizon:1}});
    }
    try {save(candidate);} catch {
      throw new Error(englishRelease?"Could not save your changes. Check browser storage and try again.":"Изменения не сохранены. Проверь доступ к хранилищу браузера и попробуй снова.");
    }
    result=null; data = candidate; if (dialog.open) dialog.close(); route(); notice(success);
  } catch (error) {
    status.hidden = false; status.textContent = error.message;
  } finally { button.disabled = false; }
}
function renderJournal() {
  const selected = journalMetrics[0];
  const unit = meta[selected]?.unit;
  main.innerHTML = hero("Measurements", "Use one entry per date. Add any extra measurements you need.",
    '<button id="add-journal" class="button primary">＋ New entry</button>') +
    `<div class="stack">
    <section class="card chart-card"><header class="chart-head"><div><h2>Measurement history</h2><p>Plot up to five metrics that share the same units.</p></div></header>
      <div class="tabs">${tabs.map(k =>
        `<button data-history="${k}" aria-pressed="${journalMetrics.includes(k)}">${acc(meta[k].label)}</button>`).join("")}</div>
      <div class="metric-picker">${journalMetrics.map(k => `<button data-remove="${k}" aria-label="Remove ${acc(meta[k].label)}">${acc(meta[k].label)} ×</button>`).join("")}</div>
      <label class="field metric-select"><span>Add metric to chart</span><select id="history-select"><option value="">Choose</option>${metricOptions((k, info) => info.sigma || ["weight_kg","height_cm","wh_ratio"].includes(k))}</select></label>
      ${chartHTML}
      <p class="status-line" id="history-status" role="status">${acc(unit ? "Axis units: " + unit : "Unitless metrics")}</p>
    </section>
    <section class="card"><header class="chart-head"><div><h2>Saved entries</h2><p>${data.visits.length} entries${data.example ? " · demo journal" : ""}</p></div></header>
      ${data.visits.length ? `<div class="table-wrap"><table aria-label="Saved entries"><thead><tr><th>Date</th><th>Weight, kg</th>
        ${journalMetrics.filter(k=>k !== "weight_kg").map(k => `<th>${acc(meta[k].label)}</th>`).join("")}<th>All measurements</th><th></th></tr></thead>
        <tbody>${[...data.visits].reverse().map(v => `<tr><td>${dateLabel(v.date,true)}</td><td>${fmt(v.weight,2)}</td>
          ${journalMetrics.filter(k=>k !== "weight_kg").map(k => `<td>${fmt(actual(k).find(p=>p.date===v.date)?.mid,2)}</td>`).join("")}
          <td>${Object.keys(v.obs).length}</td><td><button class="button" data-edit="${acc(v.date)}">Open</button></td></tr>`).join("")}</tbody></table></div>`
          : '<p class="empty">Add measurements for your first entry.</p>'}
    </section></div>`;
  const canvas = main.querySelector("canvas");
  canvas.setAttribute("aria-label","Chart of recorded measurements. The full table is below.");
  chart?.destroy();
  chart = attachChart(canvas, main.querySelector(".chart-tip"), () => ({
    series:journalMetrics.map(k=>({label:meta[k].label, observed:true, points:actual(k)})),
    unit:unit ?? "", interval:false, placeholder:"No entries for the selected metrics yet."
  }));
  function toggle(key) {
    if (!key) return;
    if (journalMetrics.includes(key)) {
      if (journalMetrics.length > 1) journalMetrics = journalMetrics.filter(k=>k!==key);
    } else if (unit !== meta[key].unit) journalMetrics = [key];
    else if (journalMetrics.length < 5) journalMetrics.push(key);
    else { notice("Five metrics are selected. Remove one to add another."); return; }
    renderJournal();
  }
  main.querySelectorAll("[data-history], [data-remove]").forEach(b=>b.onclick=()=>toggle(b.dataset.history ?? b.dataset.remove));
  main.querySelector("#history-select").onchange = e=>toggle(e.target.value);
  main.querySelector("#add-journal").onclick = () => data.example ? confirmOwn(true) : editVisit();
  main.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editVisit(data.visits.find(v=>v.date===b.dataset.edit)));
}
function modal(title, content) {
  if (dialog.open) dialog.close();
  dialog.innerHTML = `<div class="dialog-head"><h2 id="modal-title">${title}</h2><button class="button subtle close-dialog" type="button" aria-label="Close">✕</button></div>${content}`;
  dialog.setAttribute("aria-labelledby","modal-title");
  dialog.querySelector(".close-dialog").onclick = ()=>dialog.close();
  dialog.showModal();
}
function confirmOwn(journal = false) {
  modal("Create your own journal", '<p>You are viewing an example. Start with an empty journal to record your own dates and measurements.</p><div class="actions"><button id="reset-demo" class="button primary">Create my journal</button></div>');
  dialog.querySelector("#reset-demo").onclick = () => {
    data = blank(); metric = "waist"; activeScenario = ""; persist(); dialog.close();
    if (journal) { renderJournal(); editVisit(); }
    else if (page === "profile") { renderProfilePage(); main.querySelector("#plan-form input")?.focus(); }
    else location.hash = "profile";
  };
}
function editVisit(old) {
  if (data.example && !old) { confirmOwn(true); return; }
  const starter = old ?? {date:today(), obs:{}, sigma:{}};
  const common = ["waist", "hip", "bust", "underbust", "shoulder_girth"];
  const viewOnly = Boolean(data.example);
  const extraState = {
    height:["Height on the entry date, cm",'type="number" step="any" min="130" max="220"'],
    hrtMonths:["Accumulated months on HRT",'type="number" step="any" min="0"'],
    trainingMonths:["Training experience in equivalent months",'type="number" step="any" min="0" max="600"']
  };
  const enabled = new Set([...(old ? starter.fields ?? [] : data.visitFields),
    ...Object.keys(starter.obs), ...Object.keys(extraState).filter(key=>starter[key] != null)]
    .filter(key=>!common.includes(key)));
  function extraField(key) {
    const row = extraState[key];
    return `<div class="extra-field" data-field-key="${key}">
      ${row ? field(key,row[0],starter[key],row[1]) : observationField(key)}
      ${viewOnly ? "" : `<button class="button subtle remove-field" type="button" aria-label="Remove field ${acc(row?.[0] ?? meta[key].label)}">×</button>`}</div>`;
  }
  function observationField(k) {
    const m = meta[k];
    const label = m.label + (m.unit ? `, ${m.unit}` : "");
    if(["см","cm"].includes(m.unit))return field("obs:"+k,label,starter.repeats?.[k]?.join(" ")??starter.obs[k],
       'type="text" autocomplete="off" spellcheck="false"',m.tip);
    return field("obs:"+k,label,starter.obs[k],"type=\"number\" step=\"any\"" + (k === "breast_difference" ? "" : ' min="0.00001"'),m.tip);
  }
  modal(old ? "Measurement entry" : "New entry",
    `<form class="form" id="visit-form">
       ${viewOnly ? '<p class="message">This is a demo entry. Create your own journal to record your measurements.</p>' : ''}
       <div class="fields">
         ${field("date","Entry date",starter.date,'type="date" required')}
         ${field("weight","Weight, kg",starter.weight,'type="number" step="any" min="20" max="350" required')}
       </div>
       <p class="hint">${pick("В полях в сантиметрах можно записать одно число или до 30 повторов через пробел, например 85,1 85,4 85,2. В журнал попадут среднее и исходные значения.","For centimetres enter a single value or up to 30 readings separated by spaces, e.g. 85.1 85.4 85.2. The journal stores the mean and the raw readings.")}</p>
       <div class="fields">${common.map(observationField).join("")}</div>
       <fieldset><legend>Additional fields</legend>
         <div class="fields" id="extra-fields">${[...enabled].map(extraField).join("")}</div>
         ${viewOnly ? "" : `<label class="field add-field"><span>Add field</span><select id="extra-picker"></select></label>
           <label class="field check"><input type="checkbox" name="rememberFields"> Remember these fields for new entries</label>`}
       </fieldset>
       <details><summary>Measurement error</summary>
         <p class="hint">Leave blank for automatic estimates. Hints show the single-reading default. A manual SD overrides the estimate for this session.</p><div class="fields" id="sigma-fields"></div>
       </details>
       <p id="draft-preview" class="hint" role="status"></p>
       <div class="actions">${viewOnly ? '<button type="button" id="own-from-visit" class="button primary">Create my journal</button>' :
         `<button class="button primary" type="submit">Save entry</button>
           ${old ? '<button class="button danger" id="delete-visit" type="button">Delete entry</button>' : ""}`}</div>
    </form>`);
  const form = dialog.querySelector("form");
  if (viewOnly) {
    form.querySelectorAll("input").forEach(i=>i.readOnly=true);
    form.querySelector("#own-from-visit").onclick = () => confirmOwn(page === "journal");
    form.onsubmit = e => e.preventDefault();
    return;
  }
  const picker = form.querySelector("#extra-picker");
  const extraContainer = form.querySelector("#extra-fields");
  function refreshPicker() {
    picker.innerHTML = '<option value="">Choose an additional field</option>' +
      '<optgroup label="Height and accumulated time">' +
      Object.entries(extraState).filter(([key])=>!enabled.has(key)).map(([key,[label]])=>
        `<option value="${key}">${acc(label)}</option>`).join("") + '</optgroup>' +
      metricOptions((key,info)=>info.sigma && !common.includes(key) && !enabled.has(key));
    picker.value = "";
  }
  refreshPicker();
  picker.onchange = () => {
    const key = picker.value;
    if (!key || enabled.has(key)) return;
    enabled.add(key);
    extraContainer.insertAdjacentHTML("beforeend",extraField(key));
    extraContainer.lastElementChild.querySelector("input").focus();
    refreshPicker();
    refreshPreview();
  };
  extraContainer.onclick = event => {
    const button = event.target.closest(".remove-field");
    if (!button) return;
    const row = button.closest("[data-field-key]");
    if (row.querySelector("input").value && !confirm("Remove this completed field from the entry?")) return;
    const key = row.dataset.fieldKey;
    enabled.delete(key);
    row.remove();
    refreshPicker();
    refreshPreview();
    picker.focus();
  };
  const sigmas = {...starter.sigma};
  function showSigmas() {
    const container = form.querySelector("#sigma-fields");
    const keys = Object.keys(meta).filter(k=>meta[k].sigma && Boolean(form.elements.namedItem("obs:"+k)?.value));
    if (keys.join(",") === container.dataset.keys) return;
    container.querySelectorAll("input").forEach(i=>{ sigmas[i.name.slice(6)] = i.value; });
    container.dataset.keys = keys.join(",");
    container.innerHTML = keys.map(k=>field("sigma:"+k, meta[k].label, sigmas[k],
      'type="number" min="0.00001" step="any"', `Baseline SD · ${fmt(meta[k].sigma,3)} ${meta[k].unit}`)).join("");
  }
  function draft() {
    const visit = {date:form.elements.date.value, weight:numberInput(form,"weight"), obs:{}, sigma:{}, fields:[...enabled]};
    for (const key of ["height","hrtMonths","trainingMonths"]) {
      const n = numberInput(form,key);
      if (n !== undefined) visit[key] = n;
    }
    for (const key of Object.keys(meta).filter(k=>meta[k].sigma)) {
      const entry=form.elements.namedItem("obs:"+key);
      let n;
      if(entry?.type==="text"){
        if(!entry.value.trim())continue;
        const raw=entry.value.trim().split(/[\s;]+/);
        const series=raw.map(x=>Number(x.replace(",",".")));
        if(raw.length>30||raw.some(x=>!/^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(x))||
           series.some(x=>!Number.isFinite(x)||Math.abs(x)>10000||(key!=="breast_difference"&&x<=0)))
          throw Error(meta[key].label+pick(" · проверь числа и раздели повторы пробелом."," · check the numbers and separate readings with spaces."));
        n=series.reduce((a,b)=>a+b,0)/series.length;
        if(series.length>1)(visit.repeats??={})[key]=series;
      }else n=numberInput(form,"obs:"+key);
      if (n !== undefined) {
        visit.obs[key] = n;
        const sigmaField = form.elements.namedItem("sigma:"+key);
        if (sigmaField?.value) visit.sigma[key] = sigmaField.valueAsNumber;
      }
    }
    if (data.visits.some(v=>v.date===visit.date && v.date!==old?.date)) throw new Error("An entry already exists for this date. Open it to add more measurements.");
    const profile = old?.date && data.profile.forecastOrigin === old.date
      ? {...data.profile,forecastOrigin:visit.date} : data.profile;
    return {...data, profile, visitFields:form.elements.rememberFields.checked ? [...enabled] : data.visitFields,
      visits:[...data.visits.filter(v=>v.date!==old?.date),visit].sort((a,b)=>a.date.localeCompare(b.date))};
  }
  const preview = form.querySelector("#draft-preview");
  let timer, revision = 0, pending;
  function refreshPreview() {
    showSigmas();
    clearTimeout(timer);
    pending?.abort();
    const id = ++revision;
    if (!data.profile.age || !data.profile.height || !data.profile.referenceDate) {
      preview.textContent = "Complete your profile under “Profile & plans” to generate a journal-based forecast."; return;
    }
    if (!form.checkValidity()) { preview.textContent = "Enter a date and weight to see the forecast preview."; return; }
    preview.textContent = "Calculating the forecast preview…";
    timer = setTimeout(async () => {
      if (!form.isConnected || !dialog.open) return;
      pending = new AbortController();
      try {
        const candidate = draft();
        const value = await calculate(candidate, pending.signal);
        if(FORECAST_INDICES[metric]) await addIndices(value,candidate);
        const unit = fmtUnits(metric);
        if (form.isConnected && dialog.open && id === revision) {
          const median = value.points.at(-1)?.values[metric]?.[1];
          preview.textContent = `${meta[metric].label} in ${candidate.scenario.horizon} mo. · ${fmt(median,2)} ${unit}. The journal will contain ${value.observations} measurements.`;
        }
      } catch (e) {
        if (e.name !== "AbortError" && id === revision) preview.textContent = e.message;
      }
    }, 500);
  }
  form.oninput = refreshPreview;
  showSigmas();
  form.onsubmit = async e => {
    e.preventDefault();
    clearTimeout(timer); pending?.abort(); revision++;
    try { await commit(draft(), form, "Entry saved"); }
    catch (error) { preview.textContent = error.message; }
  };
  form.querySelector("#delete-visit")?.addEventListener("click", () => {
    if (!confirm("Delete this entry and all its measurements?")) return;
    data.visits = data.visits.filter(v=>v.date!==old.date);
    if (data.profile.forecastOrigin === old.date) data.profile.forecastOrigin = "";
    persist(); dialog.close(); route(); notice("Entry deleted");
  });
}
async function showSources() {
  try {
    sourceCache ??= await offlineFetch("/sources.json").then(r=>r.json());
    if (page === "sources") { main.querySelector("#source-list").innerHTML = renderSources(sourceCache); wireSources(); }
  } catch {
    if (page === "sources") main.querySelector("#source-list").textContent = "Could not open the source list.";
  }
}
function backup() {
  modal("Data & backups", `<div class="prose">
    <p>Your browser stores your profile, journal, and scenarios on this device. Your journal is never sent to the server. Download JSON to move to a new address or device. This file contains personal data in plain text.</p>
    <div class="actions"><button id="export" class="button primary">Download JSON</button>
      <label class="field">Open backup<input id="import" type="file" accept=".json,application/json"></label></div>
    <p id="import-status" role="status"></p>
    <div class="actions"><button id="clear" class="button danger">Clear journal and profile</button>
      <button id="demo" class="button">Open example</button></div></div>`);
  dialog.querySelector("#export").onclick = ()=>exportData(data);
  dialog.querySelector("#import").onchange = async e => {
    const file = e.target.files[0]; if (!file) return; e.target.value="";
    try {
      if (file.size > 8*1024*1024) throw new Error("The backup must be no larger than 8 MiB.");
      let contents;
      try { contents=JSON.parse((await file.text()).replace(/^\uFEFF/,"")); }
      catch {throw new Error(englishRelease?"Cannot read this JSON file. Your journal is unchanged.":"Не удалось прочитать JSON. Текущий журнал сохранён без изменений.");}
      const imported = validate(contents, meta);
      if (!confirm("Replace the current profile and journal with this backup?")) return;
      if (imported.profile.age && imported.profile.height && imported.profile.referenceDate) {
        await calculate({...imported, scenario:{...imported.scenario, weightMode:"stable", horizon:1, spatial:""}});
      }
      try {save(imported);} catch {
        throw new Error(englishRelease?"Your browser could not save this backup. The previous journal is unchanged. Check available space and storage permissions.":"Браузер не смог сохранить копию. Прежний журнал остался без изменений. Проверь свободное место и доступ к хранилищу.");
      }
      result=null; data = imported; metric="waist"; activeScenario=""; dialog.close(); route(); notice("Backup restored");
    } catch (error) { dialog.querySelector("#import-status").textContent = error.message; }
  };
  dialog.querySelector("#clear").onclick = () => {
    if (!confirm("Clear the profile and all entries in this browser?")) return;
    data = blank(); metric="waist"; activeScenario=""; persist(); dialog.close(); route(); notice("Journal cleared");
  };
  dialog.querySelector("#demo").onclick = () => {
    if (!data.example && (data.visits.length || data.profile.referenceDate) &&
        !confirm("Replace your current data with the demo? You can download a backup first.")) return;
    data = demo(); metric="waist"; activeScenario=""; persist(); dialog.close(); route(); notice("Demo journal opened");
  };
}
try {
  meta = await offlineFetch("/api/meta").then(r=>r.json());
  meta.shoulder_girth.tip="Wrap the tape around both shoulders at their widest point with your arms relaxed. This differs from a chest measurement.";
  meta.shoulder_width.tip="Measure in a straight line between the outer edges of your deltoids. Use biacromial breadth for bony landmarks.";
  meta.sitting_height.tip="From the seat to the top of your head. Helps estimate relative leg length.";
  data = load(meta);
  for(const [k,label] of Object.entries(FORECAST_INDICES))meta[k]={label,unit:"",group:"Indices"};
  document.querySelector("#backup-button").onclick = backup;
  window.addEventListener("hashchange", route);
  route();
} catch (error) {
  main.textContent = "Could not open the model. Reload the page in a current browser.";
}

}
