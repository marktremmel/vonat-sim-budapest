# Szob-felé — Asset Audit, Facade Prompts & Következő Körös Terv (v6 · 2026-11-29)

> Frissítve: `2026-11-29` (Phase 5 Runs 1–5 + Phase 6 Runs 6–10 + Bug-Hunt után).
> Részletes beépített vs. még hátralévő flotta-táblázatért és Phase 7 javaslatokért lásd: [docs/HANDOFF_2026_11_29.md](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/docs/HANDOFF_2026_11_29.md).

---

## 1. Motor-kompatibilitási szabályok (Fontos letöltés / konvertálás előtt!)

A projekt egyetlen HTML/WebGL2 csomagba fordul (`tools/build_sim.py`), és a nyers fájlokat **sütőszkriptek** tömörítik be `web/data/` alá:

| Cél | Szkript | Bemenet | Ajánlott poligonszám / Textúra | Kész kimenet |
| :--- | :--- | :--- | :--- | :--- |
| **Közúti járművek** | [tools/bake_models.py](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/tools/bake_models.py) | `.obj` (vagy Blender `.glb`→`.obj`) + `.png` | **< 4 000–6 000 hármsög**, `+Z` előre, `Y` fel, 1 db `128–512 px` atlasz | `web/data/models/cars.{json,webp}` |
| **Utcabútor / Belső / Hajó** | [tools/bake_props.py](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/tools/bake_props.py) | `.glb` (statikus mesh, `1 m = 1 unit`, forgatatlan node) + atlasz `.png` | **< 1 500 hármsög**, UV egy atlaszban (`1024 px` alatt) | `web/data/models/props.{json,webp}` |
| **Animált emberek** | `tools/bake_people.py` | Rigged `.fbx` / `.glb` (Mixamo vagy közös csontváz) | **< 3 000 hármsög**, séta + állás animáció | `web/data/models/people.{json,bin,webp}` |
| **Homlokzat / Matrica / Grafiti** | `tools/bake_facade_kit.py`, `tools/bake_stickers.py` | Egyenesen szemből fotózott / tileable `.png`/`.jpg` | `512–1024 px`, egyenletes (árnyékmentes) fény | `web/data/facade_kit.webp`, `stickers_*.webp` |
| **Hangok (SFX & Ambience)** | `web/src/audio.js` / `sound.js` | Rövid `.ogg` (preferált méret miatt) vagy `.wav` | Mono `22–44.1 kHz`, rövid loopok (< 150 KB/db) | `web/data/audio/` |

---

## 2. Mit tudsz MÁR MOST használni a `/Volumes/T7/Game Assets` meghajtóról?

A T7 meghajtó átnézése (`165+` csomag + root archívumok) alapján **az alábbi csomagok azonnal beépíthetők**, köztük **valódi Ikarus buszok** és **budapesti stílusú metró/utca/audio kincsek**:

### A) Ikonikus Budapesti Buszok (Azonnali főnyeremény!)
| Fájl / Mappa (`/Volumes/T7/Game Assets/...`) | Tartalom | Hogyan kerül be a játékba? |
| :--- | :--- | :--- |
| **`ikarus-260.zip`** *(9.9 MB)* | Klasszikus **Ikarus 260** szóló busz (`source/Ikarus-260.rar`) | Blenderben decimálni ~3–5k tris-re, BKK kék / Volán sárga textúra sütése a `cars.webp` atlaszba (`tools/bake_models.py` mintára `Ikarus 260` skin) |
| **`ikarus-280.zip`** *(23.1 MB)* | Klasszikus **Ikarus 280** csuklós busz (`source/ikarus-280.7z` + műszerfal, narancs bőr, jegy, gumiminta) | Külön első + harmonika + hátsó rész szeparálható a `trams.js` és a vezethető `PLAYER_VEHICLES[7]` csuklós buszhoz |
| **`ikarus-25501.zip`** *(9.5 MB)* | **Ikarus 255** távolsági Volán-busz (`Ikarus-255_01.rar`) | Intercity / Népliget Volánbusz forgalomhoz (`cars.json`) |
| **`ussr-bus-ikarus-from-everlasting-summer.zip`** *(1.1 MB)* | Alacsony poligonszámú **`source/Ikarus.fbx`** + 1 db **`Pallete128.png`** | **Legkönnyebb 1 lépéses bake!** Eleve low-poly + pici 128 px paletta — szinte egy az egyben konvertálható `.obj`-be `bake_models.py`-hez |

