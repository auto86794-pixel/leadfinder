import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {analyzeHtml} from "../app/lib/audit-checks.js";
import {cleanLead} from "../app/lib/lead-schema.js";
const source=readFileSync(new URL("../public/leadfinder-1.6.1.js",import.meta.url),"utf8");
const bootstrap=source.lastIndexOf('\nA(".navbutton").forEach(x=>x.onclick');
const sample={id:"test-1",name:"Teszt <vállalkozás>",category:"Teszt",city:"Debrecen",website:"https://example.com/",nextContact:"2000-01-01",priority:"Magas",status:"Új lead",contactMethod:"Telefon",nextAction:"Visszahívás",lastContact:"1999-12-30",source:"Kézi rögzítés"};
test("follow-up and audit pages render real state, escaping business content",()=>{
 assert.ok(bootstrap>0);
 const audit={version:1,checkedAt:"2026-12-24T12:00:00Z",requestedUrl:"https://example.com/",finalUrl:"https://example.com/",httpStatus:200,elapsedMs:32,bytes:100,...analyzeHtml("<html><title>Test</title><body><h1>Test</h1></body></html>","https://example.com/")};
 const lead=cleanLead({...sample,audit});
 assert.equal(lead.priority,"Magas");assert.equal(lead.nextContact,"2000-01-01");assert.equal(lead.audit.score,40);
 const context=vm.createContext({localStorage:{getItem:key=>key==="leadfinder.leads"?JSON.stringify([lead]):null,setItem(){}},URL,crypto:{randomUUID},setTimeout,clearTimeout,console});
 vm.runInContext(source.slice(0,bootstrap),context);
 const follow=vm.runInContext("followupsPage()",context),web=vm.runInContext("auditView()",context),panel=vm.runInContext("auditPanel(leads[0].audit)",context);
 assert.ok(follow.includes("Lejárt"));assert.ok(follow.includes("2000-01-01"));assert.ok(follow.includes("Visszahívás"));assert.ok(follow.includes("Teszt &lt;vállalkozás&gt;"));
 assert.ok(web.includes("40/100"));assert.ok(panel.includes("Meta leírás"));assert.ok(panel.includes("Nem észlelve"));assert.ok(panel.includes("On-page SEO"));
});
test("AI module renders without key, escapes model output and shows saved evidence",()=>{
 const a={version:1,model:"gpt-6-luna",createdAt:"2026-12-24T12:00:00Z",ranking:"Ellenőrzendő",evidence:["website_unlisted","contact_unlisted","audit_missing"],serviceIds:["verify_presence"],summary:"<script>alert(1)</script>",nextStep:"Kézi vizsgálat."};
 const lead=cleanLead({...sample,website:"",aiAssessment:a});
 const context=vm.createContext({localStorage:{getItem:key=>key==="leadfinder.leads"?JSON.stringify([lead]):null,setItem(){}},URL,crypto:{randomUUID},setTimeout,clearTimeout,console});
 vm.runInContext(source.slice(0,bootstrap),context);
 const view=vm.runInContext("aiView()",context),panel=vm.runInContext("aiPanel(leads[0])",context),search=vm.runInContext("searchPage()",context);
 assert.ok(view.includes("OPENAI_API_KEY"));assert.ok(view.includes("Ellenőrzendő"));assert.ok(panel.includes("&lt;script&gt;"));assert.ok(!panel.includes("<script>"));assert.ok(panel.includes("Weboldal és vállalkozási jelenlét"));assert.ok(search.includes("id=\"aiInterpret\" disabled"));
});
test("AI web search has explicit paid action, visible sources, and candidate labels",()=>{
 const context=vm.createContext({localStorage:{getItem:()=>null,setItem(){}},URL,crypto:{randomUUID},setTimeout,clearTimeout,console});
 vm.runInContext(source.slice(0,bootstrap),context);
 let view=vm.runInContext("searchPage()",context);
 assert.ok(view.includes("AI webes keresés indítása"));assert.ok(view.includes("fizetős API"));assert.ok(view.includes("OSM keresés"));assert.ok(view.includes('id="webSearch" disabled'));
 const rows=vm.runInContext('resultRows([{id:"web-1",name:"Teszt",city:"Debrecen",category:"Autókereskedés",website:"https://example.com",source:"AI webkeresés",sourceUrl:"https://example.org",sourceTitle:"<script>test</script>"}])',context);
 assert.ok(rows.includes("AI forrás"));assert.ok(rows.includes("Weboldaljelölt"));assert.ok(rows.includes("Ellenőrzendő"));assert.ok(rows.includes("&lt;script&gt;"));assert.ok(!rows.includes("<script>"));
});
test("offer draft uses real measured audit gaps; no fabricated prices; print escapes content",()=>{
 const audit={version:1,checkedAt:"2026-12-24T12:00:00Z",requestedUrl:"https://example.com/",finalUrl:"https://example.com/",httpStatus:200,elapsedMs:32,bytes:100,...analyzeHtml("<html><title>Test</title><body><h1>Test</h1></body></html>","https://example.com/")};
 const lead=cleanLead({...sample,audit});
 const context=vm.createContext({localStorage:{getItem:key=>key==="leadfinder.leads"?JSON.stringify([lead]):null,setItem(){}},URL,crypto:{randomUUID},setTimeout,clearTimeout,console});
 vm.runInContext(source.slice(0,bootstrap),context);
 const draft=vm.runInContext("offerLeadId=leads[0].id;offerDraft=newOffer(leads[0]);offerDraft",context);
 assert.equal(draft.basis,"audit");assert.equal(draft.taxMode,"unset");assert.ok(draft.items.length>0);assert.ok(draft.items.every(i=>i.unitPrice===null));
 assert.ok(draft.intro.includes("Meta leírás"));
 assert.equal(vm.runInContext("offerTotalsClient(offerDraft).total",context),null);
 const view=vm.runInContext("offersPage()",context);assert.ok(view.includes("Ajánlat mentése"));assert.ok(view.includes("Add meg az árat"));assert.ok(view.includes("Nyomtatás / PDF"));
 const printed=vm.runInContext("offerDraft.recipient='<script>bad</script>';offerDocument(offerDraft)",context);
 assert.ok(printed.includes("TERVEZET"));assert.ok(printed.includes("&lt;script&gt;"));assert.ok(!printed.includes("<script>"));
});

