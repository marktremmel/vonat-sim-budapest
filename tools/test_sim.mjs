#!/usr/bin/env node
// Headless checks of the simulation: no browser, no WebGL. The modules in
// web/src are plain ES modules; the ones tested here (route, traffic, score,
// missions, collide) need nothing from the page.
//
//     node tools/test_sim.mjs            # from szob-fele/, exits 1 on a failure
//
// What it checks, and why each one matters:
//   1. braking distances of the stocks are in the range measured on 22 Sep
//      (a physics change that breaks them breaks every stop);
//   2. driving by hand, a stop is recorded where the train stood, and one
//      overrun by more than 30 m is a missed stop (it used to be snapped);
//   3. a clean run scores three stars, a signal passed at danger does not;
//   4. six hours of timetabled traffic on each line: no two trains ever in
//      the same place on the same track; and on line 2's single track, with
//      the game's own sections and a player train driven by the automatic
//      driver, no two trains are ever DRAWN in each other (crossings in the
//      loops are side by side);
//   5. the collision world pushes a disc out of a building and finds roofs;
//   6. the daily challenge is the same all day and different the next.
import { readFileSync } from "node:fs";
import { Route, Driver, STOCKS } from "../web/src/route.js";
import { Traffic, trackLayout, sideOnLoops } from "../web/src/traffic.js";
import { unpackRails } from "../web/src/geom.js";
import { RunScore, BkkRunScore, StuntRunScore, BKK_CATS, STUNT_CATS } from "../web/src/score.js";
import { dailyMission, MISSIONS, BKK_MISSIONS } from "../web/src/missions.js";
import { Solids } from "../web/src/collide.js";
import { TrainWreck, trackGround } from "../web/src/wreck.js";
import { UNIFIED_FRAME, localToUnified, unifiedToLocal, geoToUnified, unifiedToGeo, geoToLocal, localToGeo, MultiRoute } from "../web/src/unified.js";

let failed = 0;
const ok = (cond, what, detail = "") => {
  console.log(`${cond ? "  ok " : "FAIL "} ${what}${detail ? "  — " + detail : ""}`);
  if (!cond) failed++;
};
const load = f => JSON.parse(readFileSync(new URL(`../web/data/${f}`, import.meta.url)));

// ---------------------------------------------------------------- 1. brakes
{
  const route = new Route(load("route.json"));
  for (const [name, lo, hi] of [["KISS", 220, 340], ["FREIGHT", 520, 780]]) {
    const d = new Driver(route, STOCKS[name]);
    d.auto = false; d.m = route.startM + 3000; d.v = 80 / 3.6; d.callsAt = new Set();
    d.setLever(-8); const m0 = d.m;
    for (let i = 0; i < 20000 && d.v > 0; i++) d.step(0.05);
    const dist = (d.m - m0) * route.dir;
    ok(dist > lo && dist < hi, `${name} service brake from 80 km/h`, `${dist.toFixed(0)} m`);
  }
}

// ------------------------------------------------------ 2. stopping by hand
{
  const route = new Route(load("route.json"));
  const st = route.stops[3];
  const drive = (stopShort) => {
    const d = new Driver(route, STOCKS.FLIRT);
    d.auto = false; d.m = st.km * 1000 - 600 * route.dir; d.v = 15;
    d.stopIdx = route.stops.indexOf(st);
    for (let i = 0; i < 4000 && !d.events.length; i++) {
      const togo = (st.km * 1000 - d.m) * route.dir - stopShort;
      // brake to stand `stopShort` metres before the mark
      d.setLever(d.v * d.v / (2 * Math.max(0.5, togo)) > 0.55 ? -6 : 0);
      if (togo < 0.5 && d.v > 0) d.setLever(-8);
      d.step(0.05);
    }
    return [d.events[0], (st.km * 1000 - d.m) * route.dir];
  };
  const [e1, stood] = drive(3);
  ok(e1 && e1.type === "stop" && Math.abs(e1.err - stood) < 0.01 && Math.abs(stood) < 30,
     "a hand-driven stop is recorded where the train stood",
     e1 ? `${e1.type} ${e1.err != null ? e1.err.toFixed(1) + " m, stood " + stood.toFixed(1) + " m short" : ""}` : "no event");
  const [e2] = drive(-60);
  ok(e2 && e2.type === "miss", "running 60 m past the mark is a missed stop", e2 ? e2.type : "no event");
}