### B) Metró, Aluljáró & Vasútállomási Készletek (`M1 / M2 / M4` + `streetbits.js`)
| Fájl / Mappa (`/Volumes/T7/Game Assets/...`) | Tartalom | Felhasználás |
| :--- | :--- | :--- |
| **`ModularUndergroundMetro.zip`** *(40.1 MB)* | Teljes földalatti metróállomás csomag (`.blend`, `.fbx` matricák, mozgólépcső/oszlop/pad/jegyautomata) | Beléptető kapuk, mozgólépcső, peronpadok és neonlámpák átemelése `props.json`-ba vagy `metro.js`-be |
| **`psx-metro-kit-free-assets.zip`** *(3.0 MB)* & **`low-poly-subway-free-assets.zip`** *(2.9 MB)* | Low-poly metró `.fbx`/`.obj` elemek és textúrák | Gyors low-poly állomási propok (automaták, kukák, kapuk, padok, táblák) |
| **`psx-bus-depot-free-sampler-psx-bus-depot-free-sampler.zip`** *(19.8 MB)* | Buszterminál perontető + digitális indulási kijelzőtábla (`Departure_Board`) | BKK / Volán (Népliget, Örs vezér tere) megálló-kijelzőkhöz |
| **`_Original_Archives/PSXUnderpass.zip`** & **`ParkKiosk_01 (2).zip`** | Aluljáró elemek és parki/utcai bódé (kioszk) | Nyugati / Blaha aluljáró- és utcai kioszk-prop variációk (`bake_props.py`) |

### C) Hajók, Járművek, Utcabútor & Épületek (100% CC0 vagy szabadon használható low-poly)
| Fájl / Mappa (`/Volumes/T7/Game Assets/...`) | Tartalom | Felhasználás |
| :--- | :--- | :--- |
| **`13_Kenney_All_in_1/.../3D assets/Watercraft Pack`** *(CC0 `.glb`/`.obj`)* | 46 low-poly hajó, uszály, vontató, motorcsónak | **Azonnal kiváltja a jelenlegi doboz Duna-hajókat (`riverTraffic`)!** |
| **`13_Kenney_All_in_1/.../3D assets/Retro Urban Kit`** & **`Modular Buildings`** *(CC0 `.glb`)* | Európai stílusú utcai épületelemek, lámpák, korlátok, csatornafedelek, kioszkok | `bake_props.py`-be közvetlenül olvasható `.glb` fájlok |
| **`13_Kenney_All_in_1/.../3D assets/Car Kit`** & **`08_3D_LowPoly_Stylized/Quaternius/Realistic Car Pack`** | Taxis, rendőrautó, SUV, furgon, szedán low-poly modellek | Bővített civil + magyar rendőrségi / mentő forgalom (`cars.json`) |
| **`07_3D_Retro_PSX_N64/3D Asset Werehouse`** *(100 prop)* | Konténerek, raklapok, hordók, kábeldobok, fém polcok (`128 px` textúra) | Ferencváros / Kőbánya / Nyugati teherudvarok és ipari vágányok |
| **`07_3D_Retro_PSX_N64/SBS_Tiny_Texture_Pack_2`** *(160 seamless textúra)* | Csempézhető tégla, vakolat, kő, cserép, fa (`128 / 256 / 512 px`) | Budapesti tűzfalakhoz, tetőkhöz és M1/M2 metróállomásokhoz |
| **`EverydayNPCs_Vol1_FreeSample.zip`** + **`07_3D_Retro_PSX_N64/PSX_Characters/Characters_psx_01`** (~110 ember) | Rigged low-poly járókelők (irodai dolgozók, öltönyösök, civil karakterek) `.glb`/`.fbx` | Új városi gyalogos-, utas- és Bubi-bringás variációk (`bake_people.py`) |

### D) Valódi Felvett Hangcsomagok (Szintetizált hangok felturbózása!)
| Fájl / Mappa (`/Volumes/T7/Game Assets/...`) | Hasznos hangok | Játékbeli helye |
| :--- | :--- | :--- |
| **`urban-train-ambience-pack-okutasan-free.zip`** *(23 MB)* & **`urban-train-ambience-okutasan.zip`** | Állomáscsarnok moraj, vonatáthaladás, állomási harang, peronléptek (`.wav`/`.ogg`) | MÁV / Metró állomások & elhaladó vonatok (`sound.js`) |
| **`07_3D_Retro_PSX_N64/PSX_Style_Cars_by_GGBot_(August2023)/Sound effects`** | Valódi `.ogg` motor alapjárat, gyorsítás, duda (`Car_Horn`), ajtócsukódás | Vezethető autók és BKK forgalom |
| **`13_Kenney_All_in_1/.../Audio/Impact Sounds`** & **`Foley Sounds`** *(CC0 `.ogg`)* | Üveg-, fém-, fa-törés és aszfalt/fű lépéshangok | Utcabútor-törés (`knockedProps`), Hero lépések, bukás |
| **`10_Audio_SFX/FilmCow Recorded SFX`** | Nagy/kis vízcsobbanás, roncs-ütközés (`crashing through debris`), ajtók | Duna-csobbanás, repülőgép/autó ütközés |

