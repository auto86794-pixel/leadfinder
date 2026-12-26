import {db} from "../../lib/db.js";
import {publicCatalog} from "../../lib/catalog.js";
export const runtime="nodejs";
export const dynamic="force-dynamic";
function response(data,status=200){
 return Response.json(data,{status,headers:{"Access-Control-Allow-Origin":"*","Cache-Control":status===200?"public, max-age=0, s-maxage=60":"no-store","X-Content-Type-Options":"nosniff"}});
}
export async function GET(){
 try{const sql=db();const [row]=await sql`SELECT published,published_at FROM leadfinder_price_catalog WHERE id=1`;if(!row)throw Error();return response(publicCatalog(row))}catch{return response({published:false,services:[],error:"Az árlista átmenetileg nem elérhető."},503)}
}
