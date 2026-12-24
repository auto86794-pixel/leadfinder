import {isIP} from "node:net";
import ipaddr from "ipaddr.js";

// No direct IP literals, credentials, nonstandard ports, paths or query strings.
// The product examines only the public website's root; redirects are separately validated.
const suffixes=[".localhost",".local",".internal",".test",".invalid",".onion",".home.arpa",".lan",".corp"];
export function validatedUrl(value,{redirect=false}={}){
 if(typeof value!=="string"||!value.trim()||value.length>2048)throw Error("Érvénytelen weboldalcím.");
 let raw=value.trim();
 if(!/^[a-z][a-z0-9+.-]*:/i.test(raw))raw="https://"+raw;
 let u;try{u=new URL(raw)}catch{throw Error("Érvénytelen weboldalcím.")}
 const host=u.hostname.toLowerCase().replace(/\.$/,"");
 if(!["https:","http:"].includes(u.protocol)||u.username||u.password||u.port||isIP(host)||host.startsWith("[")||!host.includes(".")||suffixes.some(s=>host.endsWith(s))||host==="localhost"||host.length>253)throw Error("Csak nyilvános, szabványos HTTP(S) webdomain vizsgálható.");
 if(!/^[a-z0-9.-]+$/.test(host)||host.split(".").some(s=>!s||s.length>63||s.startsWith("-")||s.endsWith("-")))throw Error("Érvénytelen domain.");
 // Force root for the initial requested address. Preserve redirect path but strip credentials / fragment.
 u.hostname=host;u.hash="";
 if(!redirect){u.pathname="/";u.search=""}
 return u;
}
const denied=["0.0.0.0/8","10.0.0.0/8","100.64.0.0/10","127.0.0.0/8","169.254.0.0/16","172.16.0.0/12","192.0.0.0/24","192.0.2.0/24","192.88.99.0/24","192.168.0.0/16","198.18.0.0/15","198.51.100.0/24","203.0.113.0/24","224.0.0.0/4","240.0.0.0/4"].map(ipaddr.parseCIDR);
export function publicIPv4(value){
 try{const a=ipaddr.parse(value);return a.kind()==="ipv4"&&a.range()==="unicast"&&!denied.some(cidr=>a.match(cidr))}catch{return false}
}
export async function resolvePinned(host,resolver){
 const addresses=await resolver(host);
 if(!Array.isArray(addresses)||!addresses.length||addresses.length>64||addresses.some(ip=>!publicIPv4(ip)))throw Error("A domain nem támogatott vagy nem nyilvános IP-tartományra mutat.");
 return addresses[0];
}
