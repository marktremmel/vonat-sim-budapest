# Szob-felé — Weekend Upgrade Log

Fresh, compact tracking log for the Weekend Upgrade Roadmap (replacing bulky legacy logs as requested).

## Core Engineering & Visual Invariants

- **Single flat scope (`tools/build_sim.py`)**: All files in `web/src/` are concatenated into one script in `dist/szob-fele.html`, `dist/index.html`, and root `index.html`. Module `import`/`export` lines must start at column `0`, and top-level symbols must be globally unique across files.
- **Coordinate frame (`line70`)**: Right-handed WebGL space (`+X` East, `+Y` Elevation in `m`, `-Z` North; `demAt(east, north)` / `coverAt(east, north)` take positive North `+N`).
- **WebGL2 safety**: Uninitialized sampler bindings trigger `GL_INVALID_OPERATION` on ANGLE/Metal — keep fallback textures bound on active units (`gl.TEXTURE3` for shadow depth map via `dummyTex`).
- **Destructible Hero Zone rule**: Destructible landmark geometry passes per-vertex local `demAt(e, n)` into vertex metadata (`aBld.x` in `landmarks.js`, `herozones_p4.js`, and `parts.js`) so buildings on slopes (Gellért-hegy, Várhegy) collapse to local terrain rather than flattening to one anchor elevation.

---

## Run 1 — Baseline Cleanup, Shadows, Destruction, Foliage/Wind & Focus (Completed)

### Changes Implemented
1. **Phase 0 Baseline & Merge Artifact Cleanup**
   - Cleaned duplicated/interleaved blocks in `web/src/shaders.js` (`WATER_GLSL`, `WATER_VS`, `TERRAIN_FS`, `FACADE_GLSL`) and `web/src/landmarks.js` (`buildBlaha`, `westend`, `oktogon`, and unindented `buildTrainsheds`), plus guarded legacy `bigwheel`.
   - Reconnected `buildHeroZonesP4(demAt)` (`web/src/herozones_p4.js`) in `web/src/main.js` (`hz4Mesh` build, draw pass, shadow pass, and overlap blocking).
   - Brightened shaded north/courtyard building walls (Corvin Palace, Europeum, Oktogon) using night-safe warm horizon-bounce ambient fill (`warmHoriz` / `hemiSky`) in `TRACK_FS` and `BLDG_FS` (`web/src/shaders.js`).

2. **Real-Time Directional Sun Shadows (`web/src/shadows.js`)**
   - Added `ShadowMap` (`DEPTH_COMPONENT24` FBO with texel-snapped orthographic projection and `NEAREST` filtering).
   - Renders 4 shadow caster passes: terrain/buildings (`pTrk`: `corridor`, `city.parks`, `city.poly`, `lmMesh`, `hz4Mesh`, `partsMesh`, `shedMesh`, `structMesh`), procedural building blocks (`pBld`), articulated models/trains/vehicles (`pMdl`), and near leafy foliage/bushes (`pFol`).
   - Samples `3×3` PCF `sunShadow()` across `TERRAIN_FS`, `TRACK_FS`, `BLDG_FS`, `MODEL_FS`, `PEOPLE_FS`, and `GRASS_FS` (`web/src/grass.js`), suppresses redundant disc shadows in `foliage.js` when real shadows are active, and adds `#gfxShadow` (`ki` / `közepes (1024)` / `magas (2048)`) in `web/index.html` and `web/src/settings.js`.

3. **Destructible Citadella & Budavár + Hancock-Style Plane Crashes**
   - Extended per-vertex ground elevation + destructibility tagging to `landmarks.js` (`LM_DESTRUCTIBLE` incl. `gellert`, `budavar`, `blaha`, `westend`, `keleti`, `oktogon`, etc.) and `herozones_p4.js`.
   - Registered Citadella ridge/statue and Buda Castle dome colliders in `web/src/main.js` (`solids`).
   - Recorded `pl.crashSpeed` before reset in `web/src/aircraft.js` and hoisted shared `triggerDestructionImpact()` in `web/src/main.js` so both Hero shockwaves and aircraft crashes (`stepPlane`) carve craters, collapse buildings/landmarks, launch vehicle/train shockwaves, and spawn fire/smoke VFX.

4. **Multi-Stem Leafy Bushes & Global Wind Coupling**
   - Upgraded `sp == 10`/`11` in `web/src/foliage.js` (`FOL_SPECIES_GLSL` / `FOL_MAP_GLSL`) to `shape == 4` multi-stem splayed bush geometry with dense organic leaf cards and spring blossoms, plus injected Hero Zone ornamental shrubs (`hzShrubs`) in `web/src/main.js`.
   - Wired shared `wind4` (`windVector()` from `weather.js`) to drive foliage sway (`foliage.js`), grass sway (`grass.js`), Danube wave chop (`WATER_GLSL`), and particle smoke drift (`vfx.js`).

