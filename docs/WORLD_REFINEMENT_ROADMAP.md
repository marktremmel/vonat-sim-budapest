# Dunakanyar Szimulátor — Multi-Agent Orchestration & World Refinement Roadmap

> **Phase 1 Audit & Master Roadmap** (eredeti audit: 2026-11-15 · **Utolsó frissítés: 2026-11-29 — Phase 5–6 Complete (Run 10 + Bug-Hunt & Handoff)**).
> Ez a dokumentum a projekt rendszerszintű állapotát, a párhuzamos multi-agent szabályokat, valamint Budapest és a Dunakanyar **39 alzónás Hero Zone** bejárási listáját tartalmazza pontos koordinátákkal és valós készültségi állapottal.
>
> **Master Handoff (2026-11-29):** [docs/HANDOFF_2026_11_29.md](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/docs/HANDOFF_2026_11_29.md) · **Asset & Prompt Guide:** [docs/ASSET_AND_PROMPTS_GUIDE.md](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/docs/ASSET_AND_PROMPTS_GUIDE.md).

---

## 1. Multi-Agent Orchestration & Sync Protocol (`szob-fele`)

A kódbázis három egyedi tulajdonsága miatt a párhuzamos agenteknek szigorú fájlbirtoklási és build-szinkronizációs szabályokat kell követniük:

1. **Lapos globális névtér ([tools/build_sim.py](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/tools/build_sim.py)):**
   - A `build_sim.py` az `ORDER` listában felsorolt sorrendben fűzi össze a `web/src/*.js` fájlokat egyetlen `<script>` blokkba ([dist/index.html](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/dist/index.html) és a gyökér [index.html](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/index.html) fájlba), eltávolítja az `import`/`export` kulcsszavakat, és **azonnal hibával leáll, ha két fájlban azonos nevű top-level `const`/`let`/`var`/`function`/`class` található**.
   - **Szabály:** Minden új top-level konstanst vagy segédfüggvényt kötelező fájlspecifikus prefixszel ellátni (pl. `KELETI_`, `PLAZA_`, `TRAM_FIX_`).
2. **Központi "Hotspot" fájlok ([web/src/main.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/main.js), [web/src/geom.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/geom.js), [web/src/shaders.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/shaders.js)):**
   - Egyszerre **csak egy agent** szerkesztheti közvetlenül ugyanazt a fájlt ugyanabban a körben, vagy izolált `workspace: "share"` ágon dolgoznak, és a **Coordinator** fésüli össze a diffeket.
3. **Egyetlen Build & Bake kapu:**
   - Python bake szkripteket (`bake_city.py`, `bake_cityx.py`, `bake_context.py`) és a `python3 tools/build_sim.py && node tools/test_sim.mjs` parancsot csak a **Coordinator** futtatja a körök végén, miután az érintett JS/Python változások összeértek.

### A 6 Agent Fájlbirtoklási Mátrixa

| Agent név | Fókuszterület | Elsődleges birtokolt fájlok | Szinkronizált érintkezési pontok |
| :--- | :--- | :--- | :--- |
| **`1-scale-dedup`** | Lépték-koherencia, duplikált nevezetességek irtása, Ferihegy/Dél-BP határ | [web/src/landmarks.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/landmarks.js) (régi duplikátumok), [web/src/unified.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/unified.js), `tools/verify_scale_coherence.mjs` | `lmBoxes` a [web/src/main.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/main.js)-ben |
| **`2-roads-trams`** | Útcsatlakozások, Margit híd összevonás, villamossínek magasság-stabilizálása | [web/src/trams.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/trams.js), `buildRoads` & `buildCityExtras` a [web/src/geom.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/geom.js)-ben | `roadSurfaceAt`, `demRidge` |
| **`3-vehicles-traffic`** | AI forgalom ív-követése, kereszteződés-váltás, vezethető autó ütközése | [web/src/traffic.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/traffic.js), [web/src/car.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/car.js), [web/src/collide.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/collide.js) | `carWorld` / `carSurf` a [web/src/main.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/main.js)-ben |
| **`4-urban-plazas`** | Földszinti üzletportálok, plázák (malls), terek burkolata, BKK megállók | `FACADE_GLSL` a [web/src/shaders.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/shaders.js)-ben, [web/src/streetbits.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/streetbits.js), [tools/bake_context.py](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/tools/bake_context.py) | `bake_city.py` újrasütés (Coordinator) |
| **`5-keleti-railways`** | Keleti pályaudvar csarnoka, peronok, Baross tér, keleti vágánymező & felsővezeték | `buildTrainsheds` / Keleti modell ([web/src/landmarks.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/landmarks.js)), `kind===0` city rail felsővezeték ([web/src/geom.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/geom.js)) | [tools/bake_cityx.py](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/tools/bake_cityx.py) |
| **`6-hero-zones`** | A 39 kiemelt budapesti & dunakanyari zóna „Városliget-recept” szerinti kidolgozása | Új modul javasolt: `web/src/herozones.js` (beillesztve a `build_sim.py ORDER`-be!) + célzott `landmarks.js` kiegészítések | `lmBoxes`, `build_sim.py` |

---

## 2. Phase 1 Forenzikus Diagnózis — A 7 Rendszerszintű Gyökérok (Aktuális állapot: 2026-11-27)

Az alábbi táblázat foglalja össze a Phase 1-ben feltárt 7 fő gyökérok jelenlegi helyzetét (Runs 1–5 + Audit után):

1. **[MEGOLDVA] Duplikált és „wonky” nevezetességek (`landmarks.js`, `main.js`):** A duplázó `parlament`/`bazilika` tömbök eltávolítva, Citadella + Szabadság-szobor domborzatra illesztve (+ rombolható torony/erőd), `lmBoxes` kizárások bekötve (az Oktogon `26 m`-es pontos sugarával és a Blaha Corvin-only védelmével).
2. **[MEGOLDVA] Dupla szerkezetek a Margit hídon és a Duna-hidakon (`trams.js`, `geom.js`):** Villamos-hídfedélzet duplikáció törölve, csempehatáron átívelő híd-összefűzés javítva.
3. **[MEGOLDVA] Villamossínek fel-le ugrálása (`geom.js`):** 8 m-es alosztás, `waterAt`/`coverAt` alapú Duna-ellenőrzés és `roadSurfaceAt` szinkron bevezetve.
4. **[MEGOLDVA] Járművek, forgalom & BKK ütközési fizika (`traffic.js`, `car.js`):** Javított csomóponti ívkövetés, sűrűbb városi forgalom, valós idejű AI+player tömegarányos ütközési/tolási fizika, 18 m-es csuklós busz csuklókinematika, `Space` ugratás + kieső ragdoll E-roller/Bubi esések, összetörhető utcabútor-ütközők.
5. **[MEGOLDVA] Keleti pályaudvar és Baross tér (`landmarks.js`, `main.js`, `geom.js`):** Áttört üveg-vas csarnok, süllyesztett Baross téri M2/M4 aluljáró-udvar, felsővezeték-kapuk és Keleti torki vágányok kijavítva.
6. **[MEGOLDVA] Épületek, földszinti boltok & utcabútorok (`shaders.js`, `streetbits.js`):** 2.5D ray-box `windowInterior` parallax minden procedurális épületen, 6-féle budapesti `applyShopfront` üzletportál + 10-színes `shopPalette`, 4 eltérő stílusú terasz (Bécsi bisztró, Márvány cukrászda, Romkocsma lounge, Álló espresso bár), MOL Bubi, postaláda, tűzcsap-gejzír, 3D BKK busz/troli + M1/M2/M4 metró (`metro.js`, `trams.js`).
7. **[RÉSZBEN MEGOLDVA / Külső DEM szükséges] Lépték-koherencia és Dél-Pest (`main.js`, `grass.js`, `shaders.js`):** A méretarányok egységesítve és a `line2`/`line71`/`s21` vonalak közti `line70`-koordináta-szivárgás megszüntetve; viszont **Liszt Ferenc Repülőtér (Ferihegy)** továbbra is a `line70` `world.json` DEM keleti-déli határán kívül esik (külső `S21` / kiterjesztett DEM sütés kell hozzá).

> *Megjegyzés:* Az eredeti 7 gyökérok részletes Phase 1 leírása az archívumban megmaradt referenciaként; minden aktív munka innentől a lenti 39-Zónás Mester-Ellenőrzőlista fennmaradó `[ ]` / `[~]` tételeire és a Runs 1–5 utáni polírra fókuszál.

---

## 3. A 39 Kiemelt Helyszín (36+ Zóna) — Státusz, Koordináták & Csempék

**Összesítés (2026-11-28, Run 9 után):** **23 kész `[x]` · 2 részleges `[~]` · 15 hátralévő `[ ]`** *(40 sor az alzónamegosztással)*.

Minden koordináta a `web/data/world.json` (70-es vonal keret: `E` kelet, `N` észak méterben) és a `web/data/city/index.json` (`t_i_j.json`) alapján számítva:

