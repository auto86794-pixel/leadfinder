import {authorize,json} from "../../lib/http.js";
import {getModel,aiConfigured,dailyLimit} from "../../lib/ai-model.js";
import {reserveRequest} from "../../lib/ai-usage.js";
import {validateWebFilters,callWebSearch,webError} from "../../lib/web-search.js";
export const runtime="nodejs";
export const maxDuration=45;
export async function POST(req){
 const denied=await authorize(req,true);if(denied)return denied;
 if(!aiConfigured())return json({error:"Az OpenAI API-kulcs nincs beállítva."},503);
 if(Number(req.headers.get("content-length")||0)>10000)return json({error:"Túl hosszú kérés."},413);
 let data;try{const raw=await req.text();if(raw.length>10000)return json({error:"Túl hosszú kérés."},413);data=JSON.parse(raw)}catch{return json({error:"Érvénytelen kérés."},400)}
 if(data?.acceptCost!==true)return json({error:"A webes AI-keresés díjköteles. Indítsd a kijelölt AI keresőgombbal."},400);
 const filters=validateWebFilters(data);
 if(!filters)return json({error:"Érvénytelen keresési feltételek. Ne adj meg URL-t vagy elérhetőséget a kulcsszóban."},400);
 let usage;try{usage=await reserveRequest(dailyLimit())}catch{return json({error:"A napi AI-limit nem ellenőrizhető; a fizetős API-hívást nem indítottuk el."},503)}
 if(!usage.allowed)return json({error:"A közös napi AI-keret elfogyott.",usage},429);
 const model=getModel(),started=Date.now();
 try{
  const payload=await callWebSearch({filters,apiKey:process.env.OPENAI_API_KEY,model});
  console.info("[leadfinder.web-search]",JSON.stringify({code:"ok",count:payload.results.length,sources:payload.sourceCount,discarded:payload.discarded,calls:payload.searchCalls,elapsedMs:Date.now()-started}));
  return json({...payload,usage})
 }catch(e){
  console.warn("[leadfinder.web-search]",JSON.stringify({code:e.code||"unknown",status:e.upstreamStatus||0,elapsedMs:Date.now()-started}));
  return json({error:webError(e),code:e.code||"unknown",usage},502)
 }
}
