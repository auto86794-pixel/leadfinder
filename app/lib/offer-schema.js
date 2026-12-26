import {cleanVisibilitySource} from "./visibility/offer-plan.js";
import {cleanDate} from "./audit-schema.js";
export const OFFER_STATES=["draft","ready","sent"];
export const PRICE_MODES=["unset","gross","net","no_vat"];
export const MAX_ITEMS=12,MAX_UNIT_PRICE=100_000_000;
const str=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const iso=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():"";
const price=v=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=MAX_UNIT_PRICE?v:null;
const vat=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=100?Math.round(v*100)/100:null;
const discount=v=>v===undefined?0:typeof v==="number"&&Number.isInteger(v)&&v>=0&&v<=100?v:null;
export function offerTotals(o){
 const items=Array.isArray(o?.items)?o.items:[];
 const valid=i=>price(i?.unitPrice)!==null&&Number.isInteger(i?.quantity)&&i.quantity>=1&&i.quantity<=100;
 const sum=rows=>rows.reduce((n,i)=>n+(valid(i)?i.unitPrice*i.quantity:0),0);
 const monthly=items.filter(i=>i.billing==="monthly"),once=items.filter(i=>i.billing!=="monthly");
 const d=discount(o?.discountPercent), rate=vat(o?.vatRate);
 const modeOK=o?.taxMode==="gross"||o?.taxMode==="no_vat"||(o?.taxMode==="net"&&rate!==null);
 const calc=rows=>{
  const base=sum(rows),off=d===null?null:Math.round(base*d/100),net=off===null?null:base-off;
  const complete=rows.every(valid)&&d!==null&&modeOK&&items.length>0;
  const tax=complete&&o.taxMode==="net"?Math.round(net*rate/100):null;
  return {base,vat:tax,total:complete?net+(tax??0):null,complete,discount:off};
 };
 const a=calc(once),m=calc(monthly),complete=a.complete&&m.complete;
 const out={base:a.base,vat:a.vat,total:a.total,complete};
 if(monthly.length||d!==0){out.discount=a.discount;out.monthlyBase=m.base;out.monthlyDiscount=m.discount;out.monthlyVat=m.vat;out.monthlyTotal=monthly.length?m.total:null;out.hasMonthly=monthly.length>0;out.hasOnce=once.length>0;}
 return out;
}
export function readyOffer(o){
 return Boolean(o?.issuer&&o?.issuerDetails&&o?.recipient&&o?.title&&o?.validUntil&&o?.items?.length&&o.items.every(i=>i.label&&i.description)&&offerTotals(o).complete)
}
export function cleanOffer(o){
 if(!o||o.version!==1||typeof o.id!=="string"||!/^LF-[0-9]{8}-[A-F0-9]{8}$/.test(o.id)||!Array.isArray(o.items)||o.items.length>MAX_ITEMS)return null;
 const createdAt=iso(o.createdAt),updatedAt=iso(o.updatedAt);if(!createdAt||!updatedAt)return null;
 const items=o.items.map(i=>({label:str(i?.label,180),description:str(i?.description,1000),quantity:Number.isInteger(i?.quantity)&&i.quantity>=1&&i.quantity<=100?i.quantity:null,unitPrice:price(i?.unitPrice),...(i?.billing==="monthly"?{billing:"monthly"}:{}),...(cleanVisibilitySource(i?.visibilitySource)?{visibilitySource:cleanVisibilitySource(i.visibilitySource)}:{})}));
 const taxMode=PRICE_MODES.includes(o.taxMode)?o.taxMode:"unset";
 const result={version:1,id:o.id,createdAt,updatedAt,state:OFFER_STATES.includes(o.state)?o.state:"draft",issuer:str(o.issuer,180),issuerDetails:str(o.issuerDetails,600),recipient:str(o.recipient,250),recipientDetails:str(o.recipientDetails,600),title:str(o.title,180),intro:str(o.intro,2000),items,taxMode,vatRate:taxMode==="net"?vat(o.vatRate):null,validUntil:cleanDate(o.validUntil),schedule:str(o.schedule,500),terms:str(o.terms,1000),basis:["ai","audit","visibility","manual"].includes(o.basis)?o.basis:"manual",auditAt:iso(o.auditAt),assessmentAt:iso(o.assessmentAt)};
 if(o.discountPercent!==undefined)result.discountPercent=discount(o.discountPercent);
 if(!readyOffer(result))result.state="draft";
 return result
}
