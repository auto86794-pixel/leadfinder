import {createHmac,randomBytes,timingSafeEqual,createHash} from "node:crypto";
export const COOKIE="leadfinder_session";
const MAX_AGE=8*60*60;
const hash=(x)=>createHash("sha256").update(String(x??"")).digest();
function same(a,b){return timingSafeEqual(hash(a),hash(b))}
export function configured(){return (process.env.ADMIN_PASSWORD||"").length>=16&&(process.env.AUTH_SECRET||"").length>=32}
export function checkPassword(p){return configured()&&typeof p==="string"&&p.length<=1024&&same(p,process.env.ADMIN_PASSWORD)}
function sign(s){return createHmac("sha256",process.env.AUTH_SECRET).update(s).digest("base64url")}
export function issueSession(now=Date.now()){
 if(!configured())throw Error("Auth not configured");
 const data=Buffer.from(JSON.stringify({exp:Math.floor(now/1000)+MAX_AGE,nonce:randomBytes(18).toString("base64url"),version:1})).toString("base64url");return data+"."+sign(data)
}
export function verifySession(token,now=Date.now()){
 if(!configured()||typeof token!=="string"||token.length>2048)return false;
 const [data,signature,...rest]=token.split(".");if(!data||!signature||rest.length||!same(sign(data),signature))return false;
 try{const p=JSON.parse(Buffer.from(data,"base64url").toString("utf8"));return p.version===1&&Number.isInteger(p.exp)&&p.exp>now/1000&&p.exp<=Math.floor(now/1000)+MAX_AGE}catch{return false}
}
export const cookieOpts=()=>({httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/",maxAge:MAX_AGE});
export function sameOrigin(req){
 const origin=req.headers.get("origin");if(!origin)return false;
 try{
  const source=new URL(origin),target=new URL(req.url),host=req.headers.get("host");
  if(!["https:","http:"].includes(source.protocol)||source.username||source.password||source.pathname!=="/"||source.search||source.hash)return false;
  // Next.js can normalize a loopback URL to localhost; the actual request Host is
  // the browser destination. Never trust a client-supplied forwarded host.
  const protocol=process.env.VERCEL==="1"?"https:":target.protocol;
  return host?source.host.toLowerCase()===host.toLowerCase()&&source.protocol===protocol:source.origin===target.origin;
 }catch{return false}
}
export function clientHash(req){const ip=(req.headers.get("x-forwarded-for")||"unknown").split(",")[0].trim();return createHmac("sha256",process.env.AUTH_SECRET||"unconfigured").update(ip).digest("hex")}
