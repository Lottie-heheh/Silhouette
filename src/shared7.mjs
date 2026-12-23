// Shared UI. build.py inlines this file inside each language scope.
const t7=pick, q7=(s,r=main)=>r.querySelector(s), kg7=t7("кг","kg"), mo7=t7("мес.","mo.");
const date7=d=>dateLabel(d,true), days7=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000;
let viewMonths7, historyMode7="value", expanded7="", endHelp7, focusDay7;
const isForecast7=()=>["forecast","research"].includes(page);
function ready7(){return !!(data.profile.age&&data.profile.height&&data.profile.referenceDate&&data.visits.length)}
function need7(){
 main.innerHTML=hero(pages[page],!data.profile.height||!data.profile.age?t7("Укажи рост и возраст на главной, затем добавь первый замер.","Add your height and age on Home, then log a measurement."):t7("Сохрани первый замер с весом, чтобы увидеть расчёт.","Log your first measurement and weight to start."),`<a class="button primary" href="#home">${pages.home} →</a>`);
}
function navigation7(){
 const nav=document.querySelector("nav"), labels=t7(["Главная","Замеры","Прогноз","Мой план","Пропорции"],["Home","Log","Forecast","Plan","Shape"]);
 const paths=["M3 11 12 3 21 11V21H15V14H9V21H3Z","M4 5H20V21H4Z M8 3V7 M16 3V7 M8 11H16 M8 15H13","M3 20V4 M3 20H21 M6 15L11 10L14 12L21 5","M3 7H8 M12 7H21 M3 17H14 M18 17H21 M8 4H12V10H8Z M14 14H18V20H14Z","M3 18V10H7V18Z M10 18V4H14V18Z M17 18V7H21V18Z"];
 nav.innerHTML=Object.keys(pages).slice(0,5).map((p,i)=>`<a href="#${p}" data-page="${p}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[i]}"/></svg><span class="wide7">${pages[p]}</span><span class="narrow7">${labels[i]}</span></a>`).join("");
 const bar=document.querySelector(".top-actions");
 bar.querySelectorAll("a").forEach(a=>a.textContent=pages[a.getAttribute("href").slice(1)]||a.textContent);
 bar.insertAdjacentHTML("beforeend",`<button class="ask7" id="learn7" aria-label="${t7("Обучение по разделу","Start a tour")}">?</button>`);
}
function earlier7(d,preview=false){
 // Preserve age at every subsequent date if the first entry moves back.
 const p={...d.profile},ref=[d.visits[0]?.date,p.hrtDate,p.referenceDate].filter(Boolean).sort()[0];
 if(p.referenceDate&&ref<p.referenceDate){
  const age=p.age?+p.age-days7(ref,p.referenceDate)/365.25:"";
  if(age!==""&&age<18)throw Error(t7("На исходную дату должно быть не меньше 18 лет. Проверь даты. Возраст на главной можно указать с десятичной частью.","The model requires age 18 or older at baseline. Check your dates. You can enter a decimal age on Home."));
  if(p.referenceWeight){
   const old=d.visits.find(v=>v.date===p.referenceDate);
   if(!old)d={...d,visits:[...d.visits,{date:p.referenceDate,weight:+p.referenceWeight,obs:{},sigma:{},fields:[]}].sort((a,b)=>a.date.localeCompare(b.date))};
   else if(+old.weight!==+p.referenceWeight&&!preview&&!confirm(t7("На прежнюю исходную дату уже есть другой вес в журнале. Перенести начало на более раннюю дату и убрать исходный вес из профиля? Запись в журнале сохранится.","Your journal has a different weight on the previous baseline date. Move the baseline earlier and clear the profile weight? The journal entry will stay.")))throw Error(t7("Изменения отменены.","Changes cancelled."));
  }
  p.age=age;p.referenceDate=ref;p.referenceWeight="";
 }
 return {...d,profile:p};
}
function trainingChoice7(form){
 const c=form.elements,box=c.neverTrained,focus=c.futureFocus?.querySelector('option[value="inherit"]');
 const previous=focus?.textContent;
 const note=document.createElement("small");
 box.closest("label").after(note);
 note.textContent=t7("До начала прогноза стаж равен нулю. Будущие тренировки задаются в плане.","Training starts at zero. Future workouts are set in My plan.");
 function update(){
  const off=box.checked;
  for(const field of [c.trainingDate,c.trainingFocus,c.pastTrainingRate].filter(Boolean)){
   field.disabled=off;
   field.closest("label").hidden=off;
  }
  note.hidden=!off;
  if(focus)focus.textContent=off?t7("По умолчанию · ","Default · ")+(data.profile.trainingFocus==="lower"?t7("Нижняя часть тела","Lower body"):t7("Всё тело","Full body")):previous;
 }
 box.checked=data.profile.neverTrained===true;
 box.onchange=update;
 update();
}
function saveTraining7(form,profile){
 const c=form.elements;
 if(c.neverTrained.checked){
  profile.neverTrained=true;
  profile.trainingDate=data.profile.trainingDate;
  profile.pastTrainingRate=data.profile.pastTrainingRate??.5;
  profile.trainingFocus=data.profile.trainingFocus;
 }else{
  delete profile.neverTrained;
  profile.trainingDate=c.trainingDate.value;
 }
}
function home7(){
 const p=data.profile, list=data.visits,last=list.at(-1),start=list[0], has=!!(p.age&&p.height&&p.referenceDate), ready=ready7(), now=today();
 const intro=t7("Начни с того, что знаешь. К любому шагу можно вернуться.","Start with what you know. You can revisit each step.");
 const add=t7("Добавить замер","Add measurement");
 const open=(num,title,info,body,expanded)=>`<details class="step7" ${expanded?"open":""}><summary><em>${num}</em><span>${title}<small>${info}</small></span></summary>${body}</details>`;
 const ageNow=has?+(+p.age+days7(p.referenceDate,now)/365.25).toFixed(2):"";
 const current=list.find(v=>v.date===now);
 const summary=ready?`<section class="summary7" id="pulse7"><div class="between7"><h2>${t7("Последние замеры","Latest measurements")}</h2><a href="#journal">${t7("Все даты","All dates")} →</a></div>
 <div class="tiles7">${[...new Set(["bust","waist","hip","underbust",...Object.keys(last.obs),"weight_kg"])].filter(k=>actual(k).length).slice(0,5).map(k=>{
 const all=actual(k), a=all[0], b=all.at(-1), diff=b.mid-a.mid;
 return `<a class="tile7" data-home-key="${k}" href="#journal"><small>${acc(meta[k].label)}</small><b>${fmt(b.mid,1)} <small>${meta[k].unit}</small></b><small>${date7(b.date)}</small>${all.length>1?`<span>${diff>0?"+":""}${fmt(diff,1)} ${t7("с ","since ")}${date7(a.date)}</span>`:""}</a>`
 }).join("")}</div></section>
 <div class="ahead7"><a id="forecast7" href="#forecast"><small>${pages.forecast} · ${data.scenario.horizon} ${mo7}</small><strong>…</strong><span>${t7("Открыть график","Open chart")} →</span></a><a href="#score" id="mean7"><small>Score · ${t7("Пропорции","Proportions")}</small><strong>…</strong><span>${pages.score} →</span></a></div>`:"";
 main.innerHTML=hero(ready?t7("Мой журнал","My journal"):t7("С чего начать","Getting started"),ready?`${t7("Записей","Entries")} · ${list.length}　 ${p.hrtDate&&p.hrtDate<=now?fmt(days7(p.hrtDate,now)/30.4375,1)+" "+mo7+t7(" на ГТ"," on HT"):""}`:intro,ready?`<button class="button primary" id="day7">＋ ${add}</button>`:"")+demoBanner()+summary+
 `<div class="steps7" id="begin7">${open("01",t7("О тебе","About you"),has?fmt(+p.height,1)+" "+t7("см","cm")+" · "+fmt(ageNow,1)+" "+t7("лет","years"):t7("Заполни один раз","Enter once"),
 `<form id="bio7" class="form"><div class="fields">${field("age",t7("Возраст сейчас, лет","Age today"),ageNow,'type="number" step="any" min="18" max="79" required')}${field("height",t7("Рост, см","Height, cm"),p.height,'type="number" min="130" max="220" step="any" required')}
 ${!last?field("weight",t7("Вес сегодня, кг","Weight today, kg"),"",'type="number" step="any" min="20" max="350" required',t7("Сохраним в журнале за сегодня.","Saved as today's entry.")):""}</div><button type="submit" class="button primary">${t7("Сохранить","Save")}</button></form>`,!has)}
 ${open("02",t7("Твоя история","Your history"),[p.hrtDate?t7("ГТ с ","HT since ")+date7(p.hrtDate):"",p.neverTrained?t7("Не тренировалась","No previous training"):""].filter(Boolean).join(" · ")||t7("ГТ и тренировки · по желанию","HT and training · optional"),
 `<form id="past7" class="form"><div class="fields">${field("hrtDate",t7("Начало гормональной терапии","Hormone therapy start"),p.hrtDate,'type="date"')}<div class="history-choice7">${check("neverTrained",t7("Не тренировалась","I’ve never trained"),p.neverTrained)}${field("trainingDate",t7("Начало силовых тренировок","Strength training start"),p.trainingDate,'type="date"')}</div></div>
 <small>${t7("Не помнишь точную дату? Оставь поле пустым. Режим и частоту можно изменить в плане.","Leave unknown dates blank. Adjust future plans and intensity under My plan.")}</small>
 <div class="actions"><button type="submit" class="button primary">${t7("Сохранить","Save")}</button><a href="#profile">${pages.profile} →</a></div></form>`,false)}
 ${open("03",t7("Твои замеры","Your measurements"),start?date7(start.date)+" – "+date7(last.date):t7("Сегодня и в прошлом","Today and earlier"),`<div class="form"><p>${t7("К весу можно добавить всего одну мерку, например талию. Прошлые замеры добавляй только за известные даты.","One measurement alongside weight is enough. Add past entries only for dates you remember.")}</p><div class="actions"><button class="button primary" id="today7">${current?t7("Дополнить за сегодня","Edit today"):add}</button><button class="button" id="pastDay7">${t7("За другую дату","Another date")}</button><a href="#journal">${pages.journal} →</a></div></div>`,has&&!list.some(v=>Object.keys(v.obs).length))}</div>
 <div class="actions homeLinks7">${!has&&!last?`<button class="button" id="demo7">${t7("Посмотреть пример","Explore sample")}</button><button class="button subtle" id="import7">${t7("Открыть резервную копию","Restore a backup")}</button>`:""}<a href="#guide">${pages.guide} →</a></div>`;
 trainingChoice7(q7("#past7"));
 const bind=(s,fn)=>{if(q7(s))q7(s).onclick=fn};
 bind("#demo7",()=>{data=demo();viewMonths7=null;route()});
 bind("#import7",backup);bind("#start-own",()=>{data=blank();activeScenario="";viewMonths7=null;persist();route()});
 const edit=()=>data.example?confirmOwn(true):editVisit(current);
 bind("#day7",edit);bind("#today7",edit);
 bind("#pastDay7",()=>{
  if(data.example)return confirmOwn(true);
  modal(t7("Выбери дату","Choose date"),`<form class="form">${field("when",t7("Дата замера","Date"),"",`type="date" max="${now}" required`)}<button class="button primary">${t7("Продолжить","Continue")}</button></form>`);
  dialog.querySelector("form").onsubmit=e=>{e.preventDefault();const d=e.target.elements.when.value;editVisit(list.find(v=>v.date===d),d)};
 });
 main.querySelectorAll("[data-home-key]").forEach(b=>b.onclick=()=>journalMetrics=[b.dataset.homeKey]);
 for(const id of ["bio7","past7"])q7("#"+id).onsubmit=async e=>{
  e.preventDefault();if(data.example)return confirmOwn();
  const f=e.target,c=f.elements,copy=structuredClone(data),b=copy.profile;
  if(id==="bio7"){
   if(!b.referenceDate)b.referenceDate=[now,start?.date,b.hrtDate].filter(Boolean).sort()[0];
   b.height=+c.height.value;
   if(!has||+c.age.value!==ageNow)b.age=+c.age.value-days7(b.referenceDate,now)/365.25;
   if(!last)copy.visits.push({date:now,weight:+c.weight.value,obs:{},sigma:{},fields:[]});
  }else{
   b.hrtDate=c.hrtDate.value;saveTraining7(f,b);
  }
  try{await commit(earlier7(copy),f,t7("Сохранено","Saved"));
   if(!f.isConnected){const next=main.querySelectorAll(".step7")[id==="bio7"?1:2];if(next){next.open=true;next.scrollIntoView({block:"nearest"})}}
  }catch(err){notice(err.message)}
 };
 if(!ready)return;
 request=new AbortController();const signal=request.signal;
 const k=["waist","bust","hip","underbust"].find(k=>actual(k).length)||"waist";
 q7("#forecast7").onclick=()=>{metric=k;viewMonths7=data.scenario.horizon};
 (async()=>{
  try{
   const ref=await loadScoreReference();
   const forecast=await calculate(data,signal,scoreKeys7(ref));if(signal.aborted)return;
   const end=forecast.points.at(-1),score=makeIndexSet(ref,forecast,data).visual.points.at(-1)?.mid;
   q7("#forecast7 strong").textContent=meta[k].label+" · "+fmt(end.values[k]?.[1],1)+" "+meta[k].unit;
   q7("#forecast7 small").textContent+= " · "+date7(end.date);
   if(!actual(k).length)q7("#forecast7 strong").classList.add("predicted7");
   q7("#mean7 strong").textContent=Number.isFinite(score)?fmt(score,2):"—";
   q7("#mean7 small").textContent+=" · "+date7(end.date);
  }catch(e){if(!signal.aborted){q7("#forecast7 strong").textContent=t7("Проверь план","Review plan");q7("#mean7 strong").textContent="—"}}
 })()
}
function viewPlan7(){return {...data,scenario:{...data.scenario,horizon:viewMonths7,planMonths:data.scenario.horizon}}}
function researchLink7(){return `<a class="button" href="#research">${pages.research} →</a>`}
function estimated7(){return !FORECAST_INDICES[metric]&&!actual(metric).length&&!(metric==="height_cm"&&data.profile.height)}
function markEstimate7(el){
 el.classList.toggle("predicted7",estimated7());
 if(estimated7())el.textContent=t7("Пунктир · без личной мерки","Dashed · no recorded measurement");
}
function arrangeForecast7(){
 const details=page==="research", stage=q7(".outlook .chart-stage");
 if(details){q7("h1").textContent=pages.research;q7(".hero p").textContent=t7("Вклад тканей и личных замеров в выбранный прогноз.","How tissue components and observations inform this forecast.")}
 else{
  for(const id of ["structure63","timing-box62","check62","personal61"])q7("#"+id)?.closest("details")?.remove();
  for(const sel of [".legend","#index-hint","#forecast-status"])stage.before(q7(sel));
  q7(".outlook").nextElementSibling?.remove();
  const table=q7("#quantile-table").closest("details");table.classList.add("dates7");
 }
 q7(".hero p").textContent+=t7(" Срок плана — "," Plan length · ")+data.scenario.horizon+" "+mo7;
}


