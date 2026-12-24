// Treat client-provided audit payloads as untrusted data; preserve a bounded checklist,
// derive its score from fixed weights rather than trusting a supplied score.
const checks=[["https","HTTPS",15],["title","Oldalcím (title)",15],["description","Meta leírás",15],["viewport","Mobilos viewport",10],["h1","H1 címsor",10],["canonical","Canonical URL",10],["language","HTML nyelvkód",5],["openGraph","Open Graph mezők",10],["jsonLd","JSON-LD strukturált adat",10]];
const str=(v,max)=>typeof v==="string"?v.slice(0,max):"";
const url=(v)=>{try{const u=new URL(v);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.href.slice(0,2048):""}catch{return ""}};
export function cleanAudit(a){
 if(!a||a.version!==1||!Array.isArray(a.checks)||a.checks.length!==checks.length||!url(a.requestedUrl)||!url(a.finalUrl)||!Number.isFinite(Date.parse(a.checkedAt)))return null;
 const supplied=new Map(a.checks.map(c=>[c?.id,c]));if(checks.some(([id])=>!supplied.has(id)||typeof supplied.get(id).pass!=="boolean"))return null;
 const cleaned=checks.map(([id,label,weight])=>({id,label,weight,pass:supplied.get(id).pass,detail:str(supplied.get(id).detail,320)}));
 return {version:1,checkedAt:new Date(a.checkedAt).toISOString(),requestedUrl:url(a.requestedUrl),finalUrl:url(a.finalUrl),httpStatus:Math.max(200,Math.min(299,Number(a.httpStatus)||200)),elapsedMs:Math.max(0,Math.min(30000,Number(a.elapsedMs)||0)),bytes:Math.max(0,Math.min(900000,Number(a.bytes)||0)),checks:cleaned,score:cleaned.reduce((n,c)=>n+(c.pass?c.weight:0),0),indexSignal:str(a.indexSignal,100),htmlTitle:str(a.htmlTitle,200),hasContactLink:a.hasContactLink===true}
}
export function cleanDate(v){
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return "";
 try{const d=new Date(v+"T00:00:00Z");return d.toISOString().slice(0,10)===v?v:""}catch{return ""}
}
