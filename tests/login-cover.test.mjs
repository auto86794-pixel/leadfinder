import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,statSync} from "node:fs";
import postcss from "postcss";
const css=readFileSync(new URL("../app/globals.css",import.meta.url),"utf8");
const page=readFileSync(new URL("../app/page.js",import.meta.url),"utf8");
const root=postcss.parse(css);
test("cover uses an actual optimized local photo, above the login panel in document order",()=>{
 const asset=new URL("../public/leadfinder-office-1.7.webp",import.meta.url);
 const bytes=readFileSync(asset);assert.equal(bytes.subarray(8,12).toString(),"WEBP");assert.ok(statSync(asset).size<300000);
 assert.ok(page.includes('src="/leadfinder-office-1.7.webp"'));
 const hero=page.indexOf('<section className="login-hero"'),panel=page.indexOf('<section className="login-panel"'),form=page.indexOf('<form action="/api/auth/login" method="post">');
 assert.ok(hero>=0&&hero<panel&&panel<form);
 assert.match(page,/id="password" name="password" type="password"[^>]+autoComplete="current-password" required maxLength=\{1024\}/);
 assert.ok(page.includes('role="alert"'));
});
test("cover CSS uses two desktop columns and one column at phone/tablet widths",()=>{
 const styles={};
 root.walkRules(".login-page.login-cover",rule=>{
  if(rule.parent.type==="root"){rule.walkDecls("grid-template-columns",d=>styles.desktop=d.value)}
  else if(rule.parent.type==="atrule"&&rule.parent.name==="media"&&rule.parent.params==="(max-width:900px)"){rule.walkDecls("grid-template-columns",d=>styles.mobile=d.value)}
 });
 assert.equal(styles.desktop,"minmax(0,57fr) minmax(0,43fr)");
 assert.equal(styles.mobile,"1fr");
 let cover=false,minHeight=false,formWidth=false;
 root.walkRules(".login-cover .login-hero-photo",r=>r.walkDecls("object-fit",d=>{if(d.value==="cover")cover=true}));
 root.walkAtRules("media",r=>{if(r.params==="(max-width:900px)")r.walkRules(".login-cover .login-hero",rr=>rr.walkDecls("min-height",()=>minHeight=true))});
 root.walkRules(".login-cover .login-card form input",r=>r.walkDecls("width",d=>{if(d.value==="100%")formWidth=true}));
 assert.ok(cover&&minHeight&&formWidth);
});
