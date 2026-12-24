import http from "node:http";
import https from "node:https";
import dns from "node:dns/promises";
import {validatedUrl,resolvePinned} from "./public-url.js";
const MAX_BYTES=900_000,MAX_REDIRECTS=3,DEADLINE=14_000;

// A validated IPv4 address is pinned to each new connection. No pooled socket,
// second DNS lookup, arbitrary port or unvalidated redirect is permitted.
function oneRequest(url,ip,deadline){
 return new Promise((resolve,reject)=>{
  const left=deadline-Date.now();if(left<=0)return reject(Error("Az oldal nem válaszolt időben."));
  const protocol=url.protocol==="https:"?https:http;
  let settled=false,req,timeout;
  const finish=(err,x)=>{if(settled)return;settled=true;clearTimeout(timeout);if(err){req?.destroy();reject(err)}else resolve(x)};
  req=protocol.request(url,{
   method:"GET",agent:false,family:4,autoSelectFamily:false,
   lookup:(hostname,options,callback)=>{if(hostname.toLowerCase().replace(/\.$/,"")!==url.hostname)return callback(Error("Nem engedélyezett DNS név."));if(options?.all)callback(null,[{address:ip,family:4}]);else callback(null,ip,4)},
   headers:{"Accept":"text/html,application/xhtml+xml","Accept-Encoding":"identity","User-Agent":"LeadFinder-WebsiteCheck/1.2 (single public homepage request)","Connection":"close"}
  },res=>{
   const status=res.statusCode||0,location=res.headers.location||"";
   if(status>=300&&status<400){res.destroy();return finish(null,{status,location,headers:res.headers})}
   if(status<200||status>=300){res.destroy();return finish(Error("A weboldal HTTP "+status+" választ adott; nem készült pontszám."))}
   const type=String(res.headers["content-type"]||"").toLowerCase();
   if(!type.includes("text/html")&&!type.includes("application/xhtml+xml")){res.destroy();return finish(Error("A válasz nem HTML-weboldal. Nem készült pontszám."))}
   if(res.headers["content-encoding"]&&!/^identity$/i.test(res.headers["content-encoding"])){res.destroy();return finish(Error("A válasz tömörített; ebben a pilotban nem elemezhető."))}
   if(Number(res.headers["content-length"]||0)>MAX_BYTES){res.destroy();return finish(Error("A weboldal túl nagy az egyszeri audit keretéhez."))}
   let len=0;const chunks=[];res.on("data",chunk=>{len+=chunk.length;if(len>MAX_BYTES){res.destroy();return finish(Error("A weboldal túl nagy az egyszeri audit keretéhez."))}chunks.push(chunk)});
   res.on("end",()=>{const bytes=Buffer.concat(chunks);let charset=type.match(/charset\s*=\s*["']?([^\s;"']+)/)?.[1]||"utf-8";let html;try{html=new TextDecoder(charset).decode(bytes)}catch{html=bytes.toString("utf8")}if(!html.trim())return finish(Error("Üres HTML-válasz."));finish(null,{status,headers:res.headers,html,bytes:len})});
   res.on("error",err=>finish(err));
  });
  timeout=setTimeout(()=>finish(Error("Az oldal nem válaszolt időben.")),Math.min(left,6500));
  req.on("error",err=>finish(err));req.end();
 });
}
async function resolveWithDeadline(host,deadline,resolve4){
 const left=deadline-Date.now();if(left<=0)throw Error("A weboldal nem válaszolt időben.");
 let timer;try{return await Promise.race([resolvePinned(host,resolve4),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("DNS-lekérdezés időtúllépés.")),Math.min(left,3500))})])}finally{clearTimeout(timer)}
}
export async function fetchPublicHomepage(input,{resolve4=dns.resolve4,request=oneRequest}={}){
 const start=Date.now(),deadline=start+DEADLINE;let url=validatedUrl(input);const requestedUrl=url.href,seen=new Set();
 for(let count=0;count<=MAX_REDIRECTS;count++){
  if(seen.has(url.href))throw Error("Átirányítási hurok.");seen.add(url.href);
  const ip=await resolveWithDeadline(url.hostname,deadline,resolve4);
  const res=await request(url,ip,deadline);
  if(res.status>=300&&res.status<400){if(!res.location||count===MAX_REDIRECTS)throw Error("Túl sok vagy hiányos átirányítás.");let next;try{next=new URL(res.location,url).href}catch{throw Error("Érvénytelen átirányítás.")}url=validatedUrl(next,{redirect:true});continue}
  return {...res,requestedUrl,finalUrl:url.href,elapsedMs:Date.now()-start};
 }
 throw Error("Túl sok átirányítás.")
}