5. **UI Input Focus Fix**
   - Fixed `web/src/input.js` (`keydown`) and `web/src/settings.js` (`returnFocusToGame`) so controls (`WASD`, `Space`, arrows, hotkeys) only yield to text/search/number inputs and no longer stall or accidentally adjust focused range sliders/selects.

### Verification Results (Observed)
- **JS syntax**: `node --check web/src/*.js` passed across all modules.
- **Bundle build**: `python3 tools/build_sim.py` wrote `dist/szob-fele.html` & `dist/artifact.html` (`1.84 MB`).
- **Simulation tests**: `node tools/test_sim.mjs` passed all `34` test cases (`all passed`).
- **Headless Chrome QA (`node tools/verify_run1.mjs`)**:
  - `Errors recorded: 0, Warnings: 0` (0 console / WebGL / shader errors).
  - `shadowMapOk: true` (`tier: 2`, `size: 2048`, `radius: 285`).
  - `sliderFocusFixOk: true` (`W` and `Space` while `#waterSpeedSlider` focused neither mutated slider value nor blocked window key events).
  - Real `stepPlane` Gripen crash recorded `crashes: 1`, `crashSpeed: 150.16`, and incremented craters (`6 -> 7`).
  - Visually inspected all 6 verification screenshots in `/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1/`:
    - `run1_1_shadows_golden_blaha.jpg` — Blaha Lujza tér crisp directional building/tree shadows + bright cream Corvin Palace north facade.
    - `run1_2_shadows_deak_erzsebet.jpg` — Deák / Erzsébet tér (`hz4Mesh` white Budapest Eye, Akvárium, real shadows, zero duplicate red wheel).
    - `run1_3_citadella_destroyed.jpg` — Destroyed Citadella & Liberty Statue collapsed cleanly into rubble craters + smoke/fire.
    - `run1_4_budavar_destroyed.jpg` — Destroyed Budavár dome & palace wings inside impact zone + shockwave shell.
    - `run1_5_plane_crash_hancock.jpg` — Gripen crash Hancock impact crater, fireball/smoke, shockwave sphere & flattened city blocks.
    - `run1_6_bushes_wind_closeup.jpg` — Close-up of Erzsébet tér `sp == 10` multi-stem leafy bushes casting shadows alongside swaying grass.

### Run 1.5 — Visual Polish Pass (Follow-Up Fixes Verified)
- **Replaced Blocky Box-Trees**: Converted Hero Zone tree helpers in `web/src/herozones_p4.js` and `web/src/landmarks.js` (Blaha Lujza tér, Erzsébet/Deák tér, Oktogon, WestEnd Tetőkert, Eiffel tér) into real Central-European `foliage.js` tree instances merged with `hzShrubs` + `hzTr` far-LOD in `web/src/main.js`, and bumped auto desktop `leafR0` from `190` to `260 m`.
- **Street Lamps, Traffic Lights & Sidewalk Props Cast Shadows**: Added `lampDyn`, `tlDyn`, `sigDyn`, `xingDyn`, `peopleDyn`, `walkDyn`, `heroDyn`, and `streetBits` to `trkCasters` in `web/src/main.js`.
- **Varied Rooftops, Park Turf & Plaza Stone**: Replaced uniform grey `POLY_ROOF_FLAT` in `web/src/geom.js` with a 6-tone Budapest gravel/bitumen/zinc-slate roof palette + seam/gravel/weathering detail in `TRACK_FS` (`web/src/shaders.js`), and added multi-scale olive/emerald turf breakup plus 1.1 m stone-paver micro-variation for parks and Hero Zone plazas.
- **Urban Arterial Traffic & Free-Cam Spawning**: Enabled `closeTraffic` during `fly`/`drone` modes (`web/src/main.js`) and tuned `PER_KM` / `want` / `minDist` (`web/src/traffic.js`) so avenues stay populated right down to camera level.
- **Re-verified**: `node --check web/src/*.js` OK, `python3 tools/build_sim.py` (`1.77 MB`), `node tools/test_sim.mjs` (34/34 pass), `node tools/verify_run1.mjs` (`Errors recorded: 0, Warnings: 0`, screenshots re-inspected).

---

## Run 2 — Fleet & Transit Upgrade (Completed)

### Changes Implemented
1. **Upgraded Trams + Scheduled Driveable BKK Buses & Trolleybuses (`web/src/trams.js`, `web/src/main.js`, `web/index.html`)**
   - Upgraded procedural Budapest tram morphologies (`TRAM_MODEL` / `Trams.build`): Combino Supra (`4`, `6` — 54 m, 6-car with bogies, dark sliding doors, cab skirts, roof AC), CAF Urbos 3 (`1`, `3` — 34 m), Ganz (`2`), and coupled Tatra (`56`, `61` — dual cars with couplers and twin diamond pantographs).
   - Added scheduled driveable Budapest bus lines (`7E`, `9`, `16`, `105` in sky-blue BKK / navy Arriva liveries, incl. 18 m articulated variants and Danube bridge crossings) and crimson BKK trolleybus lines (`70`, `72`, `76` with white roof coves and twin overhead collector poles to `5.52–5.58 m`), plus grouped yellow tram / sky-blue `.bkk-bus` / crimson `.bkk-trol` buttons in `#tramBar` and mode-accurate boarding toast messages.
