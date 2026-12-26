"use strict";
const $=s=>document.querySelector(s), A=s=>Array.from(document.querySelectorAll(s));
const H=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm=x=>String(x??"").toLocaleLowerCase("hu-HU").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
const get=(key,defaultValue)=>{try{return JSON.parse(localStorage.getItem("leadfinder."+key))??defaultValue}catch{return defaultValue}};
const set=(key,v)=>{try{localStorage.setItem("leadfinder."+key,JSON.stringify(v));return true}catch{toast("A helyi mentés nem sikerült. Exportáld az adatokat!");return false}};
const CITIES={
"Debrecen":[47.5316,21.6273,10000],"Budapest":[47.4979,19.0402,18000],"Hajdúszoboszló":[47.4435,21.3939,5000],"Hajdúböszörmény":[47.6712,21.5085,6500],"Hajdúsámson":[47.601,21.76,4500],"Ebes":[47.469,21.496,4000],"Mikepércs":[47.446,21.634,3500],"Hajdú-Bihar (Debrecen térsége)":[47.5316,21.6273,35000],"Nyíregyháza":[47.9495,21.7244,10000],"Miskolc":[48.1035,20.7784,10000],"Szeged":[46.253,20.1414,10000],"Győr":[47.6875,17.6504,10000],"Pécs":[46.0727,18.2323,10000],"Kecskemét":[46.906,19.6897,10000],"Székesfehérvár":[47.186,18.423,10000],"Szombathely":[47.2307,16.6218,10000],"Szolnok":[47.162,20.182,8000]
};
const CATS={
"Autókereskedés":['["shop"="car"]'],
"Autószerviz":['["shop"="car_repair"]'],
"Ingatlaniroda":['["office"="estate_agent"]'],
"Étterem, kávézó":['["amenity"~"^(restaurant|cafe|fast_food)$"]'],
"Szépségszalon, fodrászat":['["shop"~"^(hairdresser|beauty|cosmetics)$"]'],
"Építőipar, kivitelezés":['["craft"~"^(electrician|plumber|carpenter|roofer|painter|builder|tiler|handicraft)$"]','["office"="construction_company"]'],
"Egészségügyi rendelő":['["amenity"~"^(clinic|dentist|doctors)$"]'],
"Ügyvédi, könyvelőiroda":['["office"~"^(lawyer|accountant|tax_advisor)$"]'],
"Szálláshely":['["tourism"~"^(hotel|guest_house|motel|hostel|apartment)$"]'],
"Kiskereskedelem":['["shop"~"^(clothes|shoes|furniture|florist|hardware|electronics|gift|sports|bakery|butcher|convenience)$"]'],
"Minden vállalkozástípus":['["shop"]','["office"]','["craft"]','["amenity"~"^(restaurant|cafe|fast_food|clinic|dentist|doctors)$"]','["tourism"~"^(hotel|guest_house|motel|hostel)$"]']
};
const stages=["Új lead","Kapcsolatfelvétel","Ajánlat","Megnyert"];
const names={kereses:"Vállalkozáskereső",crm:"Lead CRM",pipeline:"Értékesítési folyamat",audit:"Webaudit",ai:"AI minősítés",offers:"Ajánlatok",followups:"Utánkövetés",history:"Keresési előzmények",sources:"Adatforrások",help:"Súgó"};
let leads=get("leads",[]),history=get("history",[]),results=[],selected=new Set(),page="kereses",activeFilter="all",filterText="",crmFilter="all",crmText="",busy=false,searchError="",searched=false,searchLabel="",outcome="",lastRun=0,toastTimer;let filters=get("filters",{city:"Debrecen",category:"Autókereskedés",keyword:"",limit:"50",missing:false}),promptText="Keress 50 autókereskedést Debrecenben";
if(!Array.isArray(leads))leads=[];if(!Array.isArray(history))history=[];
const demo=[
{id:"demo-1",name:"Minta Autóház",category:"Autókereskedés",city:"Debrecen",address:"Minta utca 12.",website:"",phone:"",email:"",source:"Szemléltető minta",demo:true,date:"",status:"Új lead"},
{id:"demo-2",name:"Példa Autószerviz",category:"Autószerviz",city:"Debrecen",address:"Példa tér 3.",website:"",phone:"",email:"",source:"Szemléltető minta",demo:true,date:"",status:"Új lead"},
{id:"demo-3",name:"Teszt Motor Kft.",category:"Autókereskedés",city:"Debrecen",address:"Teszt út 5.",website:"",phone:"",email:"",source:"Szemléltető minta",demo:true,date:"",status:"Új lead"}
];
function toast(m){$("#toast").textContent=m;$("#toast").classList.add("visible");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("#toast").classList.remove("visible"),3500)}
let cloudReady=false,cloudBusy=false,cloudAgain=false,cloudState="checking";
let pendingList=get("pendingOps",[]), pending=new Map(Array.isArray(pendingList)?pendingList.filter(x=>Array.isArray(x)&&x.length===2):[]);
let baseline=new Map(leads.map(l=>[l.id,JSON.stringify(l)]));
function refreshCloudLabel(){
 const el=$("#cloudSync"),foot=$("#storageFooter");if(!el)return;
 const info=cloudState==="checking"?"Felhőmentés ellenőrzése…":cloudState==="syncing"?"Felhőmentés folyamatban…":cloudState==="ready"?"Neon felhőmentés aktív":cloudState==="auth"?"Újbóli belépés szükséges":"Helyi mentés · felhőkapcsolat hiba";
 el.innerHTML="<i></i> "+H(info);el.classList.toggle("offline",cloudState==="error"||cloudState==="auth");el.title=pending.size?pending.size+" függőben lévő művelet. Kattints a szinkronizáláshoz.":"Kattints az adatbázis frissítéséhez.";
 if(foot)foot.textContent=cloudState==="ready"?"Privát munkatér · Neon felhőmentés":"Privát munkatér · helyi tartalék";
}
function persistPending(){set("pendingOps",[...pending.entries()])}
function save(){
 const current=new Map(leads.map(l=>[l.id,JSON.stringify(l)]));
 for(const [id,value] of current){if(baseline.get(id)!==value)pending.set(id,{op:"upsert",lead:JSON.parse(value),version:crypto.randomUUID()})}
 for(const [id] of baseline){if(!current.has(id))pending.set(id,{op:"delete",version:crypto.randomUUID()})}
 baseline=current;set("leads",leads);persistPending();$("#navcount").textContent=leads.length;refreshCloudLabel();void syncCloud()
}
async function requestCloud(path,options){
 const r=await fetch(path,{cache:"no-store",...options});if(r.status===401){cloudState="auth";throw Error("auth")}if(!r.ok)throw Error("cloud");return r.json()
}
async function syncCloud(){
 if(cloudBusy){cloudAgain=true;return;}cloudAgain=false;cloudBusy=true;cloudState="syncing";refreshCloudLabel();
 try{
  // Flush only explicit local changes, without replacing the complete remote data set.
  while(pending.size){
   const batch=[...pending.entries()].slice(0,200);const upserts=batch.filter(([,v])=>v.op==="upsert").map(([,v])=>v.lead),deletes=batch.filter(([,v])=>v.op==="delete").map(([id])=>id);
   await requestCloud("/api/leads",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({upserts,deletes})});
   for(const [id,v] of batch){if(pending.get(id)?.version===v.version)pending.delete(id)}
   persistPending()
  }
  const data=await requestCloud("/api/leads");
  if(!Array.isArray(data.leads))throw Error("invalid response");
  const remote=new Map(data.leads.map(l=>[l.id,l]));
  for(const [id,v] of pending){if(v.op==="delete")remote.delete(id);else remote.set(id,v.lead)}
  leads=[...remote.values()];baseline=new Map(leads.map(l=>[l.id,JSON.stringify(l)]));set("leads",leads);
  cloudReady=true;cloudState="ready";$("#navcount").textContent=leads.length;
  if(page==="crm"||page==="pipeline"||page==="sources"||page==="audit"||page==="followups"||page==="ai"||(page==="offers"&&!offerDirty))render();else if(page==="kereses")renderResults()
 }catch(e){if(cloudState!=="auth")cloudState="error"}
 finally{cloudBusy=false;refreshCloudLabel();if((pending.size||cloudAgain)&&cloudState==="ready")void syncCloud()}
}
function urlSafe(v){let raw=String(v??"").trim();if(!raw)return "";try{let u=new URL(/^https?:\/\//i.test(raw)?raw:/^[\w.-]+\.[a-z]{2,}(?:\/|$)/i.test(raw)?"https://"+raw:"");return /^(https?:)$/.test(u.protocol)&&!u.username&&!u.password?u.href:""}catch{return ""}}
function webLink(v,text){const safe=urlSafe(v);return safe?'<a target="_blank" rel="noopener noreferrer" href="'+H(safe)+'">'+H(text||v)+'</a>':H(text||v||"—")}
function dateFmt(v){return v?new Date(v).toLocaleString("hu-HU",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"}):"—"}
function initials(n){return n.split(/\s+/).slice(0,2).map(s=>s[0]||"").join("").toUpperCase()}
function score(r){return (r.name?20:0)+(r.address?15:0)+(r.website?25:0)+(r.phone?25:0)+(r.email?15:0)}
function isSaved(id){return leads.some(l=>l.id===id)}
function domain(url){try{return new URL(urlSafe(url)).hostname.replace(/^www\./,"")}catch{return url}}
function opts(values,chosen){return values.map(x=>'<option value="'+H(x)+'" '+(x===chosen?'selected':'')+'>'+H(x)+'</option>').join("")}
function kpi(label,value,icon,sub){return '<div class="kpi"><div class="kpitop">'+H(label)+'<span class="kpi-icon">'+icon+'</span></div><b>'+H(value)+'</b><small>'+H(sub)+'</small></div>'}
function title(title,subtitle,extra=""){return '<div class="headline"><div><div class="eyebrow">LeadFinder</div><h1>'+H(title)+'</h1><p>'+H(subtitle)+'</p></div>'+extra+'</div>'}
function show(to){if(!names[to])to="kereses";page=to;location.hash=to;$("#crumb").textContent=names[to];A(".navbutton").forEach(x=>x.classList.toggle("active",x.dataset.page===to));$(".sidebar").classList.remove("open");render()}
function render(){const dom=$('#app');try{dom.innerHTML='<div class="page">'+({kereses:searchPage,crm:crmPage,pipeline:pipelinePage,audit:auditView,ai:aiView,offers:offersPage,followups:followupsPage,history:historyPage,sources:sourcesPage,help:helpPage}[page]())+'</div>';bind();attachExtraBindings();if(page==="kereses")renderResults();if(page==="crm")renderCRM();$("#navcount").textContent=leads.length}catch(error){console.error("LeadFinder page render",page,error);dom.innerHTML='<div class="page">'+title(names[page]||"Munkaterület","A nézet megjelenítése nem sikerült.")+'<section class="card"><p>A mentett adatok nem törlődtek. Próbáld újratölteni a nézetet.</p><div class="actions"><button class="btn primary" id="retryView">Újrapróbálás</button><button class="btn" id="backCRM">Vissza a CRM-be</button></div></section></div>';$("#retryView").onclick=()=>render();$("#backCRM").onclick=()=>show("crm")}}
let searchMode="osm";
function searchPage(){return title("Vállalkozáskereső","Találd meg a következő üzleti lehetőségeidet, egy helyen.",'<button class="btn" data-action="manual">＋ Új lead kézzel</button>')+
'<section class="hero"><div class="hero-head"><div><h2>Kit szeretnél megtalálni?</h2><p>Írd le a célcsoportot, és a rendszer kitölti a keresési feltételeket.</p></div><span class="hero-tag">AI vagy szabályalapú értelmezés</span></div><form class="promptrow" id="promptForm"><input aria-label="Keresési cél" id="prompt" placeholder="Pl. 50 autószerviz Debrecenben" value="'+H(promptText)+'"><button class="btn" type="submit">Szabályalapú előkészítés</button><button class="btn" type="button" id="aiInterpret" '+(aiAvailable()?"":"disabled")+'>✦ AI értelmezés</button></form><div class="ai-search-status"><span id="aiSearchStatus">'+aiStatusHTML()+'</span><span id="aiSearchMessage" '+(aiMessage?"":"hidden")+'>'+H(aiMessage)+'</span></div><div class="examples"><button class="chip" data-example="30 étterem Debrecenben weboldal nélkül">Éttermek · Debrecen</button><button class="chip" data-example="50 autókereskedés Hajdú-Bihar">Autókereskedések · Hajdú-Bihar</button><button class="chip" data-example="20 szépségszalon Nyíregyházán">Szépségszalonok · Nyíregyháza</button></div></section>'+
'<section class="card filtercard"><div class="filter-head"><h2>Keresési feltételek</h2><small>Élő lekérdezés</small></div><form id="filtersForm"><div class="filters"><div class="field"><label for="city">Helyszín / térség</label><select id="city">'+opts(Object.keys(CITIES),filters.city)+'</select></div><div class="field"><label for="category">Tevékenység</label><select id="category">'+opts(Object.keys(CATS),filters.category)+'</select></div><div class="field"><label for="keyword">Kulcsszó (opcionális)</label><input id="keyword" placeholder="Pl. prémium" value="'+H(filters.keyword)+'"></div><div class="field"><label for="limit">Max. találat</label><select id="limit">'+opts(["10","20","30","50","100"],String(filters.limit))+'</select></div><button type="submit" class="btn" '+(busy?'disabled':'')+'>⌕ '+(busy&&searchMode==="osm"?'Keresés…':'OSM keresés')+'</button></div><div class="filterfoot"><label><input type="checkbox" id="missing" '+(filters.missing?'checked':'')+'> Csak weboldalcím nélkül szereplő cégek</label><span>OSM · API-kulcs nélkül</span></div><div class="web-search-actions"><div><strong>AI webes vállalkozáskeresés</strong><small>Legfeljebb 10 forráslinkelt jelölt · fizetős API · max. 2 keresőeszköz-hívás + tokenköltség · 1 napi AI-kérés.</small></div><button type="button" class="btn primary" id="webSearch" '+(busy||!aiAvailable()?"disabled":"")+'>✦ '+(busy&&searchMode==="web"?"AI keresés…":"AI webes keresés indítása")+'</button></div></form></section>'+
'<div class="kpis" id="searchKpis"></div><div id="searchMsg"></div><section class="card results"><div class="results-head"><div><h2>Keresési találatok</h2><p id="resultSubtitle">Ellenőrizhető üzleti adatok, mentés előtt áttekinthetően.</p></div><div class="actions"><button class="btn small" id="exportResults">⇩ CSV-export</button><button class="btn primary small" id="saveSelected">＋ Mentés CRM-be</button></div></div><div class="toolbar"><div class="searchbox"><input id="resultFilter" placeholder="Szűrés név vagy cím szerint" value="'+H(filterText)+'"></div><select id="contactFilter" aria-label="Elérhetőségi szűrő">'+['all','contact','missing','unsaved'].map((x,i)=>'<option value="'+x+'" '+(x===activeFilter?'selected':'')+'>'+['Minden találat','Van elérhetőség','Hiányzik weboldalcím','Még nincs mentve'][i]+'</option>').join("")+'</select><span class="spacer"></span><span class="toolcount" id="selectionCount"></span></div><div id="resultTable"></div><div class="result-foot"><span>'+(searchMode==="web"?"Forrás: OpenAI webkeresés · a kattintható forráslinkek alapján ellenőrizd a jelölteket.":searchMode==="demo"?"Fiktív mintaadatok.":'Adatok: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap közreműködők, ODbL</a>')+'</span><span>A hiányzó adat nem jelenti azt, hogy nem létezik.</span></div></section>'+
'<div class="info"><strong>Használat előtt:</strong> Az OSM-találatok közösségi térképadatok; az AI webes találatok forráslinkelt, ellenőrzendő jelöltek. A weboldaljelölt és a cégadat nem automatikusan igazolt. A kapcsolati mezők pontosságát és a megkeresés jogszerűségét ellenőrizd. Automatikus e-mail-küldés nincs.</div>'}
function currentFilters(){return {city:$("#city").value,category:$("#category").value,keyword:$("#keyword").value.trim(),limit:$("#limit").value,missing:$("#missing").checked}}
function applyPrompt(input){const p=norm(input);if(!p){toast("Adj meg egy keresési célt!");return}const city=Object.keys(CITIES).sort((a,b)=>b.length-a.length).find(x=>p.includes(norm(x)))||(p.includes("hajdu-bihar")?"Hajdú-Bihar (Debrecen térsége)":null);const catPatterns=[["autokeresk|autohaus|auto keresk","Autókereskedés"],["autoszerv|automuhely|auto javit","Autószerviz"],["ingatlan","Ingatlaniroda"],["etterem|kavezo|vendegl","Étterem, kávézó"],["fodrasz|szepsegszalon|kozmetika","Szépségszalon, fodrászat"],["epitoipar|kivitelez|villanyszerel|vizszerel|fest","Építőipar, kivitelezés"],["rendelo|fogasz|orvos","Egészségügyi rendelő"],["ugyved|konyvel","Ügyvédi, könyvelőiroda"],["hotel|szallas|panzio","Szálláshely"],["kiskeresk|uzlet|bolt","Kiskereskedelem"]];const cat=catPatterns.find(([r])=>new RegExp(r).test(p))?.[1]||(p.includes("vallalkoz")?"Minden vállalkozástípus":null);const n=p.match(/\b(10|20|30|50|100)\b/)?.[1];filters={...filters,city:city||filters.city,category:cat||filters.category,limit:n||filters.limit,missing:/weboldal.*(nelkul|hiany)|nincs.*weboldal/.test(p),keyword:""};promptText=input;set("filters",filters);render();toast((!city||!cat?"Ellenőrizd a kiválasztott helyszínt és tevékenységet.":"A keresési feltételek beállítva. Indítsd a keresést!"))}
function queryFor(f){const [lat,lon,r]=CITIES[f.city];const q=CATS[f.category].map(tag=>'nwr'+tag+'["name"](around:'+r+','+lat+','+lon+');').join('');return '[out:json][timeout:18];('+q+');out center 250;'}
async function lookup(f){
 if(busy)return;if(Date.now()-lastRun<2500){toast("Kérlek, várj néhány másodpercet.");return}lastRun=Date.now();searchMode="osm";filters=f;set("filters",f);busy=true;searched=true;searchError="";outcome="";results=[];selected.clear();activeFilter="all";filterText="";searchLabel=f.category+" · "+f.city;render();
 try{
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),27000);let response;
 try{response=await fetch("/api/search",{method:"POST",body:JSON.stringify({city:f.city,category:f.category}),signal:controller.signal,headers:{"Accept":"application/json","Content-Type":"application/json"}});const data=await response.json();if(!response.ok)throw Object.assign(Error(typeof data.error==="string"?data.error:"HTTP "+response.status),{sourceCode:data.code||"http"});if(!Array.isArray(data.elements))throw Error("Érvénytelen adatforrás-válasz.");
 const seen=new Set(),now=Number.isFinite(Date.parse(data.fetchedAt))?new Date(data.fetchedAt).toISOString():new Date().toISOString();results=(data.elements||[]).map(el=>{
 let t=el.tags||{};let addr=[t["addr:street"],t["addr:housenumber"]].filter(Boolean).join(" ");if(t["addr:place"]&&!addr)addr=t["addr:place"];
 const website=urlSafe(t["contact:website"]||t.website||"");return {id:"osm-"+el.type+"-"+el.id,name:t.name||"",category:f.category,city:t["addr:city"]||f.city+" térsége",address:[t["addr:postcode"],addr].filter(Boolean).join(" "),website,phone:t["contact:phone"]||t.phone||"",email:t["contact:email"]||t.email||"",source:"OpenStreetMap",sourceUrl:"https://www.openstreetmap.org/"+el.type+"/"+el.id,date:now,status:"Új lead",notes:"",lat:el.lat??el.center?.lat,lon:el.lon??el.center?.lon};
 }).filter(r=>r.name).filter(r=>{let key=norm(r.name)+"|"+norm(r.address)+"|"+norm(r.city);if(seen.has(key))return false;seen.add(key);return true}).filter(r=>!f.keyword||norm([r.name,r.address,r.city,r.website].join(" ")).includes(norm(f.keyword))).filter(r=>!f.missing||!r.website).sort((a,b)=>score(b)-score(a)||a.name.localeCompare(b.name,"hu")).slice(0,Number(f.limit));
 outcome=results.length?results.length+" találat az OpenStreetMap adatforrásból.":"Az adatforrás sikeresen válaszolt, de a megadott feltételekkel nincs találat.";outcome+=" · "+(data.provider||"Overpass")+(data.cached?" · Korábbi, gyorsítótárazott lekérés":" · Élő lekérés")+" · "+dateFmt(now)+(data.partial?" · Részleges eredmény, az adatforrás nem fejezte be az összesítést.":"")+(data.sourceLimitReached?" · A forrás 250 elemes mintakorlátját elértük; nem teljes körű eredmény.":"");
 history.unshift({id:Date.now(),filters:{...f},count:results.length,date:now,success:true});history=history.slice(0,50);set("history",history);
 }finally{clearTimeout(timer)}
 }catch(e){searchError=(e?.sourceCode&&typeof e.message==="string"?e.message.slice(0,350):"Az élő adatforrás nem válaszolt vagy a hálózat blokkolta a lekérdezést. Próbáld később újra.")+" Nem helyettesítjük a valódi adatokat kitalált találatokkal.";history.unshift({id:Date.now(),filters:{...f},count:0,date:new Date().toISOString(),success:false});history=history.slice(0,50);set("history",history)}
 finally{busy=false;if(page==="kereses")render();else toast("A keresés befejeződött.")}
}
async function webLookup(f){
 if(busy||!aiAvailable()){toast("Az AI-kapcsolat még nem kész, a keret elfogyott vagy más művelet fut.");return}
 if(!Object.hasOwn(CITIES,f.city)||!Object.hasOwn(CATS,f.category)){toast("Válassz helyszínt és tevékenységet.");return}
 if(String(f.keyword||"").length>80){toast("A kulcsszó legfeljebb 80 karakter lehet.");return}
 if(!confirm("AI webes keresés indítása? Ez egy fizetős API-kérés, legfeljebb 2 webes eszközhívással és tokenköltséggel. A közös napi AI-keretből egy kérés fogy. Legfeljebb 10 ellenőrzendő találat."))return;
 filters={...f};set("filters",filters);busy=true;aiBusy=true;aiTarget="web";searchMode="web";searched=true;searchError="";outcome="";results=[];selected.clear();activeFilter="all";filterText="";searchLabel=f.category+" · "+f.city+" · AI webkeresés";render();
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),43000);
 try{
  const response=await fetch("/api/web-search",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...f,limit:Number(f.limit)||10,acceptCost:true}),signal:controller.signal});
  const data=await response.json();if(data.usage)aiState={...aiState,...data.usage};if(!response.ok)throw Error(data.error||"Az AI webkeresés nem sikerült.");
  if(!Array.isArray(data.results))throw Error("Érvénytelen AI webes válasz.");
  results=data.results.filter(r=>r&&r.source==="AI webkeresés"&&r.name&&urlSafe(r.sourceUrl)).slice(0,10);
  const at=Number.isFinite(Date.parse(data.fetchedAt))?new Date(data.fetchedAt).toISOString():new Date().toISOString();
  outcome=results.length?results.length+" forráslinkelt, kézzel ellenőrzendő AI-találat.":"A webkereső nem adott a feltételeknek megfelelő, forráslinkkel elfogadható jelöltet.";
  outcome+=" · "+String(data.model||aiState.model)+" · "+(data.searchCalls||0)+" keresőeszköz-hívás · "+dateFmt(at)+(data.discarded?" · "+data.discarded+" hiányos vagy ismételt jelölt kihagyva.":"");
  history.unshift({id:Date.now(),kind:"web",filters:{...f},count:results.length,date:at,success:true});history=history.slice(0,50);set("history",history)
 }catch(e){searchError=String(e?.name==="AbortError"?"Az AI webkeresés időtúllépést jelzett. A kérés ettől még számlázódhat.":e.message||"Az AI webkeresés sikertelen.").slice(0,400)+" Nem jelenítünk meg kitalált találatokat.";history.unshift({id:Date.now(),kind:"web",filters:{...f},count:0,date:new Date().toISOString(),success:false});history=history.slice(0,50);set("history",history)}
 finally{clearTimeout(timer);busy=false;aiBusy=false;aiTarget="";if(page==="kereses")render();else toast("Az AI webkeresés befejeződött.");void refreshAI()}
}
function webResult(r){return r.source==="AI webkeresés"}
function proofLink(r){return r.demo?'<span class="tag demo">Minta</span>':webResult(r)?webLink(r.sourceUrl,"AI forrás ↗")+'<small class="data-label">'+H(r.sourceTitle||domain(r.sourceUrl))+'</small><small class="data-label">Ellenőrzendő</small>':webLink(r.sourceUrl,"OSM ↗")}
function websiteCell(r){return r.website?webLink(r.website,domain(r.website))+(webResult(r)?'<small class="data-label">Weboldaljelölt</small>':''):'<span class="tag warn">'+(webResult(r)?"Nem azonosított":"Nincs megadva")+'</span>'}
function savedCandidate(r){return {...r,status:"Új lead",notes:webResult(r)?"AI webkeresésből talált, kézzel ellenőrzendő jelölt. Ellenőrizd a forráslinket és a vállalkozási adatokat.":"",savedDate:new Date().toISOString()}}

