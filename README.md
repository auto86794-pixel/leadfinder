# LeadFinder 1.4 – Cívis Web Stúdió

Magyar nyelvű, egyadminos ügyfélszerzési fejlesztői pilot. Az 1.3 teljes funkciókészlete, kiegészítve javított Overpass-adatforráskezeléssel, pontosabb hibajelzéssel és korlátozott, független tartalék végponttal a privát pilotban.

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
3. A Neon projekt neve **LeadFinder**, régiója Frankfurt, adatbázisa **leadfinder**. A db/001_init.sql sémát a létrehozott külön adatbázison már alkalmaztuk; új adatbázis esetén futtasd egyszer a Neon SQL Editorban. Az 1.3 db/002_ai_usage.sql migrációját is alkalmazd (a külön LeadFinder adatbázison már létrehoztuk). Az 1.4 nem igényel új SQL-migrációt. A leadtábla szerkezete nem változik.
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
- A CRM-módosítások rekordalapon, utolsó sikeres mentés elve szerint szinkronizálódnak; a keresési előzmények böngészőhelyiek. Az 1.4-re frissítés után használd az új verziót minden eszközön, mert korábbi kliensek mentése felülírhatja az új mezőket. A helyi tartalékadatok miatt csak megbízható eszközön használd.
- A nyílt térképadatbázis nem teljes cégnyilvántartás, az Overpass rendelkezésre állása változhat. Az alkalmazás nem állítja, hogy egy hiányzó rekordmező valódi weboldalhiányt jelent.
- Az OSM-adatok forrása és ODbL licence az exportban is szerepel. A céges megkeresés előtt ellenőrizd az adat pontosságát és a jogszerű felhasználást.
- A mintaadatok fiktívek és külön jelöltek. A szoftver nem küld automatikusan e-mailt.
- A Google Places és egyéb licencköteles adatforrás exportja/tartós tárolása előtt ellenőrizni kell a szolgáltatási és licencfeltételeket.
- A Webaudit csak a nyilvános főoldal letöltött HTML-jét ellenőrzi, nem rendereli az oldalt JavaScript-tel, nem futtat Lighthouse/PageSpeed mérést, nem mér helyezést, nem igazol teljes Schema.org érvényességet, és nem ad SEO/GEO-garanciát. A HTTP-kérést, átirányításokat, nyilvános IPv4-címeket, portokat, méretet és időt biztonsági korlátok védik; egyes IPv6-only, botvédett, tömörített vagy túl nagy oldalak nem elemezhetők. Az audit pontszáma az észlelt alapfeltételek súlyozott összegét jelenti, nem a vállalkozás vásárlási esélyét.
- Csak az engedélyezetten, nyilvánosan megtekinthető weboldalakat vizsgáld. Nincs tömeges automatikus crawl, nincs belépési fal vagy botvédelem megkerülése.

## Ellenőrzés

20 helyi JS egységteszt: sikeres, köztük 7 új Overpass-ellenőrzés. Next.js production build: sikeres. Négy helyi HTTP-smoke ellenőrzés: sikeres (jogosulatlan és idegen origin kérések elutasítása, érvénytelen keresés, hitelesített alkalmazáshéj). A külső API-válaszokat a tesztek szimulálják; élő adatforrás és az OpenAI modell válasza éles futtatással külön ellenőrzendő. Az 1.3 a Vercelben sikeresen deployolt, a felhasználó belépett, a Neon felhőmentést működőnek jelezte a felület, az AI API-változó és napi 20 kéréses limit elérhető volt. A képernyőn az élő keresés hibával zárult; a konkrét kiváltó ok a régi naplózás hiánya miatt nem bizonyított. Új deploy után az 1.4 élő tesztje szükséges, nem garantált a külső szolgáltatók elérhetősége. A meglévő Neon és Vercel környezeti változók megmaradnak, a DNS-hez nem történt módosítás.
