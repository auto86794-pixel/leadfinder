# LeadFinder 1.7 – Cívis Web Stúdió

Magyar nyelvű, egyadminos ügyfélszerzési fejlesztői pilot. Az 1.5 teljes funkciókészlete, szerkeszthető, nyomtatható ajánlatkészítővel bővítve. Az ingyenes OSM kereső változatlanul választható.

## Funkciók

- OpenStreetMap / Overpass élő kereső, település, kategória, kulcsszó, limit és weboldalmező szerinti szűréssel. A lekérdezés területét gyorsabb téglalap-szűrés előzi meg; a visszakapott középpontokból a szerver számítja a közelítő távolságot. Legfeljebb 250 forráselem, ezért nem teljes körű céglista.
- A természetes nyelvi keresési cél helyi szabályalapú vagy opcionális OpenAI értelmezése. Mindkét mód csak a kereső feltételeit állítja be; az élő céges találatokat továbbra is az OSM szolgáltatja.
- Eredeti OSM-forráslink és lekérési idő. A hiányzó mező nem bizonyítja, hogy az adat nem létezik.
- CRM: kézi rögzítés, mentés keresési találatokból, szerkesztés, státuszok, megjegyzések, törlés.
- Rekordonkénti Neon-szinkron, helyi tartalék és újrapróbálható függő műveletek.
- Négy státuszú értékesítési folyamat; helyi keresési előzmények; Excelben megnyitható CSV; JSON biztonsági mentés.
- Adminjelszavas belépés, aláírt, HttpOnly, SameSite=Strict, éles környezetben Secure cookie; Neonban tárolt bejelentkezési próbálkozáskorlát.
- **Webaudit:** egyszeri, szerveroldali, nyilvános főoldal-lekérés és kilencelemű technikai ellenőrzőlista (HTTPS, title, meta leírás, viewport, H1, canonical, HTML nyelvkód, Open Graph, JSON-LD). Eredmény, dátum és mért részletek CRM-be menthetők.
- **Utánkövetés:** prioritás, következő és utolsó megkeresési dátum, kapcsolat típusa, teendő, lejárt/mai/közelgő feladatok és teljesítési művelet. A dátumok Europe/Budapest időzónában értelmezettek.
- **AI minősítés:** mentett, nem minta leadekhez a meglévő mezők alapján, illetve a webaudit mért jeleiből legfeljebb három, előre meghatározott szolgáltatás kiválasztása, rövid értékelés és következő manuális lépés. Az eredmény a CRM JSONB rekordjában, JSON mentésben és CSV-exportban megőrizhető. A weboldal, audit, kategória vagy a kapcsolati mezők jelenlétének változásakor a kliens elavult értékelést töröl.
- A Neon adatbázisban külön napi AI-kérésszámláló tábla szükséges: db/002_ai_usage.sql. A régi leadek és utánkövetések megmaradnak.
- Google Places és Apify még nincs bekötve. Az utánkövetés nem küld automatikus külső értesítést.

## Első élesítés (Vercel)

1. Csomagold ki a projektet; a package.json fájl legyen a Git-repository gyökerében. Az összes fájlt töltsd fel a saját Git repositorydba, az .env.local, .vercel és node_modules könyvtárak nélkül.
2. A jelenlegi privát pilot a **leadfinder-c4t1** Vercel-projektben fut, az auto86794-pixel/leadfinder GitHub repositoryból. Frissítéshez ne hozz létre új Vercel-projektet; másold az új csomag teljes tartalmát a meglévő Git-mappába (a .git könyvtárat ne töröld), commit és push. Régió: Frankfurt (fra1). Framework: Next.js.
3. A Neon projekt neve **LeadFinder**, régiója Frankfurt, adatbázisa **leadfinder**. A db/001_init.sql sémát a létrehozott külön adatbázison már alkalmaztuk; új adatbázis esetén futtasd egyszer a Neon SQL Editorban. Az 1.3 db/002_ai_usage.sql migrációját is alkalmazd (a külön LeadFinder adatbázison már létrehoztuk). Az 1.6 nem igényel új SQL-migrációt. A leadtábla szerkezete nem változik.
4. Vercel Project Settings > Environment Variables: DATABASE_URL (Neon pooled connection URI), AUTH_SECRET (legalább 32 karakter), ADMIN_PASSWORD (legalább 16 karakter). A létrehozott Vercel-projektben ezek szerveroldali, érzékeny változóként már beállítottak. A leadfinder-c4t1 projektben a felhasználó már beállította saját ADMIN_PASSWORD értékét; frissítéshez nem kell átírni. Ne másold be nyilvános Gitbe vagy chatbe.
5. Új deploy után az alkalmazás kezdőlapján jelentkezz be. A fejlécben a „Neon felhőmentés aktív” csak sikeres adatbázis-lekérés után jelenik meg.
6. Üzleti célú Vercel-üzemeltetéshez válassz jogosult csomagot; a Hobby csomag személyes vagy nem kereskedelmi használatra szolgál. Éles domain csak a számlázási és jogosultsági feltételek rendezése után.
7. Saját domain: Vercel Project Settings > Domains, leadfinder.hu. A Vercel által megjelenített DNS rekordokat a domain regisztrátoránál állítsd be; a pontos rekordok projektfüggők. A www változatot is felveheted, egyiket irányítsd át a másikra. A projekt még nem irányítja át a leadfinder.hu domaint.