// ------------------------------------------------------------- 3. scoring
{
  const route = new Route(load("route.json"));
  const d = new Driver(route, STOCKS.FLIRT); d.auto = false;
  const run = new RunScore(d);
  for (let i = 0; i < 1600; i++) { d.v = 15; d.m += 0.75; d.eTr += 2e5; run.step(0.05, 80); }
  d.events.push({ type: "stop", name: "A", err: 0.8 });
  run.step(0.05, 80);
  run.onCall("A", 20);
  const good = run.result();
  ok(good.stars === 3, "a clean run is three stars", `${good.total}%`);
  run.spad(); run.spad();
  const bad = run.result();
  ok(bad.stars < 3 && bad.cats.safety < 50, "two signals passed at danger cost the stars", `${bad.total}%, safety ${bad.cats.safety}`);
}

// ------------------------------------------- 4. traffic never overlaps itself
for (const [line, suffix] of [["line 70", ""], ["line 2", "_line2"], ["S21", "_s21"]]) {
  const rd = load(`route${suffix}.json`);
  const route = new Route(rd);
  const traffic = new Traffic(route, rd.signals, load(`timetable${suffix}.json`));
  const player = { dir: 1, m: route.m0 - 5000, v: 0, length: 150, cars: 6, svc: { id: "player", pattern: "all" }, aspect: 3 };
  traffic.trains.push(player);
  const t0 = 6 * 3600; traffic.seekTo(t0);
  let worst = Infinity, pair = "", maxN = 0;
  for (let s = 0; s < 6 * 3600; s += 0.5) {
    traffic.step(0.5, t0 + s, player);
    const T = traffic.trains.filter(t => t !== player);
    maxN = Math.max(maxN, T.length);
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
      const a = T[i], b = T[j];
      if (a.dir !== b.dir) continue;                    // (the two directions run on two tracks here)
      const gap = Math.abs(a.m - b.m) - ((a.dir > 0 ? (a.m > b.m ? a : b) : (a.m < b.m ? a : b)).length || 120);
      if (gap < worst) { worst = gap; pair = `${a.name} / ${b.name} at km ${(a.m / 1000).toFixed(1)}`; }
    }
  }
  ok(worst > -1, `${line}: 6 h of traffic, no train runs into another`, `closest ${worst.toFixed(0)} m (${pair}), up to ${maxN} trains`);
}

// -------------------------------- 4b. line 2: no two trains drawn in each other
// The owner, 28 Oct: "on the S2 line we are constantly running through other
// trains". Trains waiting to cross stood 25 m short of the single track and
// the train coming off it was eased onto the loop over 60 m, so its front ran
// through the waiting one; and a short gap in the mapped second track was
// double for the traffic but drawn as one line. Here every pair, either
// direction, the player included, is checked where they are drawn.
{
  const rd = load("route_line2.json"), ctx = load("context_line2.json");
  const route = new Route(rd);
  const traffic = new Traffic(route, rd.signals, load("timetable_line2.json"));
  const { loops, single } = trackLayout(route, rd, unpackRails(ctx.rails.data, ctx.rails.count));
  traffic.setSingleTrack(single);
  const side = sideOnLoops(route, loops, single);
  const d = new Driver(route, STOCKS.FLIRT);
  d.auto = true; d.m = route.startM; d.callsAt = null;
  const player = { dir: route.dir, m: d.m, v: 0, length: STOCKS.FLIRT.lengthM, cars: 4, svc: { id: "player", pattern: "all" }, aspect: 3, name: "player" };
  traffic.trains.push(player);
  const t0 = 7 * 3600; traffic.seekTo(t0);
  const ext = t => [Math.min(t.m, t.m - t.dir * t.length), Math.max(t.m, t.m - t.dir * t.length)];
  const offOf = (t, m) => (t === player ? 0 : side(t, m));
  let hits = 0, worst = Infinity, where = "", runs = 0, crossings = 0;
  const dt = 0.25;
  for (let s = 0; s < 5 * 3600; s += dt) {
    d.step(dt); player.m = d.m; player.v = d.v;
    traffic.step(dt, t0 + s, player);
    player.aspect = traffic.aspectFor(player);
    const ds = traffic.distanceToSignal(player);
    d.signalStop = player.aspect === 0 && ds < 3000 ? (player.singleStopM ?? d.m + route.dir * ds) : null;
    if (d.terminated) {                                   // turn round and go again
      runs++; route.setDirection(-route.dir); d.terminated = false; d.layover = 0; d.v = 0;
      d.stopIdx = Math.max(0, route.stops.findIndex(x => (x.km * 1000 - d.m) * route.dir > 30));
      player.dir = route.dir;
    }
    const T = traffic.trains;
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
      const a = T[i], b = T[j];
      const [a0, a1] = ext(a), [b0, b1] = ext(b);
      const lo = Math.max(a0, b0), hi = Math.min(a1, b1);
      if (hi <= lo) continue;
      if (a.dir !== b.dir) crossings++;
      for (let m = lo; m <= hi; m += 4) {
        const sep = Math.abs(offOf(a, m) - offOf(b, m));
        if (sep < worst) { worst = sep; where = `${a.name} / ${b.name} at km ${(m / 1000).toFixed(2)}`; }
        if (sep < 3) { hits++; break; }
      }
    }
  }
  ok(hits === 0 && crossings > 0, "line 2: 5 h with the player, no two trains drawn in each other",
     `${hits} overlapping frames, closest ${worst.toFixed(1)} m apart (${where}), ${(crossings * dt / 60).toFixed(0)} train-min side by side, ${runs} runs ended`);
}