2. **Mixed Arterial Traffic & Kerbside Micromobility (`web/src/traffic.js`)**
   - Added `bus_artic` (`17.8 m`, 3 axles, 4 doors, dark bellows, Arriva navy skirt variant) and `scooter` (`Lime`/`Tier`/`Dott`/charcoal e-scooters with standing riders), expanded `bike` (`MOL Bubi` green bikes with baskets + commuters with octagonal spoked wheels and animated pedaling), and routed two-wheelers along outer kerb lanes in `RoadTraffic.place`.
3. **Driveable Buses, Trolleybuses, MOL Bubi & E-Scooter (`web/src/car.js`, `web/src/input.js`, `web/src/hud.js`, `web/src/main.js`)**
   - Expanded `PLAYER_VEHICLES` to 11 vehicles adding procedural `bus` (12 m), `bus_artic` (18 m with hinged `trailerYaw` kinematics), `trolley` (twin roof poles), `bubi` (`leanIn: true` inward banking + basket + rider), and `escooter` (`leanIn: true` + octagonal wheels + standing rider).
   - Fixed `Shift+KeyA` spawn in `web/src/input.js` (`keys.delete("KeyA")`) so spawning a player vehicle never leaves left-steer latched; updated `drawCarHud` (`🚌`/`🚲`/`🛴`/`🚗`) and `airDyn` routing in `web/src/main.js`.

### Verification Results (Observed)
- **JS syntax**: `node --check web/src/*.js` — `ALL JS SYNTAX OK`.
- **Bundle build**: `python3 tools/build_sim.py` — `wrote dist/szob-fele.html and dist/artifact.html  1.80 MB` (0 duplicate symbols).
- **Simulation tests**: `node tools/test_sim.mjs` — all `34` test assertions passed (`all passed`).
- **Headless Chrome QA (`node tools/verify_run2.mjs`)**:
  - `Errors recorded: 0, Warnings: 0` (2048×2048 `ShadowMap` active).
  - Active routes verified (`routesCount: 29`), `#tramBar` buttons verified (`busBtns: 4`, `trolBtns: 3`).
  - Road traffic distribution near Central Budapest (`total: 897`): `hatchback: 145`, `car: 144`, `suv: 128`, `small: 105`, `van: 92`, `biker: 70`, `sports: 57`, `bike: 55`, `scooter: 49`, `bus: 25`, `lorry: 15`, `bus_artic: 12`.
  - Player vehicle kinematics verified: `bus_artic` (`v: 2.89`, `articBend: 0.1862`), `bubi` (`v: 2.7`, `roll: -0.2731`), `escooter` (`v: 2.92`, `roll: 0.3737`).
  - Visually inspected all 5 screenshots in `/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1/`:
    - `run2_1_combino_caf_trams.jpg` — Combino Supra `4` on Nagykörút with reflective glass, sliding doors, bogies, cab wrap, roof AC & shadows alongside BKK buses.
    - `run2_2_bkk_artic_bus_7e.jpg` — 18 m articulated BKK/Arriva bus bending cleanly at the bellows hinge (`articBend: 0.1862`) on Rákóczi út with reflective glass & silver wheel rims.
    - `run2_3_bkk_red_trolleybus.jpg` — Crimson BKK trolleybus `72` with white roof cove, reflective windows/doors, clearly protruding tyres & silver rims, and twin collector poles.
    - `run2_4_mol_bubi_bike.jpg` — Apple-green MOL Bubi bicycle with octagonal spoked wheels, front basket LED, rider gripping bars & inward lean on Andrássy út.
    - `run2_5_escooter_micromobility.jpg` — Lime-accented e-scooter leaning cleanly into a left turn beside Erzsébet tér park & city traffic.
- **Glass Reflections & Trolleybus Visibility Polish (`shaders.js`, `trams.js`, `car.js`, `traffic.js`)**:
  - Added live sky/horizon Fresnel reflection and sun specular highlights (`VEH_GLASS`) in `TRACK_FS` for transit/player vehicle windows `[0.09, 0.14, 0.21]`.
  - Fixed positive-vs-negative `inset` sign in `web/src/trams.js` (`isRoadTransit`) so trolleybus/bus windows, painted-kickplate full-glass doors, tyres, and silver rims sit proud outside the body wall instead of behind the grey trim; re-verified (`build_sim.py` `1.80 MB`, `test_sim.mjs` 34/34 pass, `verify_run2.mjs` `Errors recorded: 0, Warnings: 0`).