function filteredResults(){let t=norm(filterText);return results.filter(r=>!t||norm([r.name,r.address,r.city,r.category,r.phone,r.email,r.website].join(" ")).includes(t)).filter(r=>activeFilter==="contact"?r.phone||r.email:activeFilter==="missing"?!r.website:activeFilter==="unsaved"?!isSaved(r.id):true)}
function resultRows(list){return list.map(r=>'<tr><td><input type="checkbox" aria-label="'+H(r.name)+' kijelölése" data-check="'+H(r.id)+'" '+(selected.has(r.id)?'checked':'')+'></td><td><div class="company"><span class="companymark">'+H(initials(r.name))+'</span><div><button class="linkbutton" data-detail="'+H(r.id)+'">'+H(r.name)+'</button><small>'+H(r.category)+'</small></div></div></td><td>'+H(r.city)+'<div class="data-label">'+H(r.address||"Cím nincs megadva")+'</div></td><td class="contact">'+(r.phone?H(r.phone):'<span class="muted">—</span>')+(r.email?'<small>'+H(r.email)+'</small>':'')+'</td><td>'+websiteCell(r)+'</td><td><div class="score">'+score(r)+'%</div><div class="scoretrack"><i style="width:'+score(r)+'%"></i></div></td><td>'+proofLink(r)+'</td><td><button class="btn small '+(isSaved(r.id)?"subtle":"")+'" data-save="'+H(r.id)+'" '+(isSaved(r.id)?"disabled":"")+'>'+(isSaved(r.id)?"✓ Mentve":"＋ Mentés")+'</button></td></tr>').join("")}
function renderResults(){const current=filteredResults();$("#searchKpis").innerHTML=kpi("Találatok",results.length,"▤","Aktuális keresés")+kpi("Elérhetőséggel",results.filter(r=>r.phone||r.email).length,"◎","Telefon vagy e-mail")+kpi("Weboldalcím nélkül",results.filter(r=>!r.website).length,"◈","Nem igazolt weboldalhiány")+kpi("Mentett lead",leads.length,"▣","Saját CRM-adatbázis");$("#resultSubtitle").textContent=searchLabel||"Ellenőrizhető üzleti adatok, mentés előtt áttekinthetően.";$("#searchMsg").innerHTML=searchError?'<div class="msg">'+H(searchError)+'</div>':outcome?'<div class="msg good">'+H(outcome)+'</div>':"";$("#selectionCount").textContent=selected.size+" kijelölve";$("#exportResults").disabled=!results.length;$("#saveSelected").disabled=!selected.size;
 if(busy){$("#resultTable").innerHTML='<div class="empty"><div class="spinner"></div><b>Vállalkozások keresése…</b><p>'+(searchMode==="web"?"OpenAI webes források keresése és ellenőrzendő jelöltek összeállítása. Ez akár 40 másodpercet is igénybe vehet.":"Élő térképadatok lekérése. Ez néhány másodpercet igénybe vehet.")+'</p></div>';return}
 if(!current.length){$("#resultTable").innerHTML='<div class="empty"><div class="empty-icon">⌕</div><b>'+(!searched?"Kezdd az első kereséssel":results.length?"Nincs ilyen találat":searchError?"A keresés nem sikerült":"Nincs találat")+'</b><p>'+(!searched?"Válassz helyszínt és tevékenységet, majd indíts egy keresést. A találatokat egy kattintással az ügyféladatbázisodba mentheted.":results.length?"Módosítsd a szűrőket.":searchError?"Próbálkozz újra, vagy válassz másik adatforrást a két keresőgomb közül.":"Módosítsd a keresési feltételeket, vagy próbálj másik kategóriát.")+'</p>'+(!results.length?'<button class="btn small" id="demoButton">Mintaadatok betöltése</button>':'')+'</div>';$("#demoButton")?.addEventListener("click",loadDemo);return}
 $("#resultTable").innerHTML='<div class="tablewrap"><table class="table"><thead><tr><th><input type="checkbox" id="checkAll" aria-label="Összes látható találat kijelölése" '+(current.every(r=>selected.has(r.id))?"checked":"")+'></th><th>Vállalkozás</th><th>Helyszín</th><th>Kapcsolat</th><th>Weboldal</th><th>Adatteljesség</th><th>Forrás</th><th></th></tr></thead><tbody>'+resultRows(current)+'</tbody></table></div>';
 $("#checkAll").addEventListener("change",e=>{current.forEach(r=>e.target.checked?selected.add(r.id):selected.delete(r.id));renderResults()});A("[data-check]").forEach(el=>el.addEventListener("change",()=>{el.checked?selected.add(el.dataset.check):selected.delete(el.dataset.check);renderResults()}));A("[data-save]").forEach(el=>el.addEventListener("click",()=>saveLead(el.dataset.save)));A("[data-detail]").forEach(el=>el.addEventListener("click",()=>detail(el.dataset.detail)));
}
function loadDemo(){searchMode="demo";searched=true;searchError="";outcome="Szemléltető mintaadatok – ezek nem valódi vállalkozások vagy elérhetőségek.";results=demo.map(x=>({...x}));searchLabel="Mintaadatok · csak tesztelés";filterText="";activeFilter="all";selected.clear();render()}
function saveLead(id){let row=results.find(r=>r.id===id);if(!row||isSaved(id))return;if(webResult(row)&&!confirm("Az AI webes találat ellenőrzendő, a forráslink nem garantálja az adat pontosságát. Mentés jelöltként?"))return;leads.unshift(savedCandidate(row));save();toast("Lead mentve a CRM-be.");renderResults()}
function saveSelected(){let added=0;const items=results.filter(r=>selected.has(r.id)&&!isSaved(r.id));if(items.some(webResult)&&!confirm("A kijelölt AI webes találatok még ellenőrzendő jelöltek. Mentés az eredeti forráslinkkel?"))return;items.forEach(r=>{leads.unshift(savedCandidate(r));added++});save();selected.clear();renderResults();toast(added?added+" lead mentve a CRM-be.":"A kijelölt leadek már mentve vannak.")}
const CIVIS_SOURCE="Cívis Web Stúdió · webes ajánlatkérés";
let civisState={configured:false,active:false,lastSync:null,checking:true,error:"",message:""},civisBusy=false,civisOnly=false,lastCivisCheck=0;
function isCivisLead(r){return typeof r?.id==="string"&&r.id.startsWith("civis-")&&r.source===CIVIS_SOURCE}
function civisPanelHTML(){
 const count=leads.filter(isCivisLead).length,active=civisState.active,configured=civisState.configured;
 const status=civisBusy?"Import folyamatban…":civisState.checking?"Kapcsolat ellenőrzése…":civisState.error?"Ellenőrizendő":active?"Aktív":configured?"Aktiválásra vár":"Nincs beállítva";
 return '<div class="section-head"><div><h2>Cívis Web Stúdió · beérkező ajánlatkérések</h2><p class="muted">A weboldalon beküldött projektigények és kalkulációk a CRM-ben, külön forrásként.</p></div><span class="tag '+(active&&!civisState.error?"good":"warn")+'">'+H(status)+'</span></div><div class="civis-import-row"><div><strong>'+H(count)+' webes lead</strong><p class="smallnote">Utolsó sikeres import: '+H(civisState.lastSync?dateFmt(civisState.lastSync):"Még nincs")+'</p></div><div class="actions"><button class="btn small" type="button" id="civisOnly" aria-pressed="'+String(civisOnly)+'">'+(civisOnly?"Minden lead mutatása":"Csak webes leadek")+'</button><button class="btn primary small" id="civisImport" type="button" '+(civisBusy||civisState.checking||!configured?"disabled":"")+'>'+H(civisBusy?"Importálás…":active?"Webes leadek frissítése":"Kapcsolat aktiválása")+'</button></div></div><p class="smallnote" id="civisImportMessage" role="status">'+H(civisState.error||civisState.message||(!configured&&!civisState.checking?"A két Vercel-projektben azonos CIVIS_SYNC_TOKEN és a LeadFinder 003-as migráció szükséges.":active?"Automatikus frissítés a belépéskor és a felhőkapcsolat frissítésekor.":"Első aktiváláskor a korábbi, hozzájárulással beérkezett megkeresések is bekerülnek."))+'</p>';
}
function refreshCivisUI(){const panel=$("#civisImportPanel");if(!panel)return;panel.innerHTML=civisPanelHTML();$("#civisImport").onclick=()=>void runCivis(true);$("#civisOnly").onclick=()=>{civisOnly=!civisOnly;refreshCivisUI();renderCRM()};}
async function refreshCivis(auto=false){
 if(civisBusy)return;lastCivisCheck=Date.now();civisState.checking=true;refreshCivisUI();
 try{const response=await fetch('/api/civis-sync',{cache:'no-store'}),data=await response.json();civisState={...civisState,configured:data.configured===true,active:data.active===true,lastSync:data.lastSync||null,checking:false,error:response.ok?"":data.error||"Az importkapcsolat nem elérhető."};refreshCivisUI();if(auto&&response.ok&&civisState.active)await runCivis(false)}
 catch{civisState.checking=false;civisState.error="Az importkapcsolat nem elérhető.";refreshCivisUI()}
}
async function runCivis(manual=false){
 if(civisBusy||!civisState.configured||(!manual&&!civisState.active))return;
 const activate=!civisState.active;
 if(activate&&(!manual||!confirm("Aktiválod a Cívis webes ajánlatkérések importját? A korábbi, hozzájárulással érkezett megkeresések is bekerülhetnek a privát CRM-be. A már kezelt vagy törölt importált leadek nem íródnak felül.")))return;
 civisBusy=true;civisState.error="";civisState.message="";refreshCivisUI();
 try{
  const response=await fetch('/api/civis-sync',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({activate})}),data=await response.json();
  if(!response.ok){civisState.error=typeof data.error==='string'?data.error:"Az import sikertelen.";if(data.imported>0)void syncCloud();return;}
  civisState.active=data.active===true;civisState.lastSync=data.lastSync||null;civisState.message=(data.imported||0)+" új webes lead érkezett."+(data.more?" További megkeresések várnak; kattints újra a frissítésre.":"");
  if(data.imported||manual)await syncCloud();if(manual)toast(civisState.message);
 }catch{civisState.error="Az import nem sikerült. A weboldal eredeti adatai megmaradtak."}
 finally{civisBusy=false;refreshCivisUI()}
}
function crmPage(){return title("Lead CRM","Rendszerezd a potenciális ügyfeleket és a kapcsolatfelvételt.",'<div class="actions"><button class="btn" id="exportAll">⇩ CSV-export</button><button class="btn primary" data-action="manual">＋ Új lead</button></div>')+
'<section class="card civis-import-panel" id="civisImportPanel">'+civisPanelHTML()+'</section><div class="kpis">'+kpi("Összes lead",leads.length,"▤","CRM-adatbázis")+kpi("Új lead",leads.filter(r=>r.status==="Új lead").length,"⊕","Még nincs megkeresve")+kpi("Folyamatban",leads.filter(r=>["Kapcsolatfelvétel","Ajánlat"].includes(r.status)).length,"◔","Kapcsolat vagy ajánlat")+kpi("Megnyert",leads.filter(r=>r.status==="Megnyert").length,"✓","Sikeres ügylet")+'</div><section class="card results"><div class="results-head"><div><h2>Ügyféladatbázis</h2><p>Minden mentett és kézzel rögzített lead.</p></div><button class="btn small" id="backup">Mentés JSON-ba</button><button class="btn small" id="restore">Visszaállítás JSON-ból</button><input id="restoreFile" type="file" accept=".json,application/json" hidden></div><div class="toolbar"><div class="searchbox"><input id="crmFilter" placeholder="Keresés a CRM-ben" value="'+H(crmText)+'"></div><div class="status-filter">'+["all",...stages].map(s=>'<button data-status-filter="'+H(s)+'" class="'+(crmFilter===s?"active":"")+'">'+H(s==="all"?"Összes":s)+'</button>').join("")+'</div></div><div id="crmTable"></div><div class="result-foot">A CRM a Neon-felhőbe ment, helyi tartalék másolattal. A szinkron állapotát a fejlécben ellenőrizheted. Készíts rendszeres JSON-mentést.</div></section>'}
function renderCRM(){let t=norm(crmText),list=leads.filter(r=>(!civisOnly||isCivisLead(r))&&(crmFilter==="all"||r.status===crmFilter)&&(!t||norm([r.name,r.city,r.category,r.phone,r.email,r.notes].join(" ")).includes(t)));$("#exportAll").disabled=!leads.length;$("#backup").disabled=!leads.length;$("#crmTable").innerHTML=list.length?'<div class="tablewrap"><table class="table"><thead><tr><th>Vállalkozás</th><th>Helyszín</th><th>Kapcsolat</th><th>Státusz</th><th>Utánkövetés</th><th>Webaudit</th><th>Forrás</th><th>Művelet</th></tr></thead><tbody>'+list.map(r=>'<tr><td><div class="company"><div class="companymark">'+H(initials(r.name))+'</div><div><button class="linkbutton" data-detail="'+H(r.id)+'">'+H(r.name)+'</button><small>'+H(r.category||"")+'</small></div></div></td><td>'+H(r.city||"—")+'</td><td class="contact">'+H(r.phone||"—")+'<small>'+H(r.email||"")+'</small></td><td><span class="tag '+(r.status==="Megnyert"?"good":r.status==="Ajánlat"?"warn":r.status==="Kapcsolatfelvétel"?"blue":"")+'">'+H(r.status)+'</span></td><td>'+dueBadge(r)+'<small class="data-label">'+H(r.priority||"Normál")+'</small></td><td>'+(r.audit?'<button class="linkbutton score" data-detail="'+H(r.id)+'">'+H(r.audit.score)+'/100</button>':r.website?'<button class="btn small" data-detail="'+H(r.id)+'">Ellenőrzés</button>':'<span class="muted">—</span>')+'</td><td>'+(webResult(r)?proofLink(r):'<span class="tag '+(r.demo?"demo":"")+'">'+H(r.source)+'</span>')+'</td><td><div class="crm-row-actions">'+(!r.demo?'<button class="btn small primary" data-offer-open="'+H(r.id)+'">'+(cleanOfferClient(r.offer)?"Ajánlat szerkesztése":"Ajánlat készítése")+'</button>':'')+'<button class="btn small" data-edit="'+H(r.id)+'">Szerkesztés</button></div></td></tr>').join("")+'</tbody></table></div>':'<div class="empty"><div class="empty-icon">▤</div><b>'+(leads.length?"Nincs egyezés":"Még nincs mentett lead")+'</b><p>'+(leads.length?"Módosítsd a szűrőket.":"Ments vállalkozásokat a keresőből, vagy rögzíts kézzel egy új potenciális ügyfelet.")+'</p><button class="btn small" data-action="'+(leads.length?"clearFilters":"manual")+'">'+(leads.length?"Szűrők törlése":"＋ Új lead rögzítése")+'</button></div>';A("#crmTable [data-offer-open]").forEach(x=>x.onclick=()=>openOffer(x.dataset.offerOpen));A("#crmTable [data-edit]").forEach(x=>x.onclick=()=>edit(x.dataset.edit));A("#crmTable [data-detail]").forEach(x=>x.onclick=()=>detail(x.dataset.detail));A("#crmTable [data-action]").forEach(x=>x.onclick=()=>act(x.dataset.action))}
function pipelinePage(){return title("Értékesítési folyamat","Kövesd nyomon, hol tartanak az üzleti lehetőségeid.",'<button class="btn primary" data-action="manual">＋ Új lead</button>')+'<div class="pipeline">'+stages.map((s,i)=>'<section class="stage"><header><span>'+H(s)+'</span><span class="tag">'+leads.filter(r=>r.status===s).length+'</span></header>'+leads.filter(r=>r.status===s).map(r=>'<div class="stage-card"><button class="linkbutton" data-edit="'+H(r.id)+'">'+H(r.name)+'</button><small>'+H(r.city||r.category||"")+(r.demo?" · Minta":"")+'</small><select aria-label="Lead állapota" data-stage="'+H(r.id)+'">'+opts(stages,r.status)+'</select></div>').join("")+(!leads.some(r=>r.status===s)?'<p class="notice">Nincs lead ebben a szakaszban.</p>':'')+'</section>').join("")+'</div><div class="info">A lead státusza a legördülő mezővel módosítható. Az utánkövetési dátum és megjegyzések a lead nevére kattintva szerkeszthetők.</div>'}
function historyPage(){return title("Keresési előzmények","A korábbi élő keresések és azonnali újraindításuk.",history.length?'<button class="btn danger" id="clearHistory">Előzmények törlése</button>':'')+'<section class="card"><div class="section-head"><h2>Utolsó keresések</h2><small>'+history.length+' lekérdezés</small></div>'+(history.length?history.map(h=>'<div class="historyrow"><div><strong>'+H(h.filters.category)+' · '+H(h.filters.city)+'</strong><p>'+dateFmt(h.date)+' · '+(h.success?h.count+" találat":"Sikertelen lekérdezés")+(h.kind==="web"?" · AI webkeresés":" · OSM")+(h.filters.keyword?' · "'+H(h.filters.keyword)+'"':'')+'</p></div><button class="btn small" data-retry="'+H(h.id)+'">'+(h.kind==="web"?"AI újrakeresés":"Újraindítás")+'</button></div>').join(""):'<div class="empty"><div class="empty-icon">↺</div><b>Nincs előzmény</b><p>A keresések itt jelennek meg, miután elindítottál egy élő lekérdezést.</p><button class="btn primary" data-go="kereses">Keresés</button></div>')+'</section>'}
function sourcesPage(){return title("Adatforrások","Átlátható adatkezelés, bővíthető integrációk.")+'<div class="grid2"><section class="card"><div class="source-head"><span class="source-symbol">OSM</span><span class="tag good">Beépítve</span></div><h3>OpenStreetMap</h3><p class="muted">Nyilvános üzleti helyszínek és az adatbázisban szereplő kapcsolati mezők.</p><ul><li>Szerveroldali, optimalizált Overpass-lekérdezés; Private.coffee, átmeneti hibánál szűk kereséshez Overpass API (DE) tartalék végpont</li><li>Nincs szükség API-kulcsra</li><li>Nem teljes körű adatbázis; 10 perces gyorsítótár, változó rendelkezésre állás</li><li>Forráslink és lekérés időpontja rögzítve</li></ul>'+webLink("https://www.openstreetmap.org/copyright","OpenStreetMap licenc és forrás")+'</section><section class="card"><div class="source-head"><span class="source-symbol">AI</span>'+aiStatusHTML()+'</div><h3>OpenAI / AI elemzés</h3><p class="muted">Opcionális nyelvi modell és valódi webes keresőeszköz: feltételek értelmezése, forráslinkelt vállalkozásjelöltek és mentett leadek minősítése.</p><ul><li>Szerveroldali API-kulcs szükséges</li><li>Közös napi kéréslimit, webkeresésnél legfeljebb két webes eszközhívás + tokenköltség</li><li>Minden AI-webtalálathoz ténylegesen visszaadott keresési forráslink; kézi ellenőrzés szükséges</li><li>Minősítéshez csak kategória és jelenléti jelzések továbbítása</li></ul><button class="btn small" data-go="ai">AI modul</button></section><section class="card"><div class="source-head"><span class="source-symbol">G</span><span class="tag">Tervezett</span></div><h3>Google Places</h3><p class="muted">Bővebb vállalkozáskínálat és elérhetőségek. Éles hozzáféréshez Google Cloud projekt, számlázás és szerveroldali kulcs kell.</p><p class="smallnote">A tárolást és exportot a szolgáltatási feltételekhez kell igazítani.</p></section><section class="card"><div class="source-head"><span class="source-symbol">DB</span><span class="tag '+(cloudState==="ready"?"good":"warn")+'">'+(cloudState==="ready"?"Aktív":"Ellenőrizendő")+'</span></div><h3>Neon / felhőadatbázis</h3><p class="muted">Frankfurti, külön LeadFinder adatbázis. A CRM-módosítások rekordalapon szinkronizálódnak a felhőbe.</p><p class="smallnote">Egyadminos pilot. A keresési előzmények helyben maradnak; eltérő eszközökön az azonos rekord utolsó mentése érvényes.</p></section></div><section class="card"><h3>Adatkezelési alapelvek</h3><p class="muted">A rendszer nem generál vagy talál ki elérhetőségeket, nem küld automatikusan reklámot. A találat nyilvánossága nem jelent automatikus hozzájárulást marketingmegkereséshez. Személyes adatok és üzleti kapcsolatok esetén ellenőrizd a releváns jogalapot, az adatforrás engedélyeit és az adatok pontosságát.</p></section>'}
function helpPage(){return title("Használati útmutató","A pilot funkciói és a következő lépések.")+'<div class="grid2"><section class="card"><h3>1. Keresés</h3><p class="muted">Válassz települést vagy térséget, tevékenységet és találati limitet. A célcsoport leírása segít a beállítások kitöltésében. Kattints a Keresés indítása gombra.</p></section><section class="card"><h3>2. Ellenőrzés</h3><p class="muted">A találat címére kattintva megnyithatod a részleteket, az eredeti forrást és az adatlekérés dátumát. Az adatteljességi pontszám a kitöltött mezők arányát méri, nem az üzleti esélyeket.</p></section><section class="card"><h3>3. Lead CRM</h3><p class="muted">Ments egyesével vagy kijelöléssel cégeket. Hozzáadhatsz saját ügyfeleket, szerkesztheted az állapotot, a prioritást és a következő megkeresés dátumát. Az Utánkövetés nézet a határidőket gyűjti össze. A mentett lead részleteiből az Ajánlat készítése gombbal indíthatsz szerkeszthető, audit- vagy AI-javaslaton alapuló tervezetet. Az árakat és feltételeket te adod meg; nyomtatáskor PDF-ként is menthető.</p></section><section class="card"><h3>4. Export és mentés</h3><p class="muted">A CSV Excelben megnyitható. A JSON-mentés a CRM aktuális állományát tartalmazza. A rendszer a Neon-felhőbe szinkronizálja a CRM-módosításokat; az esetleges függőben lévő módosításokról a fejléc ad visszajelzést.</p></section></div><section class="card"><h3>Fontos: mit nem tud még?</h3><ul><li>A Webaudit két külön pontszámot adhat: 9 alapellenőrzés, vagy a Cívis 23 szabályos, robots.txt és sitemap vizsgálattal bővített elemzése. Mindkettő egyetlen nyilvános főoldalt vizsgál, nem teljes SEO-, GEO- vagy PageSpeed-elemzés. A weboldal hiánya továbbra is csak a rekord hiányos mezőjét jelenti.</li><li>Nem garantál teljes vagy naprakész céges elérhetőségeket, és nem azonos a hivatalos cégnyilvántartással.</li><li>Az adatforrás átmeneti hibája esetén ismételd meg a keresést később. A mintaadatok külön jelölve vannak.</li><li>A Google Places és Apify integráció még nincs bekötve. Az OpenAI webkeresés és minősítés külön, díjköteles gombbal működik. A Neon felhőmentést a fejléc jelzi.</li></ul></section>'}
let auditInput="",standaloneAudit=null,auditBusy=false,auditError="",auditTarget="",followupFilter="all";
// Cívis Visibility schema: generated from app/lib/visibility/schema.js.
const visibilityTools=(()=>{
// Canonical fixed catalog of Cívis Visibility 1.0 (23 checks), shared by server and browser.
const CATEGORIES = [{"id":"seo","name":"Technikai SEO","weight":30,"description":"Indexelhetőség, metaadatok és oldalstruktúra."},{"id":"access","name":"AI-hozzáférés","weight":25,"description":"A kezdőlapra vonatkozó robots.txt szabályok."},{"id":"schema","name":"Strukturált adatok","weight":20,"description":"JSON-LD és a vállalkozást leíró entitások."},{"id":"content","name":"Tartalmi felkészültség","weight":15,"description":"Géppel olvasható tartalom és kérdés-válasz jelek."},{"id":"trust","name":"Hitelességi jelek","weight":10,"description":"Megtalálható kapcsolat, jogi információk és identitás."}];
const CHECKS = [{"id":"https","category":"seo","title":"Biztonságos HTTPS","weight":4,"advice":"Használj érvényes HTTPS-t és irányítsd át a HTTP-forgalmat."},{"id":"index","category":"seo","title":"Indexelési direktíva","weight":6,"advice":"Ha nyilvános az oldal, ellenőrizd a robots meta és X-Robots-Tag beállítást."},{"id":"title","category":"seo","title":"Egyértelmű oldalcím","weight":4,"advice":"Adj egyedi, tartalmat leíró oldalcímet; a hossz irányadó, nem rangsorolási szabály."},{"id":"desc","category":"seo","title":"Meta leírás","weight":3,"advice":"Írj rövid, informatív, egyedi leírást."},{"id":"h1","category":"seo","title":"Főcímsor (H1)","weight":3,"advice":"Használj jól azonosítható főcímet és következetes címsor-hierarchiát."},{"id":"canonical","category":"seo","title":"Kanonikus URL","weight":3,"advice":"Hivatkozz az oldal preferált URL-jére; ellenőrizd az átirányításokat."},{"id":"mobile","category":"seo","title":"Mobil viewport","weight":2,"advice":"Állíts be eszközszélességhez igazodó viewportot. Ez nem mobilfelület-teszt."},{"id":"lang","category":"seo","title":"Nyelv megjelölése","weight":2,"advice":"Jelöld az oldal nyelvét, például lang=\"hu\"."},{"id":"sitemap","category":"seo","title":"XML webhelytérkép jele","weight":3,"advice":"Tegyél közzé érvényes XML sitemapet, és add meg a robots.txt-ben. Ez az ellenőrzés a sitemap szerkezeti jelét keresi, nem validál minden URL-t."},{"id":"robots","category":"access","title":"Robots.txt értelmezhetősége","weight":4,"advice":"Tedd közzé a tudatosan meghatározott robot-szabályokat."},{"id":"oai","category":"access","title":"OpenAI keresőrobot","weight":8,"advice":"Ha szeretnél megjelenni az OpenAI keresőjében, ellenőrizd az OAI-SearchBot szabályait."},{"id":"google","category":"access","title":"Googlebot","weight":8,"advice":"Ellenőrizd, hogy a Google feltérképezheti-e a nyilvános tartalmat."},{"id":"bing","category":"access","title":"Bingbot","weight":5,"advice":"Ellenőrizd a Bingbot hozzáférését."},{"id":"json","category":"schema","title":"Feldolgozható JSON-LD jelenléte","weight":9,"advice":"Használj érvényes JSON-LD adatot; ellenőrizd az értékeket és a releváns típusokat."},{"id":"entity","category":"schema","title":"Vállalkozás vagy személy entitása","weight":7,"advice":"Adj meg a vállalkozásnak megfelelő Schema.org típust, ne csak kulcsszavakat."},{"id":"web","category":"schema","title":"Weboldal vagy weblap entitás","weight":4,"advice":"Ha releváns, egészítsd ki WebSite vagy WebPage entitással."},{"id":"text","category":"content","title":"Szerveroldali szöveges tartalom","weight":6,"advice":"Legyen érdemi, jól olvasható szolgáltatásleírás a kezdeti HTML-ben. A szószám csak diagnosztikai jel."},{"id":"headings","category":"content","title":"Tagolt tartalom","weight":4,"advice":"Bontsd a tartalmat értelmes alcímekre."},{"id":"questions","category":"content","title":"Kérdés-válasz tartalom jele","weight":3,"advice":"Válaszolj a valós ügyfélkérdésekre; a GYIK jel önmagában nem minőségmérés."},{"id":"links","category":"content","title":"Belső navigációs linkek","weight":2,"advice":"Tegyél közzé jól elérhető szolgáltatási és információs aloldalakat."},{"id":"contact","category":"trust","title":"Kapcsolat elérhetősége","weight":4,"advice":"Adj meg könnyen elérhető, valós kapcsolati adatokat."},{"id":"legal","category":"trust","title":"Jogi és adatkezelési oldal jele","weight":3,"advice":"Helyezz el a vállalkozásodra vonatkozó, valós jogi információkat."},{"id":"identity","category":"trust","title":"Azonosítható márka jele","weight":3,"advice":"Legyen konzisztens a cégnév és a vállalkozási identitás."}];
const ENGINE_VERSION = "civis-visibility/1.0";
const SCOPE = "Nyilvános kezdőlap letöltött HTML-je, HTTP-fejlécek, robots.txt és egy XML sitemap. Nem teljes webhely-crawl, nem böngészős renderelés és nem AI-említésmérés.";
const VALUES = {pass:1,warn:0.5,fail:0,unknown:null};
const str = (v,n) => typeof v==="string"?v.slice(0,n):"";
function webUrl(raw){
 if(typeof raw!=="string"||raw.length>2048)return "";
 try{const u=new URL(raw);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password&&!u.port&&u.hostname.includes(".")?u.href:""}catch{return ""}
}
function homepage(raw){
 const value=webUrl(raw);
 if(!value)return "";
 const u=new URL(value);u.pathname="/";u.search="";u.hash="";u.hostname=u.hostname.replace(/\.$/,"");return u.href;
}
function cleanVisibility(raw,website){
 if(!raw||typeof raw!=="object"||raw.version!=="1.0"||(raw.engineVersion!==undefined&&raw.engineVersion!==ENGINE_VERSION)||!Array.isArray(raw.checks)||raw.checks.length!==CHECKS.length)return null;
 const requested=homepage(raw.requested),finalUrl=webUrl(raw.url);
 if(!requested||!finalUrl||!Number.isFinite(Date.parse(raw.analyzedAt))||(website!==undefined&&homepage(website)!==requested))return null;
 const supplied=new Map(raw.checks.map(c=>[c?.id,c]));
 if(supplied.size!==CHECKS.length||CHECKS.some(c=>!Object.hasOwn(VALUES,supplied.get(c.id)?.status)))return null;
 const checks=CHECKS.map(c=>({...c,status:supplied.get(c.id).status,evidence:str(supplied.get(c.id).evidence,320)}));
 let weight=0,points=0;
 const categories=CATEGORIES.map(c=>{
  const items=checks.filter(i=>i.category===c.id),total=items.reduce((n,i)=>n+i.weight,0),measured=items.reduce((n,i)=>n+(i.status==="unknown"?0:i.weight),0),earned=items.reduce((n,i)=>n+(VALUES[i.status]??0)*i.weight,0);
  weight+=c.weight*measured/total;points+=c.weight*earned/total;
  return {...c,score:measured?Math.round(100*earned/measured):null,coverage:Math.round(100*measured/total)};
 });
 const gptBot=["allowed","blocked","unknown"].includes(raw.metadata?.gptBot)?raw.metadata.gptBot:"unknown";
 const coverage=Math.round(weight),score=weight?Math.round(100*points/weight):null;
 return {version:"1.0",engineVersion:ENGINE_VERSION,requested,url:finalUrl,analyzedAt:new Date(raw.analyzedAt).toISOString(),score,coverage,categories,checks,metadata:{gptBot},scope:SCOPE};
}

return {cleanVisibility,homepage};
})();
let visibilityBusy=false,visibilityTarget="",visibilityError="",standaloneVisibility=null;
const visibilityLabels={pass:"Rendben",warn:"Javítható",fail:"Hiányosság",unknown:"Nem igazolt"};
function visibilityTableCell(r){
 const a=visibilityTools.cleanVisibility(r.visibilityAudit,r.website);return a?'<span class="score">'+H(a.score??"—")+'/100</span><small class="data-label">'+H(a.coverage)+'% lefedettség'+(a.coverage<80?' · korlátozott':'')+'</small>':'<span class="muted">Nincs audit</span>';
}
function visibilityPanel(raw,website){
 const a=visibilityTools.cleanVisibility(raw,website);
 if(!a)return "";
 const poor=a.coverage<80,score=a.score===null?"—":a.score;
 const counts=Object.entries(visibilityLabels).map(([k,label])=>'<span class="tag '+(k==="pass"?"good":k==="unknown"?"":"warn")+'">'+H(a.checks.filter(c=>c.status===k).length)+" "+H(label)+'</span>').join("");
 const cats=a.categories.map(c=>'<div class="visibility-cat"><div><strong>'+H(c.name)+'</strong><span>'+H(c.score===null?"—":c.score+"/100")+'</span></div><div class="visibility-meter"><span style="width:'+H(c.score??0)+'%"></span></div><small>'+H(c.weight)+'% súly · '+H(c.coverage)+'% lefedettség</small></div>').join("");
 const details=a.categories.map(c=>'<details class="visibility-details"><summary>'+H(c.name)+' · '+H(c.score===null?"—":c.score+"/100")+'</summary>'+a.checks.filter(i=>i.category===c.id).map(i=>'<div class="visibility-check"><div><strong>'+H(i.title)+'</strong> <span class="tag '+(i.status==="pass"?"good":i.status==="unknown"?"":"warn")+'">'+H(visibilityLabels[i.status])+'</span></div><p>'+H(i.evidence||"Nincs igazolt bizonyíték.")+'</p>'+(i.status!=="pass"?'<small>'+H(i.status==="unknown"?"Ellenőrizd újra, ha az adat elérhető.":i.advice)+'</small>':"")+'</div>').join("")+'</details>').join("");
 const next=a.checks.filter(c=>c.status==="fail"||c.status==="warn").sort((x,y)=>(x.status==="fail"?0:1)-(y.status==="fail"?0:1)||y.weight-x.weight).slice(0,3);
 return '<div class="visibility-panel"><div class="audit-summary"><div class="audit-score"><div class="audit-ring" style="--pct:'+H(a.score??0)+'%"><div><strong>'+H(score)+'</strong><span>/ 100</span></div></div><div><h3>Cívis felkészültségi index</h3><div class="muted">'+H(a.coverage)+'% lefedettség · 23 ellenőrzés</div><div class="smallnote">Cívis motor 1.0 · LeadFinder 2.1</div></div></div></div>'+(poor?'<div class="info"><strong>Korlátozott lefedettség:</strong> 80% alatt a pontszám nem tekinthető megbízható minősítésnek. A nem igazolt jelek nem hiányosságok.</div>':"")+'<div class="smallnote">'+H(dateFmt(a.analyzedAt))+' · '+webLink(a.url,a.url)+'</div><div class="visibility-counts">'+counts+'</div><div class="visibility-grid">'+cats+'</div><h4>Elsődleges javítási javaslatok</h4>'+(next.length?'<ul class="visibility-list">'+next.map(i=>'<li><strong>'+H(i.title)+'</strong> – '+H(i.advice)+'</li>').join("")+'</ul>':'<p class="muted">Nincs igazolt javítási javaslat; a hatókör és a lefedettség korlátozza az eredményt.</p>')+'<h4>Részletes bizonyítékok</h4>'+details+'<p class="smallnote">GPTBot (tanítás): '+H({allowed:"engedélyezett",blocked:"tiltott",unknown:"nem igazolt"}[a.metadata.gptBot])+' – nem része a pontozásnak. '+H(a.scope)+' A technikai index nem bizonyít tényleges AI-ajánlást és nem jogi megfelelőségi értékelés.</p></div>';
}
async function runVisibility(url,id=""){
 if(auditBusy||visibilityBusy){toast("Egy webaudit már folyamatban van.");return}
 const normalized=urlSafe(url);if(!normalized){toast("Adj meg érvényes HTTP(S) weboldalcímet.");return}
 visibilityBusy=true;visibilityTarget=id;visibilityError="";
 if(id&&$("#modal").open){const box=$("#visibilityInModal");if(box)box.innerHTML='<div class="progressrow"><span class="spinner"></span><span>23 ellenőrzés folyamatban…</span></div>';$("#runLeadVisibility")?.setAttribute("disabled","");$("#runLeadAudit")?.setAttribute("disabled","")}
 else if(page==="audit")render();
 try{
  const response=await fetch("/api/audit/visibility",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:normalized})});
  const data=await response.json();if(!response.ok)throw Error(data.error||"A Cívis elemzés nem sikerült.");
  const clean=visibilityTools.cleanVisibility(data.visibilityAudit,normalized);if(!clean)throw Error("Érvénytelen auditválasz.");
  if(id){
   const lead=leads.find(x=>x.id===id),result=results.find(x=>x.id===id),target=lead||result;
   if(target&&!target.demo&&urlSafe(target.website)===normalized){target.visibilityAudit=clean;if(lead)save();toast(lead?"Cívis audit mentve a CRM-be.":"Cívis audit elkészült. Mentsd a leadet a CRM-be a megőrzéshez.")}
   else toast("A lead weboldala megváltozott; az audit nem került mentésre.");
  }else{standaloneVisibility=clean;toast("Cívis AI-elemzés elkészült.")}
 }catch(e){visibilityError=String(e.message||"Nem sikerült a Cívis elemzés.").slice(0,400);toast(visibilityError)}
 finally{visibilityBusy=false;if(id&&$("#modal").open&&$("#modalContent").dataset.detailId===id)detail(id);else if(page==="audit"||page==="crm"||page==="kereses")render()}
}

