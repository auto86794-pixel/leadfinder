import {NextResponse} from "next/server";
import {configured,checkPassword,issueSession,cookieOpts,COOKIE,sameOrigin,clientHash} from "../../../lib/auth.js";
import {allowLogin,clearLogin} from "../../../lib/db.js";
export const runtime="nodejs";
const go=(req,err)=>NextResponse.redirect(new URL(err?"/?error="+err:"/",req.headers.get("origin")),303);
export async function POST(req){
 if(!sameOrigin(req))return new Response("Forbidden",{status:403});
 if(!configured())return go(req,"configuration");
 const ct=req.headers.get("content-type")||""; if(!ct.includes("application/x-www-form-urlencoded"))return go(req,"invalid");
 if(Number(req.headers.get("content-length")||0)>4096)return go(req,"invalid");
 let data;try{data=await req.formData()}catch{return go(req,"invalid")}
 const key=clientHash(req);
 try{if(!await allowLogin(key))return go(req,"limit")}catch{return go(req,"database")}
 if(!checkPassword(data.get("password")))return go(req,"invalid");
 try{await clearLogin(key)}catch{}
 const response=go(req);response.cookies.set(COOKIE,issueSession(),cookieOpts());return response;
}
