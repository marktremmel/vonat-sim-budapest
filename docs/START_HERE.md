# Start here

For anyone picking this project up: the owner, a new contributor, or an LLM
session with no memory of earlier ones. Written 25 Sep 2026. It replaces
nothing; the older documents are still there (see "The other documents").

## What this is

**Dunakanyar Szimulátor** (repo `vonat-sim-budapest`) is a browser train simulator of Budapest's
suburban railways: line 70 (Nyugati–Vác–Szob), line 2 (Nyugati–Pilis–Esztergom) and S21 (Nyugati–Lajosmizse).
- It is built from OpenStreetMap and elevation data.
- It uses hand-written WebGL2, has no dependencies, and uses a Python bake pipeline.
- Live: https://marktremmel.github.io/vonat-sim-budapest/ (`?line=line2`, `?line=s21`).

Around the trains there is a whole region:
- Budapest streamed in tiles, with the city's real trees;
- road traffic, ships and aircraft;
- a drivable car and flyable planes;
- weather and seasons;
- missions, a photo mode, HU/EN.

## Current session

- **Phase 5 & Phase 6 Handoff (2026-11-29 — START HERE FOR RECENT WORK):** [HANDOFF_2026_11_29.md](HANDOFF_2026_11_29.md) captures Runs 1–10 + Nov 29 Bug-Hunt fixes, full `31`-model 3D Hungarian fleet & T7 asset inventory (added vs. remaining), new traps (21–27), and Phase 7 paths forward.
- **Vision & Deep Review (Nov 2026):** [DIORAMA_VISION_AND_MASTER_PLAN.md](DIORAMA_VISION_AND_MASTER_PLAN.md) captures the deep visual/architectural critique, the "Living Regional Diorama + Curated Experiences + Hero/Sandbox" product vision, and the 4-stage refinement roadmap.
- **Multi-Agent World Refinement Roadmap (Nov 2026):** [WORLD_REFINEMENT_ROADMAP.md](WORLD_REFINEMENT_ROADMAP.md) holds the Phase 1 forensic root-cause report (all surface/core issues resolved), the 6-agent orchestration/file-ownership matrix, 39 Budapest & Danube Bend Hero Zones (`23` complete, `2` partial, `15` remaining), and Phase 6 Runs 6–10 log.
- **Asset & Facade Prompt Guide (2026-11-28/29):** [ASSET_AND_PROMPTS_GUIDE.md](ASSET_AND_PROMPTS_GUIDE.md) inventories `/Volumes/T7/Game Assets` (`3D CEE Vehicles`, `Ton of City Stuff`, `14_3D_Budapest_Hungary`, `Kenney`, `Okutasan`, `GGBot`), baked vs. unbaked assets, and facade sheet prompts (`208` sheets / `18` families).
- **Historical pre-Phase 5 entries:** [WEEKEND_UPGRADE_LOG.md](WEEKEND_UPGRADE_LOG.md), [ROADMAP.md](ROADMAP.md), [OWNER_BACKLOG.md](OWNER_BACKLOG.md), `SESSION_S13`–`SESSION_S19`, `LEAF_TREES.md`, `FACADE_KIT.md`, `FACADE_PLAN.md`, `STREET_DETAIL.md`.


## Read in this order

1. **This file.**
2. **[ROADMAP.md](ROADMAP.md)**: the feedback grouped into stages, and the recommended order.
3. **[OWNER_BACKLOG.md](OWNER_BACKLOG.md)**: every request the owner made, with its status. **This is the to-do list.** Pick work from here, and update it when you finish.
4. **[HISTORY.md](HISTORY.md)**: what happened when, and what was tried and reverted.
5. **`../NOTES.md` → Traps only** (items 1–16). Each one cost real time. Skip the rest of NOTES.md; it is the August history.
6. The rest when you need it. `../README.md` is the long explanation of each subsystem: accurate, but written as a narrative.

## Working rules (from the owner)