### E) `2026-11-28` Frissítés — `3D CEE Vehicles` (`921 MB`) & `Ton of City Stuff` (`1.25 GB`)

A `2026-11-28`-án hozzáadott két új főmappa gyakorlatilag a teljes budapesti **BKK + Metró + HÉV + MÁV** jármű- és utcai eszközparkot hozza el a projekthez:

| Kategória | Kulcsfájlok (`/Volumes/T7/Game Assets/...`) | Bake / Felhasználási Terv (Run 7+) |
| :--- | :--- | :--- |
| **Budapesti Villamosok** | `3D CEE Vehicles/`: `Combino+Supra+NF+Budapest.zip` (`.dae`+25 PNG), `kaohsiung_circular_light_rail_caf_urbos_3.glb`, `siemens__halske_tw3_electric_tram.glb`, OpenBVE `.7z` (`t5c5.7z`, `TW6000.7z`, `KCSV-6.7z`, `FVV-csuklos-villamos-Bengali.7z`); `Ton of City Stuff/`: `west_midlands_metro_caf_urbos_100_tram.glb` | Combino `.dae` & CAF Urbos `.glb` (`#F7C600` BKK sárgára átszínezve) + Python OpenBVE (`.b3d`/`.csv`) konverter a `T5C5`, `TW6000`, `KCSV-6` és `Bengáli` modellekhez |
| **Budapesti Metró (`M1–M4`) + Valódi Hang** | `3D CEE Vehicles/`: `81-717_numbered__81-717.glb`, `metro_vagon_nomernoy_81-717714.glb`, `subway_railcar_ezh-3.glb`, `alstom-metropolis.7z`, `Ganz_Hunslet_G2.7z`, **`Metrowagonmash_81-7172M_OpenBVE.zip` (31 valódi `.wav` 81-717 hanggal!)** | Azonnali **M3 Kék** (`81-717` / `Ev3`) szerelvény + valódi metró-hajtás, ajtócsukódás, légfék és sínkattogás hangok `audio.js`-be; `Alstom` M2/M4 frissítés |
| **BKK / Volán Buszok** | `3D CEE Vehicles/`: `Ikarus-260-280-csomag.7z`, `volvo_7700a_bkv.7z`, `volvo_7700a_volanbusz.7z`, `MB-Conecto-frissitett.7z` | OpenBVE `.7z` → csuklós & szóló BKK/Volán flotta (`cars.json` + vezethető `PLAYER_VEHICLES`) |
| **MÁV & HÉV Vasút** | `3D CEE Vehicles/`: `Stadler-FLIRT-motorvonat.7z`, `Siemens-Desiro.7z`, `bve_szili.7z`, `bve_v63.7z`, `Taurus.zip`, `M41-Pack.7z`, `Csorgo-csomag-by-Gerrenda.7z`, `M61-Nohab-Pack.7z`, `M62-Szergej-Pack.7z`, `Bzmot-csomag.7z`, `Uzsgyi-csomag.7z`, `BhvPack.7z`, `MAV-Gyorsvonati_kocsi-csomag.7z`; `Ton of City Stuff/`: `siemens_desiro_train_lowpoly.glb` | `Line 70 / Line 2 / S21` valódi magyar vasúti flotta (`FLIRT`, `Desiro`, `Szili`, `Taurus`, `Bzmot`, `Uzsgyi`) |
| **Magyar Vasúti & Kikötői Propok** | `3D CEE Vehicles/`: `AEG-utastajekoztato-kijelzok.7z`, `MAV-Start-jegyautomata.7z`, `HEV_megallocsomag.7z`, `varosi_kozlekedesi_lampak_teljes_csomag.7z`, `villamos-lampacsomag-animalt.7z`, `fenysorompo.7z`, `mfav_pad_01.7z`, `Peronteto_Keleti-Rakoshegy.7z`, `Kikotoepulet-002.7z`, `Kikotoepulet-003.7z` | Megállók, vasúti átjárók, M1 padok és a Dél-Dunai hajóállomások autentikus propjai (`bake_props.py`) |
| **Mikromobilitás, CEE Autók & Utca** | `Ton of City Stuff/`: `city_bike_low_poly.glb` (MOL Bubi), `electric_bike.glb`, `tier_scooter.glb`, `electric_scooter.glb`, `lada_zhiguli_riva.glb`, `2004_skoda_octavia.glb` (civil + sárga Taxi), `1976/1992_volkswagen_golf_gti`, `low-poly_cars.glb`, `traffic_car_pack.glb`, `city_commute_transport_pack.glb`, `police_car.glb` (Rendőrség), **`pigeon.glb`**, `corner_cafe.glb`, `ac_air_conditioning_low_poly_props.glb`, `electric_box_1_lowpoly.glb`, `trash_container.glb`, `barricade_fence_game_ready.glb`, `concrete_barrier.glb`, `construction_fence_with_screen.glb`, `siemens_german_traffic_signals_housing_set.glb`, `simple_low_poly_ship_container.glb` | Kiváltja a 2D-s rollert és a fapados bringát valódi 3D **MOL Bubi + TIER** eszközökre; magyaros közúti flotta és téri galambok! |