## Opcionális AI aktiválása

1. OpenAI API-projekt létrehozása, számlázás és felhasználási keretek beállítása. A ChatGPT-előfizetés nem helyettesíti az API-hozzáférést.
2. Vercel > Settings > Environment Variables: **OPENAI_API_KEY** (Sensitive, szerveroldali, soha ne küldd chatben vagy Gitbe). Alapértelmezett modell: gpt-6-luna; az OPENAI_MODEL opcionálisan gpt-6.1-terra, gpt-6.2-sol vagy gpt-6.3-astra értéket fogad el. Az adott modellnek elérhetőnek kell lennie az API-projektedben.
3. **AI_DAILY_LIMIT** opcionális, alapérték 20, tartomány 1–100 egész kérés naponta. A Neon atomi számlálója egy munkatérben minden párhuzamos kérésre érvényes; sikertelen, de elindított kérések is fogyasztják. A nap Europe/Budapest szerint vált. Ez kéréslimit, nem forintban meghatározott kiadási plafon; az API-szolgáltatónál is állíts be költségfigyelést. Az alkalmazás 600 karakteres keresőszöveget és 700 max_output_tokens limitet használ.
4. Új deploy, belépés, AI minősítés menü: kapcsolat ellenőrzése. A keresőben az AI értelmezés gomb csak akkor aktív, ha konfigurált a kulcs, elérhető a kvótatábla és van még napi keret. A CRM egyedi lead részleteiben külön indítható a minősítés.
5. Mindkét AI-hívás csak kifejezett gombnyomásra indul. Az AI értelmezésnek átadott szabad szövegbe ne írj személyes vagy bizalmas adatot; a nyilvánvaló e-mailt, magyar telefonszámot és HTTP(S) URL-t a szerver elutasítja, de ez nem teljes anonimizálás. A minősítéshez csak megengedett tevékenységkategória, a weboldal- és kapcsolatmezők jelenléte, valamint a mentett audit ellenőrzési jelzései kerülnek a külső API-hoz; cégnevet, URL-t, kapcsolati adatot, jegyzetet vagy HTML-t nem továbbítunk. A kérésben store:false szerepel; ez önmagában nem jelent nulla szolgáltatói adatmegőrzést.
6. Az AI által javasolt szolgáltatások csak az adott jelekhez hozzárendelt listából választhatók. A minősítés címkéje szabályalapú és nem vásárlási szándék, üzletkötési valószínűség vagy garantált SEO-eredmény. A szöveges ajánlás tévedhet, ellenőrizd. Az AI-kulcs hiányában az összes korábbi funkció és a már mentett értékelések elérhetők.

## 1.7 – Prémium belépőoldal

- A felhasználó által választott 1. látványterv alapján osztott asztali nézet: balra irodai fotó debreceni háttérrel, jobbra a bézs, zöld-arany bejelentkezési felület.
- 900 px alatt egymás alatti reszponzív elrendezés: felül a képes borító és alul a teljes belépési űrlap. A mobilbarát mezőméret legalább 52 px magas.
- A helyi, generált WebP kép alig 112 KB, nem kell hozzá külső képforrás. A feliratok és belépőmezők valódi HTML-elemek, nem a kép részei.
- A belépés, munkamenet és a CRM/Ajánlatok működési kódja nem változott. Új kulcs, SQL vagy adatbázis-változás nem szükséges.
- 36 sikeres helyi teszt, sikeres Next.js build; a helyi production HTTP-smoke igazolta a bejelentkező űrlapot, a hibajelzést, a DOM-sorrendet, a kép és a CSS kiszolgálását, a hitelesített munkatér és a hitelesítetlen API-védelem működését. A mobilos CSS-szabályokat teszt ellenőrzi; tényleges mobilböngészős vizuális ellenőrzés az élesítés után következik.

