import {db} from "../../lib/db.js";
import {authorize,json} from "../../lib/http.js";
import {adminCatalog,readCatalog,validateChange,changeCatalog} from "../../lib/catalog.js";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(req){
 const denied=await authorize(req);if(denied)return denied;
 try{return json(adminCatalog(await readCatalog(db())))}catch{return json({error:"Az árkatalógus adatbázisa nem elérhető. Ellenőrizd a 004-es migrációt."},503)}
}
export async function PUT(req){
 const denied=await authorize(req,true);if(denied)return denied;
 if(!req.headers.get("content-type")?.includes("application/json")||Number(req.headers.get("content-length")||0)>20000)return json({error:"Érvénytelen kérés."},400);
 let change;try{const raw=await req.text();if(raw.length>20000)return json({error:"Túl nagy kérés."},413);change=validateChange(JSON.parse(raw))}catch{}
 if(!change)return json({error:"Érvénytelen árkatalógus vagy árkezelés."},400);
 try{const r=await changeCatalog(db(),change);
 return r.status===200?json(r.data):json({error:r.status===409?"Az árkatalógust közben módosították. Frissíts a mentés előtt.":"A közzétételhez legalább egy mentett ár szükséges."},r.status)}
 catch{return json({error:"Az árkatalógus mentése nem sikerült."},503)}
}
