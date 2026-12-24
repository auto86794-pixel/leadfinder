import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {analyzeHtml} from "../app/lib/audit-checks.js";
import {cleanLead} from "../app/lib/lead-schema.js";
const source=readFileSync(new URL("../public/leadfinder.js",import.meta.url),"utf8");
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