## 1.6.1 – Ajánlatkészítő elérhetőségének javítása

- A CRM Művelet oszlopában külön Ajánlat készítése / Ajánlat szerkesztése gomb; a lead részleteinek tetején is megjelenik.
- Az Ajánlatok menü egyetlen mentett, valódi lead esetén azonnal előtölti a szerkeszthető ajánlattervezetet. Ez csak előnézet, nem ír adatot mentés nélkül. Több lead esetén válaszd ki a listából a vállalkozást.
- Az új kliensfájl neve leadfinder-1.6.1.js. A Next.js ezt tölti be, a korábbi fájl az esetleges megmaradt Git-másolatban nem lesz használva. A böngésző nem töltheti be az előző kliensverziót ugyanarról az URL-ről.
- Megjelenítési hiba esetén nem marad üres a nézet: látható hibaüzenet és újrapróbálás jelenik meg.
- Új SQL-migráció, adatbázis-változás és kulcs nem szükséges.

## 1.6 – Ajánlatkészítő

- Mentett, nem minta lead részletei > Ajánlat készítése, vagy az Ajánlatok menü. A mentett AI-minősítés szolgáltatásazonosítóiból, ennek hiányában a webaudit technikai jeleiből, vagy kézi igényfelméréshez indul szerkeszthető tervezet. Nem indít új fizetős AI-hívást.
- Az ajánlatadó és címzett adatai, tárgy, bevezető, legfeljebb 12 tétel, tartalom, mennyiség, egységár, árkezelés, érvényesség, ütemezés és fizetési feltételek szabadon szerkeszthetők. Az árak, adókezelés és ÁFA-mérték nincs automatikusan meghatározva. A véglegesítés csak a szükséges mezők kitöltésével engedélyezett.
- Ajánlat mentése: a meglévő Neon JSONB leadrekordhoz, JSON biztonsági mentéshez; a CSV-ben ajánlatszám, állapot és kiszámított fizetendő összeg.
- Tervezet, véglegesítve, kiküldve (kézi jelölés). Az utóbbi nem küld e-mailt; a korai értékesítési állapotot az Ajánlat státuszba lépteti. Nyomtatás / PDF: a böngésző nyomtatási párbeszédében válaszd a Mentés PDF-ként opciót. Nem végleges vagy lejárt ajánlat tervezetként jelenik meg.
- Leadenként egy aktuális ajánlat; nincs verziótörténet. A korábbi kliensverzió ne legyen megnyitva ugyanahhoz az adatbázishoz. A mentett audit vagy minősítés módosítása nem írja felül a már elkészített ajánlatot.

## 1.5 – AI webes vállalkozáskeresés