> **Safari / VRAM Védelmi Figyelmeztetés:**
> - **SOHA** ne tölts be nyersen `20–48 MB`-os `.glb` fájlokat (`skoda_octavia_2024`, `volkswagen_crafter`, `siemens_desiro_train_highpoly_source`, `2007_siemens_led_bubble_back_signals`) — előbb Blenderben kötelező `< 1 500` tris (autó) / `< 3 500` tris (vonat/busz) szintre decimálni és `≤ 2048 px` közös `.webp` atlaszba sütni!
> - **Kihagyandó:** `gabriel_archangel_pointcloud.glb` (`32.5 MB`), `plasztikai_kompozicio_-_budapest_pontfelho.glb` (`49.1 MB`) pontfelhők és a nyers `.stp` CAD dumpok (van helyettük kész Combino `.dae` és `t5c5.7z`).

---

## 3. Web Asset Wishlist — Mit érdemes még keresni a neten? (Frissítve: 2026-11-28)

Az alábbi **hiányzó budapesti/magyar kulcselemeket** érdemes keresni (Sketchfab Free CC-BY / CC0, Poly Haven, ambientCG, TurboSquid Free, vagy saját utcai fotóval — **mindig nézd meg a licencet**, `.glb` vagy `.obj`, lehetőleg `< 8 000` hármsög és 1 db textúraatlasz):

### 1. prioritás — Ikonikus Budapesti Villamosok, Metró & MÁV (Státusz Run 10 után)
1. **`[BEÉPÍTVE — Run 7–9.8 (`fleet.json`)]`** **Combino Supra (`4/6`)**, **CAF Urbos 100 (`1/3`)**, **Ganz KCSV (`2`)**, **Tatra T5C5 (`56/61`)**. *(Hátravan a T7-ből: `TW6000`, `Bengáli`, `Schlick 418`.)*
2. **`[BEÉPÍTVE — Run 7–9.8 (`fleet.json`)]`** **Alstom Metropolis (`M2/M4`)**, **White M3 Panda (`metro_car`)**, procedurális **M1 MFAV**, + **`12` valódi Metrowagonmash / Okutasan / GGBot / FilmCow MP3 SFX** (`web/data/audio/sfx/`). *(Hátravan: örökségi kék `Ezh-3` és `Ganz G2`.)*
3. **`[BEÉPÍTVE — Run 7–9.8 (`fleet.json`)]`** **Stadler FLIRT** (Piros/Fehér + Kék S70), **Uzsgyi (`M416`)**, **Bzmot**, **V43 Szili**, **IC kocsi**. *(Kiemelt P1 hiány a T7-ből: **`Siemens Desiro`** a 2-es vonalhoz, **`Taurus` (`1116`)**, **`M41 Csörgő`**, **`M61 Nohab`**, **`M62 Szergej`**, `V63`, `Bhv`/`WRR`.)*
4. **`[RÉSZBEN BEÉPÍTVE]`** **BKK Citaro (`citaro_bus`, 12 m + 18 m csuklós)**, **Ikarus 260 (`ikarus_bus`)**, **Kenney Watercraft (`7` dunai hajótípus)**, **MOL Bubi + E-roller**, **Škoda Octavia + VW Golf Mk2 + Police Car + CEE Cars 1..5**. *(Kiemelt P1 hiány a T7-ből: **`ZiU-9` piros trolibusz**, valódi csuklós **`Ikarus 280`**, `Lada Riva`, `Trabant 601`, `pigeon.glb` + magyar állomási propok `MAV-Start-jegyautomata`/`mfav_pad_01`/`fenysorompo`.)*
*(Megjegyzés: a `volvo_7700a_*.7z` archívumok lapos OpenBVE téglatestek miatt tudatosan mellőzve lettek.)*

