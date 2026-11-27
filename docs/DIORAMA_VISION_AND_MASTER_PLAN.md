# Dunakanyar Szimulátor — Deep Evaluation, Living Diorama Vision & Master Plan

> Written as a permanent architectural and visual north star in `docs/` so the critique, product vision, and multi-stage plan persist across sessions.

---

## 1. Executive Summary: What Already Shines

**Dunakanyar Szimulátor** is a remarkable zero-dependency WebGL2 regional simulation of Budapest and the Danube Bend built directly from real OpenStreetMap vectors, Lechner DDM25 elevation (`12.5 m` bare-ground relief), the Budapest BP Fatár tree cadastre (`304,000+` real street & park trees), and actual MÁV / BKK timetables.

What already works extraordinarily well:
1. **Zero-dependency WebGL2 & Python Bake Pipeline**: Compiles into a single portable [`dist/szob-fele.html`](../dist/szob-fele.html) bundle via `tools/build_sim.py` without external engine overhead.
2. **Real Railway Simulation & Signalling**: Authentic MÁV physics (`route.js`), EVM-120 vigilance device, real timetables and speeds, dispatcher mode (`Q`), and Budapest–Vác–Szob (Line 70), Esztergom (Line 2), and Lajosmizse (S21) infrastructure.
3. **Vegetation & Atmospheric Mood**: Volumetric 3D leaf-cluster near trees (`web/src/foliage.js`), multi-layer cloud shadows (`CLOUD_FIELD_GLSL`), dynamic seasons (`day` 1–365), Danube water levels (`danube` flood/drought), post-processed tilt-shift / DOF, and golden-hour lighting (`web/src/env.js`).
4. **Multi-Modal World & Playable Sandbox**: Trains, BKK trams (`1, 2, 3, 4, 6, 56, 61`), road traffic (`web/src/traffic.js`), Danube ships, drivable car (`web/src/car.js`), flyable Cessna/Gripen/helicopter (`web/src/aircraft.js`), camera director (`Kilátás`), and the **Hancock Hero / Pedestrian Sandbox (`Hero`)** with flight, superjumps, avatar selection, `[E]` vehicle boarding, and destruction/shockwave mode.

---

## 2. Product Identity ("What Is This Project Good For?")

As the world grew from "a train cab on Line 70" into Budapest + streets + trams + cars + aircraft + Hero mode, the risk became feeling like six disconnected tech demos. The solution is **not** to cut Hero mode or Sandbox freedom—both are signature parts of the project's charm. Instead, everything snaps into focus under one unifying product concept:

### **A Living Regional Transit & Architecture Diorama + Open Sandbox ("Élő Terepasztal")**

1. **Pillar 1 — The Living Diorama ("Élő Terepasztal")**:
   - The core joy of *Dunakanyar Szimulátor* is watching an authentic, sun-drenched, pastel Central European miniature come alive: MÁV trains crossing the Újpest Railway Bridge over the Danube, yellow Combinos gliding along Hungária körút, buses stopping for trams, swifts and seasonal crops across Dunakeszi and Nagymaros, explored through **Sightseeing (`Kilátás`)**, **Passenger (`Utas`)**, **Photo Mode (`Fotó mód` / Tilt-shift)**, or a quiet walk down a shaded avenue.
2. **Pillar 2 — Curated Experiences ("✨ Élményutak / Curated Moments")**:
   - Instead of dropping players into an overwhelming matrix of sliders and debug keys, the main menu pairs the **Mode Hub** with one-click **Curated Experiences**:
     - *Danube Bend Golden Hour (`🌅 Dunakanyar Aranyóra`)* — Line 70 sunset sightseeing overlooking Visegrád & the Danube.
     - *Pest Boulevard & Tram (`🚊 Pesti Körút & Korzó`)* — Golden-hour ride aboard an active BKK tram in central Budapest.
     - *City Park & Hero Sandbox (`🌳 Városliget & Hős Sandbox`)* — Grounded at Városliget / Stefánia út in Hero/Walker mode: stroll lush flowering lawns, inspect buildings, board any passing train/tram/car with `[E]`, or take off in supersonic flight with `Space`.
     - *Night Storm Express (`⛈️ Éjszakai Vihar`)* — Atmospheric cab run through rain, thunder, streetlights, and wet reflections.