| Státusz | # | Helyszín (Hero Zone) | Lat, Lon | 70-es Keret (E, N) | Városi csempe | Meglévő adatok (csempében) |
| :-: | :- | :--- | :--- | :--- | :--- | :--- |
| `[x]` | 1 | **Margit híd & Margitsziget bejáró** | `47.5147, 19.0433` | `20309, 6472` | `t_13_8.json` | 225 poly · 86 part · 333 út · 55 sín · 192 park · 6321 fa |
| `[x]` | 2 | **Gellért-hegy, Citadella & Szabadság-szobor** | `47.4869, 19.0465` | `20549, 3381` | `t_10_8.json` | 442 poly · 8 part · 175 út · 7 sín · 278 park · 17436 fa (+ M4 Szt. Gellért tér) |
| `[x]` | 3 | **Országház & Kossuth Lajos tér** | `47.5071, 19.0457` | `20489, 5627` | `t_13_8.json` | 225 poly · 86 part · 333 út · 55 sín · 192 park · 6321 fa (+ M2 Kossuth tér) |
| `[x]` | 4 | **Szent István-bazilika & Szent István tér** | `47.5008, 19.0540` | `21112, 4927` | `t_12_9.json` | 768 poly · 38 part · 303 út · 3 sín · 160 park · 5196 fa |
| `[x]` | 5 | **Oktogon (Andrássy út × Nagykörút)** | `47.5053, 19.0637` | `21841, 5427` | `t_12_10.json` | 823 poly · 0 part · 233 út · 12 sín · 124 park · 2958 fa (Run 4 + M1 javítva) |
| `[x]` | 6 | **Blaha Lujza tér (Corvin Áruház & Europeum)** | `47.4962, 19.0706` | `22359, 4415` | `t_11_10.json` | 776 poly · 14 part · 298 út · 17 sín · 368 park · 2535 fa (Run 4 + M2 javítva) |
| `[x]` | 7 | **Astoria (Kiskörút × Rákóczi út)** | `47.4943, 19.0601` | `21570, 4204` | `t_11_9.json` | 633 poly · 24 part · 462 út · 31 sín · 502 park · 4194 fa (`herozones_p4.js` + M2) |
| `[x]` | 8 | **Kálvin tér (Korona, Ref. templom, Szabó Ervin)** | `47.4897, 19.0616` | `21690, 3681` | `t_11_9.json` | Run 9: Kálvin téri Református Templom + Szabó Ervin Könyvtár (Wenckheim-palota) + M3/M4 |
| `[x]` | 9 | **Dohány utcai Zsinagóga & Herzl Tivadar tér** | `47.4959, 19.0605` | `21600, 4382` | `t_11_9.json` | 633 poly · 24 part · 462 út · 31 sín · 502 park · 4194 fa (`herozones_p4.js`) |
| `[x]` | 10 | **Madách Imre tér (Madách-házak íves kapuja)** | `47.4979, 19.0569` | `21330, 4604` | `t_11_9.json` | 633 poly · 24 part · 462 út · 31 sín · 502 park · 4194 fa (`herozones_p4.js`) |
| `[ ]` | 11 | **Mikszáth Kálmán tér (Palotanegyed)** | `47.4902, 19.0664` | `22043, 3748` | `t_11_10.json` | 776 poly · 14 part · 298 út · 17 sín · 368 park · 2535 fa |
| `[ ]` | 12 | **Egyetem tér (ELTE ÁJK & Egyetemi templom)** | `47.4904, 19.0585` | `21450, 3770` | `t_11_9.json` | 633 poly · 24 part · 462 út · 31 sín · 502 park · 4194 fa |
| `[ ]` | 13a | **V. ker.: Szabadság tér (MTV székház, MNB)** | `47.5035, 19.0505` | `20849, 5227` | `t_12_9.json` | 768 poly · 38 part · 303 út · 3 sín · 160 park · 5196 fa |
| `[ ]` | 13b | **V. ker.: CEU (Nádor utca)** | `47.5005, 19.0493` | `20759, 4893` | `t_12_8.json` | 304 poly · 62 part · 313 út · 29 sín · 200 park · 3738 fa |
| `[x]` | 14 | **Deák tér – Erzsébet tér (Óriáskerék) – Vörösmarty tér** | `47.4979, 19.0542` | `21127, 4604` | `t_11_9.json` | Run 4 szökőkút, BKK pavilon, Akvárium, Óriáskerék + M1/M2 csomópont |
| `[x]` | 15 | **Corvinus Egyetem & Nagyvásárcsarnok (Fővám tér)** | `47.4862, 19.0583` | `21456, 3392` | `t_10_9.json` | Run 8: Zsolnay rombusztetős Nagyvásárcsarnok, Corvinus korinthoszi oszlopcsarnok & M4 Fővám |
| `[x]` | 16 | **ELTE BTK (Trefort-kert, Múzeum krt.)** | `47.4932, 19.0618` | `21698, 4082` | `t_11_9.json` | Run 4 belső `4/A` szárny, Gólyavár üveg, udvari asztalok & szobor |
| `[x]` | 17 | **BME Campus (K ép.) + Szent Gellért tér** | `47.4813, 19.0555` | `21222, 2764` | `t_10_9.json` | Run 8: BME K épület neoreneszánsz főhomlokzat + patinás rézkupola & M4 Szt. Gellért |
| `[ ]` | 18 | **ELTE TTK & TáTK (Lágymányosi Campus)** | `47.4727, 19.0615` | `21675, 1802` | `t_9_9.json` | 283 poly · 73 part · 390 út · 16 sín · 1626 park · 9738 fa |
| `[x]` | 19 | **Nehru part & Bálna Budapest** | `47.4834, 19.0609` | `21655, 2990` | `t_10_9.json` | Run 8: Közraktárak + görbülő geodézikus üveg Bálna-héj & Nehru parti sétány |
| `[x]` | 20 | **Müpa (Művészetek Palotája) & Nemzeti Színház** | `47.4696, 19.0713` | `22411, 1525` | `t_8_10.json` | Run 8: Hajóorr Nemzeti Színház + vízmedence + spirál Ziggurat + Müpa konzolos üvegcsarnok |
| `[x]` | 21 | **BudaPart & MOL Campus (Kopaszi-gát)** | `47.4678, 19.0576` | `21520, 1246` | `t_8_9.json` | Run 8: 143 m csavart MOL Campus felhőkarcoló (SkyDeck + zöld teraszok) & BudaPart stég |
| `[x]` | 22 | **Móricz Zsigmond körtér (Gomba, Villamosok)** | `47.4772, 19.0470` | `20572, 2292` | `t_9_8.json` | Run 9: 1942-es kör alakú Bauhaus Gomba pavilon szökőkúttal + Szt. Imre-szobor + M4 |
| `[x]` | 23 | **Keleti pályaudvar, Baross tér & Arena Mall** | `47.5004, 19.0840` | `23365, 4882` | `t_12_11.json` | Csarnok + aluljáró + keleti vágánymező + M2/M4 Keleti pu. |
| `[x]` | 24 | **Nyugati tér, Nyugati pu. & WestEnd (tetőkert)** | `47.5106, 19.0573` | `21360, 6016` | `t_13_9.json` | Run 4 WestEnd magasság, nyílt vágányágy, Eiffel tér & Ferdinánd híd javítva |
| `[x]` | 25 | **Papp László Sportaréna & Puskás Aréna** | `47.5020, 19.1010` | `24412, 5180` | `t_12_12.json` | Run 9: Puskás Aréna (38 pilon, gyep & háromszintes lelátó) + Papp László Sportaréna ("Kavics") |
| `[ ]` | 26 | **MTK Stadion (Új Hidegkuti Nándor Stadion)** | `47.4910, 19.0956` | `24236, 3837` | `t_11_12.json` | 155 poly · 0 part · 173 út · 52 sín · 109 park · 201 fa |
| `[ ]` | 27 | **Örs vezér tere (Árkád, Sugár, Gomba, HÉV)** | `47.5034, 19.1365` | `27308, 5216` | `t_12_15.json` | 348 poly · 5 part · 276 út · 64 sín · 336 park · 14103 fa |
| `[ ]` | 28 | **Zenit Korzó (Bosnyák tér / Zugló új központ)** | `47.5204, 19.1102` | `25333, 7106` | `t_14_13.json` | 1146 poly · 15 part · 225 út · 27 sín · 271 park · 11790 fa |
| `[ ]` | 29 | **Éles-sarok (Éleskanyar, Dreher, felüljárók)** | `47.4892, 19.1462` | `28037, 3637` | `t_11_16.json` | 151 poly · 0 part · 123 út · 20 sín · 57 park · 807 fa |
| `[ ]` | 30a | **Kőbánya alsó vasútállomás** | `47.4835, 19.1268` | `26580, 3003` | `t_10_14.json` | 322 poly · 6 part · 220 út · 36 sín · 137 park · 4152 fa |
| `[ ]` | 30b | **Kőbánya felső vasútállomás** | `47.4897, 19.1360` | `27270, 3692` | `t_11_15.json` | 174 poly · 1 part · 154 út · 43 sín · 100 park · 2787 fa |
| `[ ]` | 31 | **Népliget (Groupama Aréna, Buszpályaudvar)** | `47.4765, 19.0970` | `24342, 2225` | `t_9_12.json` | 213 poly · 5 part · 281 út · 20 sín · 134 park · 5454 fa |
| `[ ]` | 32 | **Határ út (M3/villamos terminál, Shopmark)** | `47.4637, 19.1268` | `26580, 802` | `t_8_14.json` | 227 poly · 2 part · 240 út · 41 sín · 258 park · 6324 fa |
| `[ ]` | 33 | **Liszt Ferenc Repülőtér (1, 2A/2B, SkyCourt)** | `47.4369, 19.2556` | `36253, -2178` | *Kívül (`ti=5,tj=24`)* | **70-es DEM-en kívül (`N<0`)**; S21 DEM-ben (`world_s21.json`) benne van! |
| `[ ]` | 34 | **Szentlélek tér & Flórián tér (Óbuda, H5)** | `47.5404, 19.0445` | `20399, 9330` | `t_16_8.json` | 387 poly · 11 part · 367 út · 13 sín · 656 park · 4308 fa |
| `[ ]` | 35 | **Marina Part (Újpesti-öböl sétány)** | `47.5435, 19.0662` | `22028, 9674` | `t_17_10.json` | 183 poly · 4 part · 214 út · 0 sín · 357 park · 8976 fa |
| `[x]` | 36a | **Budai Várnegyed (Palota, Halászbástya, Mátyás)** | `47.4980, 19.0385` | `19948, 4615` | `t_11_8.json` | Palota, Halászbástya, Sikló, rombolható torony, rakpart támfal |
| `[x]` | 36b | **Széll Kálmán tér & Mammut** | `47.5072, 19.0245` | `18928, 5626` | `t_13_7.json` | Run 9: Legyezőtetős M2 metrócsarnok, piros óra, perontetők + Mammut I–II íves üveghíd |
| `[~]` | 37 | **Városliget, Hősök tere & Vajdahunyad vára** | `47.5150, 19.0820` | `23220, 6505` | `t_14_11.json` | Fő emlékművek, tavak, Néprajzi tetőkert, dombszobrászat kész; Széchenyi Fürdő/Állatkert polír |
| `[~]` | 38 | **Dunakanyar (Visegrád, Esztergom, Vác főtér)** | `47.78–47.79` | *külső vonali* | — | Alap sziluettek & DDM25 terep kész; közeli főtér / Bazilika-Vár Hero Zone polír hátra |
| `[x]` | 39 | **Belvárosi Duna-part & Mederkövek/Relikviák** | `47.485–47.515` | `20400..21650` | `t_10..t_13` | Rakparti támfal + díszkorlát + mederkövek + elsüllyedt fahajó + régi kőhíd maradványok (Run 4) |

> *(Megjegyzés: Az eredeti Phase 1 táblázat 7 gyökéroka történeti okokból lentebb érintetlenül olvasható, de a megoldott `[MEGOLDVA]` tételeken már nincs teendő.)*

<details>
<summary>Eredeti Phase 1 forenzikus részletek (történeti archívum)</summary>