// Exercise the same show -> render -> bind -> click chain as the deployed UI
// with DOM-parsed HTML, without making real API calls or using customer data.
test("CRM direct offer button and single-lead Offers menu open a prefilled editor without saving",async()=>{
 const {load}=await import("cheerio");
 const audit={version:1,checkedAt:"2026-12-24T12:00:00Z",requestedUrl:"https://example.com/",finalUrl:"https://example.com/",httpStatus:200,elapsedMs:32,bytes:100,...analyzeHtml("<html><title>Test</title><body><h1>Test</h1></body></html>","https://example.com/")};
 const lead=cleanLead({...sample,audit});
 const html='<aside class="sidebar"><button class="navbutton" data-page="crm">CRM</button><button class="navbutton" data-page="offers">Ajánlatok</button><span id="navcount"></span></aside><div id="crumb"></div><div id="app"></div><dialog id="modal"></dialog>';
 const dom=load(html),wrappers=new WeakMap(),renderErrors=[];
 function wrap(node){
  if(wrappers.has(node))return wrappers.get(node);
  const el=dom(node),data={};
  for(const [k,v] of Object.entries(node.attribs||{}))if(k.startsWith("data-"))data[k.slice(5).replace(/-([a-z])/g,(_,a)=>a.toUpperCase())]=v;
  const obj={dataset:data,tagName:(node.tagName||node.name||"").toUpperCase(),classList:{toggle(){},remove(){}},addEventListener(){},open:false,close(){},get innerHTML(){return el.html()},set innerHTML(v){el.html(v)},get textContent(){return el.text()},set textContent(v){el.text(v)}};
  wrappers.set(node,obj);return obj
 }
 const document={querySelector:s=>{const n=dom(s).get(0);return n?wrap(n):null},querySelectorAll:s=>dom(s).toArray().map(wrap)};
 const context=vm.createContext({document,location:{hash:""},localStorage:{getItem:key=>key==="leadfinder.leads"?JSON.stringify([lead]):null,setItem(){}},URL,crypto:{randomUUID},setTimeout,clearTimeout,console:{...console,error:(...v)=>renderErrors.push(v)},confirm:()=>true});
 vm.runInContext(source.slice(0,bootstrap),context);
 vm.runInContext('show("crm")',context);
 assert.equal(dom('#crmTable [data-offer-open]').length,1);
 assert.equal(dom('#crmTable [data-offer-open]').text(),"Ajánlat készítése");
 document.querySelector('#crmTable [data-offer-open]').onclick();
 assert.equal(dom('#offerForm').length,1);
 assert.match(dom("#app").text(),/Mentett webaudit/);
 assert.equal(dom("#offer-recipient").val(),lead.name);
 assert.ok(dom('[data-item-field="unitPrice"]').toArray().every(n=>dom(n).val()===""));
 assert.equal(vm.runInContext("leads[0].offer",context),undefined);
 vm.runInContext('offerLeadId="";offerDraft=null;offerDirty=false;show("offers")',context);
 assert.equal(dom('#offerForm').length,1);
 assert.equal(vm.runInContext("leads[0].offer",context),undefined);
 assert.equal(renderErrors.length,0,JSON.stringify(renderErrors));
 vm.runInContext('offerDraft=null;offerLeadId="";leads.push({...leads[0],id:"test-2",name:"Másik cég"});show("offers")',context);
 assert.equal(dom('#offerForm').length,0);
 assert.equal(dom('[data-offer-open]').length,2);
 document.querySelector('[data-offer-open="test-2"]').onclick();
 assert.equal(dom("#offer-recipient").val(),"Másik cég");
 assert.equal(renderErrors.length,0,JSON.stringify(renderErrors));
});
