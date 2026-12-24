import {cookies} from "next/headers";
import {COOKIE,verifySession,sameOrigin} from "./auth.js";
export const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function authorize(req,mutating=false){
 if(!verifySession((await cookies()).get(COOKIE)?.value))return json({error:"Jelentkezz be."},401);
 if(mutating&&!sameOrigin(req))return json({error:"Érvénytelen kérés forrása."},403);
 return null;
}
