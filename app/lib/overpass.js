import {CITIES,CATS} from "./search-config.js";

export const PROVIDERS=[
 {id:"private-coffee",label:"Private.coffee",url:"https://overpass.private.coffee/api/interpreter"},
 {id:"overpass-de",label:"Overpass API (DE)",url:"https://overpass-api.de/api/interpreter"}
];
const MAX_RESULTS=250,MAX_BYTES=2500000;
const earth=6371000,rad=v=>v*Math.PI/180;
function distance(lat,lon,a,b){
 const h=Math.sin(rad(a-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(a))*Math.sin(rad(b-lon)/2)**2;
 return earth*2*Math.asin(Math.sqrt(Math.min(1,h)))
}
export function buildQuery(city,category){
 const [lat,lon,radius]=CITIES[city];
 // Bounding-box filtering is cheaper than an unrestricted around expression.
 // Coordinates of ways/relations are their returned centers, so the final local
 // radius filter is an approximation for large features near the edge.
 const dLat=radius/111000,dLon=radius/(111000*Math.cos(rad(lat)));
 const bbox=[lat-dLat,lon-dLon,lat+dLat,lon+dLon].map(n=>n.toFixed(5)).join(",");
 const filters=CATS[category].map(t=>'nwr'+t+'["name"]('+bbox+');').join("");
 return '[out:json][timeout:8][maxsize:134217728];('+filters+');out center '+MAX_RESULTS+';'
}
const tagNames=["name","addr:street","addr:housenumber","addr:place","addr:postcode","addr:city","contact:website","website","contact:phone","phone","contact:email","email"];
export function sanitizeElements(raw,city){
 const [lat,lon,r]=CITIES[city],out=[];
 for(const a of raw.slice(0,MAX_RESULTS)){
  if(!a||!["node","way","relation"].includes(a.type)||!Number.isSafeInteger(a.id)||a.id<=0||typeof a.tags?.name!=="string"||!a.tags.name.trim())continue;
  const x=a.lat??a.center?.lat,y=a.lon??a.center?.lon;
  if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>90||Math.abs(y)>180||distance(lat,lon,x,y)>r)continue;
  const tags={};for(const k of tagNames)if(typeof a.tags[k]==="string")tags[k]=a.tags[k].slice(0,600);
  out.push({type:a.type,id:a.id,tags,lat:x,lon:y})
 }
 return out
}
export class SourceError extends Error{
 constructor(code,status=0,retryable=false,retryAfterMs=0){super(code);this.code=code;this.status=status;this.retryable=retryable;this.retryAfterMs=retryAfterMs}
}
function checkStatus(res){
 if(res.ok)return;
 const s=res.status,after=res.headers.get("retry-after");
 const seconds=after&&/^\d+$/.test(after)?Number(after)*1000:NaN;
 const delay=Number.isFinite(seconds)?seconds:after?Math.max(0,Date.parse(after)-Date.now()):0;
 const retryAfterMs=Number.isFinite(delay)?delay:0;
 if(s===429)throw new SourceError("rate-limit",s,false,retryAfterMs);
 if([401,403,406,451].includes(s))throw new SourceError("access-denied",s);
 if(s===400)throw new SourceError("query-invalid",s);
 // A server-directed pause is respected; no immediate alternate requests.
 if(after)throw new SourceError("service-pause",s,false,retryAfterMs);
 if([500,502,503,504].includes(s))throw new SourceError("upstream",s,true);
 throw new SourceError("upstream-other",s);
}
async function boundedJSON(res){
 const length=Number(res.headers.get("content-length")||0);
 if(length>MAX_BYTES)throw new SourceError("too-large");
 if(!res.body)throw new SourceError("bad-response",0,true);
 const reader=res.body.getReader(),decoder=new TextDecoder();let size=0,raw="";
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw new SourceError("too-large")}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}
 finally{reader.releaseLock()}
 try{return JSON.parse(raw)}catch{throw new SourceError("bad-response",0,true)}
}
export async function fetchProvider(provider,city,category,{fetchImpl=fetch,timeoutMs=10500,now=()=>new Date()}={}){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const res=await fetchImpl(provider.url,{method:"POST",body:new URLSearchParams({data:buildQuery(city,category)}),signal:controller.signal,headers:{"Accept":"application/json","User-Agent":"LeadFinder/1.4 (manual private pilot; https://leadfinder-c4t1.vercel.app/)"},cache:"no-store",redirect:"error"});
  checkStatus(res);
  const body=await boundedJSON(res);
  if(!Array.isArray(body?.elements))throw new SourceError("bad-response",0,true);
  // Overpass can return HTTP 200 with a runtime error remark. Never represent
  // an incomplete empty response as a successful search of zero companies.
  const partial=typeof body.remark==="string"&&body.remark.trim().length>0;
  if(partial&&!body.elements.length)throw new SourceError("incomplete",0,true);
  const elements=sanitizeElements(body.elements,city);
  if(partial&&!elements.length)throw new SourceError("incomplete",0,true);
  const dataAsOf=body.osm3s?.timestamp_osm_base;
  return {elements,provider:provider.label,fetchedAt:now().toISOString(),dataAsOf:typeof dataAsOf==="string"&&Number.isFinite(Date.parse(dataAsOf))?new Date(dataAsOf).toISOString():null,partial,sourceLimitReached:body.elements.length>=MAX_RESULTS,cached:false}
 }catch(e){if(e instanceof SourceError)throw e;throw new SourceError(controller.signal.aborted?"timeout":"network",0,true)}
 finally{clearTimeout(timer)}
}
export async function searchOverpass(city,category,{fetchImpl=fetch,timeoutMs=10500,now=()=>new Date(),log=()=>{},allowBackup=true}={}){
 const broad=CITIES[city][2]>18000||category==="Minden vállalkozástípus";
 const providers=allowBackup&&!broad?PROVIDERS:PROVIDERS.slice(0,1);
 let last;
 for(let i=0;i<providers.length;i++){
  const p=providers[i],started=Date.now();
  try{const data=await fetchProvider(p,city,category,{fetchImpl,timeoutMs,now});log({provider:p.id,code:data.partial?"partial":"ok",count:data.elements.length,elapsedMs:Date.now()-started});return data}
  catch(e){last=e;log({provider:p.id,code:e.code||"unknown",status:e.status||0,elapsedMs:Date.now()-started});if(!e.retryable)break}
 }
 throw last||new SourceError("network",0,true)
}
export function sourceMessage(e){
 const messages={
 "rate-limit":"Az adatforrás kéréskorlátot jelzett (429). Várj legalább egy percet, majd próbáld újra.",
 "access-denied":"Az adatforrás elutasította a hozzáférést. A rendszer nem próbálja megkerülni a szolgáltató tiltását.",
 "query-invalid":"Az adatforrás nem fogadta el a lekérdezést. A hibát fejlesztői ellenőrzésre rögzítettük.",
 "service-pause":"Az adatforrás átmeneti várakozást kért. Próbáld később újra.",
 "too-large":"A forrásválasz túl nagy. Válassz kisebb területet vagy szűkebb tevékenységet.",
 "incomplete":"Az adatforrás nem tudta befejezni a lekérdezést. Válassz szűkebb keresést vagy próbáld később.",
 "timeout":"Az élő adatforrás időtúllépést jelzett. Próbálj szűkebb keresést vagy később újra.",
 "network":"Az élő adatforrás hálózati kapcsolata sikertelen. Próbáld később újra.",
 "bad-response":"Az adatforrás nem értelmezhető válaszformátumot adott.",
 "upstream":"Az élő adatforrás átmeneti szerverhibát jelzett. Próbáld később újra.",
 "upstream-other":"Az adatforrás nem adott sikeres HTTP-választ."
 };
 return messages[e?.code]||"Az élő adatforrás átmenetileg nem elérhető."
}
