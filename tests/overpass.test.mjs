import test from "node:test";
import assert from "node:assert/strict";
import {PROVIDERS,buildQuery,sanitizeElements,searchOverpass,sourceMessage} from "../app/lib/overpass.js";
const city="Debrecen",category="Autókereskedés";
const record={type:"node",id:1234,lat:47.53,lon:21.62,tags:{name:"Minta (teszt)",website:"https://example.com/",irrelevant:"do not propagate"}};
const good=()=>Response.json({elements:[record],osm3s:{timestamp_osm_base:"2026-12-24T11:00:00Z"}});
test("bounded bbox query and geographic filter preserve requested radius",()=>{
 const q=buildQuery(city,category);assert.match(q,/\[timeout:8\]/);assert.match(q,/\[maxsize:134217728\]/);assert.match(q,/nwr\["shop"="car"\]\["name"\]\(/);assert.match(q,/out center 250/);
 const items=sanitizeElements([record,{...record,id:4444,lat:48.2},{...record,id:-1},{...record,tags:{name:""}}],city);
 assert.equal(items.length,1);assert.equal(items[0].tags.name,record.tags.name);assert.equal(items[0].tags.irrelevant,undefined);
});
test("primary success uses POST once and records source and timestamp",async()=>{
 const seen=[];const data=await searchOverpass(city,category,{fetchImpl:async(url,options)=>{seen.push(url);assert.equal(options.method,"POST");assert.ok(options.headers["User-Agent"].includes("leadfinder-c4t1.vercel.app"));assert.equal(options.redirect,"error");return good()},now:()=>new Date("2026-12-24T12:00:00Z")});
 assert.deepEqual(seen,[PROVIDERS[0].url]);assert.equal(data.elements.length,1);assert.equal(data.provider,PROVIDERS[0].label);assert.equal(data.fetchedAt,"2026-12-24T12:00:00.000Z");assert.equal(data.partial,false)
});
test("temporary service failure tries independent backup at most once",async()=>{
 const seen=[],logs=[];const data=await searchOverpass(city,category,{fetchImpl:async(url)=>{seen.push(url);return seen.length===1?new Response("unavailable",{status:503}):good()},log:x=>logs.push(x)});
 assert.deepEqual(seen,PROVIDERS.map(x=>x.url));assert.equal(data.provider,PROVIDERS[1].label);assert.equal(logs[0].code,"upstream");assert.equal(logs[1].code,"ok")
});
test("explicit denials, rate limiting, invalid query and Retry-After never trigger fallback",async()=>{
 for(const [status,headers,code] of [[403,{},"access-denied"],[406,{},"access-denied"],[429,{"retry-after":"120"},"rate-limit"],[400,{},"query-invalid"],[503,{"retry-after":"120"},"service-pause"]]){
  let count=0;await assert.rejects(searchOverpass(city,category,{fetchImpl:async()=>{count++;return new Response("",{status,headers})}}),e=>e.code===code&&(!headers["retry-after"]||e.retryAfterMs===120000));assert.equal(count,1)
 }
});
test("valid empty result is authoritative, while incomplete empty result is not",async()=>{
 let count=0;const empty=await searchOverpass(city,category,{fetchImpl:async()=>{count++;return Response.json({elements:[]})}});assert.equal(count,1);assert.equal(empty.elements.length,0);
 count=0;await assert.rejects(searchOverpass(city,category,{fetchImpl:async()=>{count++;return Response.json({elements:[],remark:"runtime error"})}}),e=>e.code==="incomplete");assert.equal(count,2)
});
test("partial data is explicitly labelled, with no second query",async()=>{
 let count=0;const data=await searchOverpass(city,category,{fetchImpl:async()=>{count++;return Response.json({elements:[record],remark:"runtime error"})}});assert.equal(count,1);assert.equal(data.partial,true);assert.equal(data.elements.length,1)
});
test("broad search and disabled backup are limited to one provider",async()=>{
 for(const [where,what,allowBackup] of [["Hajdú-Bihar (Debrecen térsége)",category,true],[city,"Minden vállalkozástípus",true],[city,category,false]]){
  let count=0;await assert.rejects(searchOverpass(where,what,{allowBackup,fetchImpl:async()=>{count++;throw Error("network")}}),e=>e.code==="network");assert.equal(count,1)
 }
 assert.match(sourceMessage({code:"rate-limit"}),/429/)
});