- **Git:** commit or push only after the owner has reviewed the running build and says so.
- **Accuracy:** from OSM/Overpass data. Don't invent buildings. If data is missing, say so.
- **Docs:** plain, verified statements. Say what was not checked. The owner reads them. Don't pad.
- **Assets:** the purchased packs are in `~/Downloads/` (GGBot cars, Designsoup stickers, "Textures and PSX models", cortino, utilizator2011).
  - Use and modify them freely.
  - Commit only the derived atlases and meshes, never the raw files.
  - Credit the authors in the README.
  - No "PSX look".
- **Style:** light pastel, low internal resolution, 16/32-bit feel. Present-day stock. Szob is the end of line 70. The browser, not an engine.
- **Language:** every UI string goes through `tt(hu, en)` (`web/src/i18n.js`) or `data-en` attributes.
- **Be kind to data servers:** Overpass mirrors and BP Fatár throttle. Cache everything under `data/raw/`.

## Build, run, test

    cd szob-fele
    python3 tools/build_sim.py        # flattens web/src into index.html (root) and dist/; ~1 s
    node tools/test_sim.mjs           # 28 headless checks; CI runs it (.github/workflows/test.yml)

- **Serve over HTTP** (the loader fetches `web/data/*`). `.claude/launch.json` has `pages-root` on port 8178, which serves the repo root the way GitHub Pages does.
- **Pages** serves the committed root `index.html` and `web/data/` as they are. Build before committing.
- **Preview-browser tricks:**
  - `SIM.step(n, ms)` steps frames in a hidden tab.
  - `SIM.demAt(x, north)` gives the ground height.
  - `SIM.kisvasut()`, `SIM.city()`.
  - The `look(T, E)` helper is in CLAUDE.md.
  - A hidden preview pane gives stale screenshots. Instead, read the canvas right after `SIM.step` in the same script (`drawImage` → `toDataURL`) and POST it to a small local receiver.

## How it fits together

