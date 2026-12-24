import test from "node:test";
import assert from "node:assert/strict";
import {callStructured,interpretationSchema,cleanSearchPrompt,validateInterpretation,evidenceFrom,assessmentPrompt,validateAssessment,dailyLimit,DEFAULT_MODEL,assessmentSchema} from "../app/lib/ai-model.js";
import {cleanAssessment} from "../app/lib/ai-schema.js";
import {cleanLead} from "../app/lib/lead-schema.js";
const response=out=>new Response(JSON.stringify({status:"completed",output:[{type:"message",content:[{type:"output_text",text:JSON.stringify(out)}]}]}),{status:200});
const search={supported:true,city:"Debrecen",category:"Autókereskedés",limit:30,keyword:"",missingWebsite:true,explanation:"Csak hiányzó weboldalcím."};
test("AI interpretation accepts only implemented search filters and rejects contact data",()=>{
 assert.equal(validateInterpretation(search).city,"Debrecen");
 assert.equal(validateInterpretation({...search,city:"Más település"}),null);
 assert.equal(validateInterpretation({...search,limit:999}),null);
 assert.equal(validateInterpretation({...search,supported:false}).supported,false);
 assert.equal(cleanSearchPrompt("Keress autószervizeket Debrecenben"),"Keress autószervizeket Debrecenben");
 for(const bad of ["a@b.hu","https://example.com","+36 30 123 4567","a".repeat(601)])assert.equal(cleanSearchPrompt(bad),null);
});
test("evidence-based assessment excludes private fields and disallows unrelated service IDs",()=>{
 const e=evidenceFrom({category:"Autókereskedés",websiteListed:false,contactListed:false,name:"Titkos cég",email:"secret@example.com",website:"https://private.example",notes:"private"});
 assert.equal(e.ranking,"Ellenőrzendő");
 const p=JSON.stringify(assessmentPrompt(e));
 for(const privateText of ["Titkos cég","secret@example.com","https://private.example","private"])assert.ok(!p.includes(privateText));
 assert.deepEqual(e.eligible,["verify_presence","website_consult","contact_verify"]);
 assert.equal(validateAssessment({serviceIds:["technical_seo"],summary:"Teszt",nextStep:"Ellenőrzés"},e,DEFAULT_MODEL),null);
 const a=validateAssessment({serviceIds:["verify_presence"],summary:"Ellenőrizd, van-e weboldal.",nextStep:"Kézi ellenőrzés."},e,DEFAULT_MODEL);
 assert.deepEqual(cleanAssessment(a),a);
 assert.deepEqual(cleanLead({id:"test-1",name:"Cég",aiAssessment:a}).aiAssessment,a);
 assert.equal(evidenceFrom({websiteListed:false,contactListed:false,demo:true}),null);
});
test("web audit determines eligibility, not sales probability",()=>{
 const ids=["https","title","description","viewport","h1","canonical","language","openGraph","jsonLd"];
 const e=evidenceFrom({websiteListed:true,contactListed:true,audit:{checks:ids.map(id=>({id,pass:id!=="viewport"})),noindex:true}});
 assert.equal(e.ranking,"Mért fejlesztési jel");
 assert.deepEqual(e.eligible,["mobile_check","indexing_check"]);
 assert.equal(evidenceFrom({websiteListed:true,contactListed:true,audit:{checks:[]}}),null);
 assert.equal(dailyLimit({AI_DAILY_LIMIT:"7"}),7);assert.equal(dailyLimit({AI_DAILY_LIMIT:"1000"}),20);
});
test("structured API request uses fixed endpoint, server key, strict schema and no storage",async()=>{
 const out=await callStructured({instructions:"test",input:"search",schema:interpretationSchema,name:"leadfinder_search",apiKey:"fake-test-key",fetchImpl:async(url,options)=>{
  assert.equal(url,"https://api.openai.com/v1/responses");
  assert.equal(options.headers.Authorization,"Bearer fake-test-key");
  const body=JSON.parse(options.body);assert.equal(body.model,DEFAULT_MODEL);assert.equal(body.store,false);assert.equal(body.text.format.strict,true);assert.equal(body.text.format.type,"json_schema");assert.deepEqual(body.text.format.schema,interpretationSchema);
  return response(search)
 }});
 assert.deepEqual(out,search);
});
test("refusal or incomplete response cannot be saved as assessment",async()=>{
 const params={instructions:"t",input:{},schema:assessmentSchema,name:"a",apiKey:"fake-test-key"};
 await assert.rejects(callStructured({...params,fetchImpl:async()=>new Response(JSON.stringify({status:"incomplete",output:[]}))}),/fejeződött/);
 await assert.rejects(callStructured({...params,fetchImpl:async()=>new Response(JSON.stringify({status:"completed",output:[{type:"message",content:[{type:"refusal",refusal:"no"}]}]}))}),/feldolgozni/);
});
