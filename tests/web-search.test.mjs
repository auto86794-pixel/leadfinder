import test from "node:test";
import assert from "node:assert/strict";
import {validateWebFilters,parseWebResponse,callWebSearch,webSchema,WEB_LIMIT,WEB_TOOL_LIMIT,webError} from "../app/lib/web-search.js";
import {cleanLead} from "../app/lib/lead-schema.js";
const f=validateWebFilters({city:"Debrecen",category:"Autókereskedés",keyword:"",limit:50,missing:false});
const actual="https://example.com/teszt-kereskedes",site="https://example.org/",catalogue="https://www.hasznaltauto.hu/kereskedes/123";
const lead={name:"Teszt Kereskedés",city:"Debrecen",source_url:actual,website_url:site};
function mock(leads,{sources=[{type:"url",url:actual},{type:"url",url:site}],annotations=[{type:"url_citation",url:actual,title:"Teszt Kereskedés – adatlap",start_index:0,end_index:10}],search=true,status="completed"}={}){
 return {status,output:[...(search?[{type:"web_search_call",status:"completed",action:{type:"search",sources}}]:[]),{type:"message",content:[{type:"output_text",text:JSON.stringify({leads}),annotations}]}]}
}
test("web filters cap results and reject unsupported or personal inputs",()=>{
 assert.equal(f.limit,WEB_LIMIT);assert.equal(validateWebFilters({...f,city:"unknown"}),null);
 assert.equal(validateWebFilters({...f,keyword:"privat@pelda.hu"}),null);
 assert.equal(validateWebFilters({...f,keyword:"https://example.com"}),null);
 assert.equal(validateWebFilters({...f,missing:undefined}),null)
});
test("web results contain only tool-returned URLs; save provenance without personal fields",()=>{
 const r=parseWebResponse(mock([lead,{...lead,name:"Kitalált forrás",source_url:"https://fake.example.com/"},{...lead,name:"Másik város",city:"Budapest"},{...lead,name:"Még egy cég",website_url:"https://unverified.example.com/"}]),f,"gpt-6-luna",()=>new Date("2026-12-24T12:00:00Z"));
 assert.equal(r.results.length,2);assert.equal(r.discarded,2);
 const a=r.results[0];assert.equal(a.sourceUrl,actual);assert.equal(a.sourceTitle,"Teszt Kereskedés – adatlap");assert.equal(a.website,site);assert.equal(a.websiteSourceUrl,site);assert.equal(a.phone,"");assert.equal(a.email,"");assert.equal(a.address,"");assert.equal(a.date,"2026-12-24T12:00:00.000Z");
 assert.equal(r.results[1].website,"");assert.equal(r.results[1].websiteSourceUrl,"");
 assert.equal(cleanLead(a).sourceUrl,actual);assert.equal(cleanLead(a).websiteSourceUrl,site);assert.equal(cleanLead(a).webModel,"gpt-6-luna")
});
test("a directory listing cannot be promoted to an official website candidate",()=>{
 const data=parseWebResponse(mock([{...lead,source_url:catalogue,website_url:catalogue}],{sources:[{url:catalogue}],annotations:[]}),f);
 assert.equal(data.results.length,1);assert.equal(data.results[0].website,"");assert.equal(data.results[0].sourceUrl,catalogue);
 const absent=parseWebResponse(mock([lead]),{...f,missing:true});assert.equal(absent.results.length,0)
});
test("duplicate company name/city has stable ID and only source-grounded exact matches survive",()=>{
 const a=parseWebResponse(mock([lead,lead,{...lead,city:"Debrecen",source_url:actual+"?guessed=1",name:"Jelölt"}]),f);
 assert.equal(a.results.length,1);assert.equal(a.discarded,2);
 assert.equal(parseWebResponse(mock([lead]),f).results[0].id,a.results[0].id)
});
test("never accept model-only URLs, private links, generic search links or missing tool calls",()=>{
 const unsafe="http://localhost/";const search="https://www.google.com/search?q=teszt";
 const data=parseWebResponse(mock([{...lead,source_url:unsafe},{...lead,source_url:search},{...lead,source_url:"https://other.example.com/"}],{sources:[{url:actual},{url:unsafe},{url:search}],annotations:[]}),f);
 assert.equal(data.results.length,0);
 assert.throws(()=>parseWebResponse(mock([lead],{search:false}),f),e=>e.code==="no-search");
 assert.throws(()=>parseWebResponse(mock([lead],{sources:[],annotations:[]}),f),e=>e.code==="no-sources");
 assert.throws(()=>parseWebResponse(mock([lead],{status:"incomplete"}),f),e=>e.code==="incomplete")
});
test("real hosted web-search request requires tool, caps calls, and includes provider provenance",async()=>{
 const data=await callWebSearch({filters:f,model:"gpt-6-luna",apiKey:"fake-test-key",fetchImpl:async(url,options)=>{
  assert.equal(url,"https://api.openai.com/v1/responses");
  assert.equal(options.headers.Authorization,"Bearer fake-test-key");
  const b=JSON.parse(options.body);assert.equal(b.model,"gpt-6-luna");assert.equal(b.store,false);assert.equal(b.tool_choice,"required");assert.equal(b.max_tool_calls,WEB_TOOL_LIMIT);assert.equal(b.max_output_tokens,2500);assert.deepEqual(b.tools,[{type:"web_search",external_web_access:true}]);assert.deepEqual(b.include,["web_search_call.action.sources"]);assert.deepEqual(b.text.format.schema,webSchema);
  assert.deepEqual(JSON.parse(b.input),f);return Response.json(mock([lead]))
 }});
 assert.equal(data.searchCalls,1);assert.equal(data.results.length,1)
});
test("quota failure reports API billing rather than producing fake results",async()=>{
 await assert.rejects(callWebSearch({filters:f,apiKey:"fake-test",fetchImpl:async()=>Response.json({error:{code:"insufficient_quota"}},{status:429})}),e=>e.code==="insufficient_quota"&&webError(e).includes("számlázása"))
});