// Date selection follows X alone. Zoom only changes the window on the canvas.
function attachChart(canvas,tooltip,read){
 const panel=canvas.parentElement;
 const trace=document.createElement("div");trace.className="cursor7";panel.append(trace);tooltip.hidden=true;
 const bar=document.createElement("div");bar.className="strip7";
 bar.innerHTML=`<button aria-label="${t7("Предыдущая дата","Previous date")}">&lsaquo;</button><output></output><button aria-label="${t7("Следующая дата","Next date")}">›</button><button aria-label="${t7("Уменьшить","Zoom out")}">−</button><button aria-label="${t7("Увеличить","Zoom in")}">＋</button><button aria-label="${t7("На весь экран","Full screen")}">⛶</button>`;
 panel.before(bar);const out=q7("output",bar),[prev,next,minus,plus,full]=bar.querySelectorAll("button");
 let all=[],lo=0,hi=0,chosen,pinned=false,windowSize=0,center=null,external,frame;
 const plot=plotBase7(canvas,tooltip,()=>frame);
 function draw(){
  const raw=read();
  all=[...new Set(raw.series.flatMap(s=>s.points.filter(p=>Number.isFinite(p.mid)).map(p=>p.date)))].sort();
  if(raw.selectedDate!==external){external=raw.selectedDate;chosen=external;pinned=false}
  if(!all.includes(chosen))chosen=all.at(-1);
  const size=windowSize?Math.min(all.length,windowSize):all.length;
  lo=Math.max(0,Math.min(all.length-size,(center??all.length)-Math.floor(size/2)));hi=lo+size-1;
  let idx=all.indexOf(chosen);
  if(idx<lo||idx>hi)chosen=all[Math.min(hi,Math.max(idx,lo))];
  frame={...raw,selectedDate:chosen,series:raw.series.map(s=>({...s,points:s.points.filter(p=>p.date>=all[lo]&&p.date<=all[hi])}))};
  if(windowSize)frame.dataRange=undefined;
  bar.hidden=!all.length;minus.disabled=size===all.length;plus.disabled=size<=3;
  prev.disabled=chosen===all[0];next.disabled=chosen===all.at(-1);
  plot.draw();
  const hits=plot.hits().filter(h=>h.p.date===chosen);
  trace.innerHTML=hits.map(h=>`<b style="left:${h.x}px;top:${h.y}px;background:${h.color}"></b>`).join("");
  if(!chosen)return;
  const fc=isForecast7()&&result?.points.find(p=>p.date===chosen);
  const v=fc&&displayValues(fc)[1], origin=result?.points[0];
  const delta=v!=null&&origin&&displayValues(origin)[1]!=null?v-displayValues(origin)[1]:null;
  out.innerHTML=`<strong>${date7(chosen)}</strong>${hits.map(({label,p,color,unit})=>`<span style="color:${color}">${acc(label)} · ${fmt(p.mid,2)} ${acc(unit)}${frame.interval&&p.lo!=null?" ("+fmt(p.lo,1)+"–"+fmt(p.hi,1)+")":""}${p.suggested?" ≈":""}</span>`).join("")}${fc&&metric!=="weight_kg"?`<span>${delta!=null?t7("Изм. ","Δ ")+(delta>0?"+":"")+fmt(delta,2)+" "+acc(frame.unit)+" · ":""}${fmt(fc.values.weight_kg[1],1)} ${kg7}</span>`:""}`;
 }
 function step(n){
  chosen=all[Math.max(0,Math.min(all.length-1,all.indexOf(chosen)+n))];pinned=true;
  const i=all.indexOf(chosen);if(i<lo||i>hi)center=i;draw()
 }
 function zoom(inward){
  const n=hi-lo+1;
  if(inward&&n<=3||!inward&&!windowSize)return;
  windowSize=inward?Math.max(3,Math.ceil(n/2)):Math.min(all.length,n*2);
  if(windowSize>=all.length)windowSize=0;
  center=all.indexOf(chosen);draw()
 }
 prev.onclick=()=>step(-1);next.onclick=()=>step(1);minus.onclick=()=>zoom(false);plus.onclick=()=>zoom(true);
 const box=panel.closest(".mini7, .chart-card, section")||panel.parentElement;
 function toggle(){box.classList.toggle("large7");document.body.classList.toggle("zooming7",box.classList.contains("large7"));full.textContent=box.classList.contains("large7")?"✕":"⛶";draw()}
 full.onclick=toggle;
 function escape7(e){if(e.key==="Escape"&&box.classList.contains("large7"))toggle()}
 document.addEventListener("keydown",escape7);
 canvas.tabIndex=0;
 canvas.onkeydown=e=>{if(["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();step(e.key==="ArrowLeft"?-1:1)}};
 function point(e,lock){
  if(!plot.hits().length)return;
  const x=e.clientX-canvas.getBoundingClientRect().left;
  const d=plot.hits().reduce((a,b)=>Math.abs(a.x-x)<Math.abs(b.x-x)?a:b).p.date;
  if(lock)pinned=!(pinned&&d===chosen);
  if(d!==chosen){chosen=d;draw()}
 }
 canvas.onpointermove=e=>{if(!pinned&&e.pointerType!=="touch")point(e,false)};
 canvas.onclick=e=>point(e,true);
 canvas.onpointerleave=()=>{if(!pinned&&all.length){chosen=all[hi];draw()}};
 let pinch=0;
 const space=e=>Math.abs(e.touches[1].clientX-e.touches[0].clientX);
 canvas.addEventListener("touchstart",e=>{if(e.touches.length===2)pinch=space(e)},{passive:true});
 canvas.addEventListener("touchmove",e=>{if(e.touches.length!==2||!pinch)return;
  e.preventDefault();const d=space(e);if(Math.abs(d-pinch)>35){zoom(d>pinch);pinch=d}
 },{passive:false});
 const ro=new ResizeObserver(draw);ro.observe(canvas);draw();
 return {draw,reset(){windowSize=0;chosen=undefined;pinned=false;center=null},destroy(){ro.disconnect();document.removeEventListener("keydown",escape7);document.body.classList.remove("zooming7")}}
}
function journal7(){
 const title=t7("Добавить замер","Add measurement");
 const fields=[...new Set([...tabs,...data.visits.flatMap(v=>Object.keys(v.obs))])];
 if(!journalMetrics.some(k=>actual(k).length)&&data.visits.length)journalMetrics=fields.filter(k=>actual(k).length).slice(0,3);
 const keys=journalMetrics;
 const single=historyMode7==="value";
 const entries=data.visits.slice().reverse();
 const rows=entries.map(v=>`<tr><td><button class="date7" data-edit="${v.date}">${date7(v.date)}</button></td><td>${v.weightSource?"≈ ":""}${fmt(v.weight,1)}</td>${keys.filter(k=>k!=="weight_kg").map(k=>`<td>${fmt(actual(k).find(p=>p.date===v.date)?.mid,2)}</td>`).join("")}<td><button class="button" data-edit="${v.date}">${t7("Открыть","Open")}</button></td></tr>`).join("");
 main.innerHTML=hero(pages.journal,t7("Одна запись на день. Её можно дополнить позже.","One entry per day. Add more measurements later."),`<button id="add-journal" class="button primary">＋ ${title}</button>`)+demoBanner()+
 (entries.length?`<section class="card chart-card"><div class="between7"><h2>${t7("Динамика","History")}</h2><div class="switch7">${[["value",t7("Значения","Values")],["diff","±"],["pct","%"]].map(([m,label])=>`<button data-mode="${m}" aria-pressed="${m===historyMode7}" aria-label="${m==="diff"?t7("Изменения","Changes"):label}">${label}</button>`).join("")}</div></div>
 <div class="pick7">${keys.map((k,i)=>`<button data-remove="${k}" style="--dot:${colors7[i]}">${acc(meta[k].label)} ${keys.length>1?"×":""}</button>`).join("")}<select aria-label="${t7("Добавить показатель","Add metric")}" id="history-select"><option value="">＋ ${t7("Показатель","Metric")}</option>${metricOptions((k,info)=>!keys.includes(k)&&(info.sigma||["weight_kg","height_cm","wh_ratio"].includes(k)))}</select></div>
 <div class="plots7 ${single?"":"combined7"}"></div>
 <p class="hint" id="history-status"></p></section>
 <section class="card log7"><h2>${t7("История замеров","Measurement log")}</h2><div class="table-wrap"><table><thead><tr><th>${t7("Дата","Date")}</th><th>${t7("Вес","Weight")}, ${kg7}</th>${keys.filter(k=>k!=="weight_kg").map(k=>`<th>${acc(meta[k].label)}, ${acc(meta[k].unit)}</th>`).join("")}<th></th></tr></thead><tbody>${rows}</tbody></table></div>${entries.some(v=>v.weightSource)?`<p class="hint">${t7("≈ Вес подставлен по журналу.","≈ Weight suggested from the log.")}</p>`:""}</section>`:`<div class="card empty7">${t7("Добавь дату, вес и любую мерку. После второго замера можно увидеть изменение.","Log a date, weight and one measurement. The second point will show your change.")}</div>`);
 const add=()=>{const v=data.visits.find(v=>v.date===today());if(data.example)return confirmOwn(true);if(v)return chooseDay7();editVisit()};
 q7("#add-journal").onclick=add;if(!entries.length)return;
 if(q7("#start-own"))q7("#start-own").onclick=()=>confirmOwn(true);
 main.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editVisit(entries.find(v=>v.date===b.dataset.edit)));
 main.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{historyMode7=b.dataset.mode;route()});
 main.querySelectorAll("[data-remove]").forEach(b=>b.onclick=()=>{if(keys.length>1){journalMetrics=keys.filter(k=>k!==b.dataset.remove);route()}});
 q7("#history-select").onchange=e=>{
  const k=e.target.value;if(!k)return;
  if(keys.length===5){e.target.value="";return notice(t7("Убери один из пяти показателей.","Remove one of the five metrics."))}
  if(historyMode7==="diff"&&meta[k].unit!==meta[keys[0]].unit)historyMode7="value";
  keys.push(k);route()
 };
 const lines=keys.map((k,i)=>({key:k,color:colors7[i],label:meta[k].label,observed:true,points:actual(k)}));
 const groups=single?lines.map(l=>[l]):historyMode7==="pct"?[lines]:[...new Set(keys.map(k=>meta[k].unit))].map(u=>lines.filter(l=>meta[l.key].unit===u));
 const dates=lines.flatMap(l=>l.points.map(p=>time(p.date)));
 const plots=[];
 for(const group of groups){
  const unit=historyMode7==="pct"?"%":meta[group[0].key].unit;
  const card=document.createElement("div");card.className="mini7";q7(".plots7").append(card);
  const a=group[0].points.at(-1),first=group[0].points[0];
  card.innerHTML=`<div class="between7"><b>${single?acc(group[0].label):t7("От первой даты","From first date")+" · "+unit}</b><span>${single&&a?fmt(a.mid,2)+" "+unit:""}</span></div>${chartHTML}`;
  const series=group.map(line=>{
   const base=line.points[0]?.mid;
   return {...line,points:single?line.points:historyMode7==="pct"&&!base?[]:line.points.map(p=>({...p,mid:(p.mid-base)*(historyMode7==="pct"?100/base:1)}))};
  });
  const canvas=q7("canvas",card);canvas.setAttribute("aria-label",group.map(l=>l.label).join(", "));
  plots.push(attachChart(canvas,q7(".chart-tip",card),()=>({series,unit,interval:false,dataRange:dates.length?[Math.min(...dates),Math.max(...dates)]:undefined,placeholder:t7("Для графика добавь замер этого показателя.","Add a reading to see its chart.")})));
 }
 chart={destroy:()=>plots.forEach(p=>p.destroy())};
 q7("#history-status").textContent=single?t7("Шкала у каждой мерки своя. Нажми ⛶ для увеличения.","Separate scales. Tap ⛶ to expand."):lines.map(l=>l.label+" · "+(l.points.length?historyMode7==="pct"&&!l.points[0].mid?t7("нулевая база","zero baseline"):date7(l.points[0].date):"—")).join("  /  ");
}
const colors7=["#edb3b9","#a6cde5","#a4d3bf","#e1bd89","#c5b7df"];
function chooseDay7(){
 modal(t7("Добавить замер","Add a measurement"),`<form class="form">${field("when",t7("За сегодня уже есть запись. Дополни её или выбери другую дату.","Edit today's entry or choose another date."),today(),'type="date" required')}<button class="button primary">${t7("Продолжить","Continue")}</button></form>`);
 dialog.querySelector("form").onsubmit=e=>{e.preventDefault();const d=e.target.elements.when.value;editVisit(data.visits.find(v=>v.date===d),d)};
}


function suggest7(rows,date){
 const known=rows.filter(v=>!v.weightSource&&v.date!==date);
 const a=known.filter(v=>v.date<date).at(-1),b=known.find(v=>v.date>date);
 if(!date||!a&&!b)return null;
 if(!a||!b)return {weight:(a||b).weight,source:a?"previous":"next"};
 const w=a.weight+(b.weight-a.weight)*days7(a.date,date)/days7(a.date,b.date);
 return {weight:Math.round(w*10)/10,source:"between"};
}
function wireRepeats7(root){
 for(const input of root.querySelectorAll('input[type=text][name^="obs:"]')){
  if(input.dataset.wired)return;
  input.dataset.wired="y";
  const label=input.parentElement,original=input.value;
  const tip=q7("small",label);if(tip)tip.hidden=true;
  const btn=document.createElement("button");btn.type="button";btn.className="repeat7";btn.textContent=t7("+ Повтор","+ Repeat");
  const extra=document.createElement("div");extra.className="readings7";label.after(extra);extra.append(btn);
  const mean=document.createElement("small");extra.append(mean);
  const raw=input.cloneNode();raw.removeAttribute("name");raw.removeAttribute("id");raw.value=original.split(" ")[0];
  raw.setAttribute("aria-label",q7("span",label).textContent);
  input.type="hidden";label.append(raw);
  const recalc=()=>{
   const all=[raw,...extra.querySelectorAll("input")].flatMap(a=>a.value.trim().split(/\s+/)).filter(Boolean);
   input.value=all.join(" ");
   const nums=all.map(s=>Number(s.replace(",",".")));
   mean.textContent=nums.length>1&&nums.every(Number.isFinite)?t7("Среднее ","Mean ")+fmt(nums.reduce((a,b)=>a+b)/nums.length,2):"";
   btn.hidden=extra.querySelectorAll("input").length>=29;
  };
  function add(value){
   const el=raw.cloneNode();el.value=value;el.setAttribute("aria-label",raw.getAttribute("aria-label")+t7(" · повтор"," · repeat"));el.oninput=recalc;
   const pair=document.createElement("div"),del=document.createElement("button");del.textContent="×";del.type="button";del.setAttribute("aria-label",t7("Удалить повтор","Remove repeat"));
   del.onclick=()=>{pair.remove();recalc();raw.dispatchEvent(new Event("input",{bubbles:true}))};
   pair.append(el,del);btn.before(pair);return el
  }
  raw.oninput=recalc;
  original.split(" ").slice(1).forEach(add);recalc();
  btn.onclick=()=>{add("").focus();recalc()};
 }
}
const atlas7=[
 [t7("Грудь","Chest"),[["bust",363,211,420,725,849],["underbust",410,222,409,741,861]]],
 [t7("Талия и живот","Waist & abdomen"),[["waist",473,231,398,746,866],["abdomen",508,224,409,743,870],["waist_nhanes",527,216,416,744,878]]],
 [t7("Таз","Hips"),[["upper_hip",550,208,426,744,893],["hip",633,180,452,757,926],["hip_breadth",620,182,450]]],
 [t7("Плечи и руки","Shoulders & arms"),[["shoulder_girth",317,162,466,753,914],["shoulder_width",307,163,465],["biacromial",268,201,431],["arm_girth_nhanes",387,152,211],["wrist",621,81,120]]],
 [t7("Ноги","Legs"),[["thigh_proximal",700,177,308,754,895]]],
 [t7("Другие","More"),[["chest_breadth",365,213,416],["chest_depth",365,0,0,725,850],["waist_breadth_navel",508,224,409],["waist_depth_navel",507,0,0,744,867],["buttock_depth",636,0,0,760,926]]]
];
function openAtlas7(group,form){
 const [title,lines]=atlas7[group],box=document.createElement("dialog");box.className="atlas7";box.setAttribute("aria-label",title);
 box.innerHTML=`<div class="between7"><h2>${title}</h2><button class="button" aria-label="${t7("Закрыть","Close")}">✕</button></div><div class="plate7"><div class="body7"><svg viewBox="0 0 1122 1402" aria-hidden="true"></svg></div><div><div class="atlas-tabs7"></div><p class="instruction7"></p><small>${t7("Линии показывают примерный уровень. Ориентируйся на описание и особенности своего тела.","Lines indicate approximate levels. Follow the written landmarks for your body.")}</small><div class="actions"><button class="button primary use7">${t7("К полю замера","Go to field")}</button></div></div></div>`;
 document.body.append(box);box.onclose=()=>box.remove();q7("button",box).onclick=()=>box.close();
 q7(".body7",box).prepend(document.getElementById("figure7").content.firstElementChild.cloneNode(true));
 const groupLines=lines.filter(([k])=>meta[k]?.sigma);
 const svg=q7("svg",box),tabs=q7(".atlas-tabs7",box);
 const pos={0:"25%",1:"36%",2:"44%",3:"28%",4:"55%",5:"35%"};q7(".body7",box).style.setProperty("--pos",pos[group]);
 function show(i){
  const [key]=groupLines[i];
  svg.innerHTML=groupLines.map(([k,y,x1,x2,x3,x4],j)=>`<g opacity="${i===j?1:.32}">${[[x1,x2],[x3,x4]].filter(([x])=>x).map(([a,b])=>`<path d="M ${a} ${y} H ${b}" stroke="#29252b" stroke-width="16"/><path d="M ${a} ${y} H ${b}" stroke="${i===j?"#fff0cc":"#b3dff7"}" stroke-width="8"/><circle cx="${a}" cy="${y}" r="10" fill="white"/><circle cx="${b}" cy="${y}" r="10" fill="white"/>`).join("")}</g>`).join("");
  [...tabs.children].forEach((b,j)=>b.setAttribute("aria-pressed",j===i));
  q7(".instruction7",box).textContent=meta[key].tip||meta[key].label;
  const use=q7(".use7",box);use.hidden=!form;
  use.onclick=()=>{box.close();if(!form.elements.namedItem("obs:"+key)){const p=q7("#extra-picker",form);p.value=key;p.onchange()}
   const input=form.elements.namedItem("obs:"+key);
   if(input){const f=input.parentElement.querySelector("input:not([type=hidden])");if(f){f.scrollIntoView({block:"center"});f.focus()}}};
 }
 groupLines.forEach(([k],i)=>{const b=document.createElement("button");b.className="button";b.textContent=meta[k].label;b.onclick=()=>show(i);tabs.append(b)});
 show(0);box.showModal();
}
function atlasLinks7(el,form){
 const links=document.createElement("details");links.className="atlas-links7";
 links.innerHTML=`<summary>${t7("Как измерить · иллюстрации","How to measure · illustrated")}</summary><div class="actions">${atlas7.map(([name],i)=>`<button type="button" class="button" data-plate="${i}">${name}</button>`).join("")}</div>`;
 links.querySelectorAll("button").forEach(b=>b.onclick=()=>openAtlas7(+b.dataset.plate,form));
 el.after(links)
}
function prepareVisit7(form,old,readonly){
 if(readonly)return;
 const d=form.elements.date,w=form.elements.weight;
 const hint=document.createElement("small");w.after(hint);
 const texts={previous:t7("Подставлен прошлый вес","From previous entry"),next:t7("Подставлен ближайший вес","Nearest later entry"),between:t7("Оценка между двумя датами","Interpolated between dates")};
 let typed=!!old;
 const origin=source=>{form.dataset.weightSource=source||"";hint.textContent=texts[source]||""};
 function update(){
  if(typed)return;
  const sug=suggest7(data.visits,d.value);
  w.value=sug?.weight??"";origin(sug?.source)
 }
 origin(old?.weightSource);update();d.addEventListener("input",update);d.addEventListener("change",update);
 w.oninput=()=>{typed=true;origin("")};
 const note=q7(".hint",form);
 note.textContent=t7("Достаточно одной мерки помимо веса. Остальные можно добавить позже. Повторы усредняются.","One measurement alongside weight is enough. Add others later. Repeated readings are averaged.");
 note.classList.add("intro7");atlasLinks7(note,form);
 const fields=form.querySelectorAll(".fields")[1];
 for(const item of [...fields.children]){const wrap=document.createElement("div");item.before(wrap);wrap.append(item)}
 wireRepeats7(form);
}


function scoreKeys7(ref){return [...new Set([...INDEX_KEYS,...Object.values(ref).flatMap(c=>c.keys)])]}
function optimizer7(root,ref,initial,keys,signal){
 const panel=document.createElement("details");panel.className="card optimize7";
 q7(".score-layout",root).prepend(panel);
 const base=initial.points[0],h=(base.values.height_cm?.[1]||+data.profile.height)/100, weight=base.values.weight_kg[1],months=data.scenario.horizon;
 panel.innerHTML=`<summary>${t7("Подбор веса по Score","Find weight by Score")} <small>${months} ${mo7}</small></summary><div class="form">
 <p>${t7("Сравним целые килограммы на конец плана по Score. ГТ, прогестерон и тренировки останутся как в плане. Вес меняется равномерно.","Compare whole kilogram targets by Score at the end of the plan. HT, progesterone and training stay fixed. Weight changes linearly.")}</p>
 <div class="actions"><select aria-label="${t7("Диапазон ИМТ","BMI range")}"><option value="30">${t7("ИМТ","BMI")} 19–30</option><option value="25">${t7("ИМТ","BMI")} 19–25</option></select>
 <button class="button primary run7"></button></div><output role="status"></output><div class="result7"></div>
 <small>${t7("Это максимум индекса в модели. Он не определяет здоровый вес или то, как тебя воспринимают люди.","This is a model maximum. It does not determine a healthy weight or how others see you.")}</small></div>`;
 const run=q7(".run7",panel),limit=q7("select",panel),status=q7("output",panel),resultBox=q7(".result7",panel);
 let task;
 const startLabel=t7("Найти вес","Find weight");
 run.textContent=startLabel;
 signal.addEventListener("abort",()=>task?.abort(),{once:true});
 limit.onchange=()=>{resultBox.replaceChildren();status.textContent=""};
 run.onclick=async()=>{
  if(task){task.abort();return}
  task=new AbortController();const stop=task.signal;
  const settings=structuredClone(data);
  const low=Math.ceil(19*h*h-1e-8),high=Math.floor(+limit.value*h*h+1e-8);
  const target=w=>({...settings,scenario:{...settings.scenario,weightMode:"target",targetWeight:w}});
  const project=f=>makeIndexSet(ref,f,settings).visual.points.at(-1)?.mid;
  const current=project(initial),list=[];
  resultBox.replaceChildren();limit.disabled=true;run.textContent=t7("Отменить","Cancel");
  try{
   if(!Number.isFinite(current)||!settings.visits.some(v=>v.date<=initial.origin&&Object.keys(v.obs).length))throw Error(t7("Добавь личную мерку и проверь профиль.","Add a measurement and check your profile."));
   for(let w=low;w<=high;w++){
    if(stop.aborted)return;
    status.textContent=`${t7("Считаем","Calculating")} · ${w-low+1} / ${high-low+1}`;
    const trial=target(w);trial.scenario.endpointsOnly=true;
    const f=await calculate(trial,stop,keys);
    const score=project(f);
    if(Number.isFinite(score)&&f.minimumMass>=.9)list.push({w,score});
   }
   list.sort((a,b)=>b.score-a.score||Math.abs(a.w-weight)-Math.abs(b.w-weight));
   if(!list.length||list.length<2||Math.abs(list[0].score-list.at(-1).score)<1e-6)throw Error(t7("Устойчивого максимума в этом диапазоне нет.","No distinct maximum in this range."));
   let top,checked;
   for(const option of list){
    if(stop.aborted)return;
    const full=await calculate(target(option.w),stop,keys);
    const value=project(full);
    if(full.minimumMass>=.9&&Number.isFinite(value)&&Math.abs(value-option.score)<1e-6){top=option;checked=full;break}
   }
   if(!top)throw Error(t7("Не удалось подтвердить результат полным прогнозом.","Full forecast did not confirm the result."));
   if(stop.aborted)return;
   const {w,score}=top;
   const edge=w===low||w===high;
   const limited=list.length!==high-low+1||top!==list[0];
   const sparse=["waist","hip"].some(k=>!actual(k).some(row=>row.date<=base.date));
   status.textContent="";
   resultBox.innerHTML=`<strong>${w} ${kg7}</strong><p>${date7(checked.points.at(-1).date)} · Score ${t7("по плану","as planned")} ${fmt(current,3)} → ${fmt(score,3)}</p>
    <p>${edge?t7("Максимум на границе поиска. ","Maximum at search boundary. "):""}${limited?t7("Часть вариантов за пределами модели. ","Some options outside model support. "):""}${sparse?t7("Для талии или бёдер нет личной мерки на момент расчёта. Результат сильнее зависит от допущений модели.","Waist or hip measurements are missing at the start. The result relies more on model assumptions."):""}</p>
    <button class="button primary">${t7("Применить к плану","Apply to plan")}</button>`;
   const apply=q7("button",resultBox);
   if(apply)apply.onclick=()=>{
    if(!confirm(t7("Заменить текущую траекторию веса на равномерную до ","Replace the current weight path with a linear path to ")+w+" "+kg7+"?"))return;
    const updated=target(w);try{save(updated)}catch{notice(t7("Не удалось сохранить.","Could not save."));return}
    data=updated;result=null;activeScenario="";viewMonths7=months;location.hash="profile";
   };
  }catch(e){if(!stop.aborted)status.textContent=e.message}
  finally{if(stop.aborted)status.textContent="";task=null;limit.disabled=false;run.textContent=startLabel}
 };
}
function stopTour7(){endHelp7?.();endHelp7=null}
function wireHelp7(){
 const button=document.querySelector("#learn7"),id="silhouette-help-7-"+page;
 let seen=false;try{seen=!!localStorage.getItem(id)}catch{}
 const tip=document.createElement("button");tip.className="tour-tip7";tip.textContent=t7("?  Показать обучение","?  Take a tour");
 const dismiss=()=>{tip.remove();button.classList.remove("new7");try{localStorage.setItem(id,"1")}catch{}};
 if(!seen){try{localStorage.setItem(id,"1")}catch{}button.classList.add("new7");button.after(tip);tip.onclick=()=>button.click()}
 const timer=setTimeout(dismiss,6500);
 endHelp7=()=>{clearTimeout(timer);tip.remove();button.classList.remove("new7")};
 button.onclick=()=>{dismiss();clearTimeout(timer);tour7()}
}
function tour7(){
 const steps={
 home:[["#bio7","Здесь всегда можно изменить данные. Начни с роста, возраста и веса.","Return here to edit your height, age and weight."],["#past7","Укажи известные даты. Если раньше не тренировалась, поставь галочку.","Enter known dates. If you have never trained, tick the box."],["#today7","Запиши одну или несколько мерок за сегодня.","Log one or more measurements for today."],[".ahead7","Здесь прогноз и Score на конец плана.","See the forecast and Score at plan end."]],
 journal:[["#add-journal","Выбери дату. Для каждого дня сохраняется одна запись.","Choose a date. Each day has one entry."],[".pick7","Выбери до пяти мерок. Нажми на название, чтобы убрать мерку.","Select up to five metrics. Tap a name to remove it."],[".switch7","Сравни числа, разницу или проценты от первого замера.","Switch between values, changes and percentages since the first reading."],[".log7","Нажми на дату, чтобы дополнить запись.","Open a date to edit the entry."]],
 profile:[["#plan-form section","Укажи исходные данные. Если заполнила их на главной, проверь выбранную дату.","Check your baseline and forecast start."],["#plan-form section:nth-of-type(2)","Сценарий ГТ влияет на будущие расчёты.","Specify the HT scenario for the forecast."],["[name=deadline]","Когда планируешь достичь цели? Этот срок используется и в подборе веса.","Set a target date in months. The weight search uses this duration."],["#plan-form section:nth-of-type(4)","Прошлый стаж и будущую нагрузку можно задать отдельно.","Set past training and future activity separately."],[".plan-save","Сохрани план до перехода в другой раздел.","Save your plan before leaving."]],
 forecast:[["#metric-row","Сначала выбери мерку.","Choose what to plot."],[".range","Период прогноза не меняет срок плана.","The forecast horizon does not change the plan deadline."],[".chart-stage","Нажми на дату для фиксации. Стрелки переключают даты. Пунктир означает, что исходная мерка оценена моделью.","Tap to pin a date. Use the arrows to move. A dashed line means there is no recorded starting measurement."],[".dates7","Здесь точные значения по датам.","Explore the values by date."]],
 score:[[".optimize7","Здесь можно сравнить вес при неизменных тренировках и ГТ.","Compare weights keeping training and HT fixed."],["#score-parts","Три вклада в баллах складываются в Score на выбранную дату.","These three contributions add up to Score for the selected date."],["#score-date","Выбери дату для оценки пропорций.","Inspect proportions on a particular date."],["#score-density","Распределения показывают, как соотносятся мерки с выборкой. Это не оценка внешности.","These distributions compare measurements with the sample. They do not rate appearance."]],
 guide:[[".atlas-links7","Открой рисунки и выбери мерку, чтобы увидеть уровень ленты.","Pick a measurement to see where the tape goes."],["#guide-model","Здесь объясняется принцип расчёта.","Learn how the model works."]],
 sources:[['[href="#research"]',"Открой разбор своего прогноза и проверку по прошлым замерам.","Inspect model contributions and check earlier forecasts."],["#source-list","Здесь собраны исследования и отчёты.","Explore studies and validation reports."]],
 research:[["#metric-row","Выбери показатель для разбора.","Choose a metric."],["#structure63","Раскрой вклад отдельных механизмов.","Review the contribution of individual mechanisms."],["#check62","Проверь, как модель справилась бы с твоими прошлыми замерами.","Test earlier forecasts against your measurements."]]
 };
 let items=(steps[page]||[]).map(([s,r,e])=>[q7(s),t7(r,e)]).filter(([el])=>el&&!el.hidden);
 if(!items.length)items=[[q7(".hero")||main,t7("Начни с данных на главной. После расчёта запусти обучение снова.","Start on Home. Repeat the tour once the forecast loads.")]];
 items.push([document.querySelector("#backup-button"),t7("Данные хранятся в этом браузере. Здесь можно скачать личную копию JSON.","Your journal lives in this browser. Download a private JSON backup here.")]);
 const panel=document.createElement("div"),shade=document.createElement("div"),hole=document.createElement("div");
 panel.className="coach7";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-live","polite");shade.className="shade7";hole.className="spot7";
 document.body.append(shade,hole,panel);
 const opened=new Set();let i=0;
 function place(){
  const target=items[i][0];if(!target.isConnected){finish();return}
  const b=target.getBoundingClientRect(),width=innerWidth,height=innerHeight;
  const x=Math.max(6,b.left-5),y=Math.max(5,b.top-5),bottom=Math.min(height-5,b.bottom+5);
  Object.assign(hole.style,{top:y+"px",left:x+"px",width:Math.min(b.width+10,width-x-6)+"px",height:Math.max(0,bottom-y)+"px"});
  const rect=panel.getBoundingClientRect(),top=bottom+rect.height+16<height?bottom+12:y>rect.height+16?y-rect.height-12:height-rect.height-12;
  Object.assign(panel.style,{top:Math.max(6,top)+"px",left:Math.max(10,Math.min(x,width-rect.width-10))+"px"})
 }
 function finish(){
  panel.remove();shade.remove();hole.remove();opened.forEach(d=>d.open=false);
  document.removeEventListener("keydown",key,true);window.removeEventListener("scroll",place,true);window.removeEventListener("resize",place);
  document.querySelector("#learn7")?.focus({preventScroll:true});endHelp7=null
 }
 function key(e){
  if(e.key==="Escape")finish();
  if(e.key==="Tab"){const list=[...panel.querySelectorAll("button:not(:disabled)")];e.preventDefault();list[(list.indexOf(document.activeElement)+(e.shiftKey?-1:1)+list.length)%list.length].focus()}
 }
 function show(){
  const [target,text]=items[i],detail=target.closest("details");
  if(detail&&target!==detail&&!detail.open){opened.add(detail);detail.open=true}
  target.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
  panel.innerHTML=`<div class="between7"><small>${pages[page]}　${i+1} / ${items.length}</small><button aria-label="${t7("Закрыть","Close")}">✕</button></div><p>${text}</p><div class="actions"><button class="button" ${i?"":"disabled"}>${t7("Назад","Back")}</button><button class="button primary">${i===items.length-1?t7("Готово","Done"):t7("Далее","Next")} →</button></div>`;
  const [close,back,next]=panel.querySelectorAll("button");
  close.onclick=finish;back.onclick=()=>{i--;show()};next.onclick=()=>{if(i===items.length-1)finish();else{i++;show()}};
  next.focus({preventScroll:true});place()
 }
 endHelp7=finish;shade.onclick=finish;document.addEventListener("keydown",key,true);window.addEventListener("scroll",place,true);window.addEventListener("resize",place);show()
}
