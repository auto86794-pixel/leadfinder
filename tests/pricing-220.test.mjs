import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {cleanOffer,offerTotals,readyOffer} from '../app/lib/offer-schema.js';
import {cleanLead,parseChanges} from '../app/lib/lead-schema.js';
const source=readFileSync(new URL('../public/leadfinder-1.6.1.js',import.meta.url),'utf8');
const ctx=vm.createContext({localStorage:{getItem:()=>null,setItem(){}},URL,crypto:{randomUUID},setTimeout,clearTimeout,console});
vm.runInContext(source.slice(0,source.lastIndexOf('\nA(".navbutton").forEach(x=>x.onclick')),ctx);
const run=(s)=>vm.runInContext(s,ctx);
const plain=x=>JSON.parse(JSON.stringify(x));
const stamp='2026-12-26T12:00:00Z';
const quote={version:1,id:'LF-20261226-ABCDEF12',createdAt:stamp,updatedAt:stamp,state:'ready',issuer:'Studio',issuerDetails:'Test',recipient:'Test',title:'Teszt',items:[{label:'SEO',description:'Teszt',quantity:1,unitPrice:10000},{label:'Karbantartás',description:'Teszt',quantity:2,unitPrice:5000,billing:'monthly'}],taxMode:'net',vatRate:27,validUntil:'2027-01-15',discountPercent:10};
test('discount and VAT separately on one-time and monthly fees, server/client parity',()=>{
 const o=cleanOffer(quote),t=offerTotals(o);assert.equal(t.total,11430);assert.equal(t.monthlyTotal,11430);assert.equal(t.discount,1000);assert.equal(t.monthlyDiscount,1000);assert.equal(t.vat,2430);assert.equal(t.complete,true);
 assert.deepEqual(plain(run('offerTotalsClient(cleanOfferClient('+JSON.stringify(quote)+'))')),t);
 const parsed=parseChanges({upserts:[{id:'p-test',name:'Teszt',offer:quote}],deletes:[]});assert.equal(parsed.upserts[0].offer.items[1].billing,'monthly');assert.equal(parsed.upserts[0].offer.discountPercent,10);
});
test('invalid discount or missing monthly amount prevents finalization, explicit zero valid',()=>{
 for(const discountPercent of [-1,101,2.5,null,'10']){const o=cleanOffer({...quote,discountPercent});assert.equal(readyOffer(o),false);assert.equal(offerTotals(o).complete,false)}
 const o=cleanOffer({...quote,items:[quote.items[0],{...quote.items[1],unitPrice:null}]});assert.equal(readyOffer(o),false);assert.equal(offerTotals(o).monthlyTotal,null);
 assert.equal(offerTotals(cleanOffer({...quote,discountPercent:100})).total,0);
});
test('pricing only fills matching empty items, preserves prices and rejects mismatched tax basis',()=>{
 const result=plain(run(`(()=>{const c=cleanCatalog({mode:"gross",rates:{schema:20000,crawl:9000,maintenance:5000}});const o={taxMode:"gross",items:[{label:"Strukturált üzleti adatok (Schema.org)",unitPrice:null},{label:"Kereső- és AI-robotok hozzáférése",unitPrice:100},{label:"Havi weboldal-karbantartás",billing:"monthly",unitPrice:null},{label:"Egyéb",unitPrice:null}]};const a=catalogFill(o,c);const mismatch=catalogFill({...o,taxMode:"net",vatRate:27},c);return {a,o,mismatch}})()`));
 assert.equal(result.a.count,2);assert.deepEqual(result.o.items.map(i=>i.unitPrice),[20000,100,5000,null]);assert.equal(result.mismatch.reason,'tax');
 assert.equal(run('catalogFill({taxMode:"unset",items:[{unitPrice:100}]},cleanCatalog({mode:"gross",rates:{schema:10}})).reason'),'tax');
});
test('packages only include valid priority levels, no inventing services; untaxed catalog cannot fill',()=>{
 const counts=plain(run(`(()=>{const plan={status:"ready",items:["high","normal","optional"].map(priority=>({visibilitySource:{priority}}))};return packageRows.map(p=>packageItems(plan,p.id).length)})()`));assert.deepEqual(counts,[1,2,3]);assert.equal(run('packageItems({status:"limited",items:[1]},"premium").length'),0);
 assert.equal(run('catalogFill({taxMode:"unset",items:[]},cleanCatalog({mode:"net",rates:{schema:1}})).reason'),'setup');
});
test('PDF shows separate monthly and once totals and discount, old offer schema remains compatible',()=>{
 const html=run('offerDocument(cleanOfferClient('+JSON.stringify(quote)+'))');assert.match(html,/Havi díj/);assert.match(html,/Egyszeri díj/);assert.match(html,/Kedvezmény/);assert.match(html,/\/ hó/);
 const legacy={...quote,items:[quote.items[0]]};delete legacy.discountPercent;assert.equal(cleanLead({id:"old",name:"Test",offer:legacy}).offer.discountPercent,undefined);
});