### 2. prioritás — Nagy Budapesti Hero Zone Épületek (Run 8–9 után)
5. **`[KÉSZ — Run 8]`** **Bálna Budapest**, **MOL Campus (143 m)**, **Nagyvásárcsarnok (Zsolnay tető)**, **Corvinus**, **BME K épület**, **Müpa + Nemzeti Színház + Ludwig Múzeum**.
6. **`[KÉSZ — Run 9]`** **Puskás Aréna & Papp László Sportaréna**, **Kálvin tér & Szabó Ervin**, **Móricz Gomba**, **Széll Kálmán tér & Mammut**.
7. **`[MÉG HÁTRA — Phase 7]`** **Széchenyi Gyógyfürdő & Állatkert** (Városliget `[~]`), **Szabadság tér & CEU**, **Körszálló** (`14_3D_Budapest_Hungary/korszallo-budapest`), **Örs vezér tere**, **Népliget**, **Óbuda / Flórián tér**.

### 3. prioritás — Állatok, Hangok & Utcai Prop-Polír
8. **`pigeon.glb`** (téri galambrajok Deák/Bazilika/Fővám köré), **`EverydayNPCs_Vol1`**, valamint a már `props.json`-ba sütött, de még nem elhelyezett `11` prop (`waiting_chairs`, `budapest_bin`, `vending_machine`, `wall_clock`, `fence_low`) + `urban-train-ambience-okutasan` állomáscsarnok hangloop és `Kenney Impact/Foley`.

---

## 4. Tiszta, Másolható Promptok a Következő Körökhöz (v4)

> Az alábbi promptok már tartalmazzák az Audit során bevezetett szabályokat (`isLine70Frame`, `geoToFrame`, `tools/build_sim.py` egyedi prefix, `grass.updateMask`, headless Chrome `0 error / 0 warning`).

### Prompt A — Következő Phase 4–5 Hero Zone megépítése (39-Zónás Roadmap alapján)