3. **Pillar 3 — Hero Mode & Open Multi-Modal Sandbox (Preserved & Refined)**:
   - Keep `Hero` mode (24 avatars, superjump, flight, optional blast shockwave), `Car`, `Fly`, `Drone`, `Tram`, and `Dispatcher` intact as first-class sandbox toys—while tightening controls so `[E]` cleanly boards nearby vehicles, `Esc` returns cleanly, and UI prompts stay legible in Hungarian and English.

---

## 3. Forensic Critique: Root Causes of Visual Inconsistency & Messiness

Deep inspection of the October 31 screenshots (`owner_feedback_images/`), shader source (`web/src/shaders.js`, `web/src/grass.js`), and geometry builders (`web/src/geom.js`, `web/src/main.js`) identified the exact technical reasons the world still looked patchy and inconsistent:

### Root Cause A: Resolution Mismatch (`25 m` Raster Cover vs. `0.1 m` Vector Geometry)
- Vector roads, sidewalks, trams, and building footprints are placed at `0.1 m` precision, while the underlying terrain cover map (`cover_near.png`) uses `25 m` cells.
- On diagonal highways (outside urban tiles) and along un-rendered urban parks, `25 m` cover pixels create visible green/beige staircase blobs biting into asphalt and jagged silhouettes around parks like Városliget and Puskás Aréna.
- Meanwhile, city tiles (`t_i_j.json`) *already contain baked OSM park vector triangles* (`body.parks` from `tools/bake_parks.py`), which were previously fed into the grass spawn mask (`grass.updateMask`) **but never drawn visibly onto the ground mesh**.

### Root Cause B: Shader "Band-Aid" Artifacts & Uncalibrated Dimensions
1. **`14×17 m` Black Plot Grid & `7.5 m` Dot Grid (`web/src/shaders.js:TERRAIN_FS`)**:
   - Hardcoded `fract(vWorld.xz / vec2(14.0, 17.0))` darkened every `14×17 m` square of urban terrain by `30%`, and `fract(vWorld.xz / 7.5)` stamped dark polka-dots across woodland, creating an artificial black checkerboard visible in aerial shots (`Stefánia út`).
2. **Primary-Coloured "Pixel Measles" on Distant Terrain (`web/src/shaders.js:TERRAIN_FS`)**:
   - A `0.55 m` grid (`floor(vWorld.xz * 1.8)`) painted sharp bright red, yellow, and white squares over `12–280 m` distance terrain—even over urban residential plots.
3. **`sp == 16` BP Fatár Flower Beds Overlapping Roads (`web/src/main.js` & `shaders.js`)**:
   - BP Fatár cadastre points with species `sp == 16` draw wide horizontal flowerbed quads (`wide` up to several metres) while `main.js` only checked `1.8 m` around the center against `onRoadCarriageway`, allowing edges of flat neon `22×9` MS-Paint-grid quads to slice directly onto asphalt roads and tram stops.
4. **45°-Rotated Dark Tar Squares on Diagonal Roads (`web/src/shaders.js:TRACK_FS`)**:
   - World-axis `floor(p / 4.0)` repair patches (`vec3(0.78, 0.79, 0.82)`) looked like rotated black diamonds stamped on diagonal boulevards.
5. **Oversized Floating 1 m Grass Spikes (`web/src/grass.js`)**:
   - Blade heights were inflated to `0.62–0.72 m` (and `0.36 m` in "mown" parks), widths to `0.52 m`, and root height to `max(ground, hGrid) + 0.16 m`—making lawn tufts look like knee-high spiky shrubs floating `16 cm` in the air, while residential density overrides sprouted grass through stone courtyards (`h1 >= 0.48`).