// ------------------------------------------------------- 5. collision world
{
  const S = new Solids();
  S.addBox(100, 100, 10, 5, 0, 0, 20);                 // 20 × 10 m, 20 m tall
  const r = S.push(100, 104, 1, 1);                     // a disc 1 m inside the north wall
  ok(r.hit && Math.abs(r.n - 106) < 0.1, "a disc inside a wall is pushed out through the nearest side", `n = ${r.n.toFixed(2)}`);
  ok(!S.push(100, 120, 1, 1).hit, "a disc clear of the building is left alone");
  ok(!S.push(100, 104, 25, 1).hit, "a disc above the roof is not stopped by the walls");
  ok(S.topAt(95, 98) === 20 && S.topAt(130, 98) === -Infinity, "roof height under a point");
  S.addPoly([[200, 0], [210, 0], [210, 10], [200, 10]], 0, 5, "tile");
  S.removeOwner("tile");
  ok(!S.at(205, 1, 5), "a tile's solids go with the tile");
}

// ----------------------------------------------------------- 6. daily challenge
{
  const a = dailyMission(new Date(2026, 8, 25, 8)), b = dailyMission(new Date(2026, 8, 25, 22));
  const days = new Set();
  for (let i = 0; i < 14; i++) { const m = dailyMission(new Date(2026, 8, 1 + i)); days.add(m.title + m.wx + m.hour); }
  ok(a.id === b.id && a.wx === b.wx && a.hour === b.hour, "the daily challenge is the same all day", `${a.title}, ${a.wx}, ${a.hour}`);
  ok(days.size >= 10, "and varies from day to day", `${days.size} different in 14 days`);
  const lines = new Set(MISSIONS.map(m => m.line));
  for (const m of MISSIONS) {
    const rd = load(m.line === "line70" ? "route.json" : `route_${m.line}.json`);
    const names = new Set(rd.stops.map(s => s.name));
    ok(names.has(m.from) && names.has(m.to), `mission "${m.title}": its stops are on ${m.line}`);
  }
  void lines;
}