- **Run 2.5 — Physics Crash/Push Engine, Hinged AI Articulation, Overpass Ramp Pitch, 3D AI Riders & `#carBar` Picker (`traffic.js`, `car.js`, `trams.js`, `main.js`, `index.html`)**:
  - Added vehicle `mass` tables in `VEH` (`traffic.js`) and `PLAYER_VEHICLES` (`car.js`) plus `RoadTraffic.shove()` for physical knockback/launching (`v.blast`).
  - Replaced single-point collision with full-footprint OBB detection in `carWorld` (`main.js`) so heavy 14–22 t buses & trams physically shove lighter cars away while retaining momentum, and added solid OBB collision + knockback for Player Vehicles, AI Traffic, and Hero/Person against moving trams (`Trams.activeBodies`).
  - Implemented true two-section hinged `trailerYaw` kinematics & vertex-stitched flexing accordion bellows on both AI and player 18 m articulated buses (`traffic.js`, `car.js`).
  - Added road ramp `slopeY` pitching in `buildRoadTraffic` and 3D elevation filtering (`|o.y - curY| > 3.2`) in obstacle avoidance so buses drive cleanly up overpass ramps without stalling for traffic/trams underneath, plus full 3D box meshes for AI bicycles and e-scooter riders (`traffic.js`).
  - Added one-click `#carBar` switcher (`Car`, `Taxi`, `Van`, `Bus 12m`, `Artic 18m`, `Trolley`, `Bubi`, `Scooter`) in `index.html` + `main.js`.
  - Re-verified: `node --check web/src/*.js` (`ALL JS SYNTAX OK`), `python3 tools/build_sim.py` (`1.82 MB`), `node tools/test_sim.mjs` (34/34 pass), and `node tools/verify_run2_5.mjs` (`Errors recorded: 0, Warnings: 0`; inspected `run25_1_bus_ram_crash.jpg`, `run25_2_tram_hero_car_collision.jpg`, `run25_3_ai_artic_and_3d_scooter.jpg`).

---

- **Run 2.6 — Playful Arcade Physics, Bunny-Hop Jumps, Ragdoll Wipeouts, Articulated Pedaling, Solid Trees & Breakable Props (`car.js`, `traffic.js`, `streetbits.js`, `aircraft.js`, `main.js`)**:
  - Added two-wheeler `Space` bunny-hop jumps (`vz = 6.4` scooter / `5.8` bike, wheelie pitch, crash on extreme hard lean landing) and `triggerCarBail` detached tumbling ragdoll wipeouts + tipped skidding vehicle before auto-remounting (`car.js`), plus detached tumbling AI riders on shoved `bike`/`scooter`/`biker` vehicles (`traffic.js`).
  - Replaced rigid sliding leg blocks with real 2-segment articulated hip → forward-bent knee → shin pedaling around a rotating crank spindle on both player MOL Bubi bikes (`car.js`) and AI cyclists (`traffic.js`).
  - Added `StreetBits` prop collision registry (`propColliders` / `queryProps`) separating hard fixtures (`parked` cars, `shelter` stops, utility `pole`s) from breakable furniture (`bollard`, `bin`, `rack`, `totem`, `bench`), registered city tile tree trunks into `solids`, added dynamic spinning knocked-prop physics (`knockedProps` rendered via `buildAircraft` in `airDyn`), wired bunny-hop clearance (`airY > prop.h * 0.72`), and fixed the `ratio >= 0.35` mass guard so heavy traffic knocks scooter/bike riders into wipeouts rather than getting launched by them.
  - Verified: `node --check web/src/*.js` (`ALL JS SYNTAX OK`), `python3 tools/build_sim.py` (`1.84 MB`), `node tools/test_sim.mjs` (34/34 pass), and `node tools/verify_run2_6.mjs` (`Errors recorded: 0, Warnings: 0`; `maxAirY: 0.815`, `bailed: true` ragdoll on windshield, `propKnocked: true` (`knockedLen: 5`), `solidsCount: 118313`).
  - Inspected screenshots: `run26_1_scooter_jump.jpg`, `run26_2_scooter_ragdoll_wipeout.jpg`, `run26_3_bubi_pedaling_and_props.jpg`.

---

