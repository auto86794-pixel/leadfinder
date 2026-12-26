export const ROWS=[
 {
  "id": "security",
  "label": "HTTPS és átirányítások",
  "category": "visibility",
  "monthly": false
 },
 {
  "id": "crawl",
  "label": "Kereső- és AI-robotok hozzáférése",
  "category": "visibility",
  "monthly": false
 },
 {
  "id": "metadata",
  "label": "Technikai SEO és metaadatok",
  "category": "visibility",
  "monthly": false
 },
 {
  "id": "schema",
  "label": "Strukturált üzleti adatok (Schema.org)",
  "category": "visibility",
  "monthly": false
 },
 {
  "id": "content",
  "label": "Tartalom és belső navigáció fejlesztése",
  "category": "visibility",
  "monthly": false
 },
 {
  "id": "questions",
  "label": "Ügyfélkérdések és válaszok (AEO)",
  "category": "visibility",
  "monthly": false
 },
 {
  "id": "trust",
  "label": "Kapcsolat és márkaazonosság",
  "category": "visibility",
  "monthly": false
 },
 {
  "id": "legal",
  "label": "Jogi és adatkezelési információk elérhetősége",
  "category": "visibility",
  "monthly": false
 },
 {
  "id": "verify_presence",
  "label": "Weboldal és vállalkozási jelenlét kézi ellenőrzése",
  "category": "assessment",
  "monthly": false
 },
 {
  "id": "website_consult",
  "label": "Weboldalkészítési igény feltérképezése",
  "category": "assessment",
  "monthly": false
 },
 {
  "id": "technical_seo",
  "label": "Technikai SEO és on-page tartalmi ellenőrzés",
  "category": "assessment",
  "monthly": false
 },
 {
  "id": "mobile_check",
  "label": "Mobilos megjelenés felülvizsgálata",
  "category": "assessment",
  "monthly": false
 },
 {
  "id": "structured_data",
  "label": "Strukturált üzleti adatok és GEO-alapok áttekintése",
  "category": "assessment",
  "monthly": false
 },
 {
  "id": "social_preview",
  "label": "Közösségi megosztások metaadatai",
  "category": "assessment",
  "monthly": false
 },
 {
  "id": "https_check",
  "label": "HTTPS és átirányítások ellenőrzése",
  "category": "assessment",
  "monthly": false
 },
 {
  "id": "indexing_check",
  "label": "Indexelési jelzések ellenőrzése",
  "category": "assessment",
  "monthly": false
 },
 {
  "id": "broader_audit",
  "label": "További manuális tartalmi és teljesítményvizsgálat",
  "category": "assessment",
  "monthly": false
 },
 {
  "id": "contact_verify",
  "label": "Kapcsolati adatok jogszerű ellenőrzése",
  "category": "assessment",
  "monthly": false
 },
 {
  "id": "maintenance",
  "label": "Havi weboldal-karbantartás",
  "category": "maintenance",
  "monthly": true
 }
];
const modes=["gross","net","no_vat"];
export function validateCatalog(v){
 if(!v||v.version!==1||!modes.includes(v.mode)||!v.rates||typeof v.rates!=="object"||Array.isArray(v.rates))return null;
 const ids=Object.keys(v.rates);
 if(ids.length!==ROWS.length||!ROWS.every(r=>Object.hasOwn(v.rates,r.id)))return null;
 if(!ids.every(id=>v.rates[id]===null||Number.isSafeInteger(v.rates[id])&&v.rates[id]>=0&&v.rates[id]<=100000000))return null;
 const vat=v.mode==="net"?v.vatRate:null;
 if(v.mode==="net"&&(typeof vat!=="number"||!Number.isFinite(vat)||vat<0||vat>100||Math.abs(vat*100-Math.round(vat*100))>1e-8))return null;
 return {version:1,mode:v.mode,vatRate:vat,rates:Object.fromEntries(ROWS.map(r=>[r.id,v.rates[r.id]]))};
}
export function validateChange(v){
 if(!v||!Number.isSafeInteger(v.revision)||v.revision<0||!["save","publish","unpublish"].includes(v.action))return null;
 if(v.action==="save"){const catalog=validateCatalog(v.catalog);return catalog?{action:v.action,revision:v.revision,catalog}:null}
 return {action:v.action,revision:v.revision};
}
export function publicCatalog(row){
 const c=validateCatalog(row?.published);if(!c)return {published:false,services:[]};
 const services=ROWS.filter(r=>c.rates[r.id]!==null).map(r=>({id:r.id,label:r.label,category:r.category,monthly:r.monthly,price:c.rates[r.id],payable:c.mode==="net"?c.rates[r.id]+Math.round(c.rates[r.id]*c.vatRate/100):c.rates[r.id]}));
 return {published:services.length>0,mode:c.mode,vatRate:c.vatRate,services,publishedAt:row.published_at?new Date(row.published_at).toISOString():null};
}
export function adminCatalog(row){
 return {revision:Number(row.revision),draft:validateCatalog(row.draft),published:row.published!==null,publishedAt:row.published_at?new Date(row.published_at).toISOString():null,hasChanges:JSON.stringify(validateCatalog(row.draft))!==JSON.stringify(validateCatalog(row.published))};
}
export async function readCatalog(sql){
 const [row]=await sql`SELECT revision,draft,published,published_at FROM leadfinder_price_catalog WHERE id=1`;
 if(!row)throw Error("catalog migration missing");return row;
}
export async function changeCatalog(sql,change){
 let rows;
 const {action,revision}=change;
 if(action==="save")rows=await sql`UPDATE leadfinder_price_catalog SET draft=${JSON.stringify(change.catalog)}::jsonb,revision=revision+1,updated_at=now() WHERE id=1 AND revision=${revision} RETURNING revision,draft,published,published_at`;
 else if(action==="publish"){
  const row=await readCatalog(sql),draft=validateCatalog(row.draft);
  if(Number(row.revision)!==revision)return {status:409};
  if(!draft||!Object.values(draft.rates).some(x=>x!==null))return {status:422};
  rows=await sql`UPDATE leadfinder_price_catalog SET published=draft,published_at=now(),revision=revision+1,updated_at=now() WHERE id=1 AND revision=${revision} RETURNING revision,draft,published,published_at`;
 }else rows=await sql`UPDATE leadfinder_price_catalog SET published=NULL,published_at=NULL,revision=revision+1,updated_at=now() WHERE id=1 AND revision=${revision} RETURNING revision,draft,published,published_at`;
 return rows.length?{status:200,data:adminCatalog(rows[0])}:{status:409};
}