// ----------------------------------------------------------- 7. unified space
{
  // 1. Geographic round-trip consistency
  const orig = [47.5105, 19.0570, 106.8];
  const u = geoToUnified(orig[0], orig[1], orig[2]);
  const back = unifiedToGeo(u[0], u[1], u[2]);
  const errLat = Math.abs(orig[0] - back[0]);
  const errLon = Math.abs(orig[1] - back[1]);
  ok(errLat < 1e-6 && errLon < 1e-6, "geographic <-> unified coordinate round-trip precision");

  // 2. Convergence of Line 70, Line 2, and S21 at Nyugati
  const r70 = load("route.json");
  const r2  = load("route_line2.json");
  const rs21 = load("route_s21.json");
  const p70 = localToUnified("line70", r70.track_down[0][0], r70.track_down[0][2], -r70.track_down[0][1]);
  const p2  = localToUnified("line2",  r2.track_down[0][0],  r2.track_down[0][2],  -r2.track_down[0][1]);
  const ps  = localToUnified("s21",    rs21.track_down[0][0], rs21.track_down[0][2], -rs21.track_down[0][1]);
  const d70_2 = Math.hypot(p70[0] - p2[0], p70[2] - p2[2]);
  const d70_s = Math.hypot(p70[0] - ps[0], p70[2] - ps[2]);
  ok(d70_2 < 12.0 && d70_s < 18.0, "three lines converge at Nyugati in unified coordinates", `L70-L2 gap ${d70_2.toFixed(1)} m, L70-S21 gap ${d70_s.toFixed(1)} m`);

  // 2b. Exact shared geographic datum convergence across all line frames (< 1 mm)
  const sharedGeo = [47.51054, 19.05732, 106.8];
  const uShared70 = localToUnified("line70", ...geoToLocal("line70", ...sharedGeo));
  const uShared2  = localToUnified("line2",  ...geoToLocal("line2",  ...sharedGeo));
  const uSharedS  = localToUnified("s21",    ...geoToLocal("s21",    ...sharedGeo));
  const gap70_2 = Math.hypot(uShared70[0] - uShared2[0], uShared70[2] - uShared2[2]);
  const gap70_s = Math.hypot(uShared70[0] - uSharedS[0], uShared70[2] - uSharedS[2]);
  ok(gap70_2 < 0.001 && gap70_s < 0.001, "identical geographic point yields exact unified coordinates across all lines (< 1 mm)");

  // 3. MultiRoute registration
  const mr = new MultiRoute();
  mr.register("line70", new Route(r70));
  mr.register("line2", new Route(r2));
  mr.register("s21", new Route(rs21));
  ok(mr.has("line70") && mr.has("line2") && mr.has("s21"), "MultiRoute holds all regional lines concurrently");
}

// ---------------------------------------------------------- 8. derailment
// A KISS at 60% over the limit in the sharpest curve near Nyugati: the cars
// that go off end up outside the curve, the first on its side, all at rest,
// and the wreck never blows up (NaN, or a car hundreds of metres away).
{
  const route = new Route(load("route.json"));
  let best = 0, bm = 0;
  for (let m = route.startM + 2000; m < route.startM + 20000; m += 50) { const k = route.curvatureAt(m); if (k > best) { best = k; bm = m; } }
  const dir = route.dir, lay = [];
  for (let k = 0, c = bm; k < 6; k++, c -= dir * 25) lay.push({ c: c - dir * 12.5, half: 12.35, H: 4.6 });
  const t1 = route.tangent(bm - 25 * dir), t2 = route.tangent(bm + 25 * dir);
  const tx = t2[0] * dir, ty = t2[1] * dir, left = (t1[0] * t2[1] - t1[1] * t2[0]) * dir > 0;
  const out = left ? [ty, -tx] : [-ty, tx];
  const g = trackGround(route, bm, () => route.at(bm)[2] - 3);
  const w = new TrainWreck(route, dir, lay, route.limitAt(bm) * 1.6 / 3.6, g, { severity: 0.4, outward: out, seed: 7 });
  for (let i = 0; i < 2400 && !w.settled; i++) w.step(1 / 60);
  const P0 = route.at(bm), off = w.poses.map(p => (p.x - P0[0]) * out[0] + (p.n - P0[1]) * out[1]);
  const finite = w.poses.every(p => isFinite(p.x) && isFinite(p.n) && isFinite(p.y));
  const roll0 = Math.abs(Math.atan2(w.poses[0].sr, w.poses[0].cr)) * 180 / Math.PI;
  ok(finite && w.settled, "a derailed train comes to rest", `${w.t.toFixed(1)} s`);
  ok(off[0] > 5 && Math.max(...off.map(Math.abs)) < 200, "the leading car leaves to the outside of the curve", `${off[0].toFixed(1)} m out`);
  ok(roll0 > 60, "the leading car goes over", `${roll0.toFixed(0)}°`);
}