- **Run 3 — Street Liveliness, Varied Shopfronts, Parallax Windows & Interactive Sidewalk Props (`shaders.js`, `streetbits.js`, `aircraft.js`, `vfx.js`, `geom.js`, `main.js`) (Completed)**
  - **Diversified Budapest Shopfronts & Universal Parallax Windows (`web/src/shaders.js`)**: Upgraded `applyShopfront()` + `shopPalette()` to group 1–3 bay units across 6 ground-floor archetypes (classic Budapest café scalloped striped awnings, modern minimalist glass boutiques, pharmacy/bakery/tobacco fascias with emissive green-cross/amber emblems, carved-oak shopfronts, closed roll-down corrugated `redőny` shutters, and bare rusticated stone portals) with non-repetitive signage typography; extended `windowInterior()` 2.5D ray-box parallax rooms and `glassSkyRefl()` Fresnel sky reflections to procedural Budapest tenements (`kind == 2`), houses (`kind == 1`), panels (`kind == 3`), civic stations (`kind == 9/13`), and modern flats (`kind == 10`).
  - **Dense Budapest Sidewalk Props & Smash Physics (`web/src/streetbits.js`, `web/src/aircraft.js`, `web/src/main.js`, `web/src/geom.js`)**: Added procedural sidewalk café terraces (`addCafeTerrace` — wooden `terasz` deck, parasol umbrella, bistro tables & chairs), MOL Bubi bike-sharing stations (`addBubiStation` — kiosk terminal + 4 docked bikes), red Magyar Posta pillar boxes (`addPostbox`), Budapest green cast-iron `ivókút` drinking fountains & hydrants (`addHydrant`), and traditional green kiosks (`addKiosk`, `bódé`), excluded grassy park cover (`coverAt === 13`) for terraces/Bubi stations, tightened boulevard pedestrian spacing (`34 m` + companion pairs), and bumped `buildWalkers` desktop cap to `300`. Registered breakable colliders (`umbrella`, `table`, `postbox`, `hydrant`, `totem`, `rack`) and hard fixtures (`kiosk`), rendered flying smashed debris (`buildAircraft`), and added pressurized white water-geyser bursts (`vfx.spawn(6, ...)`) when smashing hydrants.
  - **Reactive Wind-Blown Urban Atmosphere (`web/src/vfx.js`, `web/src/shaders.js`, `web/src/main.js`)**: Added `type == 8` seasonal leaf/blossom petal particles coupled to `wind4` (`windVector()` speed/gust) with fluttering vertical sine motion and oval alpha-discarded silhouettes near street level.
  - **Verified**: `node --check web/src/*.js` (`ALL JS SYNTAX OK`), `python3 tools/build_sim.py` (`1.86 MB`, `js 1734 KB`), `node tools/test_sim.mjs` (34/34 pass), and `node tools/verify_run3.mjs` (`Errors recorded: 0, Warnings: 0`; inner Budapest placed props: `umbrella: 102`, `table: 204`, `postbox: 276`, `hydrant: 299`, `totem: 124`, `rack: 166`, `kiosk: 42`, `bin: 1030`, `bench: 639`, `bollard: 7202`; cafe terrace smash `knocked: 3`).
  - **Inspected screenshots**: `run3_1_shopfronts_parallax.jpg`, `run3_2_cafe_terrace_bubi_props.jpg`, `run3_3_cafe_hydrant_smash.jpg`, `run3_4_boulevard_liveliness_overview.jpg`.

---

