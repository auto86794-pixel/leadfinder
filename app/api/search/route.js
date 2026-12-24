import {authorize,json} from "../../lib/http.js";
import {CITIES,CATS} from "../../lib/search-config.js";
export const runtime="nodejs";
export const maxDuration=30;
const cache=new Map();
const queryFor=(city,category)=>{const [lat,lon,radius]=CITIES[city];const q=CATS[category].map(t=>'nwr'+t+'["name"](around:'+radius+','+lat+','+lon+');').join('');return '[out:json][timeout:18];('+q+');out center 250;'};
export async function POST(req){
 const denied=await authorize(req,true);if(denied)return denied;
 let data;try{data=await req.json()}catch{return json({error:"Érvénytelen kérés."},400)}
 if(!data||typeof data.city!=="string"||typeof data.category!=="string"||!Object.hasOwn(CITIES,data.city)||!Object.hasOwn(CATS,data.category))return json({error:"Ismeretlen keresési beállítás."},400);
 const key=data.city+"|"+data.category;
 const hit=cache.get(key);if(hit&&Date.now()-hit.at<120000)return json(hit.payload);
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),24000);
 try{
 const response=await fetch("https://overpass.private.coffee/api/interpreter",{method:"POST",body:new URLSearchParams({data:queryFor(data.city,data.category)}),signal:ctrl.signal,headers:{"Accept":"application/json","User-Agent":"LeadFinder/1.1 (owner-only business pilot)"},cache:"no-store"});
 if(!response.ok)return json({error:"Az OpenStreetMap adatforrás hibát adott."},502);
 const body=await response.json();if(!Array.isArray(body.elements)||body.remark&&!body.elements.length)return json({error:"Az adatforrás nem tudta befejezni a lekérdezést."},502);
 const payload={elements:body.elements.slice(0,250)};
 if(cache.size>=30)cache.delete(cache.keys().next().value);cache.set(key,{at:Date.now(),payload});return json(payload)
 }catch{return json({error:"Az élő adatforrás átmenetileg nem elérhető."},502)}
 finally{clearTimeout(timer)}
}