**Frames (the #1 source of bugs).**
- Baked data is metres **east, north** from line 70's near-region SW corner.
- The WebGL world is x east, y up, **z = −north**.
- Each line has its own frame (`web/data/world_<line>.json`).
- Metres per degree come from `near.frame_lat`. Never from the window's middle (Trap 14).
- A heightmap pixel is sampled at its centre (Trap 12).

**Runtime** (`web/src/`; bundle order in `tools/build_sim.py ORDER`):

| file | owns |
| --- | --- |
| `main.js` | Boot, the frame loop, cameras, all draw passes, `heroDyn` stunt gates, photo mode, city-tile builder (~7,500 lines). |
| `shaders.js` | All GLSL: terrain, track/buildings (`FACADE_GLSL` 18 families), `MODEL_VS/FS` (`fleetModels`), vegetation, water, sky, clouds, post blit. |
| `foliage.js`, `grass.js`, `shadows.js` | Near trees (`foliage.js`), masked procedural ground grass (`grass.js`), dual-cascade CSM-2 sun shadows & Mac/Safari tiers (`shadows.js`). |
| `route.js`, `traffic.js`, `trains.js` | `Route` & `Driver` (`STOCKS`), timetabled rail traffic + `RoadTraffic` + `RiverTraffic` (`traffic.js`), procedural + `fleetModels` trains (`trains.js`). |
| `trams.js`, `metro.js` | Surface trams/BKK buses/trolleys (`trams.js`) and M1–M4 underground metro corridors & 52 stations (`metro.js`). |
| `geom.js`, `city.js`, `streetbits.js`, `streams.js` | Track, 1-km `roadCells` roads/bridges, buildings, stations, signals, people, city tiles (`city.js`), cafés/BKK stops/smashable props (`streetbits.js`), creeks (`streams.js`). |
| `parts.js`, `landmarks.js`, `herozones_p4/p5/p6.js`, `structures.js`, `catenary.js` | OSM 3D parts, landmark buildings, downtown/South Danube/hub Hero Zones (`herozones_p4/p5/p6.js`), towers/tanks/pylons, overhead line. |
| `car.js`, `aircraft.js`, `collide.js` | Drivable road fleet (`PLAYER_VEHICLES` incl. Bubi/E-scooter jump & ragdoll), aircraft, `Solids` collision acceleration grid. |
| `score.js`, `missions.js`, `panel.js`, `cab.js`, `hud.js`, `input.js`, `settings.js`, `tour.js`, `audio.js`, `i18n.js` | Rail + `BKK_MISSIONS` & `StuntRunScore` game layer, UI, HUD telemetry, recorded SFX + synth audio (`audio.js`), HU/EN translation. |

**Data pipeline** (`tools/`; raw downloads in `data/raw/`, ~700 MB, not in git):

| step | tools | output |
| --- | --- | --- |
| Line alignment, profile | `line_alignment.py`, `build_*.py` | `data/*.json` |
| Terrain + land cover | `bake_world.py <line>` then `ground_filter.py <line>` | `web/data/height_near*.png`, `cover_near*.png`, `world*.json` |
| Route, stops, timetable | `bake_route.py` (**not for line 70**, HISTORY), `parse_timetable_pdf.py`, `line_runtimes.py` | `route*.json`, `timetable*.json` |
| Buildings and roads around a line | `bake_context.py <line>` | `context*.json` |
| Budapest city tiles | `fetch_city.sh` → `bake_city.py` (it then runs `bake_cityx.py` and `bake_trees.py`) | `web/data/city/t_i_j.json` |
| City extras (rails, trams, structures, pipes, solar, labels) | `fetch_cityx.sh`, `bake_cityx.py` | `x` in each city tile |
| Budapest's trees and park things (BP Fatár) | `fetch_bpfatar.py`, `bake_trees.py` | `tr`, `pk` in each city tile |
| Line extras outside the city | `q_linex_*.ql`, `bake_linex.py` | `extras*.json` |
| Real platforms and footbridges | `bake_platforms.py <line>` (downloads, then bakes; `--cached`) | `platforms`, `footbridges` in `extras*.json` |
| Banks and cuttings the DEM misses | `raise_profile.py <line>` (table `RAISES`; safe to rerun) | `route_<line>.json` patched in place, `raised` |
| Kisvasút | `q_kisvasut.ql`, `bake_kisvasut.py` | `kisvasut.json` |
| Assets from `/Volumes/T7/Game Assets` & packs | `bake_fleet.py`, `bake_audio.py`, `bake_facade_kit.py`, `bake_models.py`, `bake_props.py`, `bake_stickers.py` | `models/fleet.*` (31 models), `audio/sfx/*.mp3` (12), `facade_kit*` (208 sheets), `cars.*`, `props.*` |
| Announcements | `make_announcements.py` (macOS voice) | `audio/ann/*.m4a` |
| Whole-line scripts | `build_line2.sh`, `build_s21.sh` | everything for that line |

After rebaking a line's world, check that its frame and water fit are
unchanged, and rerun `ground_filter.py`.

## The other documents, and what each is for now

| file | use it for | trust |
| --- | --- | --- |
| `docs/HANDOFF_2026_11_29.md` | **Master Phase 5 & 6 Handoff** (architecture, 3D fleet added vs. T7 remaining, bug-hunt, traps 21–27, Phase 7 paths) | **current (29 Nov 2026)** |
| `docs/START_HERE.md` | orientation & module/doc map | **current (29 Nov 2026)** |
| `docs/WEEKEND_UPGRADE_LOG.md` | chronological log of Runs 1–10 + Audit & Bug-Hunt | **current (29 Nov 2026)** |
| `docs/WORLD_REFINEMENT_ROADMAP.md` | 6-agent sync protocol, 39 Hero Zones (`23` done / `2` partial / `15` left) & Phase 6 runs 6–10 | **current (29 Nov 2026)** |
| `docs/ASSET_AND_PROMPTS_GUIDE.md` | `/Volumes/T7/Game Assets` inventory, facade prompts & bake rules | **current (29 Nov 2026)** |
| `docs/ROADMAP.md` | the stages ahead, the feedback deep dive, the recommended order | current (26 Sep) |
| `docs/SESSION_S18.md` | the model pipeline's first part: animated people | current (13 Oct) |
| `docs/WHERE_NEXT.md` | engine options, and a five-step plan to make the game easier to extend | current (Oct, S-17) |
| `docs/ASSET_GUIDE.md` | what assets to get, in what form and licence | current (Oct, S-17) |
| `docs/OWNER_BACKLOG.md` | every request and its status | current; keep it updated |
| `docs/UNIFIED_ENGINE_SPEC.md` | Unified "One World" multi-modal engine architecture (all train lines, trams 4/6, 1, 2, H5, vehicle hopping) | current specification |
| `docs/FEEDBACK_0925_IMPLEMENTATION_PLAN.md` | Actionable fixes and code diffs for 25 Sep prenight feedback items | current implementation guide |
| `docs/CODEBASE_AUDIT_AND_REVIEW.md` | Deep-dive code audit, 6 critical bugs, bottlenecks, and product evaluation | current audit |
| `docs/DARK_TIMELINE_DISASTER_SPEC.md` | "The Dark Timeline": geotechnical hill-moving physics, SimCity apocalypse scenarios & WebGL2 destruction engine | current specification |
| `docs/MODERN_VFX_PARTICLE_ENGINE_SPEC.md` | GPU-instanced VFX engine: blackbody fire, explosions, velocity-stretched sparks, curl-noise smoke & Web Audio synthesis | current specification & drop-in code |
| `docs/HISTORY.md` | what happened, what was reverted | current |
| `docs/SESSION_S13.md`, `docs/SESSION_S14.md` | the 26 Sep sessions' progress logs and where each stopped | current |
| `CLAUDE.md` (in `szob-fele/` and one level up, kept identical) | the session-by-session log with implementation detail. Its "Handoff" section at the top is the latest state | detailed; long |
| `NOTES.md` | **Traps** (read them); the rest is August history | Traps: current |
| `README.md` | public page and deep explanations of each subsystem | accurate; a long read |
| `REVIEW.md` | the 24 Sep review, what came of it, round 8/9 status tables | superseded by OWNER_BACKLOG for status |
| `TESTING.md` | console harness, known-good numbers, camera spots | partly dated (August numbers) |
| `LANDMARKS.md`, `DATA_SOURCES.md` | each landmark (reality vs data vs model); other data that could be used | 23 Sep |

## The S-12 specs (Gemini, 25 Sep)

The five documents written in S-12 (`UNIFIED_ENGINE_SPEC`, `DARK_TIMELINE_DISASTER_SPEC`,
`MODERN_VFX_PARTICLE_ENGINE_SPEC`, `FEEDBACK_0925_IMPLEMENTATION_PLAN`, `CODEBASE_AUDIT_AND_REVIEW`)
are proposals, not decisions: argue with them.
- The audit's seven bugs were fixed in S-13. Two of those fixes, the motion-blur pinch and the panel overlap, have not been seen on screen yet.
- Its two performance items are in ROADMAP Stage 0.
- The prenight plan's items are in the backlog with their status.
- A small version of the VFX engine is `web/src/vfx.js`.
- One World is ROADMAP Stage 5, with the frame question to settle first.

## Where to start next

[ROADMAP.md](ROADMAP.md) → "Recommended order". In short (26 Sep, after S-14):
1. **Stage 0:**
   - the owner looks at the 27 "built" rows;
   - two quick checks;
   - the leftover glitches;
   - the two performance items.
2. **Stage 1:** S21 with the north's care. That means an earthworks survey with `raise_profile.py`, then KÖKI, Kőbánya alsó, the Mexikói út depot, Zugló's colours, the airport.
3. **Then** life and props (Stage 2) or more to ride (Stage 4), whichever the owner prefers.

**Waiting on the owner:**
- the two Újpest spots;
- what "cars: models are slow" means.

**New in S-14:**
- tools: `raise_profile.py` and `bake_platforms.py`;
- in `geom.js`: `osmPlatformSections`, `buildFootbridges`, `setShoulders`, and the raised-stretch rules.
