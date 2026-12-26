import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {analyzePage,scanWebsite,normalizeInput} from '../app/lib/visibility/civis-engine.mjs';
import {cleanVisibility,CHECKS,CATEGORIES} from '../app/lib/visibility/schema.js';
import {makeVisibilityService} from '../app/lib/visibility/service.js';
import {cleanLead,parseChanges} from '../app/lib/lead-schema.js';
const HOME='https://example.com/';
const html='<!doctype html><html lang="hu"><head><title>Mintavállalkozás – szolgáltatások</title><meta name="description" content="Hosszabb, informatív, próbaként használt meta leírás a helyi vállalkozás szolgáltatásairól és elérhetőségéről."><meta name="viewport" content="width=device-width"><meta property="og:site_name" content="Minta"><link rel="canonical" href="'+HOME+'"><script type="application/ld+json">{"@graph":[{"@type":"Organization"},{"@type":"WebSite"}]}</script></head><body><h1>Mintavállalkozás</h1><h2>Szolgáltatások</h2><p>'+('Érthető tartalom szolgáltatásokról és megoldásokról. '.repeat(40))+'</p><h2>Gyakori kérdések?</h2><p>Válaszok.</p><a href="/szolgaltatas">Szolgáltatás</a><a href="/kapcsolat">Kapcsolat</a></body></html>';
const response=(url,body,contentType,status=200)=>({url,body,headers:{'content-type':contentType},status,bytes:Buffer.byteLength(body),elapsedMs:1});
const page=response(HOME,html,'text/html');
const robots=response(HOME+'robots.txt','User-agent: *\nAllow: /\nSitemap: '+HOME+'sitemap.xml','text/plain');
const sitemap=response(HOME+'sitemap.xml','<?xml version="1.0"?><urlset><url><loc>'+HOME+'</loc></url></urlset>','application/xml');
const raw=analyzePage({page,robots,sitemap,requested:HOME,now:'2026-12-26T17:00:00Z'});
const mockLead={id:'mock-1',name:'Teszt <vállalkozás>',website:HOME,category:'Teszt',status:'Új lead',notes:'Megőrzendő'};
const legacy={version:1,checkedAt:'2026-12-26T17:00:00Z',requestedUrl:HOME,finalUrl:HOME,checks:['https','title','description','viewport','h1','canonical','language','openGraph','jsonLd'].map(id=>({id,pass:true}))};
const request=(data)=>new Request('https://leadfinder.example/api/audit/visibility',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
test('original engine and schema agree: 23 checks, weights, category scores, 99/100',()=>{
 assert.equal(raw.checks.length,23);assert.equal(raw.score,99);assert.equal(raw.coverage,100);
 assert.deepEqual(raw.checks.map(({id,category,title,weight,advice})=>({id,category,title,weight,advice})),CHECKS);
 assert.deepEqual(raw.categories.map(({id,name,weight,description})=>({id,name,weight,description})),CATEGORIES);
 const clean=cleanVisibility(raw,HOME);
 assert.equal(clean.score,raw.score);assert.deepEqual(clean.categories,raw.categories);
 assert.equal(clean.checks.find(c=>c.id==='legal').status,'warn');
});
test('unknowns lower coverage without fabricated failure; complete known scores match engine',()=>{
 const partial=analyzePage({page,robots:null,sitemap:null,requested:HOME});
 const cleaned=cleanVisibility(partial,HOME);assert.equal(cleaned.coverage,72);
 assert.equal(cleaned.score,partial.score);assert.ok(cleaned.checks.some(c=>c.status==='unknown'));
});
test('client supplied score, category weight and advice are rederived; unknown/duplicate IDs rejected',()=>{
 const input=structuredClone(raw);input.score=1;input.coverage=0;input.checks[0].weight=999;input.checks[0].title='fake';input.checks[0].advice='fake';
 const clean=cleanVisibility(input,HOME);assert.equal(clean.score,99);assert.equal(clean.coverage,100);assert.equal(clean.checks[0].weight,4);assert.notEqual(clean.checks[0].advice,'fake');
 input.checks[0].id=input.checks[1].id;assert.equal(cleanVisibility(input,HOME),null);
 assert.equal(cleanVisibility({...raw,engineVersion:'future'},HOME),null);
 assert.equal(cleanVisibility(raw,'https://different.example/'),null);
});
test('existing lead audit stays separate; cloud parser roundtrip; mismatched and demo audit rejected',()=>{
 const lead=cleanLead({...mockLead,audit:legacy,visibilityAudit:raw});
 assert.equal(lead.audit.score,100);assert.equal(lead.visibilityAudit.score,99);assert.equal(lead.notes,mockLead.notes);
 assert.deepEqual(parseChanges({upserts:[lead],deletes:[]}).upserts[0],lead);
 assert.equal(cleanLead({...mockLead,demo:true,visibilityAudit:raw}).visibilityAudit,undefined);
 assert.equal(cleanLead({...mockLead,website:'https://other.example/',visibilityAudit:raw}).visibilityAudit,undefined);
});
test('scanWebsite uses same three resources via synthetic fetcher, normalizes path and strips query',async()=>{
 const paths=[];const actual=await scanWebsite(HOME+'path?private=ignored',async u=>{paths.push(u);return [page,robots,sitemap].find(r=>r.url===u)});
 assert.deepEqual(paths,[HOME,HOME+'robots.txt',HOME+'sitemap.xml']);assert.equal(actual.score,99);
 for(const invalid of ['localhost','http://127.0.0.1','http://[::1]','file:///tmp/test','https://example.com:8443','https://user:pass@example.com','http://169.254.169.254','http://foo.internal'])assert.throws(()=>normalizeInput(invalid));
});
test('authenticated adapter service: good, invalid, rate limited, disabled, oversize and failure',async()=>{
 let calls=0,t=0;
 const run=makeVisibilityService({scan:async url=>{calls++;assert.equal(url,HOME);return raw},now:()=>t,enabled:()=>true});
 let res=await run(request({url:HOME+'path'}));assert.equal(res.status,200);assert.equal(res.body.visibilityAudit.score,99);
 assert.equal((await run(request({url:HOME}))).status,429);
 assert.equal((await run(request({url:'http://127.0.0.1'}))).status,400);
 assert.equal((await run(request({url:'x'.repeat(2200)}))).status,413);
 t+=3000;assert.equal((await run(request({url:HOME}))).status,200);assert.equal(calls,2);
 assert.equal((await makeVisibilityService({enabled:()=>false})(request({url:HOME}))).status,503);
 assert.equal((await makeVisibilityService({scan:async()=>{throw Error('secret internal diagnostic')},enabled:()=>true})(request({url:HOME}))).status,502);
});
test('browser code renders both independent scores, uncertainty and escaped evidence',()=>{
 const source=readFileSync(new URL('../public/leadfinder-1.6.1.js',import.meta.url),'utf8');
 const schema=readFileSync(new URL('../app/lib/visibility/schema.js',import.meta.url),'utf8').replaceAll('export ','');
 assert.ok(source.includes(schema));
 const bootstrap=source.lastIndexOf('\nA(".navbutton").forEach(x=>x.onclick');assert.ok(bootstrap>0);
 const input=structuredClone(raw);input.checks[0].evidence='<script>alert(1)</script>';
 const lead=cleanLead({...mockLead,audit:legacy,visibilityAudit:input});
 const context=vm.createContext({localStorage:{getItem:key=>key==='leadfinder.leads'?JSON.stringify([lead]):null,setItem(){}},URL,crypto:{randomUUID},setTimeout,clearTimeout,console});
 vm.runInContext(source.slice(0,bootstrap),context);
 const view=vm.runInContext('auditView()',context),panel=vm.runInContext('visibilityPanel(leads[0].visibilityAudit,leads[0].website)',context);
 assert.ok(view.includes('Alap (9)')&&view.includes('Cívis (23)')&&view.includes('100/100')&&view.includes('99/100'));
 assert.ok(panel.includes('23 ellenőrzés')&&panel.includes('Javítható')&&panel.includes('&lt;script&gt;')&&!panel.includes('<script>'));
 const partial=analyzePage({page,robots:null,sitemap:null,requested:HOME});
 context.partial=partial;
 assert.ok(vm.runInContext('visibilityPanel(partial)',context).includes('Korlátozott lefedettség'));
});
