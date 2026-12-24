import {NextResponse} from "next/server";
import {COOKIE,sameOrigin} from "../../../lib/auth.js";
export async function POST(req){
 if(!sameOrigin(req))return new Response("Forbidden",{status:403});
 const r=NextResponse.redirect(new URL("/",req.headers.get("origin")),303);r.cookies.set(COOKIE,"",{path:"/",maxAge:0,httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict"});return r
}