- **Run 4 — Café Terrace Variations & Hero Zone Visual Polish Pass (`streetbits.js`, `main.js`, `landmarks.js`, `shaders.js`, `herozones_p4.js`) (Completed)**
  - **4 Distinct Budapest Outdoor Café Styles (`web/src/streetbits.js`)**: Upgraded `addCafeTerrace()` across `4` randomized archetypes (`style = floor(h * 17) % 4`): Classic Viennese Bistro (oak tables + ceramic cups + parasol), Marble Cukrászda / Andrássy Terrace (stone-rimmed deck + white-marble gold-trim tables + end hedge planters), Eclectic Ruin-Bar Lounge (dark timber deck + communal bench table + mismatched colorful chairs), and Open-Sky Espresso High-Top Bar (no umbrella, standing bar desks, tall barstools & sidewalk A-frame chalkboard menu), skipping `"umbrella"` colliders on Style 3 while keeping all desks/tables smashable.
  - **Oktogon, Blaha (Corvin/Europeum) & WestEnd/Nyugati Fixes (`web/src/main.js`, `web/src/landmarks.js`)**:
    - Shrunk Oktogon's `lmBoxes` exclusion radius (`< 26 m` around `(21816.6, 5422.5)`) so all 4 Neo-Renaissance corner palaces remain intact, fixed `fixHistoricPoly()` from `cls = 2; fam = 3` (which misclassified tenements as MÁV railway stations) to `cls = 9; fam = 1` (Pest Historicist tenements with ground-floor shops & upper parallax windows, incl. `isOktogon && fam >= 14`), and styled East Europeum (`22322.5, 4384.0`) as `cls = 10; fam = 0`.
    - Recentered fallback `buildBlaha()` to `{ x: 22250.5, y: 4375.5, ang: -0.06 }` so Corvin Palace sits strictly on the West OSM footprint (`x ∈ [22219..22282]`), Europeum rooftop turf sits flush on the East block, and Blaha Plaza sits cleanly North.
    - Lowered WestEnd `MALL_TOP` from `16.48` to `12.92` flush onto the real `12.8 m` OSM mall roof, moved Nyugati open-sky ballast & island platforms to `v ∈ [-162, -72]` (`pv = [-136, -118, -100]`), moved Eiffel Tér Park SE of the tracks (`v ∈ [-214, -168]`), and extended Ferdinánd híd (`v ∈ [-168, 32]`) cleanly across the throat.
  - **Reflective Landmark Glass, ELTE BTK, Deák & Danube Rakpart (`web/src/shaders.js`, `web/src/herozones_p4.js`)**:
    - Added live Fresnel sky/horizon reflection, sun specular glint, per-pane variation, and night warmth for architectural landmark glass (`lmMesh` / `hz4Mesh`) in `TRACK_FS`.
    - Enriched ELTE BTK (`HZ4_buildElteBtk`) with a 3-storey Neo-Renaissance `4/A` courtyard facade wing (`25..42, 4..24`) with pedimented portico & reflective arched windows, Gólyavár octagonal glazing, Trefort statue flowerbed ring, and student study tables.
    - Enriched Deák Ferenc tér (`HZ4_buildDeakErzsebet`) with a stepped circular limestone fountain, second BKK glass café pavilion + terrace parasols, and `4` floral planters.
    - Boosted Danube southward current advection (`flowSpeed` `1.95 -> 2.45`) and longitudinal streaks (`0.14 -> 0.22`) in `WATER_GLSL`, added upper rakpart iron quay railings along Buda/Pest walls, and aligned Pest `pePts[0]` (`[2800, 21740]`) to the `cover_near` shoreline at Nehru part so no water floods behind the quay wall.
  - **Verified**: `node --check web/src/*.js` (`ALL JS SYNTAX OK`), `python3 tools/build_sim.py` (`1.87 MB`, `js 1744 KB`), `node tools/test_sim.mjs` (34/34 pass), and `node tools/verify_run4.mjs` (`Errors recorded: 0, Warnings: 0`; `tables: 228`, `umbrellas: 84`, `foundHighTop: true`).
  - **Inspected screenshots**: `run4_1_oktogon_historic.jpg`, `run4_2_blaha_corvin_europeum.jpg`, `run4_3_westend_nyugati_clear.jpg`, `run4_4_elte_deak_glass.jpg`, `run4_5_elte_btk_campus.jpg`, `run4_6_danube_rakpart_relics.jpg`, `run4_7_cafe_variations.jpg`.

---

---

- **Run 5 — Budapest Metro Foundations (M1, M2, M4), Full-Route Soak & Release Build (`metro.js`, `trams.js`, `build_sim.py`, `index.html`, `main.js`) (Completed)**
  - **Budapest Metro Network & Architecture (`web/src/metro.js`, `tools/build_sim.py`)**: Created [metro.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/metro.js) and registered it in `tools/build_sim.py` (`ORDER`) with `3` bidirectional corridors (`M1` Vörösmarty tér ↔ Mexikói út, `11` stations, `-6.5 m`; `M2` Déli pu. ↔ Örs vezér tere, `11` stations, `-18 m`; `M4` Kelenföld ↔ Keleti pu., `10` stations, `-22 m`), smoothed vertical alignment beneath terrain/Danube, twin running + third rails, illuminated tunnel segments, and `32` themed stations (M1 Zsolnay cream tiles + green cast-iron center columns; M2 cream vaulted pylon caverns + crimson stripe + island benches; M4 high brutalist concrete V-truss caverns + emerald/Gellért teal stripe) plus `4` surface M4 entrance pavilions (`buildMetroSurfacePortals` at Fővám tér, Szent Gellért tér, Kálvin tér, Rákóczi tér).
  - **Metro Fleet, Timetable & Surface Isolation (`web/src/trams.js`)**: Added `M1` (3-car Millennium yellow/cream Ganz MFAV), `M2` (5-car white/crimson Alstom Metropolis), and `M4` (4-car white/emerald driverless Alstom Metropolis AM4-M4) with manual-override fallback rendering (`!drewOverride`) and strict isolation in `Trams.build`, `activeObstacles`, and `activeBodies` so deep metro traffic never interferes with surface vehicles.
  - **Metro Controls, Underground Camera & Render Pass (`web/index.html`, `web/src/main.js`)**: Added yellow `.bkk-m1`, red `.bkk-m2`, and green `.bkk-m4` buttons in `#tramBar`, `75 km/h` (`21 m/s`) manual driving, underground cab & nose-ahead 3/4 platform chase camera (`T.out`), shadowed M4 surface portals, and dedicated `inMetro` underground lighting + headlamp pass inside `drawWorld`.
  - **Verified**: `node --check web/src/*.js` (`ALL JS SYNTAX OK`), `python3 tools/build_sim.py` (`1.90 MB`, `js 1769 KB`), `node tools/test_sim.mjs` (34/34 pass), and `node tools/verify_run5.mjs` (`Errors recorded: 0, Warnings: 0`; `totalRoutes: 35`, `mBtns: ["M1","M2","M4"]`; full multi-mode soak across M1/M2/M4, surface car driving, Budapest & Danube Bend hops, and train cab `soakOk: true`).
  - **Inspected screenshots**: `run5_1_metro_m1_millennium.jpg`, `run5_2_metro_m2_station.jpg`, `run5_3_metro_m4_cavern.jpg`, `run5_4_m4_surface_portal.jpg`.

