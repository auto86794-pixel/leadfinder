import {cleanVisibilitySource} from "./visibility/offer-plan.js";
import {cleanDate} from "./audit-schema.js";
export const OFFER_STATES=["draft","ready","sent"];
export const PRICE_MODES=["unset","gross","net","no_vat"];
export const MAX_ITEMS=12,MAX_UNIT_PRICE=100_000_000;
const str=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const iso=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():"";
const price=v=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=MAX_UNIT_PRICE?v:null;
const vat=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=100?Math.round(v*100)/100:null;
export function offerTotals(o){
 const items=Array.isArray(o?.items)?o.items:[];
 const base=items.reduce((sum,i)=>sum+(price(i?.unitPrice)===null||!Number.isInteger(i?.quantity)||i.quantity<1||i.quantity>100?0:i.unitPrice*i.quantity),0);
 const allPriced=items.length>0&&items.every(i=>price(i?.unitPrice)!==null&&Number.isInteger(i?.quantity)&&i.quantity>=1&&i.quantity<=100);
 if(!allPriced)return {base,vat:null,total:null,complete:false};
 if(o.taxMode==="net"){
  const rate=vat(o.vatRate);if(rate===null)return {base,vat:null,total:null,complete:false};
  const tax=Math.round(base*rate/100);return {base,vat:tax,total:base+tax,complete:true}
 }
 if(o.taxMode==="gross"||o.taxMode==="no_vat")return {base,vat:null,total:base,complete:true};
 return {base,vat:null,total:null,complete:false}
}
export function readyOffer(o){
 return Boolean(o?.issuer&&o?.issuerDetails&&o?.recipient&&o?.title&&o?.validUntil&&o?.items?.length&&o.items.every(i=>i.label&&i.description)&&offerTotals(o).complete)
}
export function cleanOffer(o){
 if(!o||o.version!==1||typeof o.id!=="string"||!/^LF-[0-9]{8}-[A-F0-9]{8}$/.test(o.id)||!Array.isArray(o.items)||o.items.length>MAX_ITEMS)return null;
 const createdAt=iso(o.createdAt),updatedAt=iso(o.updatedAt);if(!createdAt||!updatedAt)return null;
 const items=o.items.map(i=>({label:str(i?.label,180),description:str(i?.description,1000),quantity:Number.isInteger(i?.quantity)&&i.quantity>=1&&i.quantity<=100?i.quantity:null,unitPrice:price(i?.unitPrice),...(cleanVisibilitySource(i?.visibilitySource)?{visibilitySource:cleanVisibilitySource(i.visibilitySource)}:{})}));
 const taxMode=PRICE_MODES.includes(o.taxMode)?o.taxMode:"unset";
 const result={version:1,id:o.id,createdAt,updatedAt,state:OFFER_STATES.includes(o.state)?o.state:"draft",issuer:str(o.issuer,180),issuerDetails:str(o.issuerDetails,600),recipient:str(o.recipient,250),recipientDetails:str(o.recipientDetails,600),title:str(o.title,180),intro:str(o.intro,2000),items,taxMode,vatRate:taxMode==="net"?vat(o.vatRate):null,validUntil:cleanDate(o.validUntil),schedule:str(o.schedule,500),terms:str(o.terms,1000),basis:["ai","audit","visibility","manual"].includes(o.basis)?o.basis:"manual",auditAt:iso(o.auditAt),assessmentAt:iso(o.assessmentAt)};
 if(!readyOffer(result))result.state="draft";
 return result
}