### Hiba 1: Duplikált és „wonky” nevezetességek (Citadella, Országház, Bazilika)
* **Országház és Szent István-bazilika duplázása ([web/src/landmarks.js:1327-1367](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/landmarks.js#L1327-L1367)):**
  - Bár a [LANDMARKS.md](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/LANDMARKS.md#L18-L19) rögzíti, hogy a Parlament (112 OSM `building:part`) és a Bazilika (16 OSM `building:part`) részletes OSM 3D-részekből épül (`web/src/parts.js`) és a régi dobozmodelleket el kellett dobni, a nyers kocka-modellek (`a.key === "parlament"` és `a.key === "bazilika"`) **továbbra is aktívak** a `landmarks.js`-ben, és belefednek az OSM részekbe.
* **Citadella / Gellért-hegy „esküvői torta” hiba ([web/src/landmarks.js:1368-1381](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/landmarks.js#L1368-L1381)):**
  - A DDM25 terep már eleve tartalmazza a 235 méteres Gellért-hegyet, a `t_10_8.json` csempe pedig tartalmazza az OSM `building:part` és poligon adatokat. Ennek tetejére a `gellert` kézi modell rátesz egy **150×110×35 méteres szögletes dobozt** (`box(-75, 75, -55, 55, 0, 35.0)`), arra egy **120×80×9 méteres téglatestet**, majd arra egy **40 méteres oszlopot** (`44.0..84.0`).
* **Hiányzó `lmBoxes` kizárás ([web/src/main.js:1230-1257](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/main.js#L1230-L1257)):**
  - Az `onLandmarkFootprint` jelenleg csak a `hosok`, `neprajzi`, `zenehaza`, `vajdahunyad` és `roundhouse` kulcsokat szűri ki az OSM poligonok közül. Minden más kézzel modellezett helyszínnél a generikus OSM dobozok átszúrják a modellt.

### Hiba 2: Dupla szerkezetek a Margit hídon és a Duna-hidakon
* **Dupla hídtest a villamos-rétegből ([web/src/trams.js:221-270](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/trams.js#L221-L270)):**
  - A `Trams.build()` minden 1-es, 4-es és 6-os villamosszakaszra, amely `> 2.0 m`-rel a terep felett van, **saját külön Duna-híd fedélzetet, korlátokat és 35 méterenként river pier pilléreket generál** (`waterAt + 9.2 m - 0.20 m`, `w = 2.6 m`). Ez közvetlenül rá- és belelóg a `buildRoads` által ugyanoda épített közúti hídfedélzetbe (`waterAt + 8.5 m`).
* **Csempehatáron elvágott párhuzamos útpályák ([web/src/geom.js:530-643](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/geom.js#L530-L643), [web/src/main.js:1081,1703](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/main.js#L1703)):**
  - A `buildRoads` külön fut a `context.json`-ra és külön minden 1×1 km-es `city/t_i_j.json` csempére. Mivel egy híd (pl. Margit híd: több párhuzamos útpálya + kerékpárút + járdák) darabjai más-más csempébe eshetnek (`bake_city.py:99-101` a középponthoz rendeli a way-t), a szomszéd csempében folytatódó hídvégek „szabad végnek” (`e.free = true`) látszanak és meredeken lehajlanak a víz felé, miközben a párhuzamos útpályák külön-külön pillérsorokat és mellvédeket rajzolnak egymás mellé.

### Hiba 3: Villamossínek fel-le ugrálnak az út alatt és felett
* **Felosztatlan (ritka csúcspontú) síngeometria ([web/src/geom.js:2500-2545](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/geom.js#L2500-L2545)):**
  - Míg a `buildRoads` 8 méterenként felosztja a hidakat és követi a `demRidge` + `underpassDip` függvényt, a `buildCityExtras` a `x.rails` (`kind === 2`) poligonláncait **osztás nélkül**, közvetlenül a nyers OSM csúcspontok között egyenes szegmensekkel húzza ki. Egy 80–150 méteres egyenes körúti szakasz így átvág a dombhátakon (eltűnik az út alatt) és lebeg a völgyek felett.
* **Hibás magasság-eltolás és rossz Duna-koordináta ([web/src/geom.js:2507-2539](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/geom.js#L2507-L2539)):**
  - `geom.js:2507` ezt teszteli híd esetén: `Math.abs(p[0] - 5200) < 1700` — ez egy régi koordinátakeret maradéka! A jelenlegi 70-es vonal keretében a Duna Budapesten `E ≈ 20 000–21 600 m` között van (`Margit híd E=20309`, `Erzsébet híd E=20804`), ezért `isOverWater` Budapesten **mindig `false`**, vagyis a statikus sínek híd esetén is `g + 0.38`-on (a folyó fenekén!) maradnak, míg a rajtuk futó villamos (`trams.js:45`) `waterAt + 9.2`-n száll felettük.
  - Emellett a sima utcai sín `g + 0.38 m` magasságon fut **oldalsó zúzottkő-rézsűvel** (`SHOULDER_COL`, `geom.js:2530`), miközben az aszfaltút `demRidge + 0.345 m`-en van (`geom.js:370`), és a `buildCityExtras` nem alkalmazza az `underpassDip`-et sem.

### Hiba 4: Járművek és közúti forgalom akadozása
* **Kereszteződés-váltás és hirtelen irányugrás ([web/src/traffic.js:747-796,1164-1174](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/traffic.js#L747-L796)):**
  - A `turnAtEnd`-ben amikor egy autó egy másik út *közepére* (`sAt > 0`) csatlakozik be, az irányt (`uDir`) fixen az út legelső szakaszából (`u.pts[1] - u.pts[0]`) számolja a csatlakozási szegmens helyett.
  - Sávváltás / befordulás során a jármű `v.lane`-je és az új út `hw` sáveltolása hirtelen ugrik, a csempehatárokon `> 2.5 m`-re eső egyszerűsített végpontok pedig nem linkelődnek (`link()` `d < 2.5`), ezért a nagy sugárutakon autók tűnnek el (`v.gone = true`) vagy megfordulnak.
  - Az AI autók pitch-igazítása hiányzik az átadásnál (`traffic.js:1350` csak `curYaw`-t ad át, lejtőn az autó eleje/hátulja belelóg az aszfaltba).
* **Vezethető autó fizikája és ütközése ([web/src/car.js:187-194](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/car.js#L187-L194), [web/src/main.js:2605-2611](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/main.js#L2605-L2611)):**
  - Az elülső és hátsó pontra külön futtatott `solids.push` szűk utcasarkokon vagy összetett épületpoligonoknál beragadáshoz és hirtelen sebességvesztéshez vezet (`car.v *= -0.15`), illetve a `step > 2.6` ellenőrzés rámpák/felüljárók illesztésénél képes megakasztani az autót.

### Hiba 5: Keleti pályaudvar és a keleti vasúti hálózat állapota
* **A sínadat már létezik, de nincs rendesen megjelenítve:**
  - A közvetlen adatellenőrzés kimutatta, hogy `t_12_11.json`-ban (Keleti) már van **29 vasúti way**, `t_12_12.json`-ban (Keleti torok / Kerepesi) **161 vasúti way**, és `t_11_12.json`-ban **19 vasúti way** (`kind === 0`).
* **Miért tűnik mégis hiányzónak a Keleti?**
  1. A `main.js:1459-1534` csak a 70-es vonal legelső 320 méterén lévő épületet (`bm <= 320`, vagyis kizárólag a Nyugatit!) adja át a nyitott üveg-vas `buildTrainsheds` csarnoképítőnek. A Keleti pályaudvar `t_12_11.json`-ban lévő **12 OSM `building:part` eleme** (`h = 6.4..31.4 m`, köztük a nagy központi csarnokrész) zárt lapostetős tömbként (`rs: 'flat'`) rajzolódik ki, elzárva és eltakarva a peronokat és vágányokat.
  2. A `buildCityExtras` (`geom.js:2501`) **kizárólag a villamosokra (`kind === 2`) épít felsővezetéket és oszlopokat**; a városi nagyvasutakra (`kind === 0` — Keleti bevezető, Kőbánya felső/alsó, Ferencváros) nincs sem felsővezeték-kapu, sem peron, sem álló/közlekedő MÁV szerelvény, sem 8 méteres DEM-felosztás.

### Hiba 6: Épületek egyformasága, földszinti boltok, plázák (malls) & megállók
* **Földszinti üzletportálok hiánya ([web/src/shaders.js:395-610](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/shaders.js#L395-L610)):**
  - Bár a `FACADE_GLSL` rendelkezik a `kitStack()` ground floor sorral, az azonos atlasz-családok ismétlődése és a hiányzó dinamikus üzletportál-variáció (kirakatüveg, napellenző csíkozás, neon/cégér sáv, portálkeret) miatt a pesti bérházak földszintje sok helyen túl egyhangú a lakószintekkel együtt.
* **Plázák (shopping malls) és gyalogos terek ([tools/bake_context.py:758-765](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/tools/bake_context.py#L758-L765)):**
  - A nagy bevásárlóközpontok (`shop=mall`, `retail`, pl. WestEnd, Arena Mall, Árkád, Allee, Mammut, Shopmark, Corvin Pláza) jellemzően `cls = 11` („blank box with a shopfront”) vagy `cls = 9` osztályba kerülnek lapostetővel, üveg-bevilágító kupolák, külső plázalépcsők/tetőkertek és plázaburkolat nélkül; a `highway=pedestrian` és `place=square` terek pedig csak vékony gyalogútként jelennek meg díszkő burkolat nélkül.
* **Megállók ([web/src/streetbits.js:134-160](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/streetbits.js#L134-L160)):**
  - A BKK várók és oszlopok léteznek a `streetbits.js`-ben, de hiányoznak a megemelt, sárga taktilis sávos peronszigetek, dinamikus digitális kijelzőtotemek (FUTÁR oszlop) és a megállókban csoportosuló várakozó utasok.

### Hiba 7: Lépték-koherencia és a déli városrész (Ferihegy / Dél-Pest) DEM határa
* **Tényleges méretarány-audit (közvetlen kódból mérve):**
  - **Normál nyomtáv (`geom.js:9, 2502`):** `1.435 m` (pontos).
  - **Vonatok (`trains.js:17-18`):** KISS `h = 4.60 m` / `L = 25.0 m`; FLIRT `h = 4.12 m` / `L = 18.5 m`; EC `h = 4.05 m` / `L = 26.4 m`; BZMOT `h = 3.42 m` / `L = 13.97 m` (valósághű).
  - **Villamosok (`trams.js:6-9, 143`):** `W = 1.2` félszélesség (`2.40 m` széles), Combinó (4/6): `6 × 8.85 m`, `H = 3.35 m` (valósághű).
  - **Járművek (`traffic.js:467-478`, `bake_models.py`):** személyautó `3.30–4.65 m`, busz `12.0 × 2.55 × 3.15 m`, kamion `16.5 × 2.55 × 3.90 m` (valósághű; *viszont* a főutak `ROAD_W = [11.0, 8.5, 7.5, ...]` és `3.25 m/sáv` mellett sűrű forgalomnál szűkösek a padkák és a villamossín melletti sávok).
  - **Emberek (`main.js:852`):** `1.82 m` magasság (valósághű).
  - **Épületek (`shaders.js:466-474`, `KIT_G`):** bérház földszint `4.4 m`, emelet `3.6 m`, panel `2.9 m`, ablak-tengely `2.9–3.2 m` (valósághű, de a nagy csempékben a `demAt` csempézés és a magasépületek alap-süllyesztése helyenként torzítja a földszint magasságát).
* **Kritikus világ-határ (Dél-Budapest & Liszt Ferenc Repülőtér):**
  - A `world.json` (70-es vonal) DEM tartománya `south: 47.4565 .. north: 47.9049`, `west: 18.7729 .. east: 19.2382`.
  - Emiatt **Liszt Ferenc Repülőtér (`47.4369, 19.2556`, vagyis `E = 36 253, N = -2 178`) kiesik mind a 70-es vonal DEM-éből (`N < 0`-nál a `demAt` a szélre csíptet, `main.js:399`), mind az 540 meglévő `city` csempéből (`ti = 5, tj = 24`)!** Ezzel szemben az **S21-es vonal (`world_s21.json`)** DEM-je (`south: 46.9721 .. north: 47.5756, west: 18.9774 .. east: 19.6245`) teljes egészében lefedi a repülőteret is.

</details>

---

<details>
<summary>Eredeti Phase 1 koordinátalisták (a fenti Státusz-táblázat vette át a helyét)</summary>

## 3. A 39 Kiemelt Helyszín (36+ Zóna) — Pontos Koordináták & Csempék

Minden koordináta a `web/data/world.json` (70-es vonal keret: `E` kelet, `N` észak méterben) és a `web/data/city/index.json` (`t_i_j.json`) alapján számítva:

| # | Helyszín (Hero Zone) | Lat, Lon | 70-es Keret (E, N) | Városi csempe | Meglévő adatok (csempében) |
| :- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Margit híd & Margitsziget bejáró** | `47.5147, 19.0433` | `20309, 6472` | `t_13_8.json` | 225 poly · 86 part · 333 út · 55 sín · 192 park · 6321 fa |
| 2 | **Gellért-hegy, Citadella & Szabadság-szobor** | `47.4869, 19.0465` | `20549, 3381` | `t_10_8.json` | 442 poly · 8 part · 175 út · 7 sín · 278 park · 17436 fa |
| 3 | **Országház & Kossuth Lajos tér** | `47.5071, 19.0457` | `20489, 5627` | `t_13_8.json` | 225 poly · 86 part · 333 út · 55 sín · 192 park · 6321 fa |
| 4 | **Szent István-bazilika & Szent István tér** | `47.5008, 19.0540` | `21112, 4927` | `t_12_9.json` | 768 poly · 38 part · 303 út · 3 sín · 160 park · 5196 fa |
| 5 | **Oktogon (Andrássy út × Nagykörút)** | `47.5053, 19.0637` | `21841, 5427` | `t_12_10.json` | 823 poly · 0 part · 233 út · 12 sín · 124 park · 2958 fa |
| 6 | **Blaha Lujza tér (Corvin Áruház & Europeum)** | `47.4962, 19.0706` | `22359, 4415` | `t_11_10.json` | 776 poly · 14 part · 298 út · 17 sín · 368 park · 2535 fa |
| 7 | **Astoria (Kiskörút × Rákóczi út)** | `47.4943, 19.0601` | `21570, 4204` | `t_11_9.json` | 633 poly · 24 part · 462 út · 31 sín · 502 park · 4194 fa |
| 8 | **Kálvin tér (Korona, Ref. templom, Szabó Ervin)** | `47.4897, 19.0616` | `21683, 3692` | `t_11_9.json` | 633 poly · 24 part · 462 út · 31 sín · 502 park · 4194 fa |
| 9 | **Dohány utcai Zsinagóga & Herzl Tivadar tér** | `47.4959, 19.0605` | `21600, 4382` | `t_11_9.json` | 633 poly · 24 part · 462 út · 31 sín · 502 park · 4194 fa |
| 10 | **Madách Imre tér (Madách-házak íves kapuja)** | `47.4979, 19.0569` | `21330, 4604` | `t_11_9.json` | 633 poly · 24 part · 462 út · 31 sín · 502 park · 4194 fa |
| 11 | **Mikszáth Kálmán tér (Palotanegyed)** | `47.4902, 19.0664` | `22043, 3748` | `t_11_10.json` | 776 poly · 14 part · 298 út · 17 sín · 368 park · 2535 fa |
| 12 | **Egyetem tér (ELTE ÁJK & Egyetemi templom)** | `47.4904, 19.0585` | `21450, 3770` | `t_11_9.json` | 633 poly · 24 part · 462 út · 31 sín · 502 park · 4194 fa |
| 13a | **V. ker.: Szabadság tér (MTV székház, MNB)** | `47.5035, 19.0505` | `20849, 5227` | `t_12_9.json` | 768 poly · 38 part · 303 út · 3 sín · 160 park · 5196 fa |
| 13b | **V. ker.: CEU (Nádor utca)** | `47.5005, 19.0493` | `20759, 4893` | `t_12_8.json` | 304 poly · 62 part · 313 út · 29 sín · 200 park · 3738 fa |
| 14 | **Deák tér – Erzsébet tér (Óriáskerék) – Vörösmarty tér** | `47.4979, 19.0542` | `21127, 4604` | `t_11_9.json` | 633 poly · 24 part · 462 út · 31 sín · 502 park · 4194 fa |
| 15 | **Corvinus Egyetem (Fővám tér & Közraktár u.)** | `47.4862, 19.0583` | `21435, 3303` | `t_10_9.json` | 266 poly · 21 part · 333 út · 37 sín · 585 park · 5256 fa |
| 16 | **ELTE BTK (Trefort-kert, Múzeum krt.)** | `47.4932, 19.0618` | `21698, 4082` | `t_11_9.json` | 633 poly · 24 part · 462 út · 31 sín · 502 park · 4194 fa |
| 17 | **BME Campus (K/Q/I ép.) + Szent Gellért tér** | `47.4813, 19.0555` | `21225, 2759` | `t_10_9.json` | 266 poly · 21 part · 333 út · 37 sín · 585 park · 5256 fa |
| 18 | **ELTE TTK & TáTK (Lágymányosi Campus)** | `47.4727, 19.0615` | `21675, 1802` | `t_9_9.json` | 283 poly · 73 part · 390 út · 16 sín · 1626 park · 9738 fa |
| 19 | **Nehru part & Bálna Budapest** | `47.4832, 19.0609` | `21630, 2970` | `t_10_9.json` | 266 poly · 21 part · 333 út · 37 sín · 585 park · 5256 fa |
| 20 | **Müpa (Művészetek Palotája) & Nemzeti Színház** | `47.4696, 19.0713` | `22411, 1458` | `t_8_10.json` | 52 poly · 17 part · 234 út · 45 sín · 466 park · 1119 fa |
| 21 | **BudaPart & MOL Campus (Kopaszi-gát)** | `47.4678, 19.0576` | `21383, 1258` | `t_8_9.json` | 150 poly · 14 part · 321 út · 21 sín · 1170 park · 3906 fa |
| 22 | **Móricz Zsigmond körtér (Gomba, Villamosok)** | `47.4772, 19.0470` | `20586, 2303` | `t_9_8.json` | 526 poly · 97 part · 349 út · 40 sín · 1543 park · 16284 fa |
| 23 | **Keleti pályaudvar, Baross tér & Arena Mall** | `47.5004, 19.0840` | `23365, 4882` | `t_12_11.json` | 651 poly · 15 part · 263 út · 36 sín · 211 park · 2697 fa |
| 24 | **Nyugati tér, Nyugati pu. & WestEnd (tetőkert)** | `47.5106, 19.0573` | `21360, 6016` | `t_13_9.json` | 559 poly · 34 part · 395 út · 55 sín · 129 park · 4083 fa |
| 25 | **Papp László Sportaréna & Puskás Aréna** | `47.5007, 19.0919` | `23959, 4916` | `t_12_12.json` | 265 poly · 0 part · 233 út · 161 sín · 253 park · 2073 fa |
| 26 | **MTK Stadion (Új Hidegkuti Nándor Stadion)** | `47.4910, 19.0956` | `24236, 3837` | `t_11_12.json` | 155 poly · 0 part · 173 út · 52 sín · 109 park · 201 fa |
| 27 | **Örs vezér tere (Árkád, Sugár, Gomba, HÉV)** | `47.5034, 19.1365` | `27308, 5216` | `t_12_15.json` | 348 poly · 5 part · 276 út · 64 sín · 336 park · 14103 fa |
| 28 | **Zenit Korzó (Bosnyák tér / Zugló új központ)** | `47.5204, 19.1102` | `25333, 7106` | `t_14_13.json` | 1146 poly · 15 part · 225 út · 27 sín · 271 park · 11790 fa |
| 29 | **Éles-sarok (Éleskanyar, Dreher, felüljárók)** | `47.4892, 19.1462` | `28037, 3637` | `t_11_16.json` | 151 poly · 0 part · 123 út · 20 sín · 57 park · 807 fa |
| 30a | **Kőbánya alsó vasútállomás** | `47.4835, 19.1268` | `26580, 3003` | `t_10_14.json` | 322 poly · 6 part · 220 út · 36 sín · 137 park · 4152 fa |
| 30b | **Kőbánya felső vasútállomás** | `47.4897, 19.1360` | `27270, 3692` | `t_11_15.json` | 174 poly · 1 part · 154 út · 43 sín · 100 park · 2787 fa |
| 31 | **Népliget (Groupama Aréna, Buszpályaudvar)** | `47.4765, 19.0970` | `24342, 2225` | `t_9_12.json` | 213 poly · 5 part · 281 út · 20 sín · 134 park · 5454 fa |
| 32 | **Határ út (M3/villamos terminál, Shopmark)** | `47.4637, 19.1268` | `26580, 802` | `t_8_14.json` | 227 poly · 2 part · 240 út · 41 sín · 258 park · 6324 fa |
| 33 | **Liszt Ferenc Repülőtér (1, 2A/2B, SkyCourt)** | `47.4369, 19.2556` | `36253, -2178` | *Kívül (`ti=5,tj=24`)* | **70-es DEM-en kívül (`N<0`)**; S21 DEM-ben (`world_s21.json`) benne van! |
| 34 | **Szentlélek tér & Flórián tér (Óbuda, H5)** | `47.5404, 19.0445` | `20399, 9330` | `t_16_8.json` | 387 poly · 11 part · 367 út · 13 sín · 656 park · 4308 fa |
| 35 | **Marina Part (Újpesti-öböl sétány)** | `47.5435, 19.0662` | `22028, 9674` | `t_17_10.json` | 183 poly · 4 part · 214 út · 0 sín · 357 park · 8976 fa |
| 36a | **Budai Várnegyed (Palota, Halászbástya, Mátyás)** | `47.4980, 19.0385` | `19948, 4615` | `t_11_8.json` | 114 poly · 19 part · 251 út · 31 sín · 661 park · 16104 fa |
| 36b | **Széll Kálmán tér & Mammut** | `47.5072, 19.0245` | `18897, 5638` | `t_13_7.json` | 683 poly · 35 part · 451 út · 30 sín · 755 park · 11982 fa |

</details>

---

## 4. A következő fázisok végrehajtási ütemterve (Phase 2 – Phase 5)

### Phase 2 — Rendszerszintű Javítások (4 párhuzamos Agent + Coordinator)
Cél: egyszerre minden utat, villamossínt, járművet, duplikációt és az utcai látvány alapszabályait rendbe tenni.

- **Batch 2A (`1-scale-dedup`):**
  - Kikapcsolni a duplázó `parlament` és `bazilika` blokk-modelleket a [web/src/landmarks.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/landmarks.js)-ben.
  - Kivenni a 35 m-es „szikladoboz” és 9 m-es kocka Citadellát (`gellert`), helyette a valódi DDM25 hegygerincre illeszkedő erődítménnyel és arányos Szabadság-szoborral pótolni.
  - Feltölteni az `lmBoxes`-t ([web/src/main.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/main.js)) az összes védett nevezetesség befoglaló poligonjával; megírni a `tools/verify_scale_coherence.mjs` ellenőrző szkriptet.
- **Batch 2B (`2-roads-trams`):**
  - Eltávolítani a duplázó `Danube Tram Bridges` blokkot a [web/src/trams.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/trams.js)-ből.
  - A `buildCityExtras`-ban ([web/src/geom.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/geom.js)) a villamos- (`kind === 2`) és vasútvonalakat (`kind === 0`) **≤ 8 m-es szakaszokra felosztani**, kijavítani a hibás `Math.abs(p[0] - 5200)` Duna-szűrést valódi `waterAt` + `coverAt` ellenőrzésre, az utcai síneket a `roadSurfaceAt` felületéhez rögzíteni (`+0.03 m`, rézsű nélkül!), és csempehatáron átívelő híd-összefűzést adni a `buildRoads`-hoz.
- **Batch 2C (`3-vehicles-traffic`):**
  - A `RoadTraffic.turnAtEnd`-ben ([web/src/traffic.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/traffic.js)) a tényleges csatlakozási szakaszból számolni a target irányt (`sAt`), simítani a kereszteződési sávváltást és növelni a csempehatár-linkelési sugarat nagy utakon; pitch-döntést adni az AI járműveknek lejtőkön.
  - Finomítani a `carWorld` / `stepCar` ([web/src/car.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/car.js)) fal-csúszását, hogy sarkokon se akadjon meg.
- **Batch 2D (`4-urban-plazas`):**
  - `FACADE_GLSL` ([web/src/shaders.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/shaders.js)): városi bérházak (`kind == 2`) és üzletek földszintjén kirakatüveg, portálkeret és színes csíkos napellenző sávok; a `cls == 11` (plázák/áruházak) esetében modern üvegportál + tetőbevilágító.
  - [web/src/streetbits.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/streetbits.js): megemelt, sárga biztonsági sávos BKK villamos/busz peronok, FUTÁR kijelzőoszlopok és várakozó utasok.

### Phase 3 — Keleti Pályaudvar & A Nagy Vasúti/Közlekedési Csomópontok (`5-keleti-railways` + `6-hero-zones` 1–3. csomag)
* **Csomag 1 (A legfájóbb látványhibák javítása):**
  - `[x]` **1. Margit híd & Margitsziget bejáró** (egységes íves 6-lyukú sárga acélíves híd, szigeti leágazás, szökőkút, víztorony)
  - `[x]` **2. Gellért-hegy, Citadella & Szabadság-szobor** (valódi erődítményfalak a domborzaton, kilátóterasz, szobor)
  - `[x]` **3. Országház & Kossuth Lajos tér + Szent István-bazilika & tér** (OSM 3D részek + díszburkolat, szobrok, 2-es villamos rakpart)
* **Csomag 2 (Pályaudvarok & Plázák):**
  - `[x]` **23. Keleti pályaudvar, Baross tér, Arena Mall & Keleti vágánymező** (nyitott íves üveg-vas csarnok `buildTrainsheds` mintára, Baross téri metró-süllyesztett pláza, 190 vágány + felsővezeték-kapuk + álló MÁV KISS/FLIRT/EC szerelvények)
  - `[x]` **24. Nyugati tér, Nyugati pályaudvar & WestEnd** (tetőkert a sínek mellett, felüljáró környezete, térburkolat; *Phase 4: vágányközti zöld park-csíkok irtása*)
  - `[x]` **5. Oktogon** (nyolcszögletű díszburkolat, saroképületek, 4/6-os villamosmegálló-szigetek; *Phase 4: 3D süllyesztett kirakatok + DK fehér négyzet javítása*)
* **Csomag 3 (Nagykörút & Belvárosi Terek I.):**
  - `[x]` **6. Blaha Lujza tér** (Corvin Áruház alumínium/műemléki homlokzat, felújított tér fái/bútorai, Europeum; *Phase 4: Corvin Áruház OSM-tömb pontos illesztése*)
  - `[x]` **7. Astoria** (kereszteződés, régi szálloda, metróbejáratok, aluljáró felépítmények — *Phase 4*)
  - `[x]` **14. Deák Ferenc tér – Erzsébet tér – Vörösmarty tér** (Óriáskerék környezete, Akvárium medence, Vörösmarty sétálóövezet — *Phase 4*)

### Phase 4 — Belváros, Egyetemek & Duna-parti Zónák (`6-hero-zones` 4–7. csomag)
* **Csomag 4 (Zsidó negyed, Palotanegyed & V. kerület):**
  - `[x]` **9. Dohány utcai Zsinagóga** (jellegzetes mór stílusú hagymakupolás ikertornyok, tégla-csíkozás — *Phase 4*)
  - `[x]` **10. Madách Imre tér** (a két vöröstéglás íves kapuzatú Madách-ház — *Phase 4*)
  - `[ ]` **12. Egyetem tér** & **11. Mikszáth Kálmán tér** · `[x]` **8. Kálvin tér** (Református templom & Szabó Ervin palota — *Run 9*)
  - `[ ]` **13a–b. V. kerület: Szabadság tér (MTV székház / Tőzsdepalota, MNB) & CEU (Nádor u.)**
* **Csomag 5 (Pesti & Budai Egyetemi Campusok):**
  - `[x]` **15. Corvinus Egyetem & Nagyvásárcsarnok (Fővám tér & Közraktár u.)** *(Run 8)*
  - `[x]` **16. ELTE BTK (Trefort-kert)** *(Run 4)*
  - `[x]` **17. BME Campus (K épület neobarokk tömbje & kupola) + Szent Gellért tér** *(Run 8)*
  - `[ ]` **18. ELTE TTK & TáTK (Lágymányosi Campus)**
* **Csomag 6 (Duna-parti Kulturális & Új Városnegyedek):**
  - `[x]` **19. Nehru part & Bálna Budapest** *(Run 8 — üveghéj a közraktárak közt + sétány)*
  - `[x]` **20. Müpa & Nemzeti Színház** *(Run 8 — park, hajóorr-színház, díszmedence, Ziggurat)*
  - `[x]` **21. BudaPart & MOL Campus** *(Run 8 — Kopaszi-gát sétány és 143 m csavart üvegtorony)*
  - `[x]` **22. Móricz Zsigmond körtér** *(Run 9 — kör alakú Bauhaus Gomba pavilon, szökőkút & Szt. Imre-szobor)*

### Phase 5 — Külső Csomópontok, Stadionok, Óbuda, Repülőtér & Vár (`6-hero-zones` 8–10. csomag)
* **Csomag 7 (Stadionok, Zugló & Örs vezér tere):**
  - `[x]` **25. Papp László Sportaréna & Puskás Aréna** *(Run 9 — 38 pilonos stadionkorona, gyep + lelátó, "Kavics"-csarnok)*
  - `[ ]` **26. MTK Stadion** (Hungária körúti stadion)
  - `[ ]` **27. Örs vezér tere** (Árkád + Sugár pláza, Gomba pavilon, HÉV/metró végállomási sín-legyező)
  - `[ ]` **28. Zenit Korzó (Bosnyák tér)** (új bevásárlóközpont + pláza + templom)
* **Csomag 8 (Kőbánya, Népliget & Dél-Pest):**
  - `[ ]` **29. Éles-sarok (Éleskanyar)** (jellegzetes vasúti hidak, Dreher sörgyár épületegyüttes)
  - `[ ]` **30a–b. Kőbánya alsó & Kőbánya felső** (állomások, magasvasúti felüljárók, peronok)
  - `[ ]` **31. Népliget** (Groupama Aréna, Planetárium kupolája, buszpályaudvar)
  - `[ ]` **32. Határ út** (M3 csomópont, villamosforduló, Shopmark pláza)
* **Csomag 9 (Észak-Buda, Duna-part & Repülőtér):**
  - `[ ]` **34. Szentlélek tér & Flórián tér** (Árpád híd budai felüljáró-csomópont, Faluház panel-óriás, H5 megálló, Óbudai főtér)
  - `[ ]` **35. Marina Part** (modern Duna-parti sétányok, öbölbeli kikötő)
  - `[ ]` **33. Liszt Ferenc Repülőtér** (*előfeltétel:* városi csempék / DEM kiterjesztés S21-el közösen, kifutópályák, 2A/2B + SkyCourt, irányítótorony, statikus/guruló repülők)
* **Csomag 10 (Budai Várnegyed & Széll Kálmán tér + Dunakanyar):**
  - `[x]` **36a. Budai Várnegyed** (Halászbástya 7 fehér kúp-tornya, Mátyás-templom Zsolnay-teteje, Sikló, Alagút, Várkert Bazár)
  - `[x]` **36b. Széll Kálmán tér & Mammut** *(Run 9 — legyező-perontető, vörös óratorony, Mammut I–II íves üveghíd)*
  - `[ ]` **Dunakanyar:** Vác főtér & Székesegyház, Visegrádi Fellegvár & Salamon-torony az OSM alaprajzukra építve.

---

## 5. Másolható 7-Fázisú Hero Zóna v2 Protokoll (Térkép-, Utcakép- és Mikrorészlet-Alapú Swarm Sablon)

Minden Phase 3–5 csomag / kiemelt helyszín indításakor ezt a **7 fázisú Hero Zóna v2 protokollt** alkalmazzuk. A cél, hogy a zónák ne csak madártávlatból mutassanak jól, hanem **utcaszintű (eye-level) járdai, villamosvezetői és gyalogos nézetből is hibátlanok, életszerűek és ütközésmentesek** legyenek.

### A 7 Fázis Kötelező Tartalma

- **0. Fázis — Térkép, Légifotó és Utcakép Referencia-kutatás (`search_web` + OSM csempe-analízis):**
  - Építés előtt kötelező utánanézni a valós térszerkezetnek, szintviszonyoknak és ikonikus elemeknek (`search_web` + [web/data/city/t_*.json](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/data/city/index.json), `world.json`, `cover_near.webp`):
    - süllyesztett aluljáró-udvarok (pl. Baross tér M2/M4 nyitott udvar lépcsőkkel, mozgólépcsővel, íves üvegtetővel),
    - vágányok fölé nyúló tetőkertek és parkolófedélzetek (pl. WestEnd Tetőkert és parkoló a Nyugati vágányai fölött),
    - hidak teljes keresztmetszete (egyesített útpálya + villamos, külön kerékpáros és gyalogos sétány, díszkorlát, kandeláberek),
    - nyitott oldalú üveg-acél megállók tömör dobozok helyett,
    - híres homlokzati vas-üveg ívek, előtetők, valamint szobrok pontos helye és tájolása.
- **1. Fázis — Terep, Szintek és Keresztmetszeti Topológia:**
  - Hidaknál egységes pályalemez (nincs rés vagy belső betonfal a két útpálya és a villamospálya között),
  - pályaudvaroknál és vasúti torkoknál folyamatos zúzottkő ágyazat (0 zöld fű a sínek és a peronok között),
  - aluljáróknál valódi lépcsős, üvegkorlátos süllyesztett udvar aluljáró-üzletsorokkal,
  - pontos `demAt` terep-illesztés, `lmBoxes` védelem és fals `body.x.structs` / túlmagas kerítések tisztítása.
- **2. Fázis — Űrszelvény- és Fűmaszk-tisztítás (Anti-Collision & Anti-Grass):**
  - Villamos- és vasúti űrszelvény (`trackDist > 4.2 m`) és közúti útpályák (`onRoadCarriageway`) kötelező ellenőrzése minden közvilágítási lámpaoszlophoz és felsővezeték-oszlophoz (egysínű szigetközépen csak középoszlop vagy külső járdára tolt oszlop),
  - hidak alatti folyómeder és hídfő alatti zóna (`underBridgeOrWater`) kizárása minden utcabútorból (nincs pad vagy lámpa a híd alatt),
  - minden térkő/landmark felület bekötése a `grass.updateMask` `blocked` listájába (`lmMesh`) és az `inPavedPlaza` szűrőbe, kiegészítve az 5 pontos texel-perem és városközponti `mk.g` parkmaszk-szűréssel ([web/src/grass.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/grass.js)), hogy térkövön, járdán és vágányban soha ne nőjön 3D fű.
- **3. Fázis — Utcaszintű Budapesti Mikrorészletek (Járdák & Utcabútorok):**
  - Hiteles budapesti járdaberendezés ([web/src/streetbits.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/streetbits.js) és [web/src/geom.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/geom.js)): Demszky-karók a sarkokon és szegélyeken, utcai szemetesek, biciklitárolók (és MOL Bubi állomások), padka mentén parkoló autók, Citylight reklámtotemek, telefonpóznák a külső utcákban, hidakon piros-fehér mentőövek (`mentőöv`), BKK FUTÁR oszlopok, taktilis sávok, valamint gyalogosok és kerékpárosok.
- **4. Fázis — Építészeti és Műemléki Karakter:**
  - Áttört vas-üveg szerkezetek (rózsaablak-bordázattal, konzolokkal és előtetővel), felismerhető, jó rálátású szobrok és talapzatok (pl. Baross Gábor és a Vasöntő), autentikus tető-, manzárd- és kupolaarányok, nyitott üveg-acél BKK megállók, földszinti üzletportálok (`shaders.js`) és egységes közép-európai pasztell színvilág.
- **5. Fázis — Járművek és Csomóponti Forgalom:**
  - 2D-s útkereszteződési és besorolási elsőbbségadás (`posGrid` 2D ütközés-elkerülés és `turnAtEnd` / `stepFree` szabad hely ellenőrzés + elakadás-feloldó a [web/src/traffic.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/traffic.js)-ben, hogy 0 egymásba csúszó busz/autó torlódás alakuljon ki),
  - részletesen kidolgozott alacsonypadlós BKK / Volánbusz autóbuszok (döntött szélvédő, LED kijelző, 3 üvegezett ajtó, tetőklíma, kerékjáratok), csempehatár-átívelő útlinkelés és pontos híd-villamos magasságszinkron.
- **6. Fázis — Utcaszintű (Eye-Level) + Madártávlati Ellenőrzés:**
  - Nem elég magasról fotózni: kötelező közeli, utcaszintű, villamosvezetői és gyalogos kameraállásokból is ellenőrizni a korlátokat, járdákat, oszlopokat, aluljárókat, vágányközöket és a csomóponti forgalmat (`python3 tools/build_sim.py && node tools/test_sim.mjs` + headless Chrome `1280x800` screenshotok `0` WebGL/konzolhibával).

### Másolható Prompt Sablon (Hero Zóna v2 Swarm Indításhoz)

```text
Indítsunk egy 7-fázisú Hero Zóna v2 javítókört (Swarm vagy célzott kör) itt: [HELYSZÍN NEVE + web/data/city/t_i_j.json + (E, N) koordináta a fenti táblázatból].
(Opcionálisan csatolok egy screenshotot vagy utcaszintű hibalistát arról, ami furcsa, üres vagy egymásba lóg.)

Kérlek szigorúan ebben a 7 fázisban dolgozzatok (a fájl-birtoklási szabályokat és az egyetlen build/verify kaput betartva):

0. Fázis — Térkép, Légifotó és Utcakép Referencia-kutatás (search_web + OSM csempe-analízis):
   - Nézz utána webes kereséssel (search_web) és a t_*.json csempeadatok + cover_near alapján a helyszín valós térszerkezetének, szintjeinek és építészeti részleteinek:
     pl. süllyesztett aluljáró-udvarok, vágányok fölé nyúló tetőkert/parkoló (mint a WestEndnél), hidak teljes keresztmetszete (egységes útpálya+villamos, kerékpár- és gyalogossáv, díszkorlát), nyitott BKK megállók tömör dobozok helyett, híres homlokzati vas-üveg ívek, előtetők és szobrok pontos helye.
   - Listázd, mi csúszott el, mi ütközik, vagy mi hiányzik utcaszinten és madártávlatból.

1. Fázis — Terep, Szintek és Keresztmetszeti Topológia:
   - Hidakon egységes pályalemez (nincs rés vagy belső betonfal a párhuzamos útpályák és a villamossín között);
   - Pályaudvarokon és vágánytorkokon folyamatos sötét zúzottkő ágyazat + sínek (0 zöld fű a sínek közt);
   - Aluljáróknál és tereken valós szinteltolás (lépcsők, mozgólépcsők, üvegkorlátok, süllyesztett udvar);
   - Fals body.x.structs / túlmagas kerítések szűrése és pontos demAt + lmBoxes alapozás.

2. Fázis — Űrszelvény- és Fűmaszk-tisztítás (Anti-Collision & Anti-Grass):
   - Lámpaoszlopoknál és felsővezeték-oszlopoknál kötelező ellenőrizni a villamos-/vasúti űrszelvényt (trackDist > 4.2 m) és az útpályát (onRoadCarriageway): 0 oszlop villamossínen vagy úttesten!
   - Hidak alatt / vízben (underBridgeOrWater) tilos padot, szemeteset vagy lámpát lerakni.
   - Minden új térkő-, aluljáró- és landmark-felületet köss be a grass.updateMask blocked listájába (lmMesh) és az inPavedPlaza szűrőbe (main.js), hogy térkövön, járdán és vágányok között 0 3D fű nőjön.

3. Fázis — Utcaszintű Budapesti Mikrorészletek (Járdák & Utcabútorok):
   - Töltsd meg a járdaszegélyeket hiteles budapesti elemekkel: Demszky-karók a sarkokon/szegélyeken, utcai szemetesek, biciklitárolók, út mentén parkoló autók, Citylight reklámtotemek, BKK FUTÁR oszlopok, telefonpóznák, hidakon mentőövek (mentőöv), gyalogosok és kerékpárosok.

4. Fázis — Építészeti és Műemléki Karakter:
   - Áttört vas-üveg szerkezetek bordázattal és előtetővel, nyitott oldalú üveg-acél BKK megállók, felismerhető és jól látható szobrok/talapzatok, hiteles sarokkupolák, erkélyek, földszinti üzletportálok és természetes BP Fatár fásítás.

5. Fázis — Járművek és Csomóponti Forgalom:
   - Ellenőrizd a 2D-s csomóponti elsőbbségadást és besorolást (0 egymásba csúszó autó/busz torlódás), a csempehatár-linkelést, a villamosok hídmagasságát és a részletes alacsonypadlós BKK/Volánbusz járműveket.

6. Fázis — Build, Teszt és Utcaszintű (Eye-Level) + Madártávlati Ellenőrzés:
   - Futtasd: python3 tools/build_sim.py && node tools/test_sim.mjs
   - Készíts célzott 1280x800 headless Chrome screenshotokat legalább 4-6 nézetből — kötelezően tartalmazzon utcaszintű / gyalogos / villamosvezetői közeli nézeteket IS a madártávlat mellett!
   - Vizsgáld meg minden képkockát (read_file), és csak akkor jelents [done]-t, ha 0 konzol/WebGL hiba van és minden utcaszintű részlet tiszta.
```

---

## 6. Csomag 1 — Diagnózis & Haladási Napló

* **Alaprendszeri javítások (`trams.js`, `geom.js`, `streetbits.js`, `main.js`):**
  * **Margit híd / Duna-hidak dupla szerkezet:** `trams.js` (`Trams.build`) másodlagos híd-fedélzet és pillér-generálásának eltávolítása; a villamosok a `geom.js` egységes közúti hídszerkezetén haladnak.
  * **Villamossínek & Keleti nagyvasút:** `buildCityExtras` (`geom.js`) 8 méteres DEM-felosztással, `roadSurfaceAt` útszinti süllyesztett vályús vágányzattal (kavicsos töltés nélkül az utakon), Duna-hídi `waterAt + 8.56 m` korrigált ellenőrzéssel, valamint felsővezeték-ellátással a városi nagyvasúti vágányokra (`kind === 0`).
* **Csomag 1 Fals Propok & Duplikációk (Fázis 1–2):**
  * `landmarks.js`: régi doboz `parlament` és `bazilika` törlése az OSM 3D részek fölül; `gellert` (Citadella) 35 m-es mesterséges sziklatömbjének cseréje `demAt` domborzatra ültetett rondellás várfalra + Szabadság-szoborra.
  * `body.x.structs` fals adótornyok/kémények szűrése (`main.js`): `t_10_8.json` `(20451.5, 3404.8)` 40 m torony Gellért-hegyen, `t_11_8.json` `(19991.8, 3873.1)` 40 m torony Tabánban, `t_12_9.json` `(20883.6, 4813.6)` 40 m torony Erzsébet téren, `t_13_8.json` `(20610.4, 5901.2)` 30 m kémény a Kossuth tér mellett.
  * `streetbits.js`: belvárosi és dombvidéki kerítések/sövények magasságcsökkentése (`0.82 m` / `0.55–0.75 m`) és meredek lejtőn történő átvágásának szűrése.
* **Csomag 1 Ikonikus Karakter (Fázis 3–4):**
  * `margithid`: pillérek jégtörőkkel, margitszigeti hídfő és karakteres okkersárga acélívek a híd alatt.
  * `halaszbastya` & `clark_siklo` + `budavar`: Halászbástya 7 kúp-tornya, Szent István lovasszobor, Clark Ádám tér „0” kilométerkő és körforgalom, Budavári Sikló lépcsőzetes pálya a két kocsival, Savoyai-terasz és szobor.
  * `keleti`: Keleti pályaudvar (`t_12_11.json` pontos OSM alaprajzon) nyitott íves üveg-vas csarnokkal, Baross téri diadalív-kapuzattal, órával, Watt és Stephenson szobrokkal, peronokkal és álló szerelvényekkel.

---

## 7. Phase 2.5 Wrap-Up & Phase 3 Átvezetés

### Mi javult tisztán a Phase 2.5 körben:
* **Margit híd egységes pályalemez és díszkorlát (`geom.js`):** A párhuzamos útpályák és a villamossínek közötti rés és belső betonfal eltűnt; egységes gyalogos-kerékpáros sétány, áttört díszkorlát, mentőövek és híd alatti lámpa-/padtiltás valósult meg.
* **Keleti vágánymező zúzottkő ágyazat (`main.js`, `grass.js`):** A Keleti pályaudvar csarnoka és keleti vágánytorka folyamatos, fűmentes zúzottkő ágyazatot kapott.
* **Baross tér térkő & Keleti üveg-vas portál (`landmarks.js`):** A Baross téri zöld gyep helyett budapesti gránit térkőburkolat, zebrák, vékony sövények, Baross Gábor szobor és a Keleti főhomlokzat áttört kovácsoltvas-üveg diadalíve elkészült.
* **BKK / Volánbusz autóbuszok és csomóponti forgalom (`traffic.js`):** Megjelentek a részletes alacsonypadlós buszok (döntött szélvédő, LED kijelző, 3 ajtó, tetőklíma) és a 2D-s kereszteződési elsőbbségadás.

### Mi gördült át a Phase 3 körbe (felhasználói visszajelzések alapján):
1. **Duna vízfelület és tükörkép (`shaders.js`, `main.js`):** Távolabbról is élő, több léptékű áramló hullámok/csillogás a Dunán (`WATER_FS`), valamint a Duna felett repülő repülőgép (`state.plane`) víztükörképének javítása.
2. **Földszinti élet & 3D parallax kirakatok (`shaders.js`):** Mélyebb 3D parallax szobabelsők (`windowInterior`) és élettel teli, üvegezett nappali üzletportálok (`applyShopfront`) a deszkázott/sötét hatású panelek helyett.
3. **Oktogon & Baross tér finomhangolás (`landmarks.js`, `geom.js`):** Az Oktogon délkeleti sarkán lévő `#FFFFFF` fehér négyzet eltávolítása, a fűrészfogas járdaszegélyek simítása, a Baross téri M2/M4 `aluljáró` valódi mélyítése, valamint a közeli közúti felüljárók űrszelvény-magasságának (`4.8–5.4 m`) helyreállítása.
4. **Blaha Lujza tér Hero Zone (`landmarks.js`):** A Corvin Áruház és a felújított Blaha Lujza tér kidolgozása valós fotó- és történelmi kutatás alapján.
5. **Kovácsoltvas telekhatár-kerítések & WestEnd vágányok (`streetbits.js`, `main.js`):** Díszes budapesti kovácsoltvas/kő lábazatos kerítések a sima dobozok helyett, és a WestEnd alatti utolsó 2 fűcsík eltüntetése.
6. **Hero mód vízben & Settings/Billentyűzet (`main.js`, `settings.js`):** A Duna vizébe lépő/eső Hero karakter valódi süllyedése/csobbanása a víztetőn járás helyett; a Settings panel fókusz-beragadásának megszüntetése és a `Shift` + irány/kamera billentyűkombinációk tisztázása.

---

## 8. Hero Zóna v3 Protokoll & Továbbfejlesztett Prompt Sablon

A felhasználói visszajelzések alapján minden új Hero Zóna és városi finomhangoló kör **kötelezően** az alábbi szigorított szabvány szerint készül:

1. **Kötelező `search_web` vizuális és történelmi kutatás építés előtt:**
   - Mielőtt egyetlen sor geometria vagy shader íródna, kötelező **`search_web`** kereséssel utánanézni a helyszín **Fortepan** archív fotóinak, utcaképeinek, OSM alaprajzainak, valamint az ott álló szobrok és emlékművek pontos elhelyezkedésének, arányainak és anyaghasználatának. Tilos „emlékezetből” vagy generikus dobozokból tippelni!
2. **Többszögű vázlatolás és térbeli önkritika (Multi-Angle Spatial Reasoning):**
   - Minden helyszínt **utcaszintről (eye-level)**, **emelt ferde nézetből (elevated oblique)** és **megközelítési irányokból (approach angles)** is ellenőrizni kell.
   - Kötelező az aktív önkritika: *„Van-e értelme a térkapcsolatoknak? Illeszkedik-e a valós referenciákhoz? Élő közép-európai nagyváros érzetét kelti-e?”*
3. **Földszinti élet, mikrorészletek és rendszer-polír:**
   - **Üzletportálok:** Élénk, üvegezett, 3D parallax belső terű kirakatok és kávéházi portálok deszkázott/sötét panelek helyett.
   - **Kerítések:** Kő/vakolt lábazatra ültetett, áttört kovácsoltvas/fém pálcás kerítések oszlopokkal és díszcsúcsokkal.
   - **Víz, járművek, UI:** Távolról is mozgó Duna-hullámzás és teljes repülő/jármű tükröződés, vízbe süllyedő Hero fizika, valamint fókuszmentes Settings UI billentyűzetkezelés.

### Másolható Prompt Sablon (Hero Zóna v3 — Kutatás- és Többnézet-Alapú)

```text
Indítsunk egy Hero Zóna v3 javítókört itt: [HELYSZÍN NEVE + web/data/city/t_i_j.json + (E, N) koordináta].

KÖTELEZŐ MUNKAFOLYAMAT:
1. Vizuális & Történelmi Kutatás (`search_web` ELŐSZÖR):
   - Keress rá `search_web`-bel Fortepan archív fotókra, Google/utcakép leírásokra, OSM alaprajzra és a szobrok/emlékművek/homlokzatok valós arányaira.
   - Írd össze röviden a valós referenciajegyeket (szintkülönbségek, aluljáró mélység, sarokkupolák, földszinti árkádok/kirakatok, anyagok).
2. Terep, Szintek, Felüljárók & Fűmaszk:
   - Valós szinteltolás (mélyített aluljárók, 4.8–5.4 m közúti / 7.4–8.2 m vasúti felüljáró-űrszelvény), zero z-fighting, minden térkő és vágány bekötve a `grass.updateMask` / `inPavedPlaza` tiltásba.
3. Utcaszintű Élet & Építészeti Karakter:
   - Élő, üvegezett 3D parallax földszinti kirakatok (nem bedeszkázott panelek), kovácsoltvas/kő lábazatos telekhatár-kerítések, simított járdaszegélyek, Demszky-karók, nyitott BKK megállók, felismerhető szobrok.
4. Többszögű Vizuális Ellenőrzés & Önkritika (`1280x800` headless Chrome):
   - Fotózd le utcaszintről, emelt ferde nézetből és megközelítési irányokból.
   - Vizsgálj meg minden képet `read_file`-lal, és tedd fel a kérdést: "Értelmes, arányos, egyezik a valós referenciákkal, és élő közép-európai városnak hat?"
   - Csak `0` konzol/WebGL hiba és tiszta képek után jelents `[done]`-t.
```

---

## 9. Phase 4 Haladási Napló

### Phase 3 lezárása (ellenőrzött eredmények)
* **Duna víz & repülő tükröződés (`shaders.js`, `main.js`):** A Duna feletti repülőgép (`state.plane`) síktükörképe megjelent, a vízbe lépő/eső Hero karakter (`s.person`) valódi csobbanással és süllyedéssel reagál a vízfelszín alatt.
* **Settings fókusz & billentyűzet (`settings.js`, `main.js`):** A Settings vezérlők elengedik a DOM fókuszt, a `Shift` + irány/kamera billentyűkombinációk nem akadnak be.
* **Baross tér, Keleti, Oktogon, Blaha & kerítések (`landmarks.js`, `streetbits.js`, `geom.js`):** Elkészült a Baross téri mélyített M2/M4 aluljáró, a Keleti áttört főhomlokzata, az Oktogon szegélysimítása, a kovácsoltvas telekhatár-kerítések és a Blaha Lujza tér alapozása.

### Phase 4 fókuszterületei (aktív swarm kör)
1. **Duna FBM hullámzás & rácsmentes csillogás (`shaders.js` — `@p4-water-fx`):**
   - A szabályos rácsos/négyzetrácsos hullámmintázat kiváltása többoktávos (FBM), elforgatott irányvektorú, áramló Duna-hullámokkal és természetes csillogással.
2. **Oktogon, Blaha/Corvin Áruház & WestEnd finomítás (`landmarks.js` — `@p4-landmarks-fix`, `main.js` — `@p4-herozones-belvaros`):**
   - **Oktogon:** Valódi 3D süllyesztett, melegen világított üzletportálok/kirakatok (`#FFFFFF` fehér négyzet teljes megszüntetése a DK téren).
   - **Blaha Lujza tér / Corvin Áruház:** Az épület pontos OSM-tömbhöz igazítása, hogy szigorúan a saját tömbjén álljon és ne lógjon be a Rákóczi út / József körút úttestjére.
   - **WestEnd / Nyugati vágányok (`emitParkTri`):** A Nyugati vágánytorkába belógó maradék zöld park-csíkok teljes kiszűrése (`inPavedPlaza`).
3. **3 új Belvárosi Hero Zóna (`web/src/herozones_p4.js` — `@p4-herozones-belvaros`):**
   - **Astoria (`E=21570, N=4204`):** Hotel Astoria neoklasszikus saroképülete, íves sarok-előtető, M2 metróbejárat és élő földszinti kávézók.
   - **Deák Ferenc tér – Erzsébet tér – Vörösmarty tér (`E=21127, N=4604`):** Budapest Eye Óriáskerék (rácsos acélkerék, küllők, gondolák), Akvárium Klub süllyesztett medence és üvegfelülvilágító, Erzsébet téri sétány.
   - **Dohány utcai Zsinagóga (`E=21600, N=4382`) & Madách Imre tér (`E=21330, N=4604`):** Mór stílusú hagymakupolás ikertornyok, csíkozott tégla-kő homlokzat, rózsaablak és a Madách-házak vöröstéglás íves kapuzata.

---

## 10. Phase 5 Minőségi & Valósághűségi Finomhangolás

A Phase 4 ellenőrzést követő közvetlen felhasználói visszajelzések alapján az alábbi célzott javítások és bővítések futnak le párhuzamosan:

1. **Duna folyásirány (északról délre) & visszafogott vízbe csobbanás (`shaders.js`, `main.js` — `@p5-water-hero`):**
   - A Duna vízfelületének (`WATER_FS`) hullámzása és áramlása északról délre (a folyásiránynak megfelelően) mozogjon, ne fordítva.
   - A vízbe lépő/eső Hero karakter (`s.person`) csobbanási effektje természetesen visszafogott, arányos vízfodrozódással és buborékokkal működjön (túlzott, zavaró fehér habosodás/villódzás nélkül), miközben a víz alatti látvány tiszta marad.
2. **Oktogon `pKit` 3D parallax kirakatok visszaállítása & z-fighting mentesítés (`landmarks.js`, `shaders.js` — `@p5-oktogon-corvin`):**
   - Az Oktogon saroképületeinél a `pKit` 3D parallax ablakok és földszinti üzletportálok teljes körű helyreállítása: a belső 3D mélységet eltakaró lapos/panelező dobozok eltávolítása, zero z-fighting a homlokzatokon.
3. **Blaha Lujza tér: Corvin Áruház (DNY) vs. Europeum (ÉNY) (`landmarks.js` — `@p5-oktogon-corvin`):**
   - A Corvin Áruház épületének pontos áthelyezése a valós délnyugati Blaha Lujza téri sarokra (`[22306, 4348]`, Blaha Lujza tér 1–2.) az eredeti neoreneszánsz/alumínium burkolatos karakterrel, az Europeum bevásárlóközpont pedig az északnyugati oldalon kapjon helyet.
4. **Deák Ferenc tér & Erzsébet tér gazdagítása (`herozones_p4.js` — `@p5-deak-elte-river`):**
   - Az üres füves terület kiváltása élő városi parkkal: átlós és ívelt térkövezett sétányok, az Akvárium Klub lépcsőzetes teraszai, pergolák/kávézó pavilonok, padok, kandeláberek, faültetések, Deák téri M1/M2/M3 metróbejárat és a Budapest Eye Óriáskerék környezetének részletezése.
5. **ELTE BTK Campus & Trefort-kert (`herozones_p4.js` — `@p5-deak-elte-river`):**
   - A Múzeum körút 4–8. (`E=21705, N=4071`) alatti ELTE BTK Trefort-kert udvarának kidolgozása: díszes Múzeum körúti kőkapuzat, belső kerti sétányok, Trefort Ágoston szobor/talapzat, ápolt zöldfelületek, padok és udvari épületszárny-részletek (a `pKit` utcai homlokzatok eltakarása nélkül).
6. **Duna rakpart támfal (`rakpart fal`), víz alatti mederkövek & kincsek (`herozones_p4.js` — `@p5-deak-elte-river`):**
   - A belvárosi Duna-szakasz (`N ∈ [3600, 6400]`) mentén kőből épített rakparti támfalak lépcsős mészkő fedkővel és kikötőbakokkal/gyűrűkkel.
   - A víz alatti folyómederben (`waterAt - 3.5..0.5 m`) természetes folyami sziklák/kövek (`kövek`), egy elsüllyedt régi fahajó (`régi fahajó` — bordázott fa hajótest, deszkázat, törött árbóc) és régi kőhíd-maradványok (`maradvány a hídból` — kőpillér-alap és leomlott boltív-tömbök).
7. **WestEnd & Nyugati pályaudvar vágány-ellenőrzés (`tools/verify_phase5_swarm.mjs`):**
   - Vizuális ellenőrzés arról, hogy a vonatok a WestEnd Tetőkert alatti valós vágányokon közlekednek, nem a tetőkert tetején.

---

## 11. Weekend Upgrade Runs 1–5 + 2026-11-27 Rendszer-Audit Összefoglaló

Az alábbi nagyobb fejlesztési csomagok zárultak le a fenti Phase 4–5 log óta (részletes futási napló: [docs/WEEKEND_UPGRADE_LOG.md](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/docs/WEEKEND_UPGRADE_LOG.md)):

* **Run 1 & 1.5 (Fények, Fák, Rombolhatóság, Talaj):** Valós idejű `2048×2048` napárnyék-térkép (`shadows.js`), rombolható Citadella & Budavár + repülőgép-becsapódás, többtörzsű bokros lombos fák (`foliage.js`), változatos tető/gyep/udvari burkolatok, sűrűbb városi közúti forgalom.
* **Run 2, 2.5 & 2.6 (BKK Felszíni Közlekedés & Játékos Fizika):** Részletes villamosok (Combino, CAF, Ganz, Tatra), menetrend szerinti és vezethető BKK buszok (`7E`, `9`, `16`, `105`), piros trolibuszok (`70`, `72`, `76`), csuklós `18 m`-es csuklókinematika, tükröződő `VEH_GLASS` üveg, tömegarányos AI+player ütközési/tolási motor (`traffic.js`, `car.js`), MOL Bubi / E-roller `Space` ugratás + kieső ragdoll bukások, szilárd fatörzsek és törhető-repülő utcabútorok (`StreetBits` + `knockedProps`).
* **Run 3 (Földszinti Élet & Utcakép):** 6-archetípusú budapesti `applyShopfront` üzletportálok, egyetemes nappali `2.5D` ray-box `windowInterior` parallax minden procedurális épületen (`shaders.js`), sűrű utcabútorzat (`addCafeTerrace`, `addBubiStation`, `addPostbox`, `addHydrant` + vízgejzír kitöréssel), sűrített 3D gyalogosforgalom és szélhajtotta szezonális falevél/szirom részecskék (`vfx.js` `type == 8`).
* **Run 4 (Belvárosi Finomhangolás & Rakpart):** 4 eltérő stílusú terasz (`Viennese Bistro`, `Marble Cukrászda`, `Eclectic Ruin-Bar Lounge`, `Open-Sky Espresso High-Top Bar`), Oktogon (`lmBoxes` pontosítás + `fixHistoricPoly` `cls=9, fam=1`), Blaha Corvin Áruház / Europeum pontos pozicionálása, WestEnd tető- & Eiffel tér / Ferdinánd híd átalakítása, Fresnel építészeti üvegezés (`TRACK_FS`), ELTE BTK & Deák tér gazdagítás, valamint Duna déli áramlás (`flowSpeed = 2.45`), rakparti korlátok és Nehru `pePts[0]` illesztés.
* **Run 5 (Földalatti Metróhálózat `M1 / M2 / M4`):** Új `web/src/metro.js` modul 32 tematikus kétirányú metróállomással (M1 sárga csempe, M2 fehér/piros, M4 látszóbeton kazettás mélyállomások + 4 felszíni M4 lejárat), eljárásilag épített Ganz Földalatti & Alstom Metropolis szerelvények (`trams.js`), sárga/piros/zöld `#tramBar` gombok (`index.html`, `main.js`), külön `inMetro` földalatti renderelő ág és 75 km/h manuális vezetés.
* **2026-11-27 Rendszer-Audit, Hibajavítás & Optimalizálás:**
  - Többvonali (`line2`, `line71`, `s21`) koordináta-elválasztás: megszüntettük a `line70`-hez kötött `hz4Data`/`lmBoxes`/`fixHistoricPoly`/`inPavedPlaza`/Gellért-szikla szivárgást vidéki pályákon (`isLine70Frame`), valamint a `demAt(21045, 4636)` hamis pozitívot valódi geo-vetített Deák téri ellenőrzésre cseréltük (`main.js`, `trams.js`, `landmarks.js`, `grass.js`, `shaders.js`).
  - `inMetroNow` optimalizálás: földalatti nézetben kihagyjuk a felesleges felszíni GPU passzokat (`shadowMap`, `rfbo` víztükörkép, `grass.updateMask`, `foliage.place`, felszíni forgalom/gyalogos/állomástábla/eső-hó újraépítés), plusz `metroSurfMesh` bekötve a fűmaszk `blocked` listájába.
  - Szélhajtotta falevelek (`vfx.spawn(8, ...)`) Z-előjelhiba javítása (eddig ~10 km-re születtek), valamint az M2/M4 automata sebességkijelzés `15 m/s`-ról való hibás levágásának eltávolítása.
  - Per-frame `new FBuf()` GC allokációk megszüntetése (`TRAM_BUF`, `AIR_BUF`, `COCKPIT_BUF`, `CAB_BUF`).
  - `hud.js`: valódi BKK jármű-színkódolás (`M1` sárga, `M2` piros, `M4` zöld, busz kék, troli piros, villamos sárga) és pontos modellnevek a HUD-on és a térképen.

---

## 12. Phase 6 — Runs 6–10 (T7 Flotta, GPU/CSM-2, Dél-Duna, M3 & Új Homlokzatok)

* `[x]` **Run 6 — Gellért-hegy / Tabán Javítás, CSM-2 Dupla Árnyék-kaszkád & VRAM Védelem (`2026-11-28`):**
  * **Gellért-hegy / Erzsébet híd budai hídfő (`herozones_p4.js`, `main.js`):** A Rudas Fürdőt, az Erzsébet hidat és a Tabán alját elnyomó `N = 3140..3880` közötti hatalmas sötétbarna hasábfal eltávolítva; a természetes DEM lejtőhöz simuló visszafogott mészkő-dolomit párkányok csak `N ∈ [3195, 3605]` között maradtak (a Sziklatemplom és a Gellért-vízesés között), a cliff DEM északi lefutása pedig `N = 3740`-nél elsimítva.
  * **Dual-Cascade Sun Shadows (CSM-2, `shadows.js`, `shaders.js`, `main.js`):** Közeli éles kaszkád (`145–165 m` `2048`/`1024`) + ritkított távoli építészeti kaszkád (`560–680 m` `1024×1024` `DEPTH_COMPONENT24`, csak épületek/hidak/landmarkok, 5 frame-enként vagy `> 22 m` elmozduláskor frissítve) → **>2,3× nagyobb árnyéktávolság** + 2× élesebb utcaszintű árnyékok minimális VRAM/Safari költséggel.
  * **VRAM Guardrails & Alapozó AO (`main.js`, `city.js`, `shaders.js`):** Minden platformon a `2048×1440`-as `facade_kit_mask_lite.png` maszk használata (`~45 MB` VRAM megtakarítás), `CityTiles` `maxLoaded` távolsági LRU GPU-puffer ürítés (`IS_SAFARI ? 44 : 84` csempe), valamint finom tetőpárkány-alatti és jármű-aszfalt kontakt-AO.
* `[x]` **Run 7 — T7 Magyar 3D Járműflotta, Dunai Hajók & Valódi Hangok (`2026-11-28`):**
  * **3D Flotta Sütőpipeline (`tools/bake_fleet.py` → `fleet.{json,webp}`, `17` modell / `14 311` tris, `64 KB` `2048×512` atlasz):** CC0 Kenney `Watercraft Pack` (`ship_cruise`, `ship_cargo`, `ship_convoy` + `ship_tug` tolóhajó, `ship_ferry`, `ship_launch`, `ship_sail`), valódi budapesti BKK/Volán szóló buszok OpenBVE `.csv` & `.x` forrásból (`Volvo 7700A BKK/Volán`, `Ikarus 260` BKK kék & Volán sárga), 3D **`MOL Bubi`** kerékpár, 3D **`TIER/Lime`** e-roller, valamint 3D CEE autók + sárga Budapest Taxik (`low-poly_cars.glb`).
  * **Valódi Felvett Hangok (`tools/bake_audio.py` → `web/data/audio/sfx/*.mp3`, `12` fájl, `116 KB`):** Metrowagonmash `81-717` valódi metró-hajtáshang (sebességkövető `playbackRate`), ajtónyitás/-zárás, légfék és klaxon, Okutasan állomási harang, GGBot autómotor-loop, duda és ajtó, valamint FilmCow ütközés/csobbanás SFX (`audio.js`, `main.js`).
* `[x]` **Run 8 — Safari Metal OOM Védelem, Jármű-polír, 27 Új Homlokzat & Dél-Dunai Építészeti Korridor (`2026-11-28`):**
  * **Safari Metal VRAM & CSM-2 Optimalizáció (`main.js`, `shadows.js`):** A `dynamicVao` túlfoglalás (`~163 MB`) és az `upload()` puffer-méretezési hiba (`cCap`/`nCap`) javítva; Safarin `RGBA8` FBO-k, egyszeres `1024×1024` árnyékkaszkád (`farAllowed = !IS_SAFARI`), szűkebb `city.maxLoaded = 26` és érthető WebGL2 GPU-visszaállítási üzenet.
  * **3D Flotta & Kresz/Irány-javítás (`bake_fleet.py`, `car.js`, `traffic.js`, `shaders.js`):** A `bubi_bike` és `ebike` 180°-kal előre fordítva (a kormány pontosan a kerékpáros keze alatt van), a lapos OpenBVE/DirectX buszok cserélve az éles eljárásbeli 3D BKK/Volán buszokra, a vezethető Flotta bővítve CEE Hatchback / SUV / Sárga Budapest Taxival (`fleetModel`), és a `MODEL_FS` fényerő/Fresnel kiegyensúlyozva.
  * **27 Új Homlokzat-Lap Besütése (`bake_facade_kit.py`, `shaders.js`, `main.js`):** Az összes `27` generált homlokzat besorolva és `208` lapos (`4096×3120` + `lite 2048×1560`) atlaszba sütve (`18` család, benne az új `glass_office`, `szecesszio` és `modern_res` családokkal, `0` `THIRDS` visszaeséssel).
  * **Dél-Dunai Építészeti Korridor (`herozones_p5.js` + `lmBoxes` OSM `parts`/`polys` kizárás):** Elkészült a **Nagyvásárcsarnok** (Zsolnay mázas rombusztető), **Corvinus**, **BME K épület**, **Bálna & Nehru part**, **Nemzeti Színház + spirál Ziggurat + Müpa Budapest** és a **143 m-es csavart MOL Campus + BudaPart**.
* `[x]` **Run 9 — M3 Kék Metróvonal (`Kőbánya-Kispest ↔ Újpest-központ`) + 4 Ikonikus Átszálló Csomópont (`2026-11-28`):**
  * **Teljes Budapesti Metróhálózat (`M1 / M2 / M3 / M4` — `metro.js`, `trams.js`, `hud.js`, `index.html`):** Az **M3** kék metró mind a `20` állomással (`depth: -13.5 m`, s21 átszállással Kőbánya-Kispesten), kék-fehér felújított állomásokkal, kék felszíni M3 lejáratokkal, **Metrowagonmash 81-717.2K „Panda”** `6`-kocsis szerelvényekkel (`80 km/h` max), kék M3 HUD jelvénnyel és `#tramBar` gombbal elkészült.
  * **4 Ikonikus Átszálló Csomópont (`herozones_p6.js` + `lmBoxes` OSM kizárás):** Elkészült a **Kálvin tér + Református templom + Szabó Ervin Könyvtár (Wenckheim-palota)**, a **Móricz Zsigmond körtér („Gomba” Bauhaus pavilon + Szt. Imre-szobor)**, a **Széll Kálmán tér (legyezőtető + piros óra) & Mammut I–II üveghíd**, valamint a **67 ezres Puskás Aréna** (38 pilon, tricolor korona, háromszintes lelátó, csíkos gyep) és a **Papp László Sportaréna** („Kavics”).
* `[x]` **Run 10 — Multimodális BKK Küldetések & Városi Polír (`2026-11-29`):**
  * **Pontozott BKK Menetrendi Küldetések (`missions.js`, `score.js`, `main.js`, `hud.js`):** Hozzáadva `BKK_MISSIONS` Tier-0 kihívásokként a meglévő `MISSIONS` vasúti teszt-invariánsok érintése nélkül (`bkk-tram2-danube`, `bkk-bus7e-rakoczi`, `bkk-m3-panda`) + gyorsindító `🏆 Shift / Műszak` gomb a `#tramBar` sávon (`BkkRunScore`: megálló-illeszkedés, 4 mp-es ajtónyitás/utascsere, menetrendi követés, fékezési komfort, ajtóbiztonság), `station_bell.mp3` megálló-harang + toast értesítések, felszíni BKK ajtó SFX, valamint valós idejű felső-középső precíziós megállásjelző és csere-folyamatjelző HUD.
  * **3D MOL Bubi & E-Roller Stunt Futamok (`stunt-bubi-belvaros`, `stunt-scooter-danube`):** Belvárosi Hero Zóna és Dél-Dunai ellenőrzőpont-futamok a `#carBar` `🏁 Stunt` gombjával és `StuntRunScore` pontozással (kapuk, időbónusz, `Space` ugratás/air-time kombó, bukás-büntetés), nulla allokációs 3D cián/arany fénykapuk + forgó oktaéder jelző az aktív `heroDyn` mesh-ben, iránytű nyíl a HUD-on és útvonal-jelölők a térképen.



