import {authorize,json} from "../../lib/http.js";
import {validatedUrl} from "../../lib/public-url.js";
import {fetchPublicHomepage} from "../../lib/fetch-public.js";
import {analyzeHtml} from "../../lib/audit-checks.js";
export const runtime="nodejs";
export const maxDuration=25;
let active=false,last=0;
export async function POST(req){
 const denied=await authorize(req,true);if(denied)return denied;
 if(active||Date.now()-last<2500)return json({error:"Várj az előző webaudit befejezéséig."},429);
 if(Number(req.headers.get("content-length")||0)>8192)return json({error:"Túl hosszú kérés."},413);
 let input;try{const data=await req.json();input=validatedUrl(data.url).href}catch{return json({error:"Csak nyilvános HTTP(S) webdomain vizsgálható."},400)}
 active=true;last=Date.now();
 try{
 const result=await fetchPublicHomepage(input);
 const analysis=analyzeHtml(result.html,result.finalUrl,result.headers);
 return json({audit:{version:1,checkedAt:new Date().toISOString(),requestedUrl:result.requestedUrl,finalUrl:result.finalUrl,httpStatus:result.status,elapsedMs:result.elapsedMs,bytes:result.bytes,...analysis}});
 }catch(error){
 // Avoid exposing internal network diagnostics/addresses. Show only our bounded, non-sensitive errors.
 const raw=String(error?.message||"");
 const safe=["A weboldal HTTP ","A válasz nem HTML","A válasz tömörített","A weboldal túl nagy","Az oldal nem válaszolt","A weboldal nem válaszolt","DNS-lekérdezés","Átirányítási hurok","Túl sok","Érvénytelen átirányítás","A domain nem támogatott","Csak nyilvános","Üres HTML"].some(s=>raw.startsWith(s))?raw:"A weboldal nem volt elérhető vagy az adatforrás elutasította a kérést. Nem készült pontszám.";
 return json({error:safe},502)
 }finally{active=false}
}
