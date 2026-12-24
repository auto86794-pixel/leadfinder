import test from "node:test";
import assert from "node:assert/strict";
import {cleanOffer,offerTotals,readyOffer} from "../app/lib/offer-schema.js";
import {cleanLead} from "../app/lib/lead-schema.js";
const fixture={version:1,id:"LF-20261224-ABCDEF12",createdAt:"2026-12-24T12:00:00Z",updatedAt:"2026-12-24T12:00:00Z",state:"ready",issuer:"Cívis Web Stúdió",issuerDetails:"Teszt ajánlatadó",recipient:"Teszt cég",title:"Weboldal",items:[{label:"SEO",description:"Meta adatok",quantity:2,unitPrice:100000}],taxMode:"net",vatRate:27,validUntil:"2027-01-15",basis:"audit"};
test("unknown prices and tax mode do not produce payable totals or finalized offers",()=>{
 for(const data of [{items:[{label:"SEO",description:"Audit",quantity:1,unitPrice:null}]},{taxMode:"unset"},{vatRate:null},{items:[{label:"SEO",description:"Audit",quantity:null,unitPrice:1}]}]){
 const o=cleanOffer({...fixture,...data});assert.equal(o.state,"draft");assert.equal(offerTotals(o).total,null);assert.equal(readyOffer(o),false)
 }
});
test("net, gross and specified no-VAT pricing are calculated separately",()=>{
 const o=cleanOffer(fixture);assert.equal(o.state,"ready");assert.deepEqual(offerTotals(o),{base:200000,vat:54000,total:254000,complete:true});
 for(const taxMode of ["gross","no_vat"]){const q=cleanOffer({...fixture,taxMode});assert.equal(q.vatRate,null);assert.equal(offerTotals(q).total,200000);assert.equal(offerTotals(q).vat,null)}
});
test("invalid prices cannot become zero or finalized",()=>{
 for(const unitPrice of [-1,0.5,"1000",100000001]){const o=cleanOffer({...fixture,items:[{...fixture.items[0],unitPrice}]});assert.equal(o.items[0].unitPrice,null);assert.equal(o.state,"draft")}
 assert.equal(cleanOffer({...fixture,id:"fake"}),null);
 assert.equal(offerTotals(cleanOffer({...fixture,items:[{...fixture.items[0],unitPrice:0}]})).total,0)
});
test("offer persists through lead schema, except demo data",()=>{
 const l={id:"test-1",name:"Teszt",source:"Kézi rögzítés",offer:fixture};
 assert.equal(cleanLead(l).offer.id,fixture.id);assert.equal(offerTotals(cleanLead(l).offer).total,254000);
 assert.equal(cleanLead({...l,demo:true}).offer,undefined);
});
