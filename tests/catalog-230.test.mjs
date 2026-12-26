import test from "node:test";
import assert from "node:assert/strict";
import {ROWS,validateCatalog,validateChange,adminCatalog,publicCatalog,changeCatalog,readCatalog} from "../app/lib/catalog.js";
import {readFileSync} from "node:fs";
const full={version:1,mode:"net",vatRate:27,rates:Object.fromEntries(ROWS.map(r=>[r.id,r.id==="schema"?14900:r.id==="maintenance"?9900:null]))};
test("19 fixed rows, strict bounded integer prices and explicit tax choice",()=>{
 assert.equal(ROWS.length,19);assert.equal(new Set(ROWS.map(r=>r.id)).size,19);
 assert.deepEqual(validateCatalog(full),full);
 for(const v of [{...full,mode:"unset"},{...full,vatRate:null},{...full,vatRate:27.123},{...full,rates:{...full.rates,schema:-1}},{...full,rates:{...full.rates,private:"secret"}}])assert.equal(validateCatalog(v),null);
 assert.equal(validateCatalog({...full,mode:"gross"}).vatRate,null);
 assert.equal(validateChange({action:"save",revision:0,catalog:full}).catalog.rates.schema,14900);
 assert.equal(validateChange({action:"publish",revision:-1}),null);
});
test("public response reveals only published fixed labels, counts and correct payable values",()=>{
 const row={revision:2,draft:{...full,rates:{...full.rates,schema:99999}},published:full,published_at:"2026-12-26T10:00:00Z",secret:"NEVER_EXPOSE"};
 const p=publicCatalog(row);assert.equal(p.services.length,2);assert.equal(p.services.find(r=>r.id==="schema").payable,18923);
 assert.equal(p.services.find(r=>r.id==="maintenance").payable,12573);
 assert.equal(p.services.find(r=>r.id==="maintenance").monthly,true);
 assert.ok(!JSON.stringify(p).includes("99999"));assert.ok(!JSON.stringify(p).includes("NEVER_EXPOSE"));assert.equal(p.revision,undefined);
 assert.deepEqual(publicCatalog({draft:full,published:null}),{published:false,services:[]});
 assert.equal(publicCatalog({...row,published:{...full,mode:"no_vat"}}).services[0].payable,14900);
});
test("save, publish, conflict, unpublish and republish simulated SQL boundaries",async()=>{
 let row={revision:0,draft:null,published:null,published_at:null};
 const sql=async(q,...v)=>{
  const t=q.join("?");
  if(t.startsWith("SELECT"))return [structuredClone(row)];
  const rev=v.at(-1);if(row.revision!==rev)return [];
  if(t.includes("SET draft="))row.draft=JSON.parse(v[0]);
  else if(t.includes("SET published=draft")){row.published=structuredClone(row.draft);row.published_at="2026-12-26T10:00:00Z"}
  else if(t.includes("SET published=NULL")){row.published=null;row.published_at=null}
  row.revision++;return [structuredClone(row)];
 };
 assert.equal((await changeCatalog(sql,{action:"publish",revision:0})).status,422);
 assert.equal((await changeCatalog(sql,{action:"save",revision:0,catalog:full})).status,200);
 assert.equal(publicCatalog(row).published,false);
 assert.equal((await changeCatalog(sql,{action:"publish",revision:0})).status,409);
 assert.equal((await changeCatalog(sql,{action:"publish",revision:1})).status,200);
 assert.equal(publicCatalog(row).published,true);
 const edited={...full,rates:{...full.rates,schema:15900}};
 assert.equal((await changeCatalog(sql,{action:"save",revision:2,catalog:edited})).data.hasChanges,true);
 assert.equal(publicCatalog(row).services[0].price,14900);
 assert.equal((await changeCatalog(sql,{action:"unpublish",revision:3})).status,200);
 assert.equal(publicCatalog(row).published,false);assert.equal(adminCatalog(await readCatalog(sql)).draft.rates.schema,15900);
});
test("route has authorization and public query cannot read private draft or leads",()=>{
 const admin=readFileSync(new URL("../app/api/catalog/route.js",import.meta.url),"utf8"),pub=readFileSync(new URL("../app/api/public-prices/route.js",import.meta.url),"utf8");
 assert.match(admin,/authorize\(req,true\)/);assert.match(admin,/authorize\(req\)/);
 assert.match(pub,/SELECT published,published_at FROM leadfinder_price_catalog/);assert.doesNotMatch(pub,/leadfinder_leads|SELECT draft|PUT\(/);
});
