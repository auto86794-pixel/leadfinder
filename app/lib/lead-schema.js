import {cleanVisibility} from "./visibility/schema.js";
import {cleanOffer} from "./offer-schema.js";
import {cleanAssessment} from "./ai-schema.js";
import {cleanAudit,cleanDate} from "./audit-schema.js";
const fields=["id","name","category","city","address","phone","email","website","source","sourceUrl","sourceTitle","websiteSourceUrl","webModel","notes","date","savedDate","nextAction","contactMethod"];
const stages=["Új lead","Kapcsolatfelvétel","Ajánlat","Megnyert"];
export function validId(v){return typeof v==="string"&&/^[a-zA-Z0-9._:-]{1,160}$/.test(v)}
function url(v){if(!v)return "";try{const u=new URL(v);return ["http:","https:"].includes(u.protocol)&&!u.username&&!u.password?u.href:""}catch{return ""}}
export function cleanLead(value){
 if(!value||typeof value!=="object"||!validId(value.id)||typeof value.name!=="string"||!value.name.trim())return null;
 const out={};for(const k of fields)out[k]=typeof value[k]==="string"?value[k].slice(0,k==="notes"?4000:1000):"";
 out.id=value.id;out.name=out.name.trim().slice(0,300);out.website=url(out.website);out.sourceUrl=url(out.sourceUrl);out.websiteSourceUrl=url(out.websiteSourceUrl);
 out.status=stages.includes(value.status)?value.status:"Új lead";out.demo=value.demo===true;
 out.priority=["Normál","Magas","Alacsony"].includes(value.priority)?value.priority:"Normál";
 out.nextContact=cleanDate(value.nextContact);out.lastContact=cleanDate(value.lastContact);
 out.contactMethod=["","Telefon","E-mail","Személyes","Egyéb"].includes(out.contactMethod)?out.contactMethod:"";
 const audit=cleanAudit(value.audit);if(audit)out.audit=audit;const visibility=cleanVisibility(value.visibilityAudit,out.website);if(visibility&&!out.demo)out.visibilityAudit=visibility;const assessment=cleanAssessment(value.aiAssessment);if(assessment&&!out.demo)out.aiAssessment=assessment;const offer=cleanOffer(value.offer);if(offer&&!out.demo)out.offer=offer;
 return out
}
export function parseChanges(value){
 if(!value||!Array.isArray(value.upserts)||!Array.isArray(value.deletes)||value.upserts.length+value.deletes.length>1000)return null;
 const upserts=value.upserts.map(cleanLead);if(upserts.some(x=>x===null)||!value.deletes.every(validId))return null;
 const ids=new Set();for(const lead of upserts){if(ids.has(lead.id))return null;ids.add(lead.id)}
 if(value.deletes.some(id=>ids.has(id)))return null;return {upserts,deletes:[...new Set(value.deletes)]}
}