- A kereső képernyőn két külön művelet választható: **OSM keresés** (API-kulcs nélkül) és **AI webes keresés indítása** (díjköteles). Az AI-feltételértelmezés nem indít webkeresést. Nincs automatikus fizetős fallback az OSM hibája esetén; minden webkeresés előtt külön megerősítés jelenik meg.
- A szerver a már beállított OPENAI_API_KEY értéket és OPENAI_MODEL modellt (alapértelmezés: gpt-6-luna) használja az OpenAI Responses API-ban a hosted `web_search` eszközzel. A modellnek jogosultnak kell lennie a webes eszköz használatára, az API-fióknak működő számlázással kell rendelkeznie. A kérés élő webhozzáférést kér, nem garantálja az egyes találatok naprakészségét.
- Egy alkalmazáskérés legfeljebb 10 vállalkozásjelöltet, 2 beépített eszközhívást és legfeljebb 2500 generált tokent kér. A webes eszköz és a felhasznált tokenek szolgáltatói díja külön számlázódik. A napi AI_DAILY_LIMIT keresésekre, AI-feltételértelmezésre és minősítésekre közös, atomi számláló; sikertelen, de elindított kérés is fogyaszt egyet. Ez nem pénzügyi plafon, az API-t külön díjazási és költségfigyelési feltételekkel kell használni.
- A szerver az OpenAI tool outputban ténylegesen visszakapott forrás-URL-ek és URL-citationök listájával egyezteti a modell által javasolt linkeket. Forrás nélküli, modell által kitalált URL, nem támogatott link és másik városra vonatkozó jelölt nem kerül be. A forráslink-egyezés nem bizonyítja önmagában a vállalkozási állítás helyességét; a találat és az esetleges saját weboldal **ellenőrzendő jelölt**.
- A kereső és a CRM forrásoszlopában kattintható forráslink, a lead részleteiben a megtalált forráscím, URL, a weboldaljelölt forrása és a lekérés időpontja látszik; a mentett mezők a meglévő Neon JSONB rekordban, CSV/JSON-exportban megőrződnek. Nem gyűjtünk automatikusan telefonszámot vagy e-mail címet, és nem találunk ki weboldalt. A weboldalmező üressége nem bizonyítja a weboldal hiányát. Minden AI-jelölt mentése külön megerősítést igényel.
- Csak keresési települést, kategóriát, limitet, opcionális üzleti kulcsszót és a weboldalmező-szűrés jelzőjét küldjük az AI webkereséshez; a kulcsszóban ne adjon meg személyes vagy bizalmas adatot. A CRM tartalma nem kerül a kérésbe.
- A `[leadfinder.web-search]` runtime napló a kódot, HTTP státuszt/számlálót, forrásszámot és időtartamot rögzíti, nem a kulcsot, a keresőszöveget vagy a visszaadott cégadatokat. A tényleges keresés a felhasználó által elindított első éles kéréskor tesztelendő. A 1.4 Vercel naplójában Private.coffee HTTP 504, a tartalék Overpass-végponton hálózati hiba volt; ezért van a külön webes adatforrás.

## 1.4 – adatforráskezelés

- A Private.coffee Overpass az elsődleges szolgáltató. A privát, egyadminos manuális pilotban átmeneti hálózati vagy szerverhibánál legfeljebb egy második kísérlet az Overpass API (DE) végponttal, csak szűk kereséshez (legfeljebb 18 km, nem az összes vállalkozástípus egyszerre). A kérések sorosak, szigorú idő- és válaszméret-korláttal. A tartalék kikapcsolható az `OSM_PILOT_BACKUP=off` szerveroldali környezeti változóval.
- A szolgáltató 429-es kéréskorlátja, 401/403/406/451-es hozzáférés-tiltása, 400-as lekérdezési hibája vagy Retry-After várakozási jelzése esetén nem próbálunk másik végpontra váltani. A folyamaton belül azonos kérések összevonva, teljes eredmények 10 percig gyorsítótárazva; a cache és a várakozási állapot serverless instance-onként működik, nem globális. Az alkalmazás egyetlen adminisztrátori felhasználó manuális, alacsony volumenű tesztelésére szolgál.
- Az eredmény mellett látható a tényleges forrás, a lekérés időpontja, a cache-találat, a részleges válasz és a 250 elemes mintakorlát jelzése. HTTP 200 üres részleges válasz nem sikeres nulla találatként jelenik meg.
- Vercel runtime logs: `[leadfinder.search]` sorok; szolgáltatóazonosító, válaszkód, időtartam, eredményszám. Titkos változó, kérés tartalma és üzleti találatok nem kerülnek naplózásra. Az előző verzió általános hibaüzenetéből és az üres runtime naplókból a konkrét upstream hiba nem volt megállapítható.
- A szolgáltatások megosztott infrastruktúrájúak, nem garantált az elérhetőség. A privát piloton túli nyilvános vagy előfizetéses termékhez saját Overpass-példány, adatlicencnek megfelelő helyi index vagy engedéllyel használt, SLA-val rendelkező adatforrás szükséges. A tartalék nem szolgáltatói tiltás vagy kvóta megkerülésére szolgál. Az OSM ODbL eredet és forráslink megmarad.

## Helyi fejlesztés

Node.js 22+ és npm szükséges. A package-lock.json rögzíti az ellenőrzött csomagokat.

```bash
npm ci
cp .env.example .env.local
# add meg biztonságosan a saját fejlesztői környezet változóit
npm run check
npm run build
npm run dev
```

A helyi dev környezethez lehetőleg külön Neon fejlesztői branch használata ajánlott. Ne használj éles CRM adatokat fejlesztési teszteléshez.

## Fontos korlátok

