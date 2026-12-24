import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {mapCivisRecord,parseCivisPage,fetchCivisPage,importPage,readState,advanceState,CIVIS_SOURCE} from '../app/lib/civis-sync.js';
const id='441b110b-79e7-4e88-9a9c-adb61e484a82',at='2026-12-24T12:00:00.123456Z';
const notes='Csomag: BUSINESS\nKiegészítők: 1 további oldal\nBecsült egyszeri fejlesztési díj: 97\u00a0800 Ft\nHavi karbantartás: Alap karbantartás (4\u00a0900 Ft/hó)\nAz árkalkuláció tájékoztató jellegű; nem végleges ajánlat.';
const record={id,createdAt:at,name:'Minta Ügyfél',company:'Minta Vállalkozás',email:'minta@example.invalid',phone:'',projectType:'Új weboldal',notes,activity:'Könyvelés',goal:'Új ügyfelek szerzése',features:'Képgaléria',timing:'Minél hamarabb',websiteStatus:'Nincs még weboldalam',consent:true};
test('mapped contact preserves quote and exact original ID, no invented website',()=>{
 const mapped=mapCivisRecord(record);assert.equal(mapped.lead.id,'civis-'+id);assert.equal(mapped.lead.name,'Minta Vállalkozás');assert.equal(mapped.lead.source,CIVIS_SOURCE);assert.equal(mapped.lead.website,'');assert.equal(mapped.lead.email,'minta@example.invalid');assert.ok(mapped.lead.notes.startsWith(notes));assert.ok(mapped.lead.notes.includes('Kapcsolattartó: Minta Ügyfél'));assert.equal(mapped.lead.status,'Új lead');assert.equal(mapped.lead.priority,'Magas');assert.equal(mapped.createdAt,at);assert.equal(mapCivisRecord({...record,consent:false}),null);assert.equal(mapCivisRecord({...record,id:'invalid'}),null);
});
test('strict ordered pagination, including microseconds',()=>{
 const second={...record,id:'f41b110b-79e7-4e88-9a9c-adb61e484a82',createdAt:'2026-12-24T12:00:00.123457Z'};
 const page=parseCivisPage({version:1,records:[record,second],hasMore:false},null);assert.equal(page.after.at,second.createdAt);assert.equal(page.after.id,second.id);
 assert.throws(()=>parseCivisPage({version:1,records:[record,record],hasMore:false},null),/invalid_order/);assert.throws(()=>parseCivisPage({version:1,records:[record],hasMore:false},{at,id}),/invalid_order/);
 assert.throws(()=>parseCivisPage({version:1,records:[],hasMore:true},null),/invalid_source/);
});
test('server-to-server request uses token, pinned URL, rejects redirect, no cache',async()=>{
 const token='a'.repeat(64);let seen;
 const page=await fetchCivisPage(null,token,async(url,opt)=>{seen={url,opt};return Response.json({version:1,records:[record],hasMore:false})});
 assert.equal(seen.url,'https://civiswebstudio.hu/api/leadfinder-sync');assert.equal(seen.opt.headers.Authorization,'Bearer '+token);assert.equal(seen.opt.redirect,'error');assert.equal(seen.opt.cache,'no-store');assert.equal(page.records.length,1);
 await assert.rejects(fetchCivisPage(null,'short',()=>{throw Error('must not fetch')}),/unconfigured/);
 await assert.rejects(fetchCivisPage(null,token,()=>new Response('denied',{status:401})),/source_unavailable/);
});
test('import query claims receipts and only inserts new IDs atomically, cursor monotone',async()=>{
 const statements=[],page=parseCivisPage({version:1,records:[record],hasMore:false},null);
 const sql=async(strings,...args)=>{statements.push({text:strings.join('?'),args});return [{imported:1}]};
 assert.equal(await importPage(sql,page),1);assert.match(statements[0].text,/INSERT INTO leadfinder_civis_imports/);assert.match(statements[0].text,/ON CONFLICT\(source_id\) DO NOTHING RETURNING source_id/);assert.match(statements[0].text,/JOIN claimed/);assert.match(statements[0].text,/ON CONFLICT\(id\) DO NOTHING/);assert.equal(JSON.parse(statements[0].args[0])[0].sourceId,id);
 await advanceState(sql,page.after);assert.match(statements[1].text,/EXCLUDED.cursor_at,EXCLUDED.cursor_id\)>\(leadfinder_civis_sync.cursor_at,leadfinder_civis_sync.cursor_id\)/);assert.equal(statements[1].args[0],at);
 assert.deepEqual(await readState(async()=>[]),{active:false,after:null,lastSync:null});
});
test('incoming CRM panel and editable estimate, one-time amount excludes monthly fee',()=>{
 const source=readFileSync(new URL('../public/leadfinder-1.6.1.js',import.meta.url),'utf8'),end=source.lastIndexOf('\nA(".navbutton").forEach(x=>x.onclick');
 const mapped=mapCivisRecord(record).lead,context=vm.createContext({localStorage:{getItem:key=>key==='leadfinder.leads'?JSON.stringify([mapped]):null,setItem(){}},URL,crypto:{randomUUID},setTimeout,clearTimeout,console});
 vm.runInContext(source.slice(0,end),context);
 assert.match(vm.runInContext('crmPage()',context),/Cívis Web Stúdió · beérkező ajánlatkérések/);
 assert.match(vm.runInContext('crmPage()',context),/Kapcsolat aktiválása/);
 const draft=vm.runInContext('newOffer(leads[0])',context);assert.equal(draft.state,'draft');assert.equal(draft.taxMode,'unset');assert.equal(draft.items[0].unitPrice,89900);assert.equal(draft.items[1].unitPrice,7900);assert.equal(draft.items.reduce((a,x)=>a+x.unitPrice*x.quantity,0),97800);assert.match(draft.intro,/4900|4\u00a0900/);assert.equal(vm.runInContext('offerTotalsClient(newOffer(leads[0])).total',context),null);assert.equal(vm.runInContext('leads[0].offer',context),undefined);
});
