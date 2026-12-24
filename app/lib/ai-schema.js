import {LABELS,SERVICES,MODELS} from "./ai-model.js";
export function cleanAssessment(value){
 if(!value||value.version!==1||!MODELS.includes(value.model)||!Number.isFinite(Date.parse(value.createdAt)))return null;
 if(!["Ellenőrzendő","Mért fejlesztési jel","Kevés mért hiány"].includes(value.ranking)||!Array.isArray(value.evidence)||!Array.isArray(value.serviceIds)||value.evidence.length>16||value.serviceIds.length>3)return null;
 if(!value.evidence.every(id=>typeof id==="string"&&Object.hasOwn(LABELS,id))||!value.serviceIds.every(id=>typeof id==="string"&&Object.hasOwn(SERVICES,id)))return null;
 if(typeof value.summary!=="string"||typeof value.nextStep!=="string"||!value.summary.trim()||!value.nextStep.trim())return null;
 return {version:1,createdAt:new Date(value.createdAt).toISOString(),model:value.model,ranking:value.ranking,evidence:[...new Set(value.evidence)],serviceIds:[...new Set(value.serviceIds)],summary:value.summary.slice(0,500),nextStep:value.nextStep.slice(0,350)};
}
