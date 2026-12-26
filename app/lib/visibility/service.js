import {normalizeInput,scanWebsite} from './civis-engine.mjs';
import {cleanVisibility} from './schema.js';

// Factory keeps HTTP/request handling independently testable with synthetic input.
export function makeVisibilityService({scan=scanWebsite,now=Date.now,enabled=()=>process.env.CIVIS_ENGINE_2_DISABLED!=="1"}={}){
 let active=false,last=-Infinity;
 return async function run(req){
  if(!enabled())return {status:503,body:{error:"A Cívis AI-elemző ideiglenesen ki van kapcsolva. A régi webaudit továbbra is használható."}};
  if(!String(req.headers.get("content-type")||"").includes("application/json"))return {status:415,body:{error:"JSON kérés szükséges."}};
  if(Number(req.headers.get("content-length")||0)>2048)return {status:413,body:{error:"Túl hosszú kérés."}};
  let url;
  try{
   const reader=req.body?.getReader();if(!reader)throw Error();
   const decoder=new TextDecoder();let size=0,text="";
   try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();return {status:413,body:{error:"Túl hosszú kérés."}}}text+=decoder.decode(value,{stream:true})}text+=decoder.decode()}finally{reader.releaseLock()}
   const data=JSON.parse(text);url=normalizeInput(data?.url).href;
  }catch{return {status:400,body:{error:"Csak nyilvános HTTP(S) webdomain vizsgálható."}}}
  if(active||now()-last<2500)return {status:429,body:{error:"Várj az előző Cívis AI-elemzés befejezéséig."}};
  active=true;last=now();
  try{
   const result=cleanVisibility(await scan(url),url);
   if(!result)throw Error("invalid result");
   return {status:200,body:{visibilityAudit:result}};
  }catch{return {status:502,body:{error:"A weboldal nem volt feldolgozható. Nem készült pontszám; a korábbi eredmény megmaradt."}}}
  finally{active=false}
 }
}