---

## Weekend Upgrade Summary

All **5 scheduled Weekend Runs** (`Run 1` + `1.5`, `Run 2` + `2.5` + `2.6`, `Run 3`, `Run 4`, `Run 5`) are complete, verified in headless Chrome ANGLE/Metal (`0` JS/WebGL/shader errors across every run), passing `34/34` simulation tests, and bundled live in `dist/szob-fele.html`.

- **Audit & Release Polish (2026-11-27) (`main.js`, `trams.js`, `landmarks.js`, `grass.js`, `shaders.js`, `aircraft.js`, `cab.js`, `hud.js`)**:
  - Fixed multi-line (`line70`/`line2`/`s21`) coordinate leakage (`isLine70Frame`, geo-projected `hasBudapest`, dynamic `uCityBox` urban core center), skipped surface-only GPU/CPU passes during `inMetroNow` (~34% underground step speedup), added `metroSurfMesh` to `grass.updateMask` `blocked`, fixed wind-leaf VFX Z sign flip and Metro auto-mode speed clamping (`64.8 km/h`), eliminated per-frame `new FBuf()` GC churn (`TRAM_BUF`, `AIR_BUF`, `COCKPIT_BUF`, `CAB_BUF`), added true BKK line colors/models & non-overlapping toast offset (`hud.js`), reconciled [WORLD_REFINEMENT_ROADMAP.md](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/docs/WORLD_REFINEMENT_ROADMAP.md), and created [ASSET_AND_PROMPTS_GUIDE.md](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/docs/ASSET_AND_PROMPTS_GUIDE.md).

- **Run 6 — Gellért-hegy / Tabán Cliff Fix, Dual-Cascade Sun Shadows (CSM-2) & VRAM Guardrails (`herozones_p4.js`, `shadows.js`, `shaders.js`, `city.js`, `main.js`) (Completed)**
  - Removed the giant dark-brown Gellért cliff blocks pressing Rudas & Tabán (`N ∈ [3140..3880]`), implemented dual-cascade `DEPTH_COMPONENT24` CSM-2 sun shadows (`~2.3×` shadow draw distance), enforced `facade_kit_mask_lite.png` + `CityTiles.maxLoaded` distance LRU eviction, and added ambient contact AO.

- **Run 7 — T7 3D Vehicle Fleet & Recorded SFX Pipelines (`tools/bake_fleet.py`, `tools/bake_audio.py`, `traffic.js`, `trams.js`, `car.js`, `audio.js`, `main.js`) (Completed)**
  - Built `bake_fleet.py` (`fleet.json` / `fleet.webp`) and `bake_audio.py` (`12` normalized mono MP3s in `web/data/audio/sfx/`: `81-717` Metro motor/doors/air/klaxon/flange, Okutasan station bell, GGBot car engine/horn/door, FilmCow debris/splash).

- **Run 8 — Safari Metal OOM Defense, 27 New Facades & South Danube Architectural Corridor (`herozones_p5.js`, `tools/bake_facade_kit.py`, `shaders.js`, `shadows.js`, `main.js`) (Completed)**
  - Fixed `dynamicVao` over-allocation & buffer resize bugs, rotated Bubi forward `180°`, balanced `MODEL_FS` Fresnel lighting, baked all 27 new facade sheets into `208` sheets / `18` families (`glass_office`, `szecesszio`, `modern_res`), and built [herozones_p5.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/herozones_p5.js) (Nagyvásárcsarnok, Corvinus, BME K, Bálna & Nehru part, Nemzeti Színház + Ziggurat + Müpa, BudaPart & 143 m MOL Campus).

