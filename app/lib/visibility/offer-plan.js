import {cleanVisibility,homepage} from "./schema.js";

// Fixed catalogue: every measured signal belongs to exactly one scope.
// These are proposals for human review, never a diagnosis of a whole site.
export const VISIBILITY_SCOPES=[
 {id:"security",label:"HTTPS és átirányítások",checks:["https"],scope:"A HTTPS és az átirányítási lánc ellenőrzése; szükség esetén egyeztetett javítása és visszamérése."},
 {id:"crawl",label:"Kereső- és AI-robotok hozzáférése",checks:["index","sitemap","robots","oai","google","bing"],scope:"Az indexelési direktívák, a robots.txt és a sitemap áttekintése; a tulajdonos láthatósági céljainak megfelelő, jóváhagyott módosítások és visszaellenőrzés. A szándékos tiltásokat nem oldjuk fel automatikusan."},
 {id:"metadata",label:"Technikai SEO és metaadatok",checks:["title","desc","canonical","mobile","lang"],scope:"Az érintett metaadatok, kanonikus cím, nyelvi jelölés és viewport célzott ellenőrzése, egyeztetett javítása. A viewport nem teljes mobilos használhatósági vizsgálat."},
 {id:"schema",label:"Strukturált üzleti adatok (Schema.org)",checks:["json","entity","web"],scope:"A releváns, valós üzleti és weboldal-entitások JSON-LD jelölésének ellenőrzése, kialakítása vagy javítása, validálása."},
 {id:"content",label:"Tartalom és belső navigáció fejlesztése",checks:["h1","text","headings","links"],scope:"A nyitóoldal olvasható tartalmának, címsor-hierarchiájának és belső linkjeinek felmérése; a jóváhagyott fejlesztések megvalósítása."},
 {id:"questions",label:"Ügyfélkérdések és válaszok (AEO)",checks:["questions"],scope:"Valódi ügyfélkérdések összegyűjtése, informatív válaszok előkészítése és egyeztetett elhelyezése; nem garantál AI-ajánlást."},
 {id:"trust",label:"Kapcsolat és márkaazonosság",checks:["contact","identity"],scope:"A vállalkozás ellenőrzött kapcsolati adatainak és márkajelöléseinek egységesítése, jól elérhető megjelenítése."},
 {id:"legal",label:"Jogi és adatkezelési információk elérhetősége",checks:["legal"],scope:"A jóváhagyott, vállalkozás által biztosított jogi és adatkezelési dokumentumok elérhetőségi jelzéseinek és linkjeinek ellenőrzése, szükség esetén technikai elhelyezése. Nem jogi tanácsadás vagy megfelelőségi tanúsítás."}
];
const SERVICE_IDS=new Set(VISIBILITY_SCOPES.map(s=>s.id));
const PRIORITIES=["high","normal","optional"];
const CRITICAL=new Set(["https","index","oai","google"]);
export function cleanVisibilitySource(value){
 if(!value||!SERVICE_IDS.has(value.serviceId)||!PRIORITIES.includes(value.priority)||typeof value.analyzedAt!=="string"||!Number.isFinite(Date.parse(value.analyzedAt)))return null;
 const website=homepage(value.website);if(!website)return null;
 return {serviceId:value.serviceId,analyzedAt:new Date(value.analyzedAt).toISOString(),website,priority:value.priority};
}
export function buildVisibilityPlan(raw,website){
 // Missing or changed address: do not infer a report from another domain.
 const actual=homepage(website);
 const audit=actual?cleanVisibility(raw,actual):null;
 if(!audit)return {status:"missing",audit:null,items:[]};
 if(audit.coverage<80||audit.score===null)return {status:"limited",audit,items:[]};
 const items=VISIBILITY_SCOPES.flatMap(s=>{
  const gaps=audit.checks.filter(c=>s.checks.includes(c.id)&&(c.status==="warn"||c.status==="fail"));
  if(!gaps.length)return [];
  const loss=gaps.reduce((n,c)=>n+c.weight*(c.status==="fail"?1:0.5),0);
  const priority=gaps.some(c=>c.status==="fail"&&CRITICAL.has(c.id))||loss>=8?"high":gaps.some(c=>c.status==="fail")||loss>=3?"normal":"optional";
  const signals=gaps.map(c=>c.title+" ("+(c.status==="fail"?"hiányossági jel":"javítható jel")+")").join("; ");
  return [{label:s.label,description:"Az audit jelei: "+signals+". "+s.scope,quantity:1,unitPrice:null,
   visibilitySource:{serviceId:s.id,analyzedAt:audit.analyzedAt,website:audit.requested,priority},loss,signals}];
 }).sort((a,b)=>PRIORITIES.indexOf(a.visibilitySource.priority)-PRIORITIES.indexOf(b.visibilitySource.priority)||b.loss-a.loss);
 return {status:items.length?"ready":"clear",audit,items};
}
export function availableVisibilityItems(plan,existing){
 const rows=Array.isArray(existing)?existing:[];
 const ids=new Set(rows.map(i=>i?.visibilitySource?.serviceId).filter(Boolean));
 const labels=new Set(rows.map(i=>String(i?.label||"").trim().toLowerCase()));
 return (plan?.status==="ready"?plan.items:[]).filter(i=>!ids.has(i.visibilitySource.serviceId)&&!labels.has(i.label.toLowerCase()));
}
export function visibilityItemStale(item,audit,website){
 const source=cleanVisibilitySource(item?.visibilitySource);
 return Boolean(source&&(!audit||source.website!==homepage(website)||source.website!==audit.requested||source.analyzedAt!==audit.analyzedAt));
}
