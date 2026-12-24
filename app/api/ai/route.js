import {authorize,json} from "../../lib/http.js";
import {getUsage,reserveRequest} from "../../lib/ai-usage.js";
import {aiConfigured,dailyLimit,getModel,cleanSearchPrompt,validateInterpretation,interpretationSchema,searchInstructions,evidenceFrom,assessmentPrompt,assessmentInstructions,assessmentSchema,validateAssessment,callStructured} from "../../lib/ai-model.js";
export const runtime="nodejs";
export const maxDuration=25;
export async function GET(req){
 const denied=await authorize(req);if(denied)return denied;
 const model=getModel(),limit=dailyLimit();
 if(!aiConfigured())return json({configured:false,ready:false,model,limit,remaining:0});
 try{const usage=await getUsage(limit);return json({configured:true,ready:true,model,...usage})}
 catch{return json({configured:true,ready:false,model,limit,remaining:0,error:"Az AI-használati limit táblája nem elérhető."},503)}
}
export async function POST(req){
 const denied=await authorize(req,true);if(denied)return denied;
 if(!aiConfigured())return json({error:"Az OpenAI API-kulcs még nincs beállítva."},503);
 if(Number(req.headers.get("content-length")||0)>10000)return json({error:"Túl hosszú kérés."},413);
 let data;try{const raw=await req.text();if(raw.length>10000)return json({error:"Túl hosszú kérés."},413);data=JSON.parse(raw)}catch{return json({error:"Érvénytelen kérés."},400)}
 if(!data||!["interpret","assess"].includes(data.kind))return json({error:"Ismeretlen AI-művelet."},400);
 const input=data.kind==="interpret"?cleanSearchPrompt(data.prompt):evidenceFrom(data.evidence);
 if(!input)return json({error:data.kind==="interpret"?"Adj meg legfeljebb 600 karakteres keresési célt, elérhetőségek és URL nélkül.":"Érvénytelen vagy mintaadatból származó értékelési kérés."},400);
 let usage;try{usage=await reserveRequest(dailyLimit())}catch{return json({error:"A napi AI-limit nem ellenőrizhető; a fizetős API-hívást nem indítottuk el."},503)}
 if(!usage.allowed)return json({error:"A napi AI-keret elfogyott.",usage},429);
 const model=getModel();
 try{
  if(data.kind==="interpret"){
   const raw=await callStructured({instructions:searchInstructions,input,schema:interpretationSchema,name:"leadfinder_search",apiKey:process.env.OPENAI_API_KEY,model});
   const interpretation=validateInterpretation(raw);if(!interpretation)return json({error:"Az AI nem adott érvényes keresési feltételeket.",usage},502);
   return json({interpretation,model,usage})
  }
  const raw=await callStructured({instructions:assessmentInstructions,input:assessmentPrompt(input),schema:assessmentSchema,name:"leadfinder_assessment",apiKey:process.env.OPENAI_API_KEY,model});
  const assessment=validateAssessment(raw,input,model);if(!assessment)return json({error:"Az AI nem adott bizonyítékokon alapuló, érvényes javaslatot.",usage},502);
  return json({assessment,model,usage})
 }catch(e){return json({error:e?.upstreamStatus===401?"Az OpenAI API-kulcs érvénytelen vagy nem használható.":e?.upstreamStatus===429?"Az OpenAI API-kvóta vagy használati korlát aktív.":"Az AI szolgáltatás nem tudott érvényes választ adni. Próbáld később újra.",usage},502)}
}