```text
Olvasd el a docs/WORLD_REFINEMENT_ROADMAP.md fájlt, és válasszuk ki belőle a következő [ ] vagy [~] Hero Zónát:
[HELYSZÍN NEVE, pl.: 15. Nagyvásárcsarnok & Corvinus / 17. BME K épület / 19. Bálna Budapest & Nehru part / 25. Puskás Aréna].

KÖTELEZŐ SZABÁLYOK:
1. Kutatás először: nézz utána `search_web`-bel a helyszín valós építészeti arányainak, színeinek, szobrainak és utcaszintjének, valamint olvasd ki az adott `web/data/city/t_i_j.json` csempe poligon/part/út adatait.
2. Többvonali biztonság & lapos névtér: minden koordináta legyen `geoToFrame(lat, lon)` vagy `isLine70Frame` védett (`main.js` / `herozones_p4.js` / `landmarks.js`), és minden új top-level szimbólum viseljen egyedi modul-prefixet (`tools/build_sim.py` miatt).
3. Teljes integráció: add hozzá az épületet az `onLandmarkFootprint` (`lmBoxes`) kizáráshoz, a `grass.updateMask` `blocked` listájához (`hz4Mesh`/`lmMesh`), és ellenőrizd a villamos-/közúti űrszelvényt + járdaszintet.
4. Ellenőrzés: futtasd a `node --check web/src/*.js`, `python3 tools/build_sim.py`, `node tools/test_sim.mjs` parancsokat, majd készíts utcaszintű + madártávlati screenshotot (`1280x800`, `s.sharp = 1.5`, saját ideiglenes porton, a 8080-as szervert nem bántva), nézd meg a képeket `read_file`-lal, és frissítsd a státuszt a docs/WORLD_REFINEMENT_ROADMAP.md-ben.
```

### Prompt B — Új 3D Modell vagy Hangcsomag beépítése `/Volumes/T7/Game Assets`-ből

```text
Nézd meg a docs/ASSET_AND_PROMPTS_GUIDE.md fájlt, és építsük be a következő meglévő csomagot a `/Volumes/T7/Game Assets` meghajtóról:
[CSOMAG NEVE, pl.: ikarus-260.zip / ussr-bus-ikarus / Kenney Watercraft Pack / Okutasan station audio].

FELADAT:
1. Bontsd ki a nyers modellt/hangot ideiglenes munkamappába a projekt gyökerén kívül (a raw csomag NE kerüljön be a repóba).
2. Normalizáld és süsd bele a projekt kompakt formátumába (`tools/bake_models.py` -> `cars.{json,webp}`, `tools/bake_props.py` -> `props.{json,webp}`, vagy kompakt OGG a `web/data/audio/` alá) úgy, hogy a poligonszám low-poly (< 5000 tris/jármű) és a tengelyirány (`+Z` előre, `Y` fel, talp `y=0`) hibátlan legyen.
3. Kösd be a játékba (`traffic.js`, `car.js`, `streetbits.js` vagy `audio.js`), és győződj meg róla, hogy `python3 tools/build_sim.py && node tools/test_sim.mjs` átmegy.
4. Ellenőrizd headless Chrome-ban nappali és éjszakai fényben (`0` WebGL/konzolhiba), majd dokumentáld röviden a frissítést.
```

### Prompt C — Célzott Vizuális Polír / Teljesítmény / QA Kör

```text
Kérlek vizsgáld át és finomhangold ezt a konkrét rendszert vagy helyszínt:
[TERÜLET NEVE, pl.: metróállomások belső fényei / közúti kereszteződés AI / BKK járműhangok / Duna hajózás / frame pacing].

KÖVETELMÉNYEK:
1. Először keresd meg a valódi gyökérokot olvasással (mérés/profilozás + koordináta-/shader-ellenőrzés).
2. Ne hozz létre duplikált globális szimbólumokat vagy per-frame `new FBuf()` / tömb allokációkat (használd a `.reset()` + `.view()` pool mintát).
3. Verifikáld `node --check web/src/*.js`, `python3 tools/build_sim.py`, `node tools/test_sim.mjs` és `1280x800` headless Chrome teszttel (`0` error, `0` warning), majd mutasd meg a before/after screenshotokat.
```

---

## 5. Új Homlokzat-Készlet (`art/facade_kit/`) Generálási Útmutató & Másolható Promptok

Jelenleg a `facade_kit.webp` (`4096×3120`, + `lite 2048×1560`) **208** lapot tárol **18** családban (`glass_office` = 7, `szecesszio` = 4, `modern_res` = 5, `panel` = 14, `mav_station` = 10, `civic` = 12, `teglablokk` = 9 stb.), így a WebGL2 `4096×4096` (`16×17 = 272`) textúrakorlátig még **64 szabad hely** van egy oldalon.

### Gyors használati szabályok (Generálás → Besütés)
1. **Képméret & arány:** Mindig **`1536×1024` (3:2 fekvő)** PNG vagy JPG, **egyenesen szemből (orthographic)**, szélétől széléig töltse ki a képkockát (ne legyen égbolt, utca, ember, fa, szöveg vagy vetett árnyék!).
2. **Ablakok & átszínezés:** A tető-/párkányvonal felül legyen, alul a földszint; az üvegtáblák legyenek **egységes sötét, hűvös szürkéskék árnyalatúak** (így a `tools/bake_facade_kit.py` automatikusan felismeri az ablakmaszkot és az éjszakai fényeket).
3. **Hová mentsd & hogyan süsd le:** Dobd a kész képeket a megadott `art/facade_kit/<család>/` mappába (a 18 család már él a `FAMILIES`-ben), majd futtasd:
   ```bash
   python3 tools/bake_facade_kit.py
   ```

### Célmennyiség (64 szabad hely okos elosztása)
| Mappa (`art/facade_kit/...`) | Jelenlegi darab (`facade_kit.json`) | További javasolt lapok | Stílus |
| :--- | :---: | :--- | :--- |
| `glass_office/` | **7 db** *(él!)* | Függönyfalas üvegiroda, travertin-üveg pláza (Europeum/Allee/BudaPart) | `stack` (3 emelet × 4 ablakköz) |
| `szecesszio/` | **4 db** *(él!)* | +4–6 db Lechner-stílusú Zsolnay kerámiás és tégla-majolika pesti szecesszió | `stack` (3 emelet × 4 ablakköz) |
| `modern_res/` | **5 db** *(él!)* | +3 db BudaPart / Marina Part / Corvin Sétány modern Duna-parti társasház | `stack` (3 emelet × 4 ablakköz) |
| `panel/` | **14 db** | Panelprogram pasztell homlokzatok, loggia erkélyek, nyers beton, fsz. ABC | `stack` (3 emelet × 4 ablakköz) |
| `mav_station/` | **10 db** | Klasszikus okkersárga MÁV és vöröstéglás HÉV állomásépületek | **`two` (2 szint!)** |
| `civic/` | **12 db** | BME K épület / ELTE / Corvinus neoreneszánsz-neobarokk egyetemi tömb | `stack` (3 emelet × 4 ablakköz) |
| `teglablokk/` | **9 db** | +3 db 1960–80-as évek Zugló / Lágymányos tégla társasház | `stack` (3 emelet × 4 ablakköz) |

---

### Másolható Promptok (1 kattintás = teljes szabályrendszer beépítve)

> Minden alábbi blokk tartalmazza a teljes ortografikus/fényelési szabályt is — csak másold be egyesével a képgenerátorba! (Változatokhoz elég a zárójelben lévő színt/anyagot átírni.)

#### 1. `glass_office/` — Üveg Függönyfalas Irodaház (Váci út / Infopark / BudaPart)
```text
Straight-on orthographic architectural elevation of a building facade, landscape 3:2 (1536x1024), filling the entire frame edge to edge. Flat diffused overcast daylight, zero cast shadows, no sky, no street, no cars, no people, no trees, no readable text or signage. Exactly 3 full storeys stacked vertically (top penthouse floor with clean metal parapet at top, repeating middle floor, tall ground-floor lobby at bottom) and 4 equal vertical window bays across. Contemporary Central European Budapest glass-and-aluminium office building: brushed silver-grey vertical mullions, narrow matte light-grey stone spandrel bands, plain dark cool grey-blue curtain-wall glass panes with zero sky reflections, and a double-height ground floor with glazed lobby entrance in bay 2 and pale granite piers.
```
*(Variációk: cseréld a keretet `dark charcoal anodized aluminium`-ra, `warm bronze fins`-re, vagy `terracotta ceramic louvers`-re.)*

#### 2. `glass_office/` — Travertin & Szalagablakos Pláza / Iroda (Allee / Europeum / WestEnd)
```text
Straight-on orthographic architectural elevation of a building facade, landscape 3:2 (1536x1024), filling the entire frame edge to edge. Flat diffused overcast daylight, zero cast shadows, no sky, no street, no cars, no people, no trees, no readable text or signage. Exactly 3 full storeys stacked vertically (top floor with cornice/parapet at top, repeating middle floor, tall retail ground floor at bottom) and 4 equal vertical bays across. Contemporary Budapest commercial center clad in pale warm cream travertine limestone panels and dark bronze aluminium frames: four equal wide horizontal ribbon-window bays with plain dark cool grey-blue glass (no reflections), subtle metal louver grilles, and a tall glazed ground-floor retail arcade with clean dark-framed shopfronts.
```

#### 3. `szecesszio/` — Magyar Szecesszió & Zsolnay Kerámia (Lechner / Ferenciek tere / Bartók)
```text
Straight-on orthographic architectural elevation of a building facade, landscape 3:2 (1536x1024), filling the entire frame edge to edge. Flat diffused overcast daylight, zero cast shadows, no sky, no street, no cars, no people, no trees, no readable text or signage. Exactly 3 full storeys stacked vertically (top floor with cornice/parapet at top, repeating middle floor, tall ground floor at bottom) and 4 equal vertical window bays across. Early 1900s Hungarian Art Nouveau (Szecesszió) Budapest apartment facade: pale warm cream plaster wall with flowing folk-floral stucco relief around arched windows and turquoise-green and ochre Zsolnay glazed ceramic tile bands under the cornice and window sills, undulating wrought-iron balcony railings on the middle floor, rusticated pale stone ground floor with arched shopfronts and dark wooden carriage gate, and plain dark cool grey-blue glass panes.
```
*(Variációk: cseréld a falat `pale sage green plaster`-re, `soft ochre stucco`-ra vagy `warm sand plaster with peacock-blue ceramic medallions`-ra.)*

#### 4. `szecesszio/` — Klinkertéglás & Majolikás Szecessziós Bérház
```text
Straight-on orthographic architectural elevation of a building facade, landscape 3:2 (1536x1024), filling the entire frame edge to edge. Flat diffused overcast daylight, zero cast shadows, no sky, no street, no cars, no people, no trees, no readable text or signage. Exactly 3 full storeys stacked vertically (top floor with ornamental scalloped cornice at top, repeating middle floor, ground floor at bottom) and 4 equal vertical bays across. Turn-of-the-century Budapest Secessionist townhouse combining warm pale yellow-buff clinker brick with cream limestone trim and delicate teal glazed majolica ceramic rosettes, curved window heads with plain dark cool grey-blue glass, dark-green wrought-iron balcony grilles on the middle floor, and pale limestone ground-floor retail plinth.
```

#### 5. `modern_res/` — Modern Duna-parti Társasház (BudaPart / Marina Part / Corvin)
```text
Straight-on orthographic architectural elevation of a building facade, landscape 3:2 (1536x1024), filling the entire frame edge to edge. Flat diffused overcast daylight, zero cast shadows, no sky, no street, no cars, no people, no trees, no readable text or signage. Exactly 3 full storeys stacked vertically (top floor with crisp coping parapet at top, repeating middle floor, ground floor at bottom) and 4 equal vertical window bays across. Contemporary 2020s Budapest riverside residential apartment facade: crisp pale off-white plaster with warm oak timber soffits, slender dark anthracite aluminium frames, tall plain dark cool grey-blue French windows with sleek glass-and-dark-metal balcony railings on upper floors, and a dark grey clinker-brick ground floor with modern café glass shopfronts.
```
*(Variációk: `warm pale sand plaster`, `light ash grey render with terracotta loggia backs`, `off-white with perforated bronze balcony screens`.)*

#### 6. `panel/` (bővítés: 9 → 15) — Budapest Panelprogram & 1970-es Házgyári Blokk
```text
Straight-on orthographic architectural elevation of a building facade, landscape 3:2 (1536x1024), filling the entire frame edge to edge. Flat diffused overcast daylight, zero cast shadows, no sky, no street, no cars, no people, no trees, no readable text or signage. Exactly 3 full storeys stacked vertically (top floor with flat roof edge at top, repeating middle floor, ground floor entrance plinth at bottom) and 4 equal vertical bays across. Renovated Hungarian Panelház apartment block in soft pastel sage-mint and pale warm cream insulated plaster with crisp prefab panel seam grooves, white-framed plain dark cool grey-blue casement windows, recessed balcony loggias in bays 3 and 4 with muted ochre side weather shields, and a pebble-dash concrete ground floor with glazed lobby entrance.
```
*(Variációk: `soft apricot & ivory`, `dusty sky-blue & off-white`, `unrenovated 1975 pale grey exposed aggregate concrete panel`, `ground-floor small corner ABC grocery glass front`.)*

#### 7. `mav_station/` (bővítés: 7 → 12 — FIGYELEM: 2 SZINTES `two` ELRENDEZÉS!)
```text
Straight-on orthographic architectural elevation of a building facade, landscape 3:2 (1536x1024), filling the entire frame edge to edge. Flat diffused overcast daylight, zero cast shadows, no sky, no street, no cars, no people, no trees, no readable text or signage. Exactly 2 FULL STOREYS ONLY stacked vertically (upper floor directly under a clean horizontal eaves cornice, tall ground floor at bottom, no third floor) and 4 equal vertical window bays across. Classic historic Hungarian MÁV railway station building: warm ochre-yellow stucco wall with crisp off-white pilaster quoins and string course, tall arched timber-framed waiting-room windows on the ground floor, rectangular upper stationmaster apartment windows, dark-green double panelled station door in bay 2, and plain dark cool grey-blue glass panes.
```
*(Variációk: cseréld az anyagot `weathered red clinker brick with buff brick arches (HÉV suburban station)`-ra vagy `pale mustard stucco with dark brown carved wooden gable trim`.)*

#### 8. `civic/` (bővítés: 10 → 14) — Egyetemi / Minisztériumi Palota (BME K / ELTE / Corvinus)
```text
Straight-on orthographic architectural elevation of a building facade, landscape 3:2 (1536x1024), filling the entire frame edge to edge. Flat diffused overcast daylight, zero cast shadows, no sky, no street, no cars, no people, no trees, no readable text or signage. Exactly 3 full storeys stacked vertically (top floor under heavy dentil stone cornice, monumental repeating middle floor, rusticated ground floor plinth at bottom) and 4 equal vertical bays across. Late 19th-century Budapest Neo-Renaissance university and ministry palace facade (BME / ELTE style) combining warm pale red brick fields with crisp cream sandstone giant-order pilasters, triangular window pediments on the middle floor, rusticated pale limestone ground floor with arched windows, and plain dark cool grey-blue glass panes.
```
*(Variációk: `uniform pale cream sandstone with fluted Ionic pilasters (Corvinus / Múzeum körút)`.)*

#### 9. `teglablokk/` (bővítés: 8 → 12) — Kádár-kori Tégla Társasház (Zugló / Lágymányos / Újlipótváros)
```text
Straight-on orthographic architectural elevation of a building facade, landscape 3:2 (1536x1024), filling the entire frame edge to edge. Flat diffused overcast daylight, zero cast shadows, no sky, no street, no cars, no people, no trees, no readable text or signage. Exactly 3 full storeys stacked vertically (top floor with slim concrete eaves, repeating middle floor, raised ground floor with stone plinth) and 4 equal vertical bays across. 1960s–1970s Budapest brick apartment walk-up (téglablokk) with pale warm beige-grey terraced plaster, exposed pale yellow brick spandrels between bays, horizontal three-part casement windows with plain dark cool grey-blue glass, recessed iron-railed balconies in bays 2 and 3, and a muted grey-brown roughcast ground floor.
```