// ---------------------------------------------------------- 9. BKK & stunt runs
{
  const ids = new Set(BKK_MISSIONS.map(m => m.id));
  ok(BKK_MISSIONS.length >= 5 && ids.size === BKK_MISSIONS.length, "BKK_MISSIONS has >=5 unique missions", `${BKK_MISSIONS.length} entries`);
  ok(BKK_CATS.length === 5 && STUNT_CATS.length === 4, "BKK_CATS (5) and STUNT_CATS (4) defined");
  for (const m of BKK_MISSIONS) {
    if (m.type === "bkk") ok(!!m.ref && m.stopsCount >= 3, `BKK shift "${m.id}" valid`, `${m.ref} (${m.mode})`);
    else ok(m.type === "stunt" && !!m.vehId && m.timeLimit >= 60 && m.waypoints.length >= 4, `Stunt run "${m.id}" valid`, `${m.vehId} (${m.waypoints.length} gates)`);
  }

  // BkkRunScore clean shift vs missed stop
  const bm = BKK_MISSIONS.find(m => m.type === "bkk");
  const stops = [{ s: 300, name: "A" }, { s: 700, name: "B" }, { s: 1100, name: "C" }];
  const cleanBkk = new BkkRunScore(bm, stops, 36000);
  for (const st of stops) {
    cleanBkk.recordStep(10, { s: st.s - 2, v: 6, prevV: 6, doors: false, throttle: 0.4 });
    cleanBkk.recordStep(0.5, { s: st.s, v: 0, prevV: 0.5, doors: true, throttle: 0 });
    const evDone = cleanBkk.recordStep(4.2, { s: st.s, v: 0, prevV: 0, doors: true, throttle: 0 });
    ok(evDone && evDone.type === "dwell_done", `BkkRunScore dwell completes at ${st.name}`);
    cleanBkk.recordStep(0.1, { s: st.s, v: 0, prevV: 0, doors: false, throttle: 0 });
  }
  const cleanRes = cleanBkk.result();
  ok(cleanRes.total >= 90 && cleanRes.stars === 3 && cleanRes.stopsMissed === 0, "clean BKK shift scores >=90% & 3 stars", `${cleanRes.total}% (${cleanRes.stars}★)`);

  const missBkk = new BkkRunScore(bm, stops, 36000);
  missBkk.recordStep(15, { s: 340, v: 10, prevV: 10, doors: false, throttle: 0.5 });
  const missRes = missBkk.result();
  ok(missRes.stopsMissed === 1 && missRes.total < cleanRes.total, "skipping a stop records stopsMissed and lowers score", `missed=${missRes.stopsMissed}, total=${missRes.total}%`);

  // StuntRunScore clean checkpoints + jumps vs wipeout
  const sm = BKK_MISSIONS.find(m => m.type === "stunt");
  const wps = sm.waypoints.slice(0, 4);
  const cleanStunt = new StuntRunScore(sm, wps);
  // two clean bunny-hops
  for (let j = 0; j < 2; j++) {
    cleanStunt.recordStep(0.3, { x: 0, n: 0, airY: 0.45, bail: null });
    cleanStunt.recordStep(0.3, { x: 0, n: 0, airY: 0.30, bail: null });
    cleanStunt.recordStep(0.1, { x: 0, n: 0, airY: 0.0, bail: null });
  }
  for (const w of wps) cleanStunt.recordStep(5, { x: w.x, n: w.n, airY: 0, bail: null });
  const sRes = cleanStunt.result();
  ok(cleanStunt.finished && sRes.gatesHit === 4 && sRes.jumps === 2 && sRes.total >= 80, "clean StuntRunScore finishes with >=80%", `${sRes.total}% (${sRes.stars}★, ${sRes.jumps} jumps)`);

  const bailStunt = new StuntRunScore(sm, wps);
  bailStunt.recordStep(1, { x: 0, n: 0, airY: 0, bail: { t: 0.1 } });
  const bRes = bailStunt.result();
  ok(bRes.wipeouts === 1 && bRes.cats.clean < 100, "wipeout reduces StuntRunScore clean rating", `clean=${bRes.cats.clean}`);
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
