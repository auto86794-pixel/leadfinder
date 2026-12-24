import {cookies} from "next/headers";
import Script from "next/script";
import {configured,verifySession,COOKIE} from "./lib/auth.js";
export const dynamic="force-dynamic";
export default async function Page({searchParams}){
 const params=await searchParams;
 const authenticated=verifySession((await cookies()).get(COOKIE)?.value);
 if(!authenticated){
  const messages={invalid:"Hibás jelszó. Próbáld újra.",database:"Az adatbázis nem elérhető. Ellenőrizd a Neon-beállítást.",configuration:"A bejelentkezés még nincs konfigurálva.",limit:"Túl sok próbálkozás. Várj 15 percet."};
  return <main className="login-page"><section className="login-card"><div className="login-logo"><span className="brandmark">L<span/></span><strong>Lead<span>Finder</span></strong></div><div className="eyebrow">Cívis Web Stúdió</div><h1>{configured()?"Belépés a munkatérbe":"Kezdeti beállítás"}</h1><p>{configured()?"A vállalkozáskereső és CRM csak jogosult felhasználók számára elérhető.":"A privát, egyadminos pilot még nincs konfigurálva."}</p>{params?.error&&<div className="msg">{messages[params.error]||"Nem sikerült a bejelentkezés."}</div>}{configured()?<form action="/api/auth/login" method="post"><div className="field"><label htmlFor="password">Adminjelszó</label><input id="password" name="password" type="password" autoComplete="current-password" required maxLength={1024}/></div><button className="btn primary" type="submit">Belépés</button></form>:<div className="info"><strong>A Vercel Environment Variables felületén:</strong><p>DATABASE_URL, ADMIN_PASSWORD (legalább 16 karakter), AUTH_SECRET (legalább 32 karakter). Futtasd a csomagban szereplő SQL-migrációt, majd deployold újra.</p></div>}<p className="smallnote">LeadFinder 1.6.1 · Privát fejlesztői pilot</p></section></main>
 }
 return <><div className="layout"><aside className="sidebar">
 <a className="brand" href="#kereses"><div className="brandmark">L<span/></div><div>Lead<b>Finder</b><small>ÜZLETI MUNKATÉR</small></div></a>
 <div className="workspace"><div className="avatar">CW</div><div><strong>Cívis Web Stúdió</strong><small>Saját munkaterület</small></div></div><div className="navlabel">MUNKATERÜLET</div><nav id="nav">
 <button className="navbutton active" data-page="kereses"><span className="ni">⌕</span> Vállalkozáskereső</button>
 <button className="navbutton" data-page="crm"><span className="ni">▤</span> Lead CRM <span className="navcount" id="navcount">0</span></button>
 <button className="navbutton" data-page="pipeline"><span className="ni">◫</span> Értékesítési folyamat</button>
 <button className="navbutton" data-page="audit"><span className="ni">◈</span> Webaudit</button>
 <button className="navbutton" data-page="ai"><span className="ni">✦</span> AI minősítés</button>
 <button className="navbutton" data-page="offers"><span className="ni">▤</span> Ajánlatok</button>
 <button className="navbutton" data-page="followups"><span className="ni">◉</span> Utánkövetés</button>
 <button className="navbutton" data-page="history"><span className="ni">↺</span> Keresési előzmények</button></nav>
 <div className="navlabel">RENDSZER</div><nav><button className="navbutton" data-page="sources"><span className="ni">◉</span> Adatforrások</button><button className="navbutton" data-page="help"><span className="ni">?</span> Súgó</button></nav>
 <div className="sidebar-bottom"><div className="sidecall"><div className="sidetitle"><span className="dot"/> Pilot verzió 1.6.1</div><p>Élő üzleti adatok, átlátható források.</p></div><div className="sidefoot">LeadFinder · Cívis Web Stúdió</div></div></aside>
 <main><header className="topbar"><div className="top-left"><button id="menuToggle" aria-label="Menü" className="mobilemenu">☰</button><span className="crumb">Munkaterület</span><span className="slash">/</span><strong id="crumb">Vállalkozáskereső</strong></div><div className="top-right"><button className="live" id="cloudSync" title="Felhőmentés frissítése"><i/> Adatbázis ellenőrzése…</button><form action="/api/auth/logout" method="POST"><button type="submit" className="btn small">Kilépés</button></form></div></header>
 <div id="app"/><footer>LeadFinder · 1.6.1 &nbsp; • &nbsp; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap közreműködők · ODbL</a><span id="storageFooter">Privát munkatér</span></footer></main></div>
 <div className="toast" id="toast" role="status"/><dialog id="modal"><div id="modalContent"/></dialog>
 <Script src="/leadfinder-1.6.1.js" strategy="afterInteractive"/></>
}
