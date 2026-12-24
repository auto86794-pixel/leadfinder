import {db} from "../../lib/db.js";
import {authorize,json} from "../../lib/http.js";
import {parseChanges} from "../../lib/lead-schema.js";
export const runtime="nodejs";
export async function GET(req){
 const denied=await authorize(req);if(denied)return denied;
 try{const sql=db();const rows=await sql`SELECT payload FROM leadfinder_leads ORDER BY updated_at DESC LIMIT 10000`;return json({leads:rows.map(x=>typeof x.payload==="string"?JSON.parse(x.payload):x.payload)})}catch{return json({error:"A Neon-adatbázis nem elérhető."},503)}
}
export async function PATCH(req){
 const denied=await authorize(req,true);if(denied)return denied;
 if(Number(req.headers.get("content-length")||0)>4500000)return json({error:"Túl nagy módosítás."},413);
 let changes;try{changes=parseChanges(await req.json())}catch{}
 if(!changes)return json({error:"Érvénytelen leadmódosítás."},400);
 const {upserts,deletes}=changes;
 try{
 const sql=db(),queries=[];
 if(upserts.length)queries.push(sql`INSERT INTO leadfinder_leads(id,payload,updated_at)
 SELECT item->>'id',item,now() FROM jsonb_array_elements(${JSON.stringify(upserts)}::jsonb) item
 ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload,updated_at=now()`);
 if(deletes.length)queries.push(sql`DELETE FROM leadfinder_leads WHERE id IN (SELECT jsonb_array_elements_text(${JSON.stringify(deletes)}::jsonb))`);
 if(queries.length)await sql.transaction(queries);
 return json({saved:upserts.length,deleted:deletes.length});
 }catch{return json({error:"A felhőmentés nem sikerült."},503)}
}
