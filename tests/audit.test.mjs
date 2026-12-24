import test from "node:test";
import assert from "node:assert/strict";
import {validatedUrl,publicIPv4,resolvePinned} from "../app/lib/public-url.js";
import {fetchPublicHomepage} from "../app/lib/fetch-public.js";
import {analyzeHtml} from "../app/lib/audit-checks.js";
import {cleanDate,cleanAudit} from "../app/lib/audit-schema.js";
test("reject nonpublic IPs, dangerous protocols, ports, credentials and internal names",async()=>{
 for(const value of ["http://127.0.0.1","http://[::1]","http://0x7f000001","http://user:pass@example.com","https://example.com:81","file:///etc/passwd","http://foo.internal","http://169.254.169.254"])assert.throws(()=>validatedUrl(value));
 for(const ip of ["10.0.0.1","100.64.1.1","127.0.0.1","169.254.169.254","172.20.1.1","192.168.1.1","198.18.0.1","224.0.0.1","240.1.1.1","::1"])assert.equal(publicIPv4(ip),false);
 assert.equal(publicIPv4("8.8.8.8"),true);
 assert.equal(validatedUrl("https://example.com/path?token=x").href,"https://example.com/");
 await assert.rejects(()=>resolvePinned("example.com",async()=>["8.8.8.8","127.0.0.1"]));
});
test("redirects are revalidated and IP is pinned",async()=>{
 const calls=[];const mock=async(u,ip)=>{calls.push([u.href,ip]);return {status:302,location:"http://169.254.169.254"}};
 await assert.rejects(()=>fetchPublicHomepage("https://example.com",{resolve4:async()=>["8.8.8.8"],request:mock}));assert.equal(calls.length,1);assert.equal(calls[0][1],"8.8.8.8");
 const response=await fetchPublicHomepage("example.com",{resolve4:async()=>["8.8.8.8"],request:async()=>({status:200,html:"<html></html>",headers:{},bytes:13})});assert.equal(response.finalUrl,"https://example.com/");
});
test("checklist returns measured results, not claimed ranking",()=>{
 const html='<html lang="hu"><head><title>Cívis teszt</title><meta name="description" content="Leírás"><meta name="viewport" content="width=device-width"><link rel="canonical" href="https://example.com/"><meta property="og:title" content="Cím"><meta property="og:description" content="Leírás"><script type="application/ld+json">{"@type":"Organization"}</script></head><body><h1>Cím</h1><a href="tel:+361000000">Telefon</a></body></html>';
 const good=analyzeHtml(html,"https://example.com/");assert.equal(good.score,100);assert.equal(good.hasContactLink,true);
 const poor=analyzeHtml("<html><head><meta name='robots' content='noindex'></head><body>Hi</body></html>","http://example.com/");assert.equal(poor.score,0);assert.equal(poor.indexSignal,"noindex");
 const c=cleanAudit({version:1,checkedAt:"2026-12-24T12:00:00Z",requestedUrl:"https://example.com/",finalUrl:"https://example.com/",score:0,...good});assert.equal(c.score,100);
 assert.equal(cleanDate("2026-02-31"),"");assert.equal(cleanDate("2026-12-24"),"2026-12-24")
});