const priorities=["Alacsony","Normál","Magas"],methods=["","Telefon","E-mail","Személyes","Egyéb"];
function today(){const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Budapest",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());return ["year","month","day"].map(type=>parts.find(p=>p.type===type)?.value).join("-")}
function validDate(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return "";try{return new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v?v:""}catch{return ""}}
function followupState(r){if(!validDate(r.nextContact))return "none";return r.nextContact<today()?"late":r.nextContact===today()?"today":"later"}
function dueBadge(r){const state=followupState(r);return state==="none"?'<span class="muted">Nincs ütemezve</span>':'<span class="tag '+(state==="late"?"late":state==="today"?"warn":"good")+'">'+(state==="late"?"Lejárt · ":state==="today"?"Ma · ":"")+H(r.nextContact)+'</span>'}
function priorityTag(r){return '<span class="tag '+(r.priority==="Magas"?"warn":r.priority==="Alacsony"?"":"blue")+'">'+H(r.priority||"Normál")+'</span>'}
function opportunities(a){
 if(!a?.checks)return [];
 const missing=new Set(a.checks.filter(c=>!c.pass).map(c=>c.id)),items=[];
 if(missing.has("https"))items.push("HTTPS és biztonságos átirányítás ellenőrzése");
 if(missing.has("title")||missing.has("description")||missing.has("h1"))items.push("On-page SEO: címek, leírások, tartalmi szerkezet");
 if(missing.has("viewport"))items.push("Mobilos megjelenés és reszponzív beállítások ellenőrzése");
 if(missing.has("canonical")||missing.has("language"))items.push("Technikai SEO: canonical és nyelvi jelölés");
 if(missing.has("openGraph"))items.push("Közösségi megosztások metaadatainak beállítása");
 if(missing.has("jsonLd"))items.push("Strukturált adatok és üzleti információk pontosítása");
 if(a.indexSignal==="noindex")items.push("Az indexelést tiltó jelzés szándékosságának ellenőrzése");
 return items
}
function auditPanel(a){
 if(!a)return "";
 let points=Number.isFinite(a.score)?Math.max(0,Math.min(100,a.score)):0,items=opportunities(a);
 return '<div class="audit-summary"><div class="audit-score"><div class="audit-ring" style="--pct:'+points+'%"><div><strong>'+points+'</strong><span>/ 100</span></div></div><div><h3>Technikai ellenőrzőlista</h3><div class="muted">'+H(a.checks.filter(c=>c.pass).length)+' / '+H(a.checks.length)+' észlelt alapfeltétel</div><div class="smallnote">A forrás HTML-je alapján, JavaScript-renderelés nélkül.</div></div></div><div class="audit-meta"><div><span>Vizsgálat ideje</span><strong>'+H(dateFmt(a.checkedAt))+'</strong></div><div><span>HTTP-válasz</span><strong>'+H(a.httpStatus)+'</strong></div><div><span>Szerveroldali lekérés</span><strong>'+H(a.elapsedMs)+' ms</strong></div><div><span>HTML-méret</span><strong>'+H(Math.round(a.bytes/1024))+' kB</strong></div></div><div class="smallnote">Ellenőrzött URL: '+webLink(a.finalUrl,a.finalUrl)+' · Indexelési jelzés: '+H(a.indexSignal||"Nem ellenőrizhető")+'</div><div class="audit-checklist">'+a.checks.map(c=>'<div class="audit-check"><span class="audit-check-icon '+(c.pass?"passed":"missing")+'">'+(c.pass?"✓":"!")+'</span><div><strong>'+H(c.label)+'</strong><small>'+H(c.detail||"")+'</small></div><span class="tag '+(c.pass?"good":"warn")+'">'+(c.pass?"Észlelve":"Nem észlelve")+'</span></div>').join("")+'</div><div class="audit-opportunities"><h3>Javasolt következő ellenőrzések</h3>'+ (items.length?'<ul>'+items.map(x=>'<li>'+H(x)+'</li>').join("")+'</ul>':'<p class="muted">A mért alapfeltételek mind észlelhetők. További manuális, tartalmi és teljesítményvizsgálat szükséges.</p>')+'</div><p class="smallnote">Ez nem teljes SEO-, GEO-, mobilos vagy biztonsági audit, és nem mér Google-helyezést vagy PageSpeed-értéket. A hiányzó elem dinamikusan is betöltődhet.</p></div>'
}
function auditView(){
 return title("Webaudit","Valós, szerveroldali HTML-ellenőrzés és bizonyítékokon alapuló fejlesztési javaslatok.")+
 '<section class="card audit-intro"><div><div class="eyebrow">Önálló weboldalvizsgálat</div><h2>Ellenőrizz egy nyilvános weboldalt</h2><p class="muted">Egyetlen főoldalt kérünk le. Nincs automatikus tömeges feltérképezés vagy kapcsolati adatgyűjtés.</p></div><form id="auditForm" class="audit-form"><div class="field"><label for="auditUrl">Weboldalcím</label><input id="auditUrl" placeholder="pl. civiswebstudio.hu" value="'+H(auditInput)+'" required></div><button class="btn primary" type="submit" '+((auditBusy||visibilityBusy)?'disabled':'')+'>'+(auditBusy?"Vizsgálat folyamatban…":"Alap webaudit (9)") +'</button><button type="button" class="btn primary" id="runVisibility" '+((auditBusy||visibilityBusy)?'disabled':'')+'>'+(visibilityBusy?"Cívis elemzés folyamatban…":"Cívis AI-elemzés (23)") +'</button></form></section>'+
 (visibilityError&&!visibilityTarget?'<div class="msg audit-message">'+H(visibilityError)+'</div>':'')+(standaloneVisibility?'<section class="card audit-full"><div class="section-head"><h2>Cívis AI-elemzés</h2><small>Aktuális vizsgálat</small></div>'+visibilityPanel(standaloneVisibility)+'</section>':'')+
 (auditError&&!auditTarget?'<div class="msg audit-message">'+H(auditError)+'</div>':'')+(standaloneAudit?'<section class="card audit-full"><div class="section-head"><h2>Weboldal eredménye</h2><small>Aktuális vizsgálat</small></div>'+auditPanel(standaloneAudit)+'</section>':'')+
 '<section class="card results audit-full"><div class="results-head"><div><h2>Mentett leadek webauditjai</h2><p>Nyisd meg a lead részleteit, indítsd el az ellenőrzést és mentsd az eredményt a CRM-be.</p></div><div class="tag good">'+leads.filter(r=>r.audit||r.visibilityAudit).length+' auditált lead</div></div>'+
 (leads.length?'<div class="tablewrap"><table class="table audit-table"><thead><tr><th>Vállalkozás</th><th>Weboldal</th><th>Alap (9)</th><th>Cívis (23)</th><th>Ellenőrzés időpontja</th><th>Művelet</th></tr></thead><tbody>'+leads.map(r=>'<tr><td><button class="linkbutton" data-detail="'+H(r.id)+'">'+H(r.name)+'</button><small class="data-label">'+H(r.city||"")+'</small></td><td>'+(r.website?webLink(r.website,domain(r.website)):'<span class="tag warn">Nincs megadva</span>')+'</td><td>'+(r.audit?'<span class="score">'+H(r.audit.score)+'/100</span>':'<span class="muted">Nincs audit</span>')+'</td><td>'+visibilityTableCell(r)+'</td><td>'+H(r.visibilityAudit?dateFmt(r.visibilityAudit.analyzedAt):r.audit?dateFmt(r.audit.checkedAt):"—")+'</td><td><button class="btn small" data-detail="'+H(r.id)+'">'+(r.audit?"Részletek":"Megnyitás")+'</button></td></tr>').join("")+'</tbody></table></div>':'<div class="empty"><div class="empty-icon">◈</div><b>Nincs még CRM-lead</b><p>Mentett vállalkozások auditjai itt jelennek meg.</p><button class="btn small primary" data-go="kereses">Vállalkozáskereső</button></div>')+'</section><div class="info"><strong>Fontos:</strong> A pontok technikai elemek észlelését mutatják. Nem bizonyítják a weboldal minőségét, Google-rangsorát vagy azt, hogy a vállalkozásnak valóban szüksége van egy adott szolgáltatásra.</div>'
}
function followupsPage(){
 const scheduled=leads.filter(r=>validDate(r.nextContact));const late=scheduled.filter(r=>followupState(r)==="late"),now=scheduled.filter(r=>followupState(r)==="today"),later=scheduled.filter(r=>followupState(r)==="later");
 const order={late:0,today:1,later:2,none:3},pOrder={"Magas":0,"Normál":1,"Alacsony":2};
 const list=leads.filter(r=>followupFilter==="all"?validDate(r.nextContact):followupState(r)===followupFilter).sort((a,b)=>order[followupState(a)]-order[followupState(b)]||String(a.nextContact||"").localeCompare(String(b.nextContact||""))||(pOrder[a.priority]??1)-(pOrder[b.priority]??1));
 const tabs=[["all","Ütemezettek"],["late","Lejárt"],["today","Mai"],["later","Közelgő"],["none","Nincs ütemezve"]];
 return title("Utánkövetés","A megkeresések, visszahívások és következő lépések egy helyen.",'<button class="btn primary" data-go="crm">CRM megnyitása</button>')+
 '<div class="kpis">'+kpi("Lejárt",late.length,"!","Intézkedést igényel")+kpi("Mai feladat",now.length,"◉","Mai kapcsolatfelvétel")+kpi("Közelgő",later.length,"↗","Jövőbeli utánkövetés")+kpi("Ütemezés nélkül",leads.length-scheduled.length,"▤","Következő dátum nélkül")+'</div><section class="card results"><div class="results-head"><div><h2>Kapcsolatfelvételi teendők</h2><p>Mai dátum: '+H(today())+' · Budapest időzóna</p></div></div><div class="toolbar"><div class="status-filter">'+tabs.map(([k,label])=>'<button data-follow-filter="'+k+'" class="'+(followupFilter===k?"active":"")+'">'+label+'</button>').join("")+'</div></div>'+
 (list.length?'<div class="tablewrap"><table class="table"><thead><tr><th>Vállalkozás</th><th>Határidő</th><th>Prioritás</th><th>Teendő</th><th></th></tr></thead><tbody>'+list.map(r=>'<tr><td><div class="company"><span class="companymark">'+H(initials(r.name))+'</span><div><button class="linkbutton" data-detail="'+H(r.id)+'">'+H(r.name)+'</button><small>'+H(r.contactMethod||"Kapcsolatfelvétel")+(r.demo?" · Minta":"")+'</small></div></div></td><td>'+dueBadge(r)+'</td><td>'+priorityTag(r)+'</td><td>'+H(r.nextAction||"—")+'<small class="data-label">'+(r.lastContact?"Utoljára: "+H(r.lastContact):"")+'</small></td><td><div class="actions"><button class="btn small" data-edit="'+H(r.id)+'">Időpont módosítása</button>'+(validDate(r.nextContact)?'<button class="btn small primary" data-complete="'+H(r.id)+'">✓ Elvégezve</button>':'')+'</div></td></tr>').join("")+'</tbody></table></div>':'<div class="empty"><div class="empty-icon">✓</div><b>Nincs teendő ebben a nézetben</b><p>A CRM lead szerkesztésénél állíts be következő megkeresési dátumot és teendőt.</p><button class="btn small" data-go="crm">CRM megnyitása</button></div>')+'</section><div class="info">A feladatok az alkalmazásban jelennek meg. A pilot nem küld e-mailt, SMS-t vagy automatikus időzített értesítést.</div>'
}
function completeFollowup(id){let r=leads.find(l=>l.id===id);if(!r||!validDate(r.nextContact))return;r.lastContact=today();r.nextContact="";r.nextAction="";if(r.status==="Új lead")r.status="Kapcsolatfelvétel";save();render();toast("Utánkövetés elvégezve.")}
async function runAudit(url,id=""){
 if(auditBusy||visibilityBusy){toast("Egy webaudit már folyamatban van.");return}
 if(!urlSafe(url)){toast("Adj meg érvényes HTTP(S) weboldalcímet.");return}
 auditBusy=true;auditError="";auditTarget=id;
 if(id&&$("#modal").open){const box=$("#auditInModal");if(box)box.innerHTML='<div class="progressrow"><span class="spinner"></span><span>Weboldal lekérése és elemzése…</span></div>'}
 else if(page==="audit"){standaloneAudit=null;render()}
 try{
  const response=await fetch("/api/audit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:urlSafe(url)})});let data;try{data=await response.json()}catch{throw Error("Nem értelmezhető válasz érkezett.")}
  if(!response.ok||!data.audit)throw Error(data.error||"A webaudit nem sikerült.");
  if(id){
   const lead=leads.find(x=>x.id===id),result=results.find(x=>x.id===id),target=lead||result;
   if(target&&urlSafe(target.website)===urlSafe(url)){target.audit=data.audit;delete target.aiAssessment;if(lead)save();else if(result)result.audit=data.audit;toast(lead?"Webaudit mentve a CRM-be.":"Webaudit elkészült. Mentsd a leadet a CRM-be a megőrzéshez.")}
   else toast("A lead weboldala megváltozott; az audit nem került mentésre.")
  }else{standaloneAudit=data.audit;toast("Webaudit elkészült.")}
 }catch(e){auditError=String(e.message||"Nem sikerült a webaudit.").slice(0,400);toast(auditError)}
 finally{auditBusy=false;if(id&&$("#modal").open&&$("#modalContent").dataset.detailId===id)detail(id);else if(page==="audit"||page==="crm"||page==="kereses")render()}
}
function attachExtraBindings(){
 if(page==="kereses"){$("#aiInterpret").onclick=()=>void aiInterpret();$("#webSearch").onclick=()=>void webLookup(currentFilters())}else if(page==="ai"){$("#refreshAI").onclick=()=>void refreshAI();A("#app [data-detail]").forEach(e=>e.onclick=()=>detail(e.dataset.detail))}else if(page==="offers"){bindOffers()}else if(page==="audit"){
  $("#auditUrl")?.addEventListener("input",e=>auditInput=e.target.value);
  $("#runVisibility")?.addEventListener("click",()=>{auditInput=$("#auditUrl").value;void runVisibility(auditInput)});
  $("#auditForm")?.addEventListener("submit",e=>{e.preventDefault();auditInput=$("#auditUrl").value;void runAudit(auditInput)});
  A("#app [data-detail]").forEach(e=>e.onclick=()=>detail(e.dataset.detail));
 }else if(page==="followups"){
  A("[data-follow-filter]").forEach(e=>e.onclick=()=>{followupFilter=e.dataset.followFilter;render()});
  A("[data-detail]").forEach(e=>e.onclick=()=>detail(e.dataset.detail));
  A("[data-edit]").forEach(e=>e.onclick=()=>edit(e.dataset.edit));
  A("[data-complete]").forEach(e=>e.onclick=()=>completeFollowup(e.dataset.complete));
 }
}

const AI_SERVICES={"verify_presence":"Weboldal és vállalkozási jelenlét kézi ellenőrzése","website_consult":"Weboldalkészítési igény feltérképezése","technical_seo":"Technikai SEO és on-page tartalmi ellenőrzés","mobile_check":"Mobilos megjelenés felülvizsgálata","structured_data":"Strukturált üzleti adatok és GEO-alapok áttekintése","social_preview":"Közösségi megosztások metaadatai","https_check":"HTTPS és átirányítások ellenőrzése","indexing_check":"Indexelési jelzések ellenőrzése","broader_audit":"További manuális tartalmi és teljesítményvizsgálat","contact_verify":"Kapcsolati adatok jogszerű ellenőrzése"},AI_EVIDENCE={"website_unlisted":"A weboldalcím mező nincs megadva (nem igazolt weboldalhiány).","website_listed":"Weboldalcím megadva.","audit_missing":"Nincs mentett webaudit.","contact_listed":"Van telefon vagy e-mail mező (nem igazolt).","contact_unlisted":"Nincs telefon vagy e-mail a rekordban.","https_missing":"HTTPS nem észlelve a letöltött oldalon.","title_missing":"Oldalcím nem észlelve.","description_missing":"Meta leírás nem észlelve.","viewport_missing":"Mobilos viewport nem észlelve.","h1_missing":"H1 nem észlelve.","canonical_missing":"Canonical URL nem észlelve.","language_missing":"Nyelvkód nem észlelve.","openGraph_missing":"Open Graph alapmezők nem észlelve.","jsonLd_missing":"JSON-LD nem észlelve.","noindex":"Noindex-jelzés észlelve; szándékossága ellenőrizendő.","audit_complete":"A technikai ellenőrzőlista minden alapjele észlelhető."},AI_MODELS=["gpt-6-luna","gpt-6.1-terra","gpt-6.2-sol","gpt-6.3-astra"];
let aiState={checking:true,configured:false,ready:false,model:"gpt-6-luna",limit:20,remaining:0},aiBusy=false,aiMessage="",aiTarget="";
function aiAvailable(){return aiState.ready&&aiState.remaining>0&&!aiBusy}
function aiStatus(){return aiState.checking?"Kapcsolat ellenőrzése…":!aiState.configured?"API-kulcs szükséges":!aiState.ready?"AI nem elérhető":aiState.remaining+" / "+aiState.limit+" mai kérés maradt"}
function aiStatusHTML(){return '<span class="tag '+(aiState.ready?"good":"warn")+'">'+H(aiStatus())+'</span>'}
function updateAIControls(){
 const s=$("#aiSearchStatus");if(s)s.innerHTML=aiStatusHTML();const w=$("#webSearch");if(w){w.disabled=busy||!aiAvailable();w.textContent=busy&&searchMode==="web"?"✦ AI keresés…":"✦ AI webes keresés indítása"}
 const b=$("#aiInterpret");if(b){b.disabled=!aiAvailable();b.textContent=aiBusy&&!aiTarget?"Értelmezés…":"✦ AI értelmezés"}
 const m=$("#aiSearchMessage");if(m){m.textContent=aiMessage;m.hidden=!aiMessage}
 const a=$("#runLeadAI");if(a)a.disabled=!aiAvailable();
 const d=$("#aiDetailStatus");if(d)d.innerHTML=aiStatusHTML();
 if(page==="ai"||page==="sources")render()
}
async function refreshAI(){
 try{const response=await fetch("/api/ai",{cache:"no-store"});const data=await response.json();aiState={...aiState,...data,checking:false,ready:response.ok&&data.ready===true}}catch{aiState={...aiState,checking:false,configured:false,ready:false}}
 updateAIControls()
}
async function requestAI(body){
 const res=await fetch("/api/ai",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 const data=await res.json();if(data.usage)aiState={...aiState,...data.usage};if(!res.ok)throw Error(data.error||"AI-hiba.");return data
}
async function aiInterpret(){
 if(!aiAvailable())return;
 const prompt=$("#prompt").value.trim();if(!prompt||prompt.length>600){toast("Adj meg legfeljebb 600 karakteres keresési célt.");return}
 const original=JSON.stringify(currentFilters());aiBusy=true;aiTarget="";aiMessage="";updateAIControls();
 try{
  const data=await requestAI({kind:"interpret",prompt});
  const v=data.interpretation;aiMessage=v?.explanation||"";
  if(v?.supported&&Object.hasOwn(CITIES,v.city)&&Object.hasOwn(CATS,v.category)){
   if(page==="kereses"&&original===JSON.stringify(currentFilters())&&$("#prompt").value.trim()===prompt){
    filters={city:v.city,category:v.category,keyword:v.keyword,limit:String(v.limit),missing:v.missingWebsite};set("filters",filters);promptText=prompt;render();toast("AI-feltételek beállítva. Ellenőrizd, majd indítsd a keresést.")
   }else{aiMessage="A keresési feltételek közben megváltoztak; az AI nem írta felül őket.";toast(aiMessage)}
  }else if(!aiMessage)aiMessage="A kért feltétel nem támogatott."
 }catch(e){aiMessage=String(e.message||"Az AI nem érhető el.").slice(0,400);toast(aiMessage)}
 finally{aiBusy=false;updateAIControls()}
}
function aiEvidence(r){return {category:Object.hasOwn(CATS,r.category)?r.category:"Egyéb tevékenység",websiteListed:!!r.website,contactListed:!!(r.phone||r.email),audit:r.audit&&Array.isArray(r.audit.checks)?{checks:r.audit.checks.map(({id,pass})=>({id,pass})),noindex:r.audit.indexSignal==="noindex"}:null,demo:r.demo===true}}
function cleanAI(a){
 if(!a||a.version!==1||!AI_MODELS.includes(a.model)||!Number.isFinite(Date.parse(a.createdAt))||!["Ellenőrzendő","Mért fejlesztési jel","Kevés mért hiány"].includes(a.ranking)||!Array.isArray(a.evidence)||!Array.isArray(a.serviceIds)||a.evidence.length>16||a.serviceIds.length>3||!a.evidence.every(k=>Object.hasOwn(AI_EVIDENCE,k))||!a.serviceIds.every(k=>Object.hasOwn(AI_SERVICES,k))||typeof a.summary!=="string"||typeof a.nextStep!=="string"||!a.summary.trim()||!a.nextStep.trim())return null;
 return {version:1,createdAt:new Date(a.createdAt).toISOString(),model:a.model,ranking:a.ranking,evidence:[...new Set(a.evidence)],serviceIds:[...new Set(a.serviceIds)],summary:a.summary.slice(0,500),nextStep:a.nextStep.slice(0,350)}
}
function aiPanel(r){
 const a=cleanAI(r.aiAssessment);
 return '<section class="lead-audit ai-panel"><div class="section-head"><h3>✦ AI minősítés</h3>'+(isSaved(r.id)&&!r.demo?'<button id="runLeadAI" class="btn small primary" '+(aiAvailable()?"":"disabled")+'>'+(aiBusy&&aiTarget===r.id?"Elemzés…":a?"Újraelemzés":"AI minősítés indítása")+'</button>':"")+'</div><div id="aiDetailStatus">'+aiStatusHTML()+'</div>'+
 (a?'<div class="ai-result"><div class="section-head"><span class="tag '+(a.ranking==="Mért fejlesztési jel"?"warn":"blue")+'">'+H(a.ranking)+'</span><small>'+H(dateFmt(a.createdAt))+' · '+H(a.model)+'</small></div><h4>Mért vagy nyilvántartott jelek</h4><ul>'+a.evidence.map(id=>'<li>'+H(AI_EVIDENCE[id])+'</li>').join("")+'</ul><h4>Javasolt szolgáltatások</h4>'+(a.serviceIds.length?'<ul>'+a.serviceIds.map(id=>'<li>'+H(AI_SERVICES[id])+'</li>').join("")+'</ul>':'<p class="muted">Nincs kiválasztott szolgáltatás.</p>')+'<h4>AI összefoglaló</h4><p>'+H(a.summary)+'</p><h4>Javasolt következő lépés</h4><p>'+H(a.nextStep)+'</p></div>':'<p class="muted">'+(r.demo?"Mintaadatok nem minősíthetők.":!isSaved(r.id)?"Az értékeléshez először mentsd a leadet.":"Az AI a meglévő mezőkből és a mentett webaudit jeleiből ad javaslatot.")+'</p>')+
 '<p class="smallnote">Nem vásárlási valószínűség. A cégnevet, URL-t, elérhetőséget, megjegyzést és a weboldal HTML-jét nem továbbítjuk az AI-nak. Az eredmény emberi ellenőrzést igényel.</p></section>'
}
async function runAssessment(id){
 if(!aiAvailable())return;
 const r=leads.find(l=>l.id===id);if(!r||r.demo)return;
 const evidence=aiEvidence(r),signature=JSON.stringify(evidence),auditTime=r.audit?.checkedAt,website=r.website;
 aiBusy=true;aiTarget=id;updateAIControls();
 try{
  const data=await requestAI({kind:"assess",evidence}),a=cleanAI(data.assessment);
  const target=leads.find(x=>x.id===id);
  if(!a)throw Error("Érvénytelen AI-értékelés.");
  if(!target||target.website!==website||target.audit?.checkedAt!==auditTime||JSON.stringify(aiEvidence(target))!==signature)throw Error("A lead adatai megváltoztak, az értékelést nem mentettük.");
  target.aiAssessment=a;save();toast("AI minősítés mentve a CRM-be.")
 }catch(e){toast(String(e.message||"Az AI-értékelés nem sikerült.").slice(0,400))}
 finally{aiBusy=false;aiTarget="";if($("#modal").open&&$("#modalContent").dataset.detailId===id)detail(id);updateAIControls()}
}
function aiView(){
 const real=leads.filter(r=>!r.demo);
 return title("AI minősítés","Bizonyítékokra épülő szolgáltatási javaslatok a mentett vállalkozásokhoz.",'<button class="btn" id="refreshAI">Kapcsolat frissítése</button>')+
 '<section class="card ai-config"><div class="section-head"><h2>AI kapcsolat</h2>'+aiStatusHTML()+'</div><p class="muted">Modell: '+H(aiState.model)+' · Napi alkalmazáslimit: '+H(aiState.limit)+' kérés, budapesti idő szerint.</p>'+(!aiState.configured?'<p>Az aktiváláshoz a Vercel Environment Variables felületén szükséges az <strong>OPENAI_API_KEY</strong> szerveroldali változó, az AI-limit SQL-táblája és az új deploy. A kereső ezek nélkül is használható.</p>':'<p class="smallnote">Minden elindított AI-hívás beleszámít a napi keretbe, sikertelen válasz esetén is. A szolgáltató külön számláz.</p>')+'</section>'+
 '<div class="kpis">'+kpi("Minősíthető lead",real.length,"▤","Nem mintaadat")+kpi("AI-értékelés",real.filter(r=>cleanAI(r.aiAssessment)).length,"✦","Mentett javaslat")+kpi("Mért fejlesztési jel",real.filter(r=>r.aiAssessment?.ranking==="Mért fejlesztési jel").length,"◈","Webaudit alapján")+kpi("Mai AI-keret",aiState.ready?aiState.remaining:"—","◎","Kérés maradt")+'</div>'+
 '<section class="card results"><div class="results-head"><div><h2>Leadek minősítése</h2><p>Nyiss meg egy leadet az értékelés indításához vagy a mentett javaslatok megtekintéséhez.</p></div></div>'+(real.length?'<div class="tablewrap"><table class="table"><thead><tr><th>Vállalkozás</th><th>Webaudit</th><th>Értékelés</th><th>Javasolt szolgáltatás</th><th></th></tr></thead><tbody>'+real.map(r=>{const a=cleanAI(r.aiAssessment);return '<tr><td><button class="linkbutton" data-detail="'+H(r.id)+'">'+H(r.name)+'</button><small class="data-label">'+H(r.category||"")+'</small></td><td>'+H(r.audit?r.audit.score+"/100":"Nincs audit")+'</td><td>'+(a?'<span class="tag blue">'+H(a.ranking)+'</span>':'<span class="muted">Nincs értékelés</span>')+'</td><td>'+H(a?.serviceIds.map(k=>AI_SERVICES[k]).join("; ")||"—")+'</td><td><button class="btn small" data-detail="'+H(r.id)+'">'+(a?"Részletek":"Minősítés")+'</button></td></tr>'}).join("")+'</tbody></table></div>':'<div class="empty"><div class="empty-icon">✦</div><b>Nincs még minősíthető lead</b><p>Ments valós vállalkozásokat a keresőből vagy kézi rögzítéssel.</p><button class="btn primary small" data-go="kereses">Kereső megnyitása</button></div>')+'</section><div class="info">Az AI nem keres új elérhetőségeket, nem mér fizetési szándékot, és nem küld automatikusan megkereséseket.</div>'
}

function modalOpen(html){$("#modalContent").innerHTML=html;$("#modalContent").dataset.detailId="";if(!$("#modal").open)$("#modal").showModal();$("#modal .close").onclick=()=>$("#modal").close()}
function detail(id){
 const r=leads.find(l=>l.id===id)||results.find(l=>l.id===id);if(!r)return;
 const field=(l,v)=>'<div class="detailrow"><span>'+H(l)+'</span><div>'+v+'</div></div>';
 modalOpen('<div class="modalhead"><div><h2>'+H(r.name)+'</h2><p>'+H(r.category)+' · '+H(r.city)+'</p></div><button class="close" aria-label="Bezárás">×</button></div>'+
 (isSaved(id)&&!r.demo?'<div class="detail-offer-entry"><button id="openOfferTop" class="btn primary">'+(cleanOfferClient(r.offer)?"Ajánlat szerkesztése":"Ajánlat készítése")+'</button><span class="smallnote">Mentett Cívis audit, webaudit vagy AI-javaslat alapján</span></div>':"")+
 field("Cím",H([r.city,r.address].filter(Boolean).join(", ")||"Nincs megadva"))+field("Telefon",H(r.phone||"Nincs megadva"))+field("E-mail",H(r.email||"Nincs megadva"))+field("Weboldal",r.website?webLink(r.website):"Nincs megadva")+
 field("Adatforrás",r.sourceUrl?webLink(r.sourceUrl,r.source):H(r.source))+(webResult(r)?field("Forráscím",H(r.sourceTitle||domain(r.sourceUrl)))+field("Weboldal forrása",r.websiteSourceUrl?webLink(r.websiteSourceUrl,"Weboldaljelölt forrása ↗"):"Nem azonosított")+'<p class="smallnote">AI webes jelölt: ellenőrizd, hogy a forrásoldal valóban ezt a vállalkozást támasztja alá. Az AI javaslata tévedhet, a hiányzó weboldalcím nem igazolt hiány.</p>':"")+field("Lekérve",dateFmt(r.date))+field("Adatteljesség",score(r)+"%")+field("Státusz",H(r.status||"Új lead"))+
 (isSaved(id)?field("Prioritás",priorityTag(r))+field("Következő megkeresés",dueBadge(r))+(r.nextAction?field("Teendő",H(r.nextAction)):""):"")+(r.notes?field("Megjegyzés",'<div class="civis-notes">'+H(r.notes)+'</div>'):"")+
 '<section class="lead-audit"><div class="section-head"><h3>Weboldal ellenőrzése</h3>'+(r.website&&!r.demo?'<button class="btn small" id="runLeadAudit" '+((auditBusy||visibilityBusy)?'disabled':'')+'>'+(r.audit?"Újraellenőrzés":"Webaudit indítása")+'</button>':"")+'</div>'+
 '<div id="auditInModal">'+(auditBusy&&auditTarget===id?'<div class="progressrow"><span class="spinner"></span><span>Weboldal lekérése és elemzése…</span></div>':((auditError&&auditTarget===id?'<div class="msg">'+H(auditError)+'</div>':'')+(r.audit?auditPanel(r.audit):'<p class="muted">'+(r.demo?"Mintaadatokon nincs élő audit.":r.website?"Indíts ellenőrzést a technikai alapfeltételek megtekintéséhez.":"Nincs megadott weboldalcím. Ez nem igazolja, hogy a vállalkozásnak nincs weboldala.")+'</p>')))+'</div></section>'+
 '<section class="lead-audit"><div class="section-head"><h3>Cívis AI-elemzés · 23 ellenőrzés</h3>'+(r.website&&!r.demo?'<button class="btn small primary" id="runLeadVisibility" '+((auditBusy||visibilityBusy)?'disabled':'')+'>'+(r.visibilityAudit?"Cívis audit ismétlése":"Cívis audit indítása")+'</button>':"")+'</div><div id="visibilityInModal">'+(visibilityBusy&&visibilityTarget===id?'<div class="progressrow"><span class="spinner"></span><span>23 ellenőrzés folyamatban…</span></div>':((visibilityError&&visibilityTarget===id?'<div class="msg">'+H(visibilityError)+'</div>':'')+(visibilityPanel(r.visibilityAudit,r.website)||'<p class="muted">'+(r.demo?"Mintaadatokon nincs élő audit.":r.website?"A régi webaudittól különálló, 23 ellenőrzéses index.":"Adj meg weboldalcímet a lead szerkesztésénél.")+'</p>')))+'</div></section>'+
 aiPanel(r)+(isSaved(id)&&!r.demo?'<section class="lead-audit"><div class="section-head"><h3>Ajánlatkészítő</h3><button id="openOffer" class="btn primary small">'+(cleanOfferClient(r.offer)?"Ajánlat szerkesztése":"Ajánlat készítése")+'</button></div><p class="smallnote">Szerkeszthető tervezet a mentett Cívis audit, webaudit vagy AI-javaslat alapján.</p></section>':"")+
 '<p class="smallnote">Az adatteljesség mezőalapú mérőszám, nem ellenőrzött cégminősítés. '+(r.demo?"Ez egy fiktív minta.":"Ellenőrizd a kapcsolati adatokat.")+'</p><div class="modal-actions"><button class="btn" id="detailClose">Bezárás</button><button class="btn primary" id="detailAction">'+(isSaved(id)?"Szerkesztés":"Mentés CRM-be")+'</button></div>');
 $("#modalContent").dataset.detailId=id;
 $("#runLeadAudit")?.addEventListener("click",()=>void runAudit(r.website,id));
 $("#runLeadVisibility")?.addEventListener("click",()=>void runVisibility(r.website,id));
 $("#runLeadAI")?.addEventListener("click",()=>void runAssessment(id));
 $("#openOffer")?.addEventListener("click",()=>openOffer(id));
 $("#openOfferTop")?.addEventListener("click",()=>openOffer(id));
 $("#detailClose").onclick=()=>$("#modal").close();
 $("#detailAction").onclick=()=>{$("#modal").close();isSaved(id)?edit(id):saveLead(id)};
}
function edit(id){const r=id?leads.find(l=>l.id===id):null;const f=(label,name,val,type="text",required=false)=>'<div class="field"><label for="f_'+name+'">'+H(label)+'</label><input id="f_'+name+'" name="'+name+'" type="'+type+'" '+(required?"required":"")+' value="'+H(val||"")+'"></div>';modalOpen('<div class="modalhead"><div><h2>'+(r?"Lead szerkesztése":"Új lead rögzítése")+'</h2><p>'+ (r?H(r.source):"Kézi adatbevitel")+'</p></div><button class="close" aria-label="Bezárás">×</button></div><form id="leadForm"><div class="formgrid">'+f("Cégnév","name",r?.name,"text",true)+f("Tevékenység","category",r?.category)+f("Település","city",r?.city)+f("Cím","address",r?.address)+f("Telefon","phone",r?.phone,"tel")+f("E-mail","email",r?.email)+f("Weboldal","website",r?.website)+'<div class="field"><label for="f_status">Állapot</label><select id="f_status" name="status">'+opts(stages,r?.status||"Új lead")+'</select></div><div class="field"><label for="f_priority">Prioritás</label><select name="priority" id="f_priority">'+opts(priorities,r?.priority||"Normál")+'</select></div>'+f("Következő megkeresés","nextContact",r?.nextContact,"date")+f("Utolsó megkeresés","lastContact",r?.lastContact,"date")+'<div class="field"><label for="f_contactMethod">Kapcsolat típusa</label><select name="contactMethod" id="f_contactMethod">'+methods.map(m=>'<option value="'+H(m)+'" '+(m===(r?.contactMethod||"")?"selected":"")+'>'+H(m||"Nincs megadva")+'</option>').join("")+'</select></div><div class="field full"><label for="f_nextAction">Következő teendő</label><input name="nextAction" id="f_nextAction" placeholder="pl. Visszahívás az ajánlattal kapcsolatban" value="'+H(r?.nextAction||"")+'"></div><div class="field full"><label for="f_notes">Megjegyzés</label><textarea rows="4" name="notes" id="f_notes">'+H(r?.notes||"")+'</textarea></div></div><p class="smallnote">Csak a szükséges és jogszerűen kezelhető kapcsolati adatokat rögzítsd.</p><div class="modal-actions">'+(r?'<button type="button" class="btn danger" id="deleteLead">Törlés</button>':'')+'<button type="button" class="btn" id="cancelEdit">Mégse</button><button class="btn primary" type="submit">Mentés</button></div></form>');$("#cancelEdit").onclick=()=>$("#modal").close();$("#deleteLead")?.addEventListener("click",()=>{if(confirm("Biztosan törlöd ezt a leadet a CRM-ből?")){leads=leads.filter(l=>l.id!==id);save();$("#modal").close();render();toast("Lead törölve.")}});$("#leadForm").onsubmit=e=>{e.preventDefault();let data=Object.fromEntries(new FormData(e.target));Object.keys(data).forEach(k=>data[k]=data[k].trim());if(!data.name){toast("Adj meg egy cégnevet!");return}if(data.website&&!urlSafe(data.website)){toast("Adj meg érvényes weboldalcímet.");return}data.website=urlSafe(data.website);data.nextContact=validDate(data.nextContact);data.lastContact=validDate(data.lastContact);if(r){if(urlSafe(r.website)!==data.website){delete r.audit;delete r.visibilityAudit;delete r.aiAssessment;delete r.websiteSourceUrl}if(r.category!==data.category||Boolean(r.phone||r.email)!==Boolean(data.phone||data.email))delete r.aiAssessment;Object.assign(r,data)}else leads.unshift({id:"manual-"+crypto.randomUUID(),source:"Kézi rögzítés",date:new Date().toISOString(),savedDate:new Date().toISOString(),...data});save();$("#modal").close();render();toast("Lead mentve.")}}
function download(name,data,type){let blob=new Blob([data],{type});let url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function csv(rows,name){if(!rows.length){toast("Nincs exportálható adat.");return}const esc=v=>{let s=String(v??"");if(/^[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};const cols=[["Név","name"],["Tevékenység","category"],["Település","city"],["Cím","address"],["Telefon","phone"],["E-mail","email"],["Weboldal","website"],["Státusz","status"],["Prioritás","priority"],["Következő megkeresés","nextContact"],["Utolsó megkeresés","lastContact"],["Kapcsolat típusa","contactMethod"],["Következő teendő","nextAction"],["Webaudit pont","audit.score"],["Webaudit ideje","audit.checkedAt"],["Webaudit végső URL","audit.finalUrl"],["Webaudit hiányzó jelek","audit.missing"],["Cívis index (23)","visibilityAudit.score"],["Cívis lefedettség (%)","visibilityAudit.coverage"],["Cívis audit ideje","visibilityAudit.analyzedAt"],["AI értékelés","aiAssessment.ranking"],["AI szolgáltatások","aiAssessment.services"],["AI összefoglaló","aiAssessment.summary"],["AI következő lépés","aiAssessment.nextStep"],["AI értékelés ideje","aiAssessment.createdAt"],["Ajánlat száma","offer.id"],["Ajánlat állapota","offer.state"],["Ajánlat egyszeri összeg (Ft)","offer.total"],["Ajánlat havi összeg (Ft)","offer.monthlyTotal"],["Megjegyzés","notes"],["Forrás","source"],["Forrás URL","sourceUrl"],["Forrás címe","sourceTitle"],["Weboldaljelölt forrása","websiteSourceUrl"],["Webkereső modell","webModel"],["Lekérés","date"]];const out=[cols.map(c=>esc(c[0])).concat(esc("Licenc")).join(";"),...rows.map(r=>cols.map(c=>esc(c[1]==="audit.missing"?r.audit?.checks?.filter(x=>!x.pass).map(x=>x.label).join(", "):c[1].startsWith("audit.")?r.audit?.[c[1].slice(6)]:c[1]==="aiAssessment.services"?cleanAI(r.aiAssessment)?.serviceIds.map(k=>AI_SERVICES[k]).join(", "):c[1].startsWith("visibilityAudit.")?visibilityTools.cleanVisibility(r.visibilityAudit,r.website)?.[c[1].slice(16)]:c[1].startsWith("aiAssessment.")?cleanAI(r.aiAssessment)?.[c[1].slice(13)]:c[1]==="offer.monthlyTotal"?offerTotalsClient(cleanOfferClient(r.offer)).monthlyTotal:c[1]==="offer.total"?offerTotalsClient(cleanOfferClient(r.offer)).total:c[1]==="offer.state"?offerStateNames[cleanOfferClient(r.offer)?.state]:c[1]==="offer.id"?cleanOfferClient(r.offer)?.id:r[c[1]])).concat(esc(r.source==="OpenStreetMap"?"ODbL – © OpenStreetMap contributors – https://www.openstreetmap.org/copyright":"")).join(";"))].join("\r\n");download(name,"\uFEFF"+out,"text/csv;charset=utf-8");toast("CSV-export elkészült.")}
function restoreFile(file){if(!file)return;file.text().then(text=>{if(text.length>5000000)throw Error("A mentés túl nagy.");let obj=JSON.parse(text);if(!obj||obj.format!=="leadflow-v1"||!Array.isArray(obj.leads)||obj.leads.length>20000)throw Error("Érvénytelen LeadFinder-mentés.");const clean=obj.leads.filter(x=>x&&typeof x.name==="string"&&x.name.trim()&&typeof x.id==="string").map(x=>{let y={};for(const k of ["id","name","category","city","address","phone","email","website","source","sourceUrl","sourceTitle","websiteSourceUrl","webModel","notes","date","savedDate","nextAction","contactMethod"])y[k]=typeof x[k]==="string"?x[k].slice(0,2000):"";y.website=urlSafe(y.website);y.sourceUrl=urlSafe(y.sourceUrl);y.websiteSourceUrl=urlSafe(y.websiteSourceUrl);y.status=stages.includes(x.status)?x.status:"Új lead";y.demo=Boolean(x.demo);y.priority=priorities.includes(x.priority)?x.priority:"Normál";y.nextContact=validDate(x.nextContact);y.lastContact=validDate(x.lastContact);if(x.audit&&x.audit.version===1&&Array.isArray(x.audit.checks)&&x.audit.checks.length===9&&urlSafe(x.audit.finalUrl)&&urlSafe(x.audit.requestedUrl)){const ids=["https","title","description","viewport","h1","canonical","language","openGraph","jsonLd"];const weights=[15,15,15,10,10,10,5,10,10];const labels=["HTTPS","Oldalcím (title)","Meta leírás","Mobilos viewport","H1 címsor","Canonical URL","HTML nyelvkód","Open Graph mezők","JSON-LD strukturált adat"];const cs=ids.map((k,i)=>{const a=x.audit.checks.find(c=>c?.id===k);return a&&typeof a.pass==="boolean"?{id:k,label:labels[i],weight:weights[i],pass:a.pass,detail:String(a.detail||"").slice(0,320)}:null});if(cs.every(Boolean)&&Number.isFinite(Date.parse(x.audit.checkedAt))){y.audit={version:1,checkedAt:new Date(x.audit.checkedAt).toISOString(),requestedUrl:urlSafe(x.audit.requestedUrl),finalUrl:urlSafe(x.audit.finalUrl),httpStatus:Math.max(200,Math.min(299,Number(x.audit.httpStatus)||200)),elapsedMs:Math.max(0,Math.min(30000,Number(x.audit.elapsedMs)||0)),bytes:Math.max(0,Math.min(900000,Number(x.audit.bytes)||0)),checks:cs,score:cs.reduce((n,c)=>n+(c.pass?c.weight:0),0),indexSignal:String(x.audit.indexSignal||"").slice(0,100),htmlTitle:String(x.audit.htmlTitle||"").slice(0,200),hasContactLink:x.audit.hasContactLink===true}}}const vis=visibilityTools.cleanVisibility(x.visibilityAudit,y.website);if(vis&&!y.demo)y.visibilityAudit=vis;const ai=cleanAI(x.aiAssessment);if(ai&&!y.demo)y.aiAssessment=ai;const offer=cleanOfferClient(x.offer);if(offer&&!y.demo)y.offer=offer;return y});let existing=new Set(leads.map(r=>r.id)),added=0;clean.forEach(r=>{if(!existing.has(r.id)){leads.push(r);existing.add(r.id);added++}});save();render();toast(added+" új lead visszaállítva (a meglévő adatok nem változtak).")}).catch(()=>toast("Nem sikerült visszaállítani a fájlt."))}
function act(action){if(action==="manual")edit();if(action==="clearFilters"){crmText="";crmFilter="all";civisOnly=false;render()}}
function bind(){A("[data-action]").forEach(e=>e.onclick=()=>act(e.dataset.action));A("[data-go]").forEach(e=>e.onclick=()=>show(e.dataset.go));if(page==="kereses"){$("#prompt").oninput=e=>promptText=e.target.value;$("#promptForm").onsubmit=e=>{e.preventDefault();filters=currentFilters();applyPrompt($("#prompt").value)};A("[data-example]").forEach(e=>e.onclick=()=>{filters=currentFilters();applyPrompt(e.dataset.example)});$("#filtersForm").onsubmit=e=>{e.preventDefault();lookup(currentFilters())};$("#exportResults").onclick=()=>csv(selected.size?results.filter(r=>selected.has(r.id)):filteredResults(),"leadfinder-talalatok.csv");$("#saveSelected").onclick=saveSelected;$("#resultFilter").oninput=e=>{filterText=e.target.value;renderResults()};$("#contactFilter").onchange=e=>{activeFilter=e.target.value;renderResults()}}else if(page==="crm"){refreshCivisUI();$("#crmFilter").oninput=e=>{crmText=e.target.value;renderCRM()};A("[data-status-filter]").forEach(e=>e.onclick=()=>{crmFilter=e.dataset.statusFilter;render()});$("#exportAll").onclick=()=>csv(leads,"leadfinder-crm.csv");$("#backup").onclick=()=>{download("leadfinder-mentes.json",JSON.stringify({format:"leadflow-v1",leads},null,2),"application/json");toast("Biztonsági mentés elkészült.")};$("#restore").onclick=()=>$("#restoreFile").click();$("#restoreFile").onchange=e=>restoreFile(e.target.files[0])}else if(page==="pipeline"){A("[data-edit]").forEach(e=>e.onclick=()=>edit(e.dataset.edit));A("[data-stage]").forEach(e=>e.onchange=()=>{const r=leads.find(x=>x.id===e.dataset.stage);if(r){r.status=e.value;save();render();toast("Státusz frissítve.")}})}else if(page==="history"){A("[data-retry]").forEach(e=>e.onclick=()=>{const h=history.find(x=>String(x.id)===e.dataset.retry);if(h&&!busy&&CITIES[h.filters.city]&&CATS[h.filters.category]){filters={...h.filters};show("kereses");h.kind==="web"?void webLookup(filters):lookup(filters)}});$("#clearHistory")?.addEventListener("click",()=>{if(confirm("Törlöd a keresési előzményeket?")){history=[];set("history",history);render();toast("Előzmények törölve.")}})}}
const visibilityOfferTools=(()=>{
const {cleanVisibility,homepage}=visibilityTools;

// Fixed catalogue: every measured signal belongs to exactly one scope.
// These are proposals for human review, never a diagnosis of a whole site.
const VISIBILITY_SCOPES=[
 {id:"security",label:"HTTPS és átirányítások",checks:["https"],scope:"A HTTPS és az átirányítási lánc ellenőrzése; szükség esetén egyeztetett javítása és visszamérése."},
 {id:"crawl",label:"Kereső- és AI-robotok hozzáférése",checks:["index","sitemap","robots","oai","google","bing"],scope:"Az indexelési direktívák, a robots.txt és a sitemap áttekintése; a tulajdonos láthatósági céljainak megfelelő, jóváhagyott módosítások és visszaellenőrzés. A szándékos tiltásokat nem oldjuk fel automatikusan."},
 {id:"metadata",label:"Technikai SEO és metaadatok",checks:["title","desc","canonical","mobile","lang"],scope:"Az érintett metaadatok, kanonikus cím, nyelvi jelölés és viewport célzott ellenőrzése, egyeztetett javítása. A viewport nem teljes mobilos használhatósági vizsgálat."},
 {id:"schema",label:"Strukturált üzleti adatok (Schema.org)",checks:["json","entity","web"],scope:"A releváns, valós üzleti és weboldal-entitások JSON-LD jelölésének ellenőrzése, kialakítása vagy javítása, validálása."},
 {id:"content",label:"Tartalom és belső navigáció fejlesztése",checks:["h1","text","headings","links"],scope:"A nyitóoldal olvasható tartalmának, címsor-hierarchiájának és belső linkjeinek felmérése; a jóváhagyott fejlesztések megvalósítása."},
 {id:"questions",label:"Ügyfélkérdések és válaszok (AEO)",checks:["questions"],scope:"Valódi ügyfélkérdések összegyűjtése, informatív válaszok előkészítése és egyeztetett elhelyezése; nem garantál AI-ajánlást."},
 {id:"trust",label:"Kapcsolat és márkaazonosság",checks:["contact","identity"],scope:"A vállalkozás ellenőrzött kapcsolati adatainak és márkajelöléseinek egységesítése, jól elérhető megjelenítése."},
 {id:"legal",label:"Jogi és adatkezelési információk elérhetősége",checks:["legal"],scope:"A jóváhagyott, vállalkozás által biztosított jogi és adatkezelési dokumentumok elérhetőségi jelzéseinek és linkjeinek ellenőrzése, szükség esetén technikai elhelyezése. Nem jogi tanácsadás vagy megfelelőségi tanúsítás."}
];
const SERVICE_IDS=new Set(VISIBILITY_SCOPES.map(s=>s.id));
const PRIORITIES=["high","normal","optional"];
const CRITICAL=new Set(["https","index","oai","google"]);
function cleanVisibilitySource(value){
 if(!value||!SERVICE_IDS.has(value.serviceId)||!PRIORITIES.includes(value.priority)||typeof value.analyzedAt!=="string"||!Number.isFinite(Date.parse(value.analyzedAt)))return null;
 const website=homepage(value.website);if(!website)return null;
 return {serviceId:value.serviceId,analyzedAt:new Date(value.analyzedAt).toISOString(),website,priority:value.priority};
}
function buildVisibilityPlan(raw,website){
 // Missing or changed address: do not infer a report from another domain.
 const actual=homepage(website);
 const audit=actual?cleanVisibility(raw,actual):null;
 if(!audit)return {status:"missing",audit:null,items:[]};
 if(audit.coverage<80||audit.score===null)return {status:"limited",audit,items:[]};
 const items=VISIBILITY_SCOPES.flatMap(s=>{
  const gaps=audit.checks.filter(c=>s.checks.includes(c.id)&&(c.status==="warn"||c.status==="fail"));
  if(!gaps.length)return [];
  const loss=gaps.reduce((n,c)=>n+c.weight*(c.status==="fail"?1:0.5),0);
  const priority=gaps.some(c=>c.status==="fail"&&CRITICAL.has(c.id))||loss>=8?"high":gaps.some(c=>c.status==="fail")||loss>=3?"normal":"optional";
  const signals=gaps.map(c=>c.title+" ("+(c.status==="fail"?"hiányossági jel":"javítható jel")+")").join("; ");
  return [{label:s.label,description:"Az audit jelei: "+signals+". "+s.scope,quantity:1,unitPrice:null,
   visibilitySource:{serviceId:s.id,analyzedAt:audit.analyzedAt,website:audit.requested,priority},loss,signals}];
 }).sort((a,b)=>PRIORITIES.indexOf(a.visibilitySource.priority)-PRIORITIES.indexOf(b.visibilitySource.priority)||b.loss-a.loss);
 return {status:items.length?"ready":"clear",audit,items};
}
function availableVisibilityItems(plan,existing){
 const rows=Array.isArray(existing)?existing:[];
 const ids=new Set(rows.map(i=>i?.visibilitySource?.serviceId).filter(Boolean));
 const labels=new Set(rows.map(i=>String(i?.label||"").trim().toLowerCase()));
 return (plan?.status==="ready"?plan.items:[]).filter(i=>!ids.has(i.visibilitySource.serviceId)&&!labels.has(i.label.toLowerCase()));
}
function visibilityItemStale(item,audit,website){
 const source=cleanVisibilitySource(item?.visibilitySource);
 return Boolean(source&&(!audit||source.website!==homepage(website)||source.website!==audit.requested||source.analyzedAt!==audit.analyzedAt));
}

return {cleanVisibilitySource,buildVisibilityPlan,availableVisibilityItems,visibilityItemStale};})();
const offerTools=(()=>{
const OFFER_STATES=["draft","ready","sent"];
const PRICE_MODES=["unset","gross","net","no_vat"];
const MAX_ITEMS=12,MAX_UNIT_PRICE=100_000_000;
const str=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const iso=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():"";
const price=v=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=MAX_UNIT_PRICE?v:null;
const vat=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=100?Math.round(v*100)/100:null;
const discount=v=>v===undefined?0:typeof v==="number"&&Number.isInteger(v)&&v>=0&&v<=100?v:null;
function offerTotals(o){
 const items=Array.isArray(o?.items)?o.items:[];
 const valid=i=>price(i?.unitPrice)!==null&&Number.isInteger(i?.quantity)&&i.quantity>=1&&i.quantity<=100;
 const sum=rows=>rows.reduce((n,i)=>n+(valid(i)?i.unitPrice*i.quantity:0),0);
 const monthly=items.filter(i=>i.billing==="monthly"),once=items.filter(i=>i.billing!=="monthly");
 const d=discount(o?.discountPercent), rate=vat(o?.vatRate);
 const modeOK=o?.taxMode==="gross"||o?.taxMode==="no_vat"||(o?.taxMode==="net"&&rate!==null);
 const calc=rows=>{
  const base=sum(rows),off=d===null?null:Math.round(base*d/100),net=off===null?null:base-off;
  const complete=rows.every(valid)&&d!==null&&modeOK&&items.length>0;
  const tax=complete&&o.taxMode==="net"?Math.round(net*rate/100):null;
  return {base,vat:tax,total:complete?net+(tax??0):null,complete,discount:off};
 };
 const a=calc(once),m=calc(monthly),complete=a.complete&&m.complete;
 const out={base:a.base,vat:a.vat,total:a.total,complete};
 if(monthly.length||d!==0){out.discount=a.discount;out.monthlyBase=m.base;out.monthlyDiscount=m.discount;out.monthlyVat=m.vat;out.monthlyTotal=monthly.length?m.total:null;out.hasMonthly=monthly.length>0;out.hasOnce=once.length>0;}
 return out;
}
function readyOffer(o){
 return Boolean(o?.issuer&&o?.issuerDetails&&o?.recipient&&o?.title&&o?.validUntil&&o?.items?.length&&o.items.every(i=>i.label&&i.description)&&offerTotals(o).complete)
}
function cleanOffer(o){
 if(!o||o.version!==1||typeof o.id!=="string"||!/^LF-[0-9]{8}-[A-F0-9]{8}$/.test(o.id)||!Array.isArray(o.items)||o.items.length>MAX_ITEMS)return null;
 const createdAt=iso(o.createdAt),updatedAt=iso(o.updatedAt);if(!createdAt||!updatedAt)return null;
 const items=o.items.map(i=>({label:str(i?.label,180),description:str(i?.description,1000),quantity:Number.isInteger(i?.quantity)&&i.quantity>=1&&i.quantity<=100?i.quantity:null,unitPrice:price(i?.unitPrice),...(i?.billing==="monthly"?{billing:"monthly"}:{}),...(visibilityOfferTools.cleanVisibilitySource(i?.visibilitySource)?{visibilitySource:visibilityOfferTools.cleanVisibilitySource(i.visibilitySource)}:{})}));
 const taxMode=PRICE_MODES.includes(o.taxMode)?o.taxMode:"unset";
 const result={version:1,id:o.id,createdAt,updatedAt,state:OFFER_STATES.includes(o.state)?o.state:"draft",issuer:str(o.issuer,180),issuerDetails:str(o.issuerDetails,600),recipient:str(o.recipient,250),recipientDetails:str(o.recipientDetails,600),title:str(o.title,180),intro:str(o.intro,2000),items,taxMode,vatRate:taxMode==="net"?vat(o.vatRate):null,validUntil:validDate(o.validUntil),schedule:str(o.schedule,500),terms:str(o.terms,1000),basis:["ai","audit","visibility","manual"].includes(o.basis)?o.basis:"manual",auditAt:iso(o.auditAt),assessmentAt:iso(o.assessmentAt)};
 if(o.discountPercent!==undefined)result.discountPercent=discount(o.discountPercent);
 if(!readyOffer(result))result.state="draft";
 return result
}

return {cleanOffer,offerTotals,readyOffer};})();
const {cleanOffer:cleanOfferClient,offerTotals:offerTotalsClient,readyOffer:readyOfferClient}=offerTools;
let offerLeadId="",offerDraft=null,offerDirty=false;
const offerStateNames={draft:"Tervezet",ready:"Véglegesítve",sent:"Kiküldve (kézi jelölés)"};
const offerScopes={
 verify_presence:"A vállalkozás jelenlegi webes megjelenésének és a hivatalos weboldal címének kézi ellenőrzése.",
 website_consult:"A célok, szükséges oldalak, funkciók és tartalmak közös feltérképezése.",
 technical_seo:"A címek, meta leírások, címsorok, canonical és nyelvi jelölések átvizsgálása; szükséges módosítások egyeztetése.",
 mobile_check:"A mobilos megjelenés, reszponzivitás és kezelhetőség kézi vizsgálata.",
 structured_data:"A strukturált üzleti adatok és a tartalmi láthatóság alapjainak áttekintése.",
 social_preview:"A közösségi megosztások előnézeti címének, leírásának és képének áttekintése.",
 https_check:"A HTTPS és a weboldal átirányításainak ellenőrzése.",
 indexing_check:"Az indexelési jelzések szándékosságának ellenőrzése és az esetleges teendők egyeztetése.",
 broader_audit:"További manuális tartalmi, használhatósági és teljesítményvizsgálat; fejlesztési terv.",
 contact_verify:"A megbízható, nyilvános üzleti kapcsolati információk kézi ellenőrzése."
};
function civisQuote(r){
 if(!isCivisLead(r))return null;
 const text=String(r.notes||""),lines=text.split(/\r?\n/);
 const packages={START:39900,BUSINESS:89900,"DIGITAL PRO":149900};
 const match=/^Csomag: (START|BUSINESS|DIGITAL PRO)$/.exec(lines[0]||"");if(!match)return null;
 const base=packages[match[1]],totalLine=lines.find(x=>x.startsWith("Becsült egyszeri fejlesztési díj: "))||"";
 const totalMatch=/^Becsült egyszeri fejlesztési díj: ([0-9 \u00a0\u202f]+) Ft$/.exec(totalLine);if(!totalMatch)return null;
 const total=Number(totalMatch[1].replace(/\s/g,""));if(!Number.isSafeInteger(total)||total<base||total>500000)return null;
 const extras=(lines[1]||"").startsWith("Kiegészítők: ")?lines[1].slice(13,513):"";
 const monthly=(lines.find(x=>x.startsWith("Havi karbantartás: "))||"").slice(0,200);
 const items=[{label:match[1]+" weboldalcsomag",description:"A webes árkalkulátorban kiválasztott csomag. A pontos vállalt tartalom egyeztetendő."+(extras&&extras!=="Nincs"?" Kiválasztott funkciók: "+extras:""),quantity:1,unitPrice:base}];
 if(total>base)items.push({label:"Választott kiegészítők (összesítve)",description:extras||"A beküldött kalkuláció szerinti kiegészítők; pontos tételes ár és tartalom egyeztetendő.",quantity:1,unitPrice:total-base});
 return {items,monthly,name:match[1]};
}
function newOffer(r){
 const quotation=civisQuote(r);
 if(quotation){const stamp=new Date().toISOString();return cleanOfferClient({version:1,id:"LF-"+today().replace(/-/g,"")+"-"+crypto.randomUUID().slice(0,8).toUpperCase(),createdAt:stamp,updatedAt:stamp,state:"draft",issuer:"Cívis Web Stúdió",issuerDetails:"",recipient:r.name,recipientDetails:"",title:quotation.name+" weboldalcsomag – árajánlat",intro:"A látogató webes előkalkulációja alapján készült szerkeszthető tervezet. A kiválasztott funkciókat, az árakat, az adókezelést és a vállalási feltételeket véglegesítés előtt ellenőrizd. "+(quotation.monthly?quotation.monthly+" – az egyszeri végösszegtől elkülönítve.":""),items:quotation.items,taxMode:"unset",vatRate:null,validUntil:"",schedule:"",terms:"",basis:"manual"});}
 const plan=visibilityOfferTools.buildVisibilityPlan(r.visibilityAudit,r.website);
 if(plan.status==="ready"){
  const stamp=new Date().toISOString();
  return cleanOfferClient({version:1,id:"LF-"+today().replace(/-/g,"")+"-"+crypto.randomUUID().slice(0,8).toUpperCase(),createdAt:stamp,updatedAt:stamp,state:"draft",issuer:"Cívis Web Stúdió",issuerDetails:"",recipient:r.name,recipientDetails:"",title:"Weboldal és AI-láthatóság – fejlesztési ajánlat",intro:"A "+plan.audit.requested+" nyilvános főoldalán, "+dateFmt(plan.audit.analyzedAt)+" időpontban végzett Cívis technikai vizsgálat ("+plan.audit.score+"/100; "+plan.audit.coverage+"% lefedettség) alapján előkészített szolgáltatások. A mért jeleket és a vállalt fejlesztési tartalmat közösen ellenőrizzük. A vizsgálat nem teljes webhely-audit és nem garantál kereső- vagy AI-megjelenést.",items:plan.items,taxMode:"unset",vatRate:null,validUntil:"",schedule:"",terms:"",basis:"visibility"});
 }
 const a=cleanAI(r.aiAssessment),audit=r.audit,ids=new Set(),missing=new Set(audit?.checks?.filter(c=>!c.pass).map(c=>c.id)||[]);
 if(plan.status==="clear")ids.add("website_consult");
 else if(a?.serviceIds.length)for(const id of a.serviceIds)ids.add(id);
 else if(audit){
  if(missing.has("https"))ids.add("https_check");
  if(["title","description","h1","canonical","language"].some(id=>missing.has(id)))ids.add("technical_seo");
  if(missing.has("viewport"))ids.add("mobile_check");
  if(missing.has("jsonLd"))ids.add("structured_data");
  if(missing.has("openGraph"))ids.add("social_preview");
  if(audit.indexSignal==="noindex")ids.add("indexing_check");
  if(!ids.size)ids.add("broader_audit");
 }else if(!r.website)ids.add("verify_presence");
 else ids.add("website_consult");
 const gaps=audit?.checks?.filter(c=>!c.pass).map(c=>c.label)||[];
 const intro=plan.status==="clear"?"A Cívis kezdőlap-vizsgálata nem mutatott igazolt javítási jelet. Csak az ügyfél által kért további fejlesztések egyeztetése javasolt.":audit?(gaps.length?"A főoldal HTML-alapú ellenőrzésében nem volt észlelhető: "+gaps.join(", ")+". A végleges műszaki tartalom egyeztetést igényel.":"A főoldal ellenőrzött HTML-alapjelei észlelhetők; további felmérés javasolt."):"A fejlesztési igények pontosítása az egyeztetés része.";
 const stamp=new Date().toISOString();
 return cleanOfferClient({version:1,id:"LF-"+today().replace(/-/g,"")+"-"+crypto.randomUUID().slice(0,8).toUpperCase(),createdAt:stamp,updatedAt:stamp,state:"draft",issuer:"Cívis Web Stúdió",issuerDetails:"",recipient:r.name,recipientDetails:"",title:"Webes szolgáltatások – árajánlat",intro,items:[...ids].map(id=>({label:AI_SERVICES[id],description:offerScopes[id],quantity:1,unitPrice:null})),taxMode:"unset",vatRate:null,validUntil:"",schedule:"",terms:"",basis:plan.status==="clear"?"manual":a?.serviceIds.length?"ai":audit?"audit":"manual",auditAt:plan.status==="clear"?"":audit?.checkedAt,assessmentAt:plan.status==="clear"?"":a?.createdAt});
}
const money=n=>typeof n==="number"?new Intl.NumberFormat("hu-HU",{style:"currency",currency:"HUF",maximumFractionDigits:0}).format(n):"—";
function offerSummary(o){
 const t=offerTotalsClient(o),d=o.discountPercent??0;
 const line=(label,n,grand=false)=>'<div '+(grand?'class="offer-grand"':'')+'><strong>'+H(label)+'</strong><b>'+H(money(n))+'</b></div>';
 const section=(monthly)=>{const items=o.items.filter(i=>(i.billing==="monthly")===monthly);
 if(!items.length)return "";
 const base=monthly?t.monthlyBase:t.base,off=monthly?t.monthlyDiscount:t.discount,tax=monthly?t.monthlyVat:t.vat,total=monthly?t.monthlyTotal:t.total;
 return '<div class="offer-period"><h4>'+(monthly?"Havi díj · havonta":"Egyszeri díj")+'</h4>'+line(o.taxMode==="net"?"Nettó részösszeg":o.taxMode==="gross"?"Bruttó részösszeg":"Megadott részösszeg",items.some(i=>i.unitPrice!==null&&i.quantity!==null)?base:null)+(d>0?line("Kedvezmény ("+d+"%)",off===null?null:-off):"")+(o.taxMode==="net"?line("ÁFA "+(o.vatRate??"—")+"%",tax):"")+line("Fizetendő összesen"+(monthly?" / hó":""),total,true)+'</div>'
 };
 return '<div class="offer-summary">'+section(false)+section(true)+'</div>'+(!t.complete?'<p class="smallnote">A teljes összeghez add meg minden tétel árát, a kedvezményt és az árkezelést'+(o.taxMode==="net"?" és az ÁFA mértékét":"")+'.</p>':"");
}
const catalogRows=[
 {id:"security",label:"HTTPS és átirányítások"},
 {id:"crawl",label:"Kereső- és AI-robotok hozzáférése"},
 {id:"metadata",label:"Technikai SEO és metaadatok"},
 {id:"schema",label:"Strukturált üzleti adatok (Schema.org)"},
 {id:"content",label:"Tartalom és belső navigáció fejlesztése"},
 {id:"questions",label:"Ügyfélkérdések és válaszok (AEO)"},
 {id:"trust",label:"Kapcsolat és márkaazonosság"},
 {id:"legal",label:"Jogi és adatkezelési információk elérhetősége"},
 ...Object.entries(AI_SERVICES).map(([id,label])=>({id,label})),
 {id:"maintenance",label:"Havi weboldal-karbantartás",monthly:true}
];
const packageRows=[{id:"basic",name:"Alap",levels:["high"],description:"Magas prioritású jelek"},
 {id:"business",name:"Üzleti",levels:["high","normal"],description:"Magas és normál prioritás"},
 {id:"premium",name:"Prémium",levels:["high","normal","optional"],description:"Minden igazolt fejlesztési jel"}];
const catalogPrice=v=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=100000000?v:null;
function cleanCatalog(v){
 const mode=["gross","net","no_vat"].includes(v?.mode)?v.mode:"unset";
 const rate=mode==="net"&&typeof v?.vatRate==="number"&&Number.isFinite(v.vatRate)&&v.vatRate>=0&&v.vatRate<=100?Math.round(v.vatRate*100)/100:null;
 const rates=Object.fromEntries(catalogRows.map(r=>[r.id,catalogPrice(v?.rates?.[r.id])]));
 return {version:1,mode,vatRate:rate,rates};
}
const suggestedRates={security:9900,crawl:12900,metadata:14900,schema:14900,content:19900,questions:12900,trust:9900,legal:7900,verify_presence:4900,website_consult:9900,technical_seo:9900,mobile_check:7900,structured_data:9900,social_preview:7900,https_check:4900,indexing_check:7900,broader_audit:19900,contact_verify:4900,maintenance:9900};
let priceCatalog=cleanCatalog(null),catalogOpen=false,catalogEdit=null,catalogRemote=null,catalogLoading=false,catalogError="";
function showCatalogStatus(){
 if(page==="offers")render();
}
async function refreshCatalog(){
 if(catalogLoading)return;catalogLoading=true;catalogError="";
 try{
  const data=await requestCloud("/api/catalog");
  if(!Number.isSafeInteger(data.revision))throw Error();
  catalogRemote=data;priceCatalog=cleanCatalog(data.draft);
  // An old browser-local catalog is a migration candidate, never automatically saved or published.
  if(!data.draft&&!catalogEdit){const old=cleanCatalog(get("priceCatalog220",null));if(catalogConfigured(old))catalogEdit=old}
 }catch{catalogError="A közös árkatalógus nem elérhető. Ellenőrizd a 004-es SQL-t vagy próbáld újra."}
 finally{catalogLoading=false;showCatalogStatus()}
}
async function catalogChange(action,catalog){
 if(catalogLoading||!catalogRemote||catalogError){toast("Először frissítsd a felhőkapcsolatot.");return}
 catalogLoading=true;
 try{
  const response=await fetch("/api/catalog",{method:"PUT",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,revision:catalogRemote.revision,catalog})});
  const data=await response.json();if(!response.ok){if(response.status===409)catalogError="Mentési ütközés. Exportáld a saját tervezeted, majd frissíts.";throw Error(data.error||"Mentési hiba.")}
  catalogRemote=data;priceCatalog=cleanCatalog(data.draft);catalogEdit=null;
  toast(action==="publish"?"Az árlista közzétéve.":action==="unpublish"?"Nyilvános árlista visszavonva.":"Árkatalógus mentve a Neonba. A nyilvános árlista nem változott.");
 }catch(e){toast(e.message||"Az árkatalógus mentése nem sikerült.")}
 finally{catalogLoading=false;showCatalogStatus()}
}
function readCatalogForm(){
 const rate=$("#catalogVat").value,mode=$("#catalogMode").value;
 return cleanCatalog({mode,vatRate:rate===""?null:Number(rate),rates:Object.fromEntries(A("[data-catalog-id]").map(el=>[el.dataset.catalogId,el.value===""?null:Number(el.value)]))});
}

function catalogConfigured(c=priceCatalog){return c.mode!=="unset"&&(c.mode!=="net"||c.vatRate!==null)}
function catalogMatch(i){
 return catalogRows.find(r=>r.label===i.label&&Boolean(r.monthly)===(i.billing==="monthly")&&(!i.visibilitySource||i.visibilitySource.serviceId===r.id));
}
function catalogFill(o,c=priceCatalog,eligible=o.items){
 if(!catalogConfigured(c)||(c===priceCatalog&&(!catalogRemote||catalogError)))return {count:0,reason:"setup"};
 if(o.taxMode!=="unset"&&(o.taxMode!==c.mode||(c.mode==="net"&&o.vatRate!==c.vatRate)))return {count:0,reason:"tax"};
 if(o.taxMode==="unset"&&o.items.some(i=>i.unitPrice!==null))return {count:0,reason:"tax"};
 const rows=eligible.filter(i=>i.unitPrice===null&&catalogPrice(c.rates[catalogMatch(i)?.id])!==null);
 if(!rows.length)return {count:0,reason:"empty"};
 for(const i of rows)i.unitPrice=c.rates[catalogMatch(i).id];
 o.taxMode=c.mode;o.vatRate=c.vatRate;
 return {count:rows.length,reason:"ok"};
}
function packageItems(plan,id){
 const p=packageRows.find(x=>x.id===id);
 return p&&plan?.status==="ready"?plan.items.filter(i=>p.levels.includes(i.visibilitySource.priority)):[];
}
function catalogPanel(){
 const c=catalogEdit||priceCatalog, count=Object.values(c.rates).filter(x=>x!==null).length;
 return '<section class="card catalog-card"><details id="catalogDetails" '+(catalogOpen?"open":"")+'><summary><strong>Szolgáltatási árkatalógus</strong><span class="tag '+(count?"good":"")+'">'+H(count)+' / '+catalogRows.length+' árazva</span></summary><p class="smallnote">Közös Neon árkatalógus. A mentés csak a belső árakat frissíti; a nyilvános árlista külön közzététellel változik. Üres ár = nincs ár; 0 Ft = díjmentes tétel.</p><p class="smallnote" id="catalogCloudStatus">'+H(catalogLoading?"Felhőkapcsolat folyamatban…":catalogError||(!catalogRemote?"Betöltés…":catalogRemote.published?"Nyilvános árlista közzétéve"+(catalogRemote.hasChanges?" · van közzé nem tett módosítás":""):"Nyilvános árlista nincs közzétéve"))+'</p><p class="smallnote" id="catalogEditStatus">'+(catalogEdit?"Nem mentett árlista-tervezet.":"")+'</p><div class="actions"><button type="button" class="btn small" id="catalogRefresh">Felhőből frissítés</button><button type="button" class="btn small" id="catalogSuggested">Javasolt induló árak betöltése</button><a class="btn small" href="https://civiswebstudio.hu/arak" target="_blank" rel="noopener">Nyilvános árlista</a></div><p class="smallnote">A 19 szolgáltatásra vonatkozik. A START / BUSINESS / DIGITAL PRO csomagok külön maradnak.</p><form id="catalogForm"><div class="formgrid"><div class="field"><label for="catalogMode">Egységes árkezelés</label><select id="catalogMode">'+["unset","gross","net","no_vat"].map((m,n)=>'<option value="'+m+'" '+(m===c.mode?"selected":"")+'>'+["Nincs megadva","Bruttó","Nettó + ÁFA","ÁFA nélküli díj"][n]+'</option>').join("")+'</select></div><div class="field"><label for="catalogVat">ÁFA (%)</label><input id="catalogVat" type="number" min="0" max="100" step="0.01" value="'+H(c.vatRate??"")+'" '+(c.mode==="net"?"required":"disabled")+'></div></div><div class="catalog-list">'+catalogRows.map(r=>'<label class="catalog-row"><span>'+H(r.label)+'<small>'+ (r.monthly?"Havi díj":"Egyszeri díj")+'</small></span><input aria-label="'+H(r.label)+' egységár" type="number" min="0" max="100000000" step="1" data-catalog-id="'+H(r.id)+'" value="'+H(c.rates[r.id]??"")+'" placeholder="Ft"></label>').join("")+'</div><div class="actions"><button class="btn primary" type="submit" '+(catalogLoading||!catalogRemote||catalogError?"disabled":"")+'>Árkatalógus mentése (belső)</button><button type="button" class="btn primary" id="catalogPublish" '+(catalogLoading||!catalogRemote||catalogError||catalogEdit||!catalogConfigured(priceCatalog)||!Object.values(priceCatalog.rates).some(x=>x!==null)?"disabled":"")+'>Közzététel a weboldalon</button><button type="button" class="btn danger" id="catalogUnpublish" '+(catalogLoading||!catalogRemote?.published||catalogError||catalogEdit?"disabled":"")+'>Közzététel visszavonása</button><button type="button" class="btn" id="catalogExport">Árkatalógus export</button><button type="button" class="btn" id="catalogImport">Árkatalógus import</button><input id="catalogFile" type="file" accept=".json,application/json" hidden></div></form></details></section>';
}
function pricingPanel(o,r){
 const plan=visibilityOfferTools.buildVisibilityPlan(r.visibilityAudit,r.website),fresh=!offerDirty&&!cleanOfferClient(r.offer)&&o.basis==="visibility";
 return '<section class="offer-visibility"><h3>Csomagajánló és árazás</h3><p class="smallnote">A csomagok az audit és a mentett árkatalógus alapján készülnek. Nem azonosak a főoldali START / BUSINESS / DIGITAL PRO weboldalcsomagokkal.</p>'+
 (plan.status==="ready"?'<div class="package-grid">'+packageRows.map(p=>{
 const rows=packageItems(plan,p.id),preview={items:rows.map(i=>({...i})),taxMode:"unset",vatRate:null};catalogFill(preview);const total=offerTotalsClient(preview).total;
 return '<div class="package-card"><strong>'+H(p.name)+'</strong><small>'+H(p.description)+'</small><b>'+H(rows.length)+' tétel · '+H(total===null?"Hiányos árazás":money(total))+'</b><button type="button" class="btn small" data-package="'+p.id+'" '+(!rows.length?"disabled":"")+'>'+(fresh?"Csomag kiválasztása":"Hiányzó tételek hozzáadása")+'</button></div>'
 }).join("")+'</div><p class="smallnote">'+(fresh?"Az első, még nem szerkesztett audit-tervezetben a kiválasztott csomag tételei váltják az előnézetet.":"Mentett vagy módosított ajánlatnál csak új tételeket adunk hozzá; a meglévőket nem töröljük.")+'</p>':'<p class="smallnote">Csomagajánlóhoz legalább 80% lefedettségű audit és igazolt fejlesztési jel szükséges.</p>')+
 '<div class="actions"><button class="btn primary small" type="button" id="applyCatalog">Üres árak kitöltése</button><button class="btn small" type="button" id="addMaintenance">+ Havi karbantartás</button></div><p class="smallnote">A már megadott árakat nem írjuk felül. Havi karbantartás csak külön kiválasztásra kerül a tervezetbe.</p></section>';
}
function bindCatalog(){
 const details=$("#catalogDetails");if(!details)return;
 details.addEventListener("toggle",()=>{catalogOpen=details.open});
 const edited=()=>{catalogEdit=readCatalogForm();$("#catalogEditStatus").textContent="Nem mentett árlista-tervezet.";$("#catalogPublish").disabled=true;$("#catalogUnpublish").disabled=true};
 $("#catalogMode").onchange=()=>{const el=$("#catalogVat");el.disabled=$("#catalogMode").value!=="net";el.required=!el.disabled;if(el.disabled)el.value="";edited()};
 $("#catalogVat").addEventListener("input",edited);A("[data-catalog-id]").forEach(el=>el.addEventListener("input",edited));
 $("#catalogForm").onsubmit=e=>{
  e.preventDefault();const c=readCatalogForm();
  if(!catalogConfigured(c)){toast("Válaszd ki az árkezelést és szükség esetén az ÁFA mértékét.");return}
  catalogEdit=c;void catalogChange("save",c);
 };
 $("#catalogSuggested").onclick=()=>{
  if(confirm("Betöltöd a 19 javasolt induló díjat a szerkesztőbe? Ez még nem mentés és nem közzététel.")){catalogEdit=cleanCatalog({...readCatalogForm(),rates:suggestedRates});catalogOpen=true;render()}
 };
 $("#catalogRefresh").onclick=()=>{if(catalogEdit&&!confirm("Elveted a nem mentett árlistamódosításokat? Előtte exportálhatod őket."))return;catalogEdit=null;void refreshCatalog()};
 $("#catalogPublish").onclick=()=>{if(!catalogEdit&&confirm("A legutóbb mentett árakat és az árkezelést nyilvánosan megjeleníted a Cívis Web Stúdió oldalán?"))void catalogChange("publish")};
 $("#catalogUnpublish").onclick=()=>{if(!catalogEdit&&confirm("Visszavonod a nyilvános árlistát? A belső árak és ajánlatok megmaradnak."))void catalogChange("unpublish")};
 $("#catalogExport").onclick=()=>download("LeadFinder-arkatalogus.json",JSON.stringify(catalogEdit||priceCatalog,null,2),"application/json");
 $("#catalogImport").onclick=()=>$("#catalogFile").click();
 $("#catalogFile").onchange=async e=>{
  try{const file=e.target.files[0];if(!file)return;if(file.size>100000)throw Error();const v=JSON.parse(await file.text());
   if(v.version!==1||!v.rates||Object.keys(v.rates).length!==catalogRows.length||!catalogRows.every(r=>Object.hasOwn(v.rates,r.id))||Object.values(v.rates).some(x=>x!==null&&catalogPrice(x)===null))throw Error();
   if(confirm("Betöltöd az importált árakat a szerkesztőbe? A mentett és nyilvános árak még nem változnak.")){catalogEdit=cleanCatalog(v);catalogOpen=true;render();toast("Árkatalógus-tervezet betöltve.")}
  }catch{toast("Az árkatalógus fájl érvénytelen.")}
 };
}

function prepareOffer(r){
 const old=cleanOfferClient(r.offer);
 const draft=old||newOffer(r);
 if(!old&&draft&&!civisQuote(r))catalogFill(draft);
 if(!draft)throw Error("Az ajánlattervezet nem hozható létre.");
 offerLeadId=r.id;offerDraft=draft;offerDirty=false;
}
function openOffer(id){
 const r=leads.find(l=>l.id===id&&!l.demo);if(!r){toast("A vállalkozás nem található a CRM-ben.");return}
 if(offerLeadId!==id||!offerDraft){
  if(offerDirty&&!confirm("A jelenlegi ajánlat nem mentett változtatásai elvesznek. Váltasz?"))return;
  try{prepareOffer(r)}catch(error){console.error("LeadFinder offer preparation",error);toast("Az ajánlat előkészítése nem sikerült. Frissítsd az oldalt.");return}
 }
 if($("#modal")?.open)$("#modal").close();show("offers");
}
function offerField(o,k,label,opt={}){
 const val=o[k]??"",id="offer-"+k;
 return '<div class="field '+(opt.full?"full":"")+'"><label for="'+id+'">'+H(label)+'</label>'+ (opt.area?'<textarea id="'+id+'" data-off-field="'+k+'" rows="'+(opt.rows||3)+'" maxlength="'+opt.max+'">'+H(val)+'</textarea>':'<input id="'+id+'" data-off-field="'+k+'" type="'+(opt.type||"text")+'" '+(opt.max?'maxlength="'+opt.max+'" ':"")+(opt.type==="number"?'min="0" max="100" step="'+(k==="discountPercent"?"1":"0.01")+'" ':"")+(opt.disabled?"disabled ":"")+'value="'+H(val)+'">')+'</div>';
}
const visibilityPriorityNames={high:"Magas",normal:"Normál",optional:"Opcionális"};
function visibilityOfferPanel(o,r){
 const plan=visibilityOfferTools.buildVisibilityPlan(r.visibilityAudit,r.website);
 const stale=o.items.some(i=>visibilityOfferTools.visibilityItemStale(i,plan.audit,r.website));
 const prior=stale?'<div class="info"><strong>Korábbi auditforrás:</strong> legalább egy tétel régebbi vagy másik weboldal vizsgálatából származik. A mentett tételek és áraik változatlanok; véglegesítés előtt ellenőrizd a tartalmat.</div>':"";
 if(plan.status==="missing")return prior+'<div class="offer-visibility"><h3>Cívis auditból ajánlat</h3><p class="smallnote">Futtasd le a lead adatlapján a 23 pontos auditot a javaslatokhoz.</p></div>';
 const meta='<p class="smallnote">'+H(plan.audit.score??"—")+'/100 · '+H(plan.audit.coverage)+'% lefedettség · '+H(dateFmt(plan.audit.analyzedAt))+'</p>';
 if(plan.status==="limited")return prior+'<div class="offer-visibility"><h3>Cívis auditból ajánlat</h3>'+meta+'<p class="smallnote">80% alatti lefedettség: nem generálunk automatikus tételeket. Ismételd meg a vizsgálatot vagy készíts kézi ajánlatot.</p></div>';
 if(plan.status==="clear")return prior+'<div class="offer-visibility"><h3>Cívis auditból ajánlat</h3>'+meta+'<p class="smallnote">Nincs igazolt javítási jel. Nem generálunk indokolatlan fejlesztési tételt.</p></div>';
 const available=visibilityOfferTools.availableVisibilityItems(plan,o.items),room=12-o.items.length;
 return prior+'<section class="offer-visibility" aria-label="Cívis auditból ajánlat"><div class="section-head"><div><h3>Cívis auditból ajánlat</h3>'+meta+'</div><span class="tag good">'+H(plan.items.length)+' javasolt szolgáltatás</span></div><p class="smallnote">Csak a mért hiányossági és javítható jelekből. A nem igazolt jeleket kihagyjuk. A prioritás technikai javaslat, nem üzleti sürgősség vagy garantált eredmény.</p>'+(!available.length?'<p class="smallnote">Minden javasolt szolgáltatás már szerepel az ajánlatban. A tételek szerkeszthetők.</p>':room<=0?'<p class="smallnote">Elérted a 12 tételes korlátot. Távolíts el egy tételt, ha továbbit szeretnél hozzáadni.</p>':'<div class="offer-suggest-list">'+available.map(i=>'<label class="offer-suggest"><input type="checkbox" data-visibility-pick value="'+H(i.visibilitySource.serviceId)+'" checked><span><strong>'+H(i.label)+'</strong><small>'+H(i.signals)+'</small></span><span class="tag '+(i.visibilitySource.priority==="high"?"warn":"")+'">'+H(visibilityPriorityNames[i.visibilitySource.priority])+'</span></label>').join("")+'</div><button class="btn primary small" id="offerAddVisibility" type="button">Kijelölt javaslatok hozzáadása</button><p class="smallnote">A meglévő tételek és árak nem változnak. Ellenőrizd az esetleges tartalmi átfedéseket. Legfeljebb '+H(room)+' új tétel adható hozzá.</p>')+'</section>';
}
function visibilitySourceBadge(item){
 const source=visibilityOfferTools.cleanVisibilitySource(item.visibilitySource);
 return source?'<span class="tag '+(source.priority==="high"?"warn":"good")+'">Cívis · '+H(visibilityPriorityNames[source.priority])+'</span>':"";
}
function offerEditor(o,r){
 const names=["Nincs kiválasztva","Bruttó díj","Nettó díj + megadott ÁFA","ÁFA nélküli megadott díj"];
 const modes=["unset","gross","net","no_vat"];
 return '<section class="card offer-editor"><div class="section-head"><div><h2>'+H(r.name)+' – ajánlat</h2><p class="smallnote">'+H(o.id)+' · '+H(o.basis==="visibility"?"Mentett Cívis AI-elemzés":o.basis==="ai"?"Mentett AI-javaslat":o.basis==="audit"?"Mentett webaudit":"Kézi tervezet")+'</p></div><span class="tag '+(o.state==="draft"?"warn":"good")+'" id="offerState">'+H(offerStateNames[o.state])+'</span></div><p class="smallnote" id="offerDirty">'+(offerDirty?"Mentés szükséges.":cleanOfferClient(r.offer)?.id===o.id?"Mentett változat.":"Előnézet – az ajánlat még nincs elmentve.")+'</p>'+((o.auditAt&&o.auditAt!==r.audit?.checkedAt)||(o.assessmentAt&&o.assessmentAt!==r.aiAssessment?.createdAt)?'<div class="info">A forrásaudit vagy AI-minősítés az ajánlat létrehozása óta megváltozott. Ellenőrizd a szolgáltatások tartalmát.</div>':'')+visibilityOfferPanel(o,r)+pricingPanel(o,r)+'<form id="offerForm"><div class="formgrid">'+offerField(o,"issuer","Ajánlatadó",{max:180})+offerField(o,"recipient","Ajánlat címzettje",{max:250})+offerField(o,"issuerDetails","Ajánlatadó adatai (név, cím, adószám, kapcsolat)",{area:true,max:600})+offerField(o,"recipientDetails","Címzett adatai (ellenőrzés után)",{area:true,max:600})+offerField(o,"title","Ajánlat tárgya",{max:180,full:true})+offerField(o,"intro","Bevezető",{area:true,max:2000,full:true})+'</div><div class="section-head offer-items-head"><h3>Szolgáltatások és díjak</h3><button class="btn small" id="offerAdd" type="button" '+(o.items.length>=12?"disabled":"")+'>+ Tétel hozzáadása</button></div><div class="offer-items">'+o.items.map((i,n)=>'<div class="offer-line"><div class="section-head"><strong>'+H((n+1)+". tétel")+'</strong>'+visibilitySourceBadge(i)+'<button class="btn small danger" type="button" data-offer-remove="'+n+'" aria-label="Tétel törlése">Törlés</button></div><div class="formgrid"><div class="field full"><label>Szolgáltatás</label><input data-item-index="'+n+'" data-item-field="label" maxlength="180" value="'+H(i.label)+'"></div><div class="field full"><label>Vállalt tartalom</label><textarea rows="2" data-item-index="'+n+'" data-item-field="description" maxlength="1000">'+H(i.description)+'</textarea></div><div class="field"><label>Mennyiség</label><input type="number" min="1" max="100" step="1" required data-item-index="'+n+'" data-item-field="quantity" value="'+H(i.quantity??"")+'"></div><div class="field"><label>Egységár (Ft)</label><input type="number" min="0" max="100000000" step="1" placeholder="Add meg az árat" data-item-index="'+n+'" data-item-field="unitPrice" value="'+H(i.unitPrice??"")+'"></div><div class="field"><label>Díj gyakorisága</label><select aria-label="Díj gyakorisága" data-item-index="'+n+'" data-item-field="billing"><option value="once" '+(i.billing!=="monthly"?"selected":"")+'>Egyszeri</option><option value="monthly" '+(i.billing==="monthly"?"selected":"")+'>Havi</option></select></div></div></div>').join("")+'</div><div class="formgrid"><div class="field"><label for="offer-taxMode">Árkezelés</label><select id="offer-taxMode" data-off-field="taxMode">'+modes.map((m,i)=>'<option value="'+m+'" '+(o.taxMode===m?"selected":"")+'>'+H(names[i])+'</option>').join("")+'</select></div>'+offerField(o,"vatRate","ÁFA mértéke (%)",{type:"number",disabled:o.taxMode!=="net"})+offerField({...o,discountPercent:o.discountPercent===undefined?0:o.discountPercent},"discountPercent","Kedvezmény mindkét díjtípusra (%)",{type:"number"})+'</div><div id="offerTotals">'+offerSummary(o)+'</div><div class="formgrid">'+offerField(o,"validUntil","Ajánlat érvényessége",{type:"date"})+offerField(o,"schedule","Ütemezés",{max:500})+offerField(o,"terms","Fizetési és egyéb feltételek",{max:1000,area:true,full:true})+'</div><div class="offer-actions"><button class="btn primary" type="submit">Ajánlat mentése</button><button type="button" class="btn" id="offerReady">Véglegesítés</button><button type="button" class="btn" id="offerPrint">Nyomtatás / PDF</button><button type="button" class="btn" id="offerSent" '+(o.state==="ready"&&!offerDirty?"":"disabled")+'>Kiküldve jelölés</button></div><p class="smallnote">A véglegesítéshez töltsd ki a cégadatokat, az ajánlat tárgyát, az összes szolgáltatás tartalmát és árát, az árkezelést és az érvényességet. A PDF a böngészőből menthető. A rendszer nem küld e-mailt.</p></form></section>';
}
function offersPage(){
 const rows=leads.filter(r=>!r.demo);
 if(rows.length===1&&!offerDirty&&(!offerDraft||offerLeadId!==rows[0].id))prepareOffer(rows[0]);
 const r=rows.find(x=>x.id===offerLeadId),o=r&&offerDraft;
 return title("Ajánlatok","Készíts szerkeszthető fejlesztési ajánlatot a Cívis AI-elemzésből, alap auditból vagy meglévő AI-javaslatból.")+
 catalogPanel()+(o?offerEditor(o,r):rows.length?'<div class="info"><strong>Ajánlat készítése:</strong> válassz egy mentett vállalkozást az alábbi listából. Az auditból előkészített tervezet azonnal szerkeszthető.</div>':"")+'<section class="card results"><div class="results-head"><div><h2>Vállalkozások és ajánlatok</h2><p>Egy szerkeszthető ajánlat lehetséges leadenként.</p></div><span class="tag good">'+rows.filter(r=>cleanOfferClient(r.offer)).length+' mentett ajánlat</span></div>'+(rows.length?'<div class="tablewrap"><table class="table"><thead><tr><th>Vállalkozás</th><th>Alap</th><th>Állapot</th><th>Összeg</th><th>Művelet</th></tr></thead><tbody>'+rows.map(r=>{const a=cleanOfferClient(r.offer);return '<tr><td><strong>'+H(r.name)+'</strong><small class="data-label">'+H(a?.id||r.city||"")+'</small></td><td>'+H(a?a.basis==="visibility"?"Cívis AI-elemzés":a.basis==="ai"?"AI-javaslat":a.basis==="audit"?"Webaudit":"Kézi":civisQuote(r)?"Webes kalkuláció":visibilityOfferTools.buildVisibilityPlan(r.visibilityAudit,r.website).status==="ready"?"Cívis AI-elemzés":cleanAI(r.aiAssessment)?"AI-javaslat":r.audit?"Webaudit":"Kézi")+'</td><td>'+(a?'<span class="tag '+(a.state==="draft"?"warn":"good")+'">'+H(offerStateNames[a.state])+'</span>':'<span class="muted">Nincs ajánlat</span>')+'</td><td>'+H(a&&offerTotalsClient(a).hasOnce!==false?money(offerTotalsClient(a).total):"—")+(a&&offerTotalsClient(a).hasMonthly?'<small class="data-label">'+H(money(offerTotalsClient(a).monthlyTotal))+' / hó</small>':"")+'</td><td><button class="btn small '+(a?"":"primary")+'" data-offer-open="'+H(r.id)+'">'+(a?"Szerkesztés":"Új ajánlat")+'</button></td></tr>'}).join("")+'</tbody></table></div>':'<div class="empty"><b>Nincs mentett vállalkozás</b><p>Először ments egy leadet a CRM-be.</p><button class="btn primary small" data-go="kereses">Vállalkozáskereső</button></div>')+'</section>';
}
function touchOffer(){
 offerDirty=true;offerDraft.state="draft";
 $("#offerDirty").textContent="Nem mentett változtatás.";
 $("#offerState").textContent="Tervezet";$("#offerState").className="tag warn";
 $("#offerSent").disabled=true;
 $("#offerTotals").innerHTML=offerSummary(offerDraft);
}
function storeOffer(state){
 const form=$("#offerForm");if(!form?.reportValidity())return false;
 const r=leads.find(x=>x.id===offerLeadId&&!x.demo);if(!r){toast("A lead már nem elérhető.");return false}
 if(state==="sent"&&(offerDraft.state!=="ready"||offerDirty))return false;
 const o=cleanOfferClient({...offerDraft,updatedAt:new Date().toISOString(),state:state||offerDraft.state});
 if(!o)return false;
 if(state&&state!=="draft"&&(!readyOfferClient(o)||o.validUntil<today())){toast("A véglegesítéshez töltsd ki a szükséges mezőket, és adj meg érvényes lejárati dátumot.");return false}
 r.offer=o;offerDraft=JSON.parse(JSON.stringify(o));offerDirty=false;
 if(state==="sent"&&["Új lead","Kapcsolatfelvétel"].includes(r.status))r.status="Ajánlat";
 save();render();toast(state==="sent"?"Kiküldve jelölés mentve. E-mailt nem küldtünk.":state==="ready"?"Ajánlat véglegesítve.":"Ajánlat mentése elindítva.");return true;
}
function offerDocument(o){
 const draft=o.state==="draft"||!readyOfferClient(o)||o.validUntil<today(),t=offerTotalsClient(o);
 const block=(label,v)=>v?'<div class="quote-block"><h3>'+H(label)+'</h3><p>'+H(v)+'</p></div>':"";
 return '<div class="quote-head"><div><strong>'+H(o.issuer)+'</strong><div>'+H(o.id)+'</div></div><div class="quote-title"><h1>'+ (draft?"Árajánlat – TERVEZET":"Árajánlat")+'</h1><p>Kelt: '+H(o.createdAt.slice(0,10))+' · Érvényes: '+H(o.validUntil||"nincs megadva")+'</p>'+(draft?'<p class="quote-draft">Nem végleges ajánlat.</p>':"")+'</div></div><div class="quote-parties"><div>'+block("Ajánlatadó",o.issuer+"\n"+o.issuerDetails)+'</div><div>'+block("Címzett",o.recipient+"\n"+o.recipientDetails)+'</div></div><h2>'+H(o.title)+'</h2><p class="quote-intro">'+H(o.intro)+'</p><table class="quote-table"><thead><tr><th>Szolgáltatás és tartalom</th><th>Menny.</th><th>Egységár (Ft)</th><th>Összeg (Ft)</th></tr></thead><tbody>'+o.items.map(i=>'<tr><td><strong>'+H(i.label)+'</strong><p>'+H(i.description)+'</p><p>'+ (i.billing==="monthly"?"Havi díj":"Egyszeri díj")+'</p></td><td>'+H(i.quantity??"—")+'</td><td>'+H(money(i.unitPrice))+'</td><td>'+H(money(i.unitPrice===null||i.quantity===null?null:i.unitPrice*i.quantity))+'</td></tr>').join("")+'</tbody></table><div class="quote-totals">'+offerSummary(o)+'</div>'+block("Ütemezés",o.schedule)+block("Fizetési és egyéb feltételek",o.terms);
}
function printOffer(){
 if(!storeOffer())return;
 const prev=$("#offerPrintArea");if(prev)prev.remove();
 const area=document.createElement("section");area.id="offerPrintArea";area.innerHTML=offerDocument(offerDraft);document.body.appendChild(area);document.body.classList.add("printing-offer");
 const cleanup=()=>{area.remove();document.body.classList.remove("printing-offer")};
 window.addEventListener("afterprint",cleanup,{once:true});try{window.print()}catch{cleanup();toast("A nyomtatás nem indítható.")}
}
function bindOffers(){
 A("[data-offer-open]").forEach(el=>el.onclick=()=>openOffer(el.dataset.offerOpen));
 bindCatalog();
 if(!$("#offerForm"))return;
 $("#offerAddVisibility")?.addEventListener("click",()=>{
  const r=leads.find(l=>l.id===offerLeadId&&!l.demo);if(!r)return;
  const plan=visibilityOfferTools.buildVisibilityPlan(r.visibilityAudit,r.website);
  const chosen=new Set(A("[data-visibility-pick]:checked").map(e=>e.value));
  const rows=visibilityOfferTools.availableVisibilityItems(plan,offerDraft.items).filter(i=>chosen.has(i.visibilitySource.serviceId));
  if(!rows.length){toast("Nincs hozzáadható kijelölt javaslat.");return}
  if(rows.length+offerDraft.items.length>12){toast("Legfeljebb 12 ajánlati tétel lehet. Jelölj ki kevesebbet.");return}
  offerDraft.items.push(...rows.map(({label,description,quantity,unitPrice,visibilitySource})=>({label,description,quantity,unitPrice,visibilitySource})));
  catalogFill(offerDraft,priceCatalog,offerDraft.items.slice(-rows.length));
  touchOffer();render();toast(rows.length+" Cívis javaslat hozzáadva. Az árakat add meg és mentsd az ajánlatot.");
 });
 $("#applyCatalog").onclick=()=>{const result=catalogFill(offerDraft);if(result.count){touchOffer();render();toast(result.count+" ár kitöltve.")}else toast(result.reason==="tax"?"Az ajánlat és a katalógus árkezelése nem egyezik. Ellenőrizd az árkezelést.":result.reason==="setup"?"Először állítsd be és mentsd a közös árkatalógust.":"Nincs kitölthető, beárazott üres ár.")};
 $("#addMaintenance").onclick=()=>{
  if(offerDraft.items.length>=12||offerDraft.items.some(i=>i.label==="Havi weboldal-karbantartás")){toast("A karbantartás már szerepel vagy a tételkeret betelt.");return}
  offerDraft.items.push({label:"Havi weboldal-karbantartás",description:"A rendszeres karbantartás pontos feladatai, gyakorisága és időtartama egyeztetendő.",quantity:1,unitPrice:null,billing:"monthly"});
  catalogFill(offerDraft,priceCatalog,offerDraft.items.slice(-1));touchOffer();render();
 };
 A("[data-package]").forEach(el=>el.onclick=()=>{
  const r=leads.find(l=>l.id===offerLeadId&&!l.demo);if(!r)return;
  const plan=visibilityOfferTools.buildVisibilityPlan(r.visibilityAudit,r.website),rows=packageItems(plan,el.dataset.package);
  if(!rows.length)return;
  const fresh=!offerDirty&&!cleanOfferClient(r.offer)&&offerDraft.basis==="visibility";
  const add=fresh?rows:visibilityOfferTools.availableVisibilityItems({...plan,items:rows},offerDraft.items);
  if(!add.length){toast("A csomag tételei már szerepelnek.");return}
  if(!fresh&&offerDraft.items.length+add.length>12){toast("A 12 tételes korlát miatt nem adható hozzá a csomag.");return}
  const items=add.map(({label,description,quantity,unitPrice,visibilitySource})=>({label,description,quantity,unitPrice,visibilitySource}));
  if(fresh){offerDraft.items=items;offerDraft.taxMode="unset";offerDraft.vatRate=null}else offerDraft.items.push(...items);
  catalogFill(offerDraft,priceCatalog,items);touchOffer();render();toast("Csomag tételei előkészítve. Ellenőrizd és mentsd az ajánlatot.");
 });
 const readNumber=el=>el.value===""||!el.validity.valid?null:Number(el.value);
 A("[data-off-field]").forEach(el=>el.addEventListener(el.tagName==="SELECT"?"change":"input",()=>{const k=el.dataset.offField;offerDraft[k]=["vatRate","discountPercent"].includes(k)?readNumber(el):el.value;if(k==="taxMode"){if(el.value!=="net"){offerDraft.vatRate=null;$("#offer-vatRate").value=""}$("#offer-vatRate").disabled=el.value!=="net"}touchOffer()}));
 A("[data-item-field]").forEach(el=>el.addEventListener(el.tagName==="SELECT"?"change":"input",()=>{const i=offerDraft.items[Number(el.dataset.itemIndex)],k=el.dataset.itemField;i[k]=el.type==="number"?readNumber(el):el.value;touchOffer()}));
 $("#offerAdd").onclick=()=>{if(offerDraft.items.length<12){offerDraft.items.push({label:"",description:"",quantity:1,unitPrice:null});touchOffer();render()}};
 A("[data-offer-remove]").forEach(el=>el.onclick=()=>{offerDraft.items.splice(Number(el.dataset.offerRemove),1);touchOffer();render()});
 $("#offerForm").onsubmit=e=>{e.preventDefault();storeOffer()};
 $("#offerReady").onclick=()=>storeOffer("ready");$("#offerSent").onclick=()=>{if(confirm("Már ténylegesen átadtad az ajánlatot az ügyfélnek? A jelölés nem küld e-mailt."))storeOffer("sent")};$("#offerPrint").onclick=printOffer;
}

A(".navbutton").forEach(x=>x.onclick=()=>show(x.dataset.page));$("#menuToggle").onclick=()=>$(".sidebar").classList.toggle("open");window.addEventListener("beforeunload",e=>{if(offerDirty||catalogEdit){e.preventDefault();e.returnValue=""}});window.addEventListener("hashchange",()=>{const p=location.hash.slice(1);if(p!==page&&names[p])show(p)});show(names[location.hash.slice(1)]?location.hash.slice(1):"kereses");

$("#cloudSync")?.addEventListener("click",()=>{toast("Felhőkapcsolat frissítése…");void syncCloud();void refreshCivis(true)});
document.querySelector('form[action="/api/auth/logout"]')?.addEventListener("submit",e=>{
 if(pending.size&&!confirm("Vannak még felhőbe nem mentett módosítások. A kilépés után a helyi tartalékban maradnak. Biztosan kilépsz?")){e.preventDefault();return;}
 if(!pending.size){set("leads",[])}
});
refreshCloudLabel();void syncCloud();void refreshAI();void refreshCivis(true);void refreshCatalog();
window.addEventListener("focus",()=>{if(Date.now()-lastCivisCheck>120000)void refreshCivis(true)});