- Az alkalmazás egyetlen adminisztrátori munkatér. Ügyfélfiókok, többfelhasználós jogosultságok és előfizetések későbbi fejlesztés.
- A CRM-módosítások rekordalapon, utolsó sikeres mentés elve szerint szinkronizálódnak; a keresési előzmények böngészőhelyiek. Az 1.7-re frissítés után használd az új verziót minden eszközön, mert korábbi kliensek mentése felülírhatja az új mezőket. A helyi tartalékadatok miatt csak megbízható eszközön használd.
- A nyílt térképadatbázis nem teljes cégnyilvántartás, az Overpass rendelkezésre állása változhat. Az alkalmazás nem állítja, hogy egy hiányzó rekordmező valódi weboldalhiányt jelent.
- Az OSM-adatok forrása és ODbL licence az exportban is szerepel. A céges megkeresés előtt ellenőrizd az adat pontosságát és a jogszerű felhasználást.
- A mintaadatok fiktívek és külön jelöltek. A szoftver nem küld automatikusan e-mailt.
- A Google Places és egyéb licencköteles adatforrás exportja/tartós tárolása előtt ellenőrizni kell a szolgáltatási és licencfeltételeket.
- A Webaudit csak a nyilvános főoldal letöltött HTML-jét ellenőrzi, nem rendereli az oldalt JavaScript-tel, nem futtat Lighthouse/PageSpeed mérést, nem mér helyezést, nem igazol teljes Schema.org érvényességet, és nem ad SEO/GEO-garanciát. A HTTP-kérést, átirányításokat, nyilvános IPv4-címeket, portokat, méretet és időt biztonsági korlátok védik; egyes IPv6-only, botvédett, tömörített vagy túl nagy oldalak nem elemezhetők. Az audit pontszáma az észlelt alapfeltételek súlyozott összegét jelenti, nem a vállalkozás vásárlási esélyét.
- Csak az engedélyezetten, nyilvánosan megtekinthető weboldalakat vizsgáld. Nincs tömeges automatikus crawl, nincs belépési fal vagy botvédelem megkerülése.

## Ellenőrzés

34 helyi JS egység- és megjelenítési teszt sikeres, köztük a CRM közvetlen gombjának, az egy- és többleades Ajánlatok nézetnek, az előtöltött auditnak és mentés nélküli előnézetnek a DOM-alapú ellenőrzése. Next.js production build sikeres. A hitelesített kezdőlap, Ajánlatok menü, nyomtatási kód és hitelesítés nélküli API-hozzáférés helyi HTTP-smoke ellenőrzése sikeres. A PDF nyomtatási párbeszéd tényleges működését és az új ajánlat éles Neon-mentését az új deploy után kell ellenőrizni. Nem indítottunk fizetős AI-kérést. A korábbi Neon/Vercel beállítások megmaradnak, új SQL-migráció vagy API-kulcs nem kell. Az 1.4-es Overpass adatforrás elérhetősége továbbra sem garantált.

## 2.2.0 – Szolgáltatási árkatalógus és csomagajánló

A telepítéshez lásd az OLVASS-EL.txt fájlt. A saját díjak helyi katalógusban
tárolódnak, külön JSON-export/import lehetőséggel. A mentett ajánlati árak,
a kedvezmény és a havi díjtípus a meglévő Neon JSONB payloadban maradnak.
Nincs új adatbázis-migráció vagy fizetős AI-hívás. A régi verziójú
ajánlatok alapértelmezésben egyszeri, kedvezmény nélküli ajánlatok.

## 2.3.0 – közös felhőalapú szolgáltatási árkatalógus
A db/004_price_catalog.sql egyetlen új singleton táblát hoz létre a LeadFinder
meglévő Neon adatbázisában. Az admin /api/catalog GET/PUT bejelentkezést és
mutációnál azonos origint igényel. A mentés és közzététel külön művelet,
optimista revízió-ellenőrzéssel. A /api/public-prices GET kizárólag publikált,
fix szolgáltatássorokat és árakat ad vissza, más ügyfél- vagy tervezetadat nélkül.
A Cívis oldalon az önálló /arak oldal ezt a nyilvános JSON-felületet olvassa.
A közzététel legfeljebb 60 másodperces CDN-gyorsítótárazást használhat.
A meglévő 2.2 böngészőkatalógus csak szerkesztési tervezetként importálódik,
nem írja felül a Neonban meglévő katalógust és magától nem jelenik meg nyilvánosan.
A 19 előkészített javasolt ár csak gombnyomásra kerül a szerkesztőbe.
