import {authorize,json} from "../../lib/http.js";
import {CITIES,CATS} from "../../lib/search-config.js";
import {searchOverpass,sourceMessage} from "../../lib/overpass.js";
export const runtime="nodejs";
export const maxDuration=30;
const cache=new Map(),inflight=new Map(),CACHE_TTL=10*60*1000;
let pauseUntil=0;
function log(record){
 const line=JSON.stringify(record);
 if(record.code==="ok"||record.code==="partial")console.info("[leadfinder.search]",line);
 else console.warn("[leadfinder.search]",line)
}
export async function POST(req){
 const denied=await authorize(req,true);if(denied)return denied;
 let data;try{data=await req.json()}catch{return json({error:"Érvénytelen kérés."},400)}
 if(!data||typeof data.city!=="string"||typeof data.category!=="string"||!Object.hasOwn(CITIES,data.city)||!Object.hasOwn(CATS,data.category))return json({error:"Ismeretlen keresési beállítás."},400);
 const key=data.city+"|"+data.category;
 const hit=cache.get(key);if(hit&&Date.now()-hit.at<CACHE_TTL)return json({...hit.payload,cached:true});
 if(pauseUntil>Date.now())return json({error:"Az adatforrás várakozást kért. Próbáld később.",code:"cooldown"},429);
 if(inflight.size&&!inflight.has(key))return json({error:"Már fut egy élő lekérdezés. Várd meg az eredményét.",code:"busy"},429);
 try{
  if(!inflight.has(key)){
   const task=searchOverpass(data.city,data.category,{log,allowBackup:process.env.OSM_PILOT_BACKUP!=="off"}).then(payload=>{
    if(!payload.partial){if(cache.size>=30)cache.delete(cache.keys().next().value);cache.set(key,{at:Date.now(),payload})}
    return payload
   }).finally(()=>inflight.delete(key));
   inflight.set(key,task)
  }
  return json(await inflight.get(key))
 }catch(e){
  if(e.code==="rate-limit"||e.code==="service-pause")pauseUntil=Date.now()+Math.max(60000,e.retryAfterMs||0);
  else if(e.code==="access-denied")pauseUntil=Date.now()+300000;
  return json({error:sourceMessage(e),code:e.code||"network",upstreamStatus:e.status||undefined},e.code==="rate-limit"||e.code==="service-pause"?429:502)
 }
}