- **Run 9 (incl. 9.5–9.7) — Complete M3 Blue Metro & 4 Iconic Transit Hubs (`metro.js`, `herozones_p6.js`, `trams.js`, `hud.js`, `index.html`) (Completed)**
  - Added full **M3** line (`Kőbánya-Kispest ↔ Újpest-központ`, 20 renovated stations, `-13.5 m`, S21 KőKi connection, blue surface portals), built [herozones_p6.js](file:///Users/marktremmel/Downloads/vas%C3%BAt%206%20-%20antigravity/szob-fele/web/src/herozones_p6.js) (Kálvin tér + Reformed Church + Szabó Ervin, Móricz Gomba, Széll Kálmán + Mammut I–II bridge, Puskás Aréna + Papp László Sportaréna), and fixed underground `env.noShadow: true` so M2/M3/M4 never render dark/invisible in tunnels.

- **Run 9.8 — Full Hungarian 3D Fleet, White M3 Panda, Procedural M1, Articulated Citaro G, S70/FLIRT Gangways & macOS Metal VRAM Rescue (`bake_fleet.py`, `trains.js`, `trams.js`, `traffic.js`, `input.js`, `geom.js`, `grass.js`, `main.js`) (Completed)**
  - Re-baked the 31-model Hungarian 3D fleet (`web/data/models/fleet.json`, `fleet.webp`, 44,259 tris, `flipped=0`) including MÁV S70 Blue/White FLIRT, Red/White FLIRT with `0.65 m` overlapped `függöny` bellows, KCSV-7 Tram 2, Tatra T5C5 Trams 56/61, hinged articulated Citaro G (`7E`/`9`/`72`), White M3 Panda, procedural M1, VW Golf Mk2, and Budapest Police Car.
  - Fixed wheel zoom-to-FPV threshold in `input.js` (`6.0x` clean exterior zoom) and eliminated macOS/Safari Metal `GL_OUT_OF_MEMORY` via 1-km `roadCells` spatial bucketing, `Uint8`/`Int8` VBO compression, throttled `panelTex` `gl.texSubImage2D`, and `IS_MAC` `facade_kit_lite.webp` + single-cascade shadows.
  - Verified with `test_sim.mjs` (all passing), `verify_run98.mjs` (`Errors (0)`, `Warnings (0)`, `Final glError: 0`), and `verify_audit.mjs`.

- **Run 10 — Multimodal BKK Timetable Shifts & Downtown Hero Zone Stunt Runs (`missions.js`, `score.js`, `main.js`, `hud.js`, `input.js`, `index.html`) (Completed)**
  - **BKK Timetable Missions (`BKK_MISSIONS`, `BkkRunScore`, `BKK_CATS`)**: Added `bkk-tram2-danube` (KCSV-7 Danube Promenade), `bkk-bus7e-rakoczi` (Articulated Citaro G on Rákóczi út), and `bkk-m3-panda` (White M3 Panda shift) rendered in a dedicated **"Budapest BKK & City Challenges"** section in `renderMissions()` plus quick-launch `🏆 Shift` pill in `#tramBar` (supporting auto-shift on any active BKK route). Scores stop alignment accuracy, 4 s door dwell cycle, timetable punctuality, ride comfort, and door safety; plays next-stop `station_bell.mp3` approach chime, surface BKK door SFX, saves stars to `prefs.missions`, and renders top-center precision stop alignment & dwell progress HUD in `drawTramHud`.
  - **3D MOL Bubi & E-Scooter Stunt Runs (`StuntRunScore`, `STUNT_CATS`)**: Added `stunt-bubi-belvaros` (Deák tér → Bazilika → Kossuth tér → Nyugati → Oktogon → Blaha) and `stunt-scooter-danube` (Astoria → Kálvin tér → Nagyvásárcsarnok → Bálna / Nehru part) plus quick-launch `🏁 Stunt` pill in single-row `#carBar`. Renders zero-allocation 3D cyan/gold checkpoint arches + rotating octahedron beacons + preview spires into `heroDyn`, adds directional compass arrow + countdown + bunny-hop air-time/jump counter in `drawCarHud`, and plots route/gates on `drawMap`.
  - **Verified**: `node --check web/src/*.js`, `python3 tools/build_sim.py` (`2.05 MB` bundle, `js 1917 KB`), `node tools/test_sim.mjs` (all tests pass including 13 new Run 10 checks), `node tools/verify_run10.mjs` (`Errors (0)`, `Warnings (0)`, `Final glError: 0`, all 5 screenshots inspected), and `node tools/verify_audit.mjs` (`Errors recorded: 0, Warnings: 0`).

- **Phase 5 & Phase 6 Bug-Hunt & Handoff Wrap-Up (2026-11-29) (`traffic.js`, `trams.js`, `hud.js`, `main.js`, `docs/HANDOFF_2026_11_29.md`) (Completed)**
  - Fixed nighttime `bLen is not defined` `ReferenceError` on AI 3D buses (`traffic.js:1940`), added rear-car `Math.PI` mirroring and black bellows to `metro_car` M3 (`trams.js:533`), fixed Tram `2`/`3`/`56`/`61` HUD labels (`hud.js:116`), articulated player 18 m Citaro G across two hinged `citaro_bus` instances using `c.trailerYaw` (`main.js:6040`), and wired `metro_flange.mp3` (`main.js:7402`).
  - Audited entire `/Volumes/T7/Game Assets` inventory (`31` fleet models baked vs. remaining T7 vehicles/props), documented Traps 21–27 & Phase 7 paths in [HANDOFF_2026_11_29.md](HANDOFF_2026_11_29.md), and verified via `test_sim.mjs` + `verify_run10.mjs` incl. Check 6 Night (`hour=22.0`) + Artic Bus + M3 (`Errors (0)`, `Warnings (0)`, `Final glError: 0`).
