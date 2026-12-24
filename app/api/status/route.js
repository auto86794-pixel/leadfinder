import {authorize,json} from "../../lib/http.js";
import {aiConfigured} from "../../lib/ai-model.js";
import {db} from "../../lib/db.js";
export const runtime="nodejs";
export async function GET(req){
 const denied=await authorize(req);if(denied)return denied;
 try{const sql=db();await sql`SELECT 1 FROM leadfinder_leads LIMIT 1`;return json({database:true,version:"1.6.0",source:"OpenStreetMap",webSearch:aiConfigured(),googlePlaces:false,ai:aiConfigured(),websiteAudit:true,followups:true,offers:true})}
 catch{return json({database:false,version:"1.6.0",source:"OpenStreetMap",webSearch:aiConfigured(),googlePlaces:false,ai:aiConfigured(),websiteAudit:true,followups:true,offers:true},503)}
}
