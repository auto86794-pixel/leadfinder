import {load} from "cheerio";

export const AUDIT_CHECKS=[
 ["https","HTTPS",15],
 ["title","Oldalcím (title)",15],
 ["description","Meta leírás",15],
 ["viewport","Mobilos viewport",10],
 ["h1","H1 címsor",10],
 ["canonical","Canonical URL",10],
 ["language","HTML nyelvkód",5],
 ["openGraph","Open Graph mezők",10],
 ["jsonLd","JSON-LD strukturált adat",10]
];
const compact=(v,max=200)=>String(v??"").replace(/\s+/g," ").trim().slice(0,max);
export function scoreChecks(checks){return AUDIT_CHECKS.reduce((n,[id,,weight])=>n+(checks.some(c=>c.id===id&&c.pass===true)?weight:0),0)}
export function analyzeHtml(html,finalUrl,headers={}){
 const $=load(html);
 const title=compact($("title").first().text());
 const meta=name=>compact($("meta").filter((_,e)=>String($(e).attr("name")||"").toLowerCase()===name).first().attr("content"),300);
 const og=prop=>compact($("meta").filter((_,e)=>String($(e).attr("property")||"").toLowerCase()===prop).first().attr("content"),300);
 const description=meta("description"),viewport=meta("viewport"),h1=compact($("h1").first().text()),lang=compact($("html").attr("lang"),60);
 const canonical=compact($("link").filter((_,e)=>String($(e).attr("rel")||"").toLowerCase().split(/\s+/).includes("canonical")).first().attr("href"),300);
 let canonicalValid=false;try{const u=new URL(canonical,finalUrl);canonicalValid=!!canonical&&["http:","https:"].includes(u.protocol)&&!u.username&&!u.password}catch{}
 const validJsonLd=$("script[type]").filter((_,e)=>String($(e).attr("type")||"").toLowerCase().trim()==="application/ld+json").toArray().filter(e=>{try{const obj=JSON.parse($(e).text());return obj&&typeof obj==="object"&&!Array.isArray(obj)&&Object.keys(obj).length>0||Array.isArray(obj)&&obj.length>0&&obj.some(v=>v&&typeof v==="object")}catch{return false}}).length;
 const robots=[meta("robots"),meta("googlebot"),String(headers["x-robots-tag"]||"")].filter(Boolean).join("; ");
 const hasNoindex=/(?:^|[\s,;:])(?:noindex|none)(?:$|[\s,;])/.test(robots.toLowerCase());
 const values={
  https:[new URL(finalUrl).protocol==="https:","A végső oldal protokollja: "+new URL(finalUrl).protocol],
  title:[!!title,title||"Nem szerepel a letöltött HTML-ben."],
  description:[!!description,description||"Nem szerepel a letöltött HTML-ben."],
  viewport:[/width\s*=\s*device-width/i.test(viewport),viewport||"Nincs megadva."],
  h1:[!!h1,h1||"Nem található nem üres H1."],
  canonical:[canonicalValid,canonicalValid?canonical:"Nincs értelmezhető canonical URL."],
  language:[!!lang,lang||"Nincs nyelvkód."],
  openGraph:[!!og("og:title")&&!!og("og:description"),"OG title: "+(og("og:title")?"van":"hiányzik")+"; OG description: "+(og("og:description")?"van":"hiányzik")],
  jsonLd:[validJsonLd>0,validJsonLd?validJsonLd+" feldolgozható JSON-LD blokk; a séma érvényességét nem vizsgáljuk.":"Nem található feldolgozható JSON-LD blokk."]
 };
 const checks=AUDIT_CHECKS.map(([id,label,weight])=>({id,label,weight,pass:Boolean(values[id][0]),detail:compact(values[id][1],320)}));
 return {checks,score:scoreChecks(checks),indexSignal:hasNoindex?"noindex":robots?"egyéb robots-jelzés":"nincs noindex-jelzés",htmlTitle:title,hasContactLink:$("a[href]").toArray().some(e=>/^(tel:|mailto:)/i.test(String($(e).attr("href")||"").trim()))}
}