6. **Raw OSM Colours & Featureless Monoblocks (`web/src/geom.js` & `shaders.js`)**:
   - Un-normalized `building:colour` values paired with `cls == 5` (`commercial/office/retail` `< 12 m` mapped to big-box `kind == 7` with loud blue/red stripes) and `cls == 4 / 10` ignoring `ownCol` turned real Budapest buildings into bright blue or grey monoblocks without roof eave overhangs.

---

## 4. Multi-Stage Implementation & Verification Roadmap

All stages preserve **Hero Mode** and the **Open Sandbox** while systematically elevating visual unity and diorama craft:

### Stage 1 — Shader, Grass & Flowerbed Regression Cleanup
- **`web/src/shaders.js` (`TERRAIN_FS`)**: Remove `14×17 m` plot grid AO, `7.5 m` tree dot grid, and blocky `0.55 m` pixel measles; replace with subtle organic sinusoidal meadow/turf modulation.
- **`web/src/shaders.js` (`TRACK_FS`)**: Replace world-aligned `4 m` dark asphalt squares with subtle continuous road grain and directionless weathering.
- **`web/src/main.js` & `shaders.js` (`TREE_VS`, `VEG_FS`)**: Decode `sp === 16` before road filtering, increase road clearance margin + 4-corner check so flowerbeds never touch asphalt, reshape `sp == 16` into organic circular/oval beds with muted foliage and natural blossoms.
- **`web/src/grass.js`**: Restore authentic blade scale (`0.15 m` mown park turf, `0.26–0.34 m` meadow grass/flowers), narrow blade width (`0.20–0.24 m`), clamp roots tightly to terrain (`+0.02 m` instead of `+0.16 m`), and restrict residential grass to actual garden plots (`h1 < 0.48`, or `h1 < 0.22` in inner city).

### Stage 2 — Vector Park Meshes & Clean Road/Junction Geometry
- **`web/src/main.js`**: Subdivide and render baked `body.parks` vector triangles (`m.parks`) directly over the terrain (below roads/streams via `gl.polygonOffset`) and clip against lakes (`coverAt === 9`), giving every OSM park crisp green boundaries instead of blurry `25 m` cover blobs.
- **`web/src/geom.js` (`buildRoads`)**: Increase `clearPave` at way endpoints (`Math.max(hw + 1.5, 3.2)`) so sidewalks stop cleanly at cross-street junctions, and add subtle graded grassy road verges (`2.2 m` shoulder) along outer suburban highways (`pts[0][1] > 14000`) to hide `25 m` raster stair-stepping.

### Stage 3 — Architectural Massing, Roof Overhangs & `building:colour` Normalization
- **`web/src/geom.js` (`unpackPolyBuildings`, `buildPolyBuildings`)**: Normalize raw OSM `building:colour` / `roof:colour` toward weathered pastel Central European plaster/slate, and offset roof perimeters `0.24 m` outward from centroids so flat and pitched roofs cast crisp physical overhangs.
- **`web/src/shaders.js` (`FACADE_GLSL`, `TRACK_FS`)**: Map mid-height commercial/office/hotel (`cls == 5`, `5.5–11 m`) to architectural civic/commercial fenestration (`kind == 9`) instead of windowless big-box retail (`kind == 7`); respect `ownCol` across modern/commercial classes; soften `kind == 7` band colours; add subtle under-eave cornice shadow (`eaveAO`) and pitched roof tile coursing.

### Stage 4 — Curated Experiences (`Élményutak`) + Hero/Sandbox Integration & Grounded Verification
- **`web/index.html` & `web/src/settings.js` / `main.js`**: Keep all Mode Hub cards (`Train`, `Tram`, `Map`, `Hero`, `Car`, `Plane`) intact and add a compact **Curated Experiences (`✨ Élményutak`)** strip in `#menu` for one-click scenic launches.
- **Verification Discipline**:
  - Rebuild with `python3 tools/build_sim.py` and run `node tools/test_sim.mjs`.
  - All headless screenshot scripts MUST compute `gy = window.SIM.demAt(x, n)` dynamically and orient cameras using `state.yaw` and `state.pitch` (never hardcoded `y` below DEM, which caused earlier underground captures), and visually inspect every `.jpg` output.
