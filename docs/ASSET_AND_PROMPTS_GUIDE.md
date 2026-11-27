# Szob-felé — Asset Audit, Web Wishlist & Következő Körös Promptok (v4)

> Készült: `2026-11-27` (Runs 1–5 és Rendszer-Audit után).
> Közvetlenül használható referencia a `/Volumes/T7/Game Assets` meghajtón már meglévő fájlokhoz, a weben érdemes még beszerezhető modellekhez/hangokhoz, valamint a legközelebbi Hero Zone és 3D Asset munkák elindításához.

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

---

## 3. Web Asset Wishlist — Mit érdemes keresni a neten? (Prioritási sorrendben)

Az alábbi **hiányzó budapesti/magyar kulcselemeket** érdemes keresni (Sketchfab Free CC-BY / CC0, Poly Haven, ambientCG, TurboSquid Free, vagy saját utcai fotóval — **mindig nézd meg a licencet**, `.glb` vagy `.obj`, lehetőleg `< 8 000` hármsög és 1 db textúraatlasz):

### 1. prioritás — Ikonikus Budapesti Villamosok, Metró & MÁV
1. **Siemens Combino Supra Budapest (4/6-os villamos)** vagy **CAF Urbos 3** low-poly modell (Sketchfab / 3D Warehouse, `.glb`/`.obj`).
2. **Tatra T5C5** / **Ganz CSMG** budapesti sárga villamos (klasszikus BKV iker-szerelvény).
3. **Alstom Metropolis AM5-M2 / AM4-M4** és **Ganz-MÁVAG Ev/81-717 kék M3 metrószerelvény**.
4. **MÁV Stadler FLIRT / KISS**, **V43 „Szili”** mozdony és kék-fehér Schlieren/Halberstadt személykocsik.

### 2. prioritás — Hátralévő Nagy Budapesti Hero Zone Épületek (Phase 4–5)
Az alábbi épületek különleges ívei/szerkezetei sokat dobnak, ha megvannak külső low-poly landmarkként is:
5. **Bálna Budapest** (íves üveg-acél bálnahéj a Nehru partnál) + **MOL Campus** (143 m-es csavart torony).
6. **Nagyvásárcsarnok** (Zsolnay színes mázas tetőcserepek és vasszerkezet a Fővám téren).
7. **Puskás Aréna** & **Művészetek Palotája (Müpa) + Nemzeti Színház** (hajóorr-forma és díszmedence).
8. **Széchenyi Gyógyfürdő** (neobarokk kupolás főtömb a Városligetben).

### 3. prioritás — Dunai Hajók, Állatok & Utcai Fotótextúrák
9. **MAHART / BKV dunai sétahajó, uszályos tolóhajó, szállodahajó** (ha a T7 Kenney `Watercraft Pack`-en túl realisztikusabb dunai flottát szeretnél).
10. **Animált állatok (CC0 / FBX vagy GLB):** alacsony poligonú **galamb** (térkövezett terekre), **ló** (vágtató/legelésző a 289 karámhoz), **kutya** (sétáltatókhoz a Városligetbe/rakpartra).
11. **Tileable pesti textúrák (`ambientCG` / `Poly Haven` / saját telefonos fotók egyenesen szemből):**
    - Zsolnay színes tetőcserép minta,
    - tipikus pesti bérház kovácsoltvas kapualj és gangkorlát (alfa-maszkkal),
    - zöld/sárga MÁV állomásépület stukkó és sárga állomás-névtábla betűtípus,
    - kopott budapesti macskakő / andezit bazaltkocka + sárga taktilis vezetősáv.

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
