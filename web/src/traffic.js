import { FBuf } from "./engine.js";
import { CAR_LEN, CAR_H } from "./trains.js";
import { demRidge } from "./geom.js";
import { LANG } from "./i18n.js";

// Everything that moves and is not you: the other services and their
// block working, the road vehicles, and the shipping on the Danube.
// ==================================================================
//  Traffic: block occupancy, signal aspects, and the other services
// ==================================================================

export const ASPECT = { STOP: 0, CAUTION: 1, EXPECT_80: 2, CLEAR: 3, CALL_ON: 4 };
export const ASPECT_NAME = LANG === "en" ? ["Stop", "Expect stop", "80", "Clear", "Call-on"]
  : ["Megállj", "Számíts megállj", "80", "Szabad", "Hívójelzés"];

// A KISS is six cars; the other services are what actually runs this line.
export const SERVICES = [
  {
    id: "S70", label: "S70 Szob", dir: +1, cars: 6, col: [0.05, 0.42, 0.45],
    pattern: "all", stock: "KISS"
  },
  {
    id: "Z70", label: "Z70 Szob", dir: +1, cars: 4, col: [0.10, 0.34, 0.58],
    pattern: "zonal", stock: "FLIRT"
  },
  {
    id: "S70u", label: "S70 Budapest", dir: -1, cars: 6, col: [0.05, 0.42, 0.45],
    pattern: "all", stock: "KISS"
  },
  {
    id: "EC", label: "EC Hungária", dir: -1, cars: 7, col: [0.22, 0.26, 0.35],
    pattern: "ec", stock: "EC"
  },
  {
    id: "ECd", label: "EC Metropolitan", dir: +1, cars: 7, col: [0.22, 0.26, 0.35],
    pattern: "ec", stock: "EC"
  },
  {
    id: "Frt", label: "tehervonat", dir: +1, cars: 16, col: [0.30, 0.25, 0.22],
    pattern: "none", stock: "FREIGHT"
  },
];

// ---- single track. A line whose up and down tracks are the same path
// (line 2) is single track except where the data shows a second track
// alongside, 3–7 m off: double-track sections and station loops. Those
// ranges come from the yard-track layer (OSM, q_line2_rails.ql, unpacked by
// geom.js unpackRails); a range under 300 m is a siding, not a loop. The
// loop's side is the side the second track is on. Returns {loops, single},
// single null on a double-track line. main.js and tools/test_sim.mjs both
// use it, so the test runs on the sections the game has.
export function trackLayout(route, routeData, railWays) {
  const dn = routeData.track_down, up = routeData.track_up;
  const singleLine = dn.length === up.length && dn.length > 10 && dn[10][0] === up[10][0] && dn[10][1] === up[10][1];
  if (!singleLine) return { loops: [], single: null };
  let loops = [];
  const B = 50, n = Math.ceil(dn[dn.length - 1][3] / B) + 2;
  const cnt = new Uint16Array(n), side = new Float32Array(n);
  for (const w of railWays) {
    if (w.cls !== 0) continue;
    // along each segment, not only at its nodes: a straight loop track
    // has a node at each end and nothing between
    for (let j = 0; j + 1 < w.pts.length; j++) {
      const q0 = w.pts[j], q1 = w.pts[j + 1];
      if (q0[3] < 3 || q0[3] > 7 || q1[3] < 3 || q1[3] > 7) continue;
      const steps = Math.max(1, Math.ceil(Math.abs(q1[2] - q0[2]) / 25));
      for (let st = 0; st <= steps; st++) {
        const f = st / steps;
        const x = q0[0] + (q1[0] - q0[0]) * f, y = q0[1] + (q1[1] - q0[1]) * f, c = q0[2] + (q1[2] - q0[2]) * f;
        const k = Math.floor(c / B);
        if (k < 0 || k >= n) continue;
        const a = route.at(c), tg = route.tangent(c);
        cnt[k]++; side[k] += Math.sign(tg[0] * (y - a[1]) - tg[1] * (x - a[0]));
      }
    }
  }
  for (let k = 0; k < n; k++) {
    if (!cnt[k]) continue;
    const last = loops[loops.length - 1];
    if (last && k * B - last.b <= 250) { last.b = (k + 1) * B; last.side += side[k]; }
    else loops.push({ a: k * B, b: (k + 1) * B, side: side[k] });
  }
  loops = loops.filter(l => l.b - l.a >= 300).map(l => ({ a: l.a, b: l.b, side: l.side >= 0 ? 1 : -1 }));
  const end = dn[dn.length - 1][3];
  const single = [];
  let at = 0;
  for (const l of loops) { if (l.a - at > 150) single.push([at, l.a]); at = Math.max(at, l.b); }
  if (end - at > 150) single.push([at, end]);
  // a "single" stretch under 1.2 km between two double ones is a gap in
  // the mapped second track (Kőbánya-Kispest came out single), not a real
  // single-track section: real ones run from loop to loop, kilometres
  for (let i = single.length - 1; i >= 0; i--) {
    const [a, b] = single[i];
    const inner = a > 0 && b < end;
    if (inner && b - a < 1200) single.splice(i, 1);
  }
  return { loops, single };
}

// How far a train coming off a single-track section is eased over onto the
// loop track (m), and how far short of the section's entry a train waiting
// to cross stands: clear of that ease, so the two never stand in each other.
// (The wait was 25 m short and the ease 60 m, and the front of every train
// coming off the single track ran through the one waiting for it.)
export const LOOP_EASE = 60;
export const CROSS_STAND = LOOP_EASE + 20;

// Which side a train is drawn on: trains running against the player's
// direction take the second track wherever the line is not single track, so
// a crossing is two trains side by side. "Not single" is the complement of
// the traffic's own sections, not the loops: a short gap in the mapped second
// track counts as double for the traffic (trackLayout), and trains drawn on
// one line there ran through each other. Eased over LOOP_EASE metres at the
// ends that meet a single-track section.
export function sideOnLoops(route, loops, single) {
  const end = route.r.track_down[route.r.track_down.length - 1][3];
  const dbl = [];
  let at = 0;
  for (const [a, b] of single) { if (a > at) dbl.push([at, a]); at = b; }
  if (end > at) dbl.push([at, end]);
  const ranges = dbl.map(([a, b]) => {
    // the side of the loop that overlaps it most
    let best = 0, side = 1;
    for (const l of loops) {
      const o = Math.min(b, l.b) - Math.max(a, l.a);
      if (o > best) { best = o; side = l.side; }
    }
    return { a, b, side, ea: a > 0, eb: b < end };
  });
  return (t, m) => {
    if (t.dir === route.dir) return 0;
    for (const r of ranges) {
      if (m > r.a && m < r.b)
        return r.side * 4.6 * Math.min(1, r.ea ? (m - r.a) / LOOP_EASE : 1, r.eb ? (r.b - m) / LOOP_EASE : 1);
    }
    return 0;
  };
}

export class Traffic {
  constructor(route, signalsDown, timetable) {
    this.route = route;
    // one signal chain per direction, at the same chainages
    this.sig = signalsDown.map(s => s.m).sort((a, b) => a - b);
    // Where OSM has few signals (S21: 5 in 73 km) a block is tens of
    // kilometres long and every train queues behind the one ahead. Gaps over
    // 3.5 km get intermediate automatic-block signals, about 2.5 km apart.
    {
      const end = route.r.track_down[route.r.track_down.length - 1][3];
      const s0 = [0, ...this.sig, end], out = [];
      for (let i = 0; i + 1 < s0.length; i++) {
        const a = s0[i], b = s0[i + 1];
        if (i > 0) out.push(a);
        if (b - a > 3500) {
          const n = Math.round((b - a) / 2500);
          for (let k = 1; k < n; k++) out.push(Math.round(a + (b - a) * k / n));
        }
      }
      this.sig = [...new Set(out)].sort((a, b) => a - b);
    }
    this.trains = [];
    this.nextId = 0;
    this.services = (timetable && timetable.services) || [];
    this.holds = new Set();       // signal chainages the dispatcher is holding
    // The dispatcher game (main.js startDispatch). prefer[i]: the direction
    // single-track section i goes to next (0: first come, first served);
    // late: seconds of lateness at every departure, summed; delayed: service
    // id -> seconds it enters late; breakdown: {m, dir, after, dur} — the
    // first train that way past m after `after` stands there for dur seconds.
    this.prefer = [];
    this.late = { sum: 0, n: 0 };
    this.delayed = new Map();
    this.breakdown = null;
    this.cursor = 0;
    this.clock = 0;
    this.pending = [];
  }
  seekTo(seconds) {
    this.clock = seconds;
    this.cursor = 0;
    this.pending = [];
    while (this.cursor < this.services.length
      && this.services[this.cursor].enter_s < seconds - 120) this.cursor++;
    // Services already under way are put where their timetable has them.
    // (Only entries after the seek were made, so after a start or a jump in
    // time the line stood empty for the best part of an hour.)
    for (let k = 0; k < this.cursor; k++) {
      const sv = this.services[k], C = sv.calls;
      if (!C || !C.length || sv.exit_s <= seconds || this.trains.length >= 16) continue;
      let m = null, callIdx = 0, dwell = 0;
      for (let i = 0; i < C.length; i++) {
        if (seconds >= C[i][1] && seconds < C[i][2]) {        // standing at a call
          m = C[i][0] * 1000; callIdx = i + 1; dwell = C[i][2] - seconds; break;
        }
        const nx = C[i + 1];
        if (nx && seconds >= C[i][2] && seconds < nx[1]) {      // between two calls
          const u = (seconds - C[i][2]) / Math.max(1, nx[1] - C[i][2]);
          m = (C[i][0] + (nx[0] - C[i][0]) * u) * 1000; callIdx = i + 1; break;
        }
      }
      if (m == null || this.trains.some(t => Math.abs(t.m - m) < 420)) continue;
      const t = this.makeTrain(sv, m);
      t.callIdx = callIdx; t.dwell = dwell;
      t.v = dwell > 0 ? 0 : Math.min(this.route.limitAt(m) / 3.6, t.stock === "FREIGHT" ? 27 : 36) * 0.8;
      this.trains.push(t);
    }
  }
  blockOf(m) {
    let lo = 0, hi = this.sig.length - 1;
    if (m < this.sig[0]) return -1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.sig[mid] <= m) lo = mid; else hi = mid - 1;
    }
    return lo;
  }
  occupied(dir, except) {
    const set = new Set();
    for (const t of this.trains) {
      if (t.dir !== dir || t === except) continue;
      const head = t.m, tail = t.m - t.dir * t.length;
      const a = this.blockOf(Math.min(head, tail)), b = this.blockOf(Math.max(head, tail));
      for (let i = a; i <= b; i++) set.add(i);
    }
    return set;
  }
  // The aspect of signal j for trains running in `dir`. ONE function, used by
  // the trains and by the dispatcher's board alike — the board used to work
  // its lamps out with its own formula, one block out, so it showed red
  // where trains had green. Signal j at sig[j]: going down (dir > 0) it
  // protects block j, going up it protects block j - 1.
  signalAspect(j, dir, occ) {
    if (j < 0 || j >= this.sig.length) return ASPECT.CLEAR;
    occ = occ || this.occupied(dir);
    if (this.holds.has(Math.round(this.sig[j]))) return ASPECT.STOP;
    const prot = dir > 0 ? j : j - 1;
    if (occ.has(prot)) return ASPECT.STOP;
    if (occ.has(prot + dir)) return ASPECT.CAUTION;
    return ASPECT.CLEAR;
  }
  // what the lamp at chainage m shows for `dir`: the block, and on single
  // track the section beyond it if an opposing train has it
  signalAspectAt(m, dir, occ) {
    const j = this.sig.indexOf(m);
    let a = this.signalAspect(j >= 0 ? j : this.blockOf(m), dir, occ);
    if (this.single && this.single.length) {
      this.single.forEach(([sa, sb], i) => {
        const entry = dir > 0 ? sa : sb;
        const d = (entry - m) * dir;
        const c = this.claim[i];
        if (d >= -5 && d < 400 && c && c.dir !== dir) a = ASPECT.STOP;
      });
    }
    return a;
  }
  // the next signal ahead of a train, as an index into sig
  signalAhead(train) {
    const here = this.blockOf(train.m);
    return train.dir > 0 ? here + 1 : here;
  }
  // aspect of the signal protecting the block a train at m is about to enter
  aspectFor(train) {
    train.singleStopM = this.single ? this.singleStop(train) : null;
    if (train.singleStopM != null) return ASPECT.STOP;
    const occ = this.occupied(train.dir, train);
    return this.signalAspect(this.signalAhead(train), train.dir, occ);
  }
  // ---- single-track working (line 2 beyond Pilisvörösvár). `sections` are
  // the chainage ranges with one track; the rest has two (double track or a
  // station's loop). A train may enter a section only when no train of the
  // other direction is in it or has claimed it; whoever gets within 900 m of
  // a free section first claims it, and the other waits at the end of its
  // loop, at the exit signal. Before this, trains of both directions ran on
  // the one track and drove through each other.
  setSingleTrack(sections) {
    this.single = sections || [];
    this.claim = this.single.map(() => null);
    this.prefer = this.single.map(() => 0);
  }
  sectionAhead(t) {
    if (!this.single || !this.single.length) return -1;
    let best = -1, bd = 1e9;
    this.single.forEach(([a, b], i) => {
      const entry = t.dir > 0 ? a : b;
      const d = (entry - t.m) * t.dir;
      if (d > -1 && d < bd) { bd = d; best = i; }
    });
    return bd < 900 ? best : -1;
  }
  inSection(t, i) {
    const [a, b] = this.single[i];
    const lo = Math.min(t.m, t.m - t.dir * t.length), hi = Math.max(t.m, t.m - t.dir * t.length);
    return hi > a && lo < b;
  }
  updateSingle() {
    if (!this.single || !this.single.length) return;
    this.single.forEach((sec, i) => {
      const inside = this.trains.filter(t => this.inSection(t, i));
      if (inside.length) {
        this.claim[i] = { dir: inside[0].dir, t: inside[0] };
        if (this.prefer[i] === inside[0].dir) this.prefer[i] = 0;      // the order has been carried out
        return;
      }
      const c = this.claim[i];
      // a claim lapses when its train is no longer on its way in
      if (c && (!this.trains.includes(c.t) || this.sectionAhead(c.t) !== i)) this.claim[i] = null;
    });
    // first come, first served, nearest first
    const want = [];
    for (const t of this.trains) {
      const i = this.sectionAhead(t);
      if (i >= 0 && !this.inSection(t, i)) {
        const [a, b] = this.single[i];
        want.push({ t, i, d: ((t.dir > 0 ? a : b) - t.m) * t.dir });
      }
    }
    want.sort((x, y) => x.d - y.d);
    for (const w of want)
      if (!this.claim[w.i] && (!this.prefer[w.i] || this.prefer[w.i] === w.t.dir))
        this.claim[w.i] = { dir: w.t.dir, t: w.t };
  }
  // the exit signal at the end of the loop, if it is at danger for this train
  singleStop(t) {
    const i = this.sectionAhead(t);
    if (i < 0 || this.inSection(t, i)) return null;
    const c = this.claim[i];
    if (!c || c.dir === t.dir) return null;
    const [a, b] = this.single[i];
    return (t.dir > 0 ? a : b) - t.dir * CROSS_STAND;
  }
  distanceToSignal(train) {
    if (train.singleStopM != null) return Math.max(0, (train.singleStopM - train.m) * train.dir);
    const here = this.blockOf(train.m);
    const idx = train.dir > 0 ? here + 1 : here;
    if (idx < 0 || idx >= this.sig.length) return 1e9;
    return Math.abs(this.sig[idx] - train.m);
  }
  makeTrain(s, m0) {
    const COL = {
      KISS: [0.05, 0.42, 0.45], FLIRT: [0.10, 0.34, 0.58],
      EC: [0.20, 0.24, 0.34], FREIGHT: [0.30, 0.25, 0.22]
    };
    return {
      id: s.id, svc: { id: s.name, pattern: "tt" }, name: s.name,
      dir: s.dir, m: m0, v: 0,
      length: s.cars * CAR_LEN[s.stock], carLen: CAR_LEN[s.stock],
      carH: CAR_H[s.stock], cars: s.cars, col: COL[s.stock] || COL.KISS,
      calls: s.calls, callIdx: 0, dwell: 0, aspect: ASPECT.CLEAR,
      stock: s.stock, loco: s.loco,
      // fixed at spawn: a freight's make-up must not change as it moves
      seed: (Math.random() * 2147483647) | 0,
    };
  }
  // Services now enter when the timetable says they do, not on a loop.
  spawn(seconds) {
    while (this.cursor < this.services.length
      && this.services[this.cursor].enter_s <= seconds)
      this.pending.push(this.services[this.cursor++]);
    // A service whose entry is occupied waits until it is clear — it used to
    // be dropped, so with your own train standing at Nyugati no down train
    // ever left all morning. It gives up after twenty minutes.
    const still = [];
    for (const s of this.pending) {
      const m0 = s.enter * 1000;
      const late = this.delayed.get(s.id) || 0;
      if (seconds < s.enter_s + late) { still.push(s); continue; }
      if (seconds - s.enter_s - late > 1200) continue;
      if (this.trains.some(t => Math.abs(t.m - m0) < 420 ||
        (t.dir === s.dir && Math.abs(t.m - m0) < 900))) { still.push(s); continue; }
      // a service that starts inside a single-track section waits while a
      // train of the other direction has that section
      if (this.single && this.single.length) {
        const i = this.single.findIndex(([a, b]) => m0 > a && m0 < b);
        if (i >= 0) {
          const c = this.claim[i];
          const other = this.trains.some(t => t.dir !== s.dir && this.inSection(t, i));
          if (other || (c && c.dir !== s.dir && this.trains.includes(c.t))) { still.push(s); continue; }
        }
      }
      this.trains.push(this.makeTrain(s, m0));
      if (this.trains.length > 16) {
        const i = this.trains.findIndex(t => t.svc.id !== "player");
        if (i >= 0) this.trains.splice(i, 1);
      }
    }
    this.pending = still;
  }
  stopsFor(svc) {
    if (svc.pattern === "all") return this.route.stops;
    if (svc.pattern === "zonal")
      return this.route.stops.filter(s => /Vác$|Verőce|Kismaros|Nagymaros|Zebegény|Szob/.test(s.name));
    if (svc.pattern === "ec")
      return this.route.stops.filter(s => /^(Vác|Nagymaros-Visegrád|Szob)$/.test(s.name));
    return [];
  }
  step(dt, seconds, playerTrain) {
    this.clock = seconds;
    this.spawn(seconds);
    this.updateSingle();
    for (const t of this.trains) {
      if (t === playerTrain) continue;
      t.aspect = this.aspectFor(t);
      if (t.dwell > 0) {
        t.dwell -= dt; t.v = 0;
        // hold until the booked departure, so an early train waits rather
        // than running ahead of its path
        const c = t.calls[t.callIdx - 1];
        if (c && seconds < c[2]) t.dwell = Math.max(t.dwell, 1);
        if (c && t.dwell <= 0) {
          t.late = seconds - c[2];                           // late (s) leaving
          this.late.sum += Math.max(0, t.late); this.late.n++;
        }
        continue;
      }
      // a failed unit: stands where it failed until it is fixed
      const bd = this.breakdown;
      if (bd && !bd.train && t.dir === bd.dir && seconds > bd.after
        && (t.m - bd.m) * t.dir >= 0 && (t.m - bd.m) * t.dir < 80) { bd.train = t; t.failT = bd.dur; }
      if (t.failT > 0) { t.failT -= dt; t.v = 0; continue; }
      const lim = this.route.limitAt(t.m) / 3.6;
      let cap = Math.min(lim, t.stock === "FREIGHT" ? 27 : 36);
      if (t.aspect === ASPECT.STOP) {
        const d = Math.max(0, this.distanceToSignal(t) - 25);
        cap = Math.min(cap, Math.sqrt(2 * 0.7 * d));
      } else if (t.aspect === ASPECT.CAUTION) {
        cap = Math.min(cap, 22);
      }
      const next = t.calls[t.callIdx];
      if (next && next[3]) {
        const d = (next[0] * 1000 - t.m) * t.dir;
        if (d > 0 && d < 2600)
          cap = Math.min(cap, Math.sqrt(2 * 0.6 * Math.max(0, d - 6)));
      }
      // something on the line (the car you drive, stopped on a crossing):
      // seen from 700 m, and then it is the emergency brake
      let eb = false;
      if (this.obstacleM != null) {
        const d = (this.obstacleM - t.m) * t.dir;
        if (d > 0 && d < 700) { cap = Math.min(cap, Math.sqrt(2 * 1.2 * Math.max(0, d - 15))); eb = true; }
      }
      // standing at a red (not at a platform, not broken down): what the
      // dispatcher game scores
      if (t.v < 0.3 && cap < 0.5) this.late.wait = (this.late.wait || 0) + dt;
      const a = t.v < cap ? 0.8 : eb ? -1.3 : -1.1;
      t.v = Math.max(0, t.v + a * dt);
      if (!eb || a > 0) t.v = Math.min(cap, t.v);
      t.m += t.dir * t.v * dt;
      if (next) {
        const d = (next[0] * 1000 - t.m) * t.dir;
        if (d < 16 && (t.v < 1.6 || !next[3])) {
          if (next[3]) { t.v = 0; t.m = next[0] * 1000; t.dwell = 22; }
          t.callIdx++;
        } else if (d < -60) { t.callIdx++; }
      }
    }
    // A service that has made its last call is finished: it goes to the
    // sidings. It used to stand at the Nyugati buffers for ever — the signal
    // before it at danger, so it never ran off the end — and since nothing
    // may spawn within 420 m of another train, the next departure from
    // Nyugati was silently dropped, all day.
    const lo = this.route.m0 - 600, hi = this.route.m1 + 600;
    this.trains = this.trains.filter(t =>
      t === playerTrain || (t.m > lo && t.m < hi
        && !(t.calls && t.callIdx >= t.calls.length && t.dwell <= 0)));
  }
}

// ------------------------------------------------------------ road traffic
//
// The booms have been dropping since the crossing pass and protecting nothing.
// This puts vehicles on the OSM road ways near the line and makes them stop at
// a closed crossing, queue behind each other, and go again when it lifts.
//
// Vehicles live on a road way parameterised by arc length, which makes all of
// it one-dimensional: following the vehicle in front, stopping short of a
// gate, and rejoining are the same comparison of two distances along the way.
// Where a way crosses the railway is worked out once at load.

// `cls` is the widest road class the type belongs on — 0 is 11 m of main
// road and 6 is a 3.2 m track. A bus does not use a farm track and a lorry
// is rare on a village street, which is most of what "not always on the
// road" turned out to mean.
const VEH = [
  { len: 4.55, wid: 1.80, hi: 1.50, kind: "car", v: 16.0, cls: 6, w: 24, mass: 1.5 },
  { len: 3.95, wid: 1.72, hi: 1.46, kind: "hatchback", v: 15.0, cls: 6, w: 26, mass: 1.3 },
  { len: 4.65, wid: 1.88, hi: 1.72, kind: "suv", v: 15.5, cls: 6, w: 20, mass: 2.0 },
  { len: 4.45, wid: 1.86, hi: 1.28, kind: "sports", v: 19.0, cls: 4, w: 10, mass: 1.4 },
  { len: 3.30, wid: 1.55, hi: 1.44, kind: "small", v: 13.5, cls: 6, w: 16, mass: 1.1 },
  { len: 5.40, wid: 2.00, hi: 2.55, kind: "van", v: 13.0, cls: 5, w: 12, mass: 2.4 },
  { len: 12.0, wid: 2.55, hi: 3.15, kind: "bus", v: 12.0, cls: 3, w: 6, mass: 14.0 },
  { len: 17.8, wid: 2.55, hi: 3.18, kind: "bus_artic", v: 11.2, cls: 2, w: 5, mass: 22.0 },
  { len: 16.5, wid: 2.55, hi: 3.90, kind: "lorry", v: 11.5, cls: 2, w: 4, mass: 24.0 },
  { len: 2.10, wid: 0.75, hi: 1.55, kind: "biker", v: 16.5, cls: 6, w: 10, mass: 0.30 },
  { len: 1.82, wid: 0.56, hi: 1.68, kind: "bike", v: 5.4, cls: 6, w: 10, mass: 0.14 },
  { len: 1.22, wid: 0.46, hi: 1.58, kind: "scooter", v: 6.4, cls: 6, w: 9, mass: 0.12 },
];
// class index → carriageway width, matching what bake_context.py wrote
const ROAD_W = [11.0, 8.5, 7.5, 6.5, 5.5, 3.6, 3.2];

function pickVehicle(cls) {
  let total = 0;
  for (const t of VEH) if (cls <= t.cls) total += t.w;
  let r = Math.random() * total;
  for (const t of VEH) {
    if (cls > t.cls) continue;
    r -= t.w;
    if (r <= 0) return t;
  }
  return VEH[0];
}
const CAR_COLS = [
  [0.84, 0.85, 0.87],   // Metallic Silver (~35% of Hungarian passenger fleet)
  [0.93, 0.94, 0.95],   // Alpine White (~25%)
  [0.14, 0.24, 0.45],   // Deep Navy Blue (~15%)
  [0.74, 0.16, 0.14],   // Crimson / Cherry Red (~10%)
  [0.92, 0.83, 0.42],   // Pastel Yellow (Budapest taxi / regional brights)
  [0.34, 0.35, 0.38],   // Graphite Grey Metallic
  [0.48, 0.64, 0.78],   // Light Sky Blue
  [0.86, 0.85, 0.80],   // Warm Pearl / Sand
];

export class RoadTraffic {
  /** ways: [{cls, pts}] in metres east/north. crossings: the barrier list.
   *  trackAt(m) gives the down line's [east, north, elev] at a chainage. */
  constructor(ways, crossings, trackAt, demAt, cap = 900) {
    this.demAt = demAt;
    this.cap = cap;
    this.ways = [];
    this.vehicles = [];
    // only roads a vehicle could plausibly be on, and long enough to drive
    for (const w of ways) {
      // (main roads keep their short, two-point pieces: see addWays)
      if (w.cls > 5 || w.tram || (w.src && (w.src.railway === "tram" || w.src.tram === "yes")) || w.pts.length < (w.cls <= 3 ? 2 : 3)) continue;
      const cum = [0];
      for (let i = 1; i < w.pts.length; i++)
        cum.push(cum[i - 1] + Math.hypot(w.pts[i][0] - w.pts[i - 1][0],
          w.pts[i][1] - w.pts[i - 1][1]));
      if (cum[cum.length - 1] < (w.cls <= 3 ? 2.0 : 35)) continue;
      // lanes per direction: a one-way street's lanes all run one way
      const lanes = w.lanes || (w.cls <= 2 ? 2 : 1);
      const lpd = w.oneway ? lanes : Math.max(1, Math.floor(lanes / 2));
      const hw = Math.max(ROAD_W[w.cls] || 6, (w.lanes || 0) * 3.25) * 0.5;
      const endNearTileEdge = [RoadTraffic.nearTileEdge(w.pts[0]), RoadTraffic.nearTileEdge(w.pts[w.pts.length - 1])];
      this.ways.push({
        pts: w.pts, cum, len: cum[cum.length - 1], cls: w.cls, bridge: w.bridge, src: w,
        gates: [], lanes, lpd, oneway: !!w.oneway, hw, endNearTileEdge,
        cityTile: false
      });
    }
    // where each way meets a crossing that actually has a barrier
    this.gates = [];
    for (let ci = 0; ci < crossings.length; ci++) {
      const x = crossings[ci];
      if (!x.barrier || x.barrier === "no") continue;
      const p = trackAt(x.m);
      for (let wi = 0; wi < this.ways.length; wi++) {
        const w = this.ways[wi];
        // Closest approach to each SEGMENT, not to each vertex. A straight
        // road crossing a railway usually has no vertex anywhere near the
        // crossing, so matching vertices found almost nothing.
        let bestS = -1, bestD = 13;
        for (let i = 1; i < w.pts.length; i++) {
          const a = w.pts[i - 1], b = w.pts[i];
          const ex = b[0] - a[0], ez = b[1] - a[1];
          const ll = ex * ex + ez * ez;
          if (ll < 1e-6) continue;
          let u = ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / ll;
          u = Math.max(0, Math.min(1, u));
          const qx = a[0] + ex * u, qz = a[1] + ez * u;
          const d = Math.hypot(qx - p[0], qz - p[1]);
          if (d < bestD) { bestD = d; bestS = w.cum[i - 1] + u * Math.sqrt(ll); }
        }
        if (bestS >= 0) w.gates.push({ s: bestS, m: x.m, ci });
      }
    }
    for (const w of this.ways) w.gates.sort((a, b) => a.s - b.s);
    this.withGates = this.ways.filter(w => w.gates.length);

    // Junctions. OSM ways that meet share a node, but the bake simplifies
    // every polyline, so the shared vertex is often gone from one side: a
    // side street tees into the middle of a straight segment. So an end is
    // matched to the nearest point on any other way's SEGMENTS within 2.5 m
    // (the same lesson as the level crossings). Segments are bucketed on a
    // 40 m grid. `w.links[0|1]` lists, for the start and end of way w,
    // [way index, arc length along it] where a vehicle can carry on.
    this.cell = 40; this.grid = new Map();
    this.ways.forEach((w, wi) => this.index(wi));
    for (let wi = 0; wi < this.ways.length; wi++) this.link(wi);
  }
  gk(i, j) { return i * 100003 + j; }
  index(wi) {
    const w = this.ways[wi], cell = this.cell;
    for (let k = 1; k < w.pts.length; k++) {
      const a = w.pts[k - 1], b = w.pts[k];
      const i0 = Math.floor(Math.min(a[0], b[0]) / cell), i1 = Math.floor(Math.max(a[0], b[0]) / cell);
      const j0 = Math.floor(Math.min(a[1], b[1]) / cell), j1 = Math.floor(Math.max(a[1], b[1]) / cell);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const kk = this.gk(i, j);
        if (!this.grid.has(kk)) this.grid.set(kk, []);
        this.grid.get(kk).push([wi, k]);
      }
    }
  }
  static nearTileEdge(p) {
    const rx = Math.abs(p[0] - Math.round(p[0] / 1000) * 1000);
    const ry = Math.abs(p[1] - Math.round(p[1] / 1000) * 1000);
    return rx <= 18 || ry <= 18;
  }

  sampleSeg(w, s) {
    const pts = w.pts, cum = w.cum;
    const sc = Math.max(0, Math.min(w.len, s));
    let lo = 0, hi = pts.length - 2;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (cum[m] <= sc) lo = m; else hi = m - 1;
    }
    let i = lo;
    let d = cum[i + 1] - cum[i];
    if (d < 1e-6) {
      for (let k = i; k < pts.length - 1; k++) {
        if (cum[k + 1] - cum[k] >= 1e-6) { i = k; d = cum[k + 1] - cum[k]; break; }
      }
      if (d < 1e-6) {
        for (let k = i - 1; k >= 0; k--) {
          if (cum[k + 1] - cum[k] >= 1e-6) { i = k; d = cum[k + 1] - cum[k]; break; }
        }
      }
    }
    const u = d >= 1e-6 ? Math.max(0, Math.min(1, (sc - cum[i]) / d)) : 0;
    const ax = pts[i][0], ay = pts[i][1], bx = pts[i + 1][0], by = pts[i + 1][1];
    const ex = bx - ax, ey = by - ay, el = Math.hypot(ex, ey);
    return {
      i, u,
      x: ax + ex * u,
      y: ay + ey * u,
      tx: el >= 1e-6 ? ex / el : 1,
      ty: el >= 1e-6 ? ey / el : 0,
    };
  }

  link(wi) {
    const w = this.ways[wi], cell = this.cell;
    w.links = [0, w.pts.length - 1].map((k, endIdx) => {
      const p = w.pts[k], best = new Map();
      const allowWide = (w.endNearTileEdge ? w.endNearTileEdge[endIdx] : RoadTraffic.nearTileEdge(p)) || w.cls <= 2;
      const wSeg = this.sampleSeg(w, endIdx ? w.len : 0);
      const wx = endIdx ? wSeg.tx : -wSeg.tx;
      const wz = endIdx ? wSeg.ty : -wSeg.ty;
      const gx = Math.floor(p[0] / cell), gy = Math.floor(p[1] / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const cand = this.grid.get(this.gk(gx + dx, gy + dy)) || [];
        for (const [wj, kj] of cand) {
          if (wj === wi) continue;
          const u = this.ways[wj], a = u.pts[kj - 1], b = u.pts[kj];
          const ex = b[0] - a[0], ez = b[1] - a[1], ll = ex * ex + ez * ez;
          if (ll < 1e-6) continue;
          const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / ll));
          const d = Math.hypot(a[0] + ex * t - p[0], a[1] + ez * t - p[1]);
          let ok = d < 3.5;
          if (!ok && allowWide && d < 6.5) {
            const segLen = Math.sqrt(ll);
            const dot = (wx * ex + wz * ez) / segLen;
            ok = (w.oneway && !endIdx && u.oneway) ? dot < -0.7 : (u.oneway ? dot > 0.7 : Math.abs(dot) > 0.7);
          }
          if (ok && (!best.has(wj) || d < best.get(wj)[1]))
            best.set(wj, [u.cum[kj - 1] + t * Math.sqrt(ll), d, kj]);
        }
      }
      return [...best].map(([wj, [sAt, , kj]]) => [wj, sAt, kj]);
    });
  }
  /** Roads arriving later (the city tiles): indexed, linked, and the ways
   *  already there whose ends touch them re-linked, so traffic flows from
   *  the line's streets into the city's. Ways are never removed — a dropped
   *  tile's streets simply stop being drawn; vehicles there are culled. */
  addWays(ways, owner = null) {
    // a tile that comes back revives its own entries: the indices stay put
    // (vehicles and junction links hold them), so the array stops growing
    this.owned = this.owned || new Map();
    if (owner && this.owned.has(owner)) {
      const ids = this.owned.get(owner), ownSet = new Set(ids), touched = new Set();
      for (const wi of ids) { this.ways[wi].dead = false; this.index(wi); }
      for (const wi of ids) {
        this.link(wi);
        for (const p of this.ways[wi].pts) {
          const gx = Math.floor(p[0] / this.cell), gy = Math.floor(p[1] / this.cell);
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++)
            for (const [wj] of this.grid.get(this.gk(gx + dx, gy + dy)) || [])
              if (!ownSet.has(wj) && !this.ways[wj].dead) touched.add(wj);
        }
      }
      for (const wj of touched) this.link(wj);
      return;
    }
    const first = this.ways.length;
    for (const w of ways) {
      if (w.cls > 5 || w.tram || (w.src && (w.src.railway === "tram" || w.src.tram === "yes")) || w.pts.length < 2) continue;
      const cum = [0];
      for (let i = 1; i < w.pts.length; i++)
        cum.push(cum[i - 1] + Math.hypot(w.pts[i][0] - w.pts[i - 1][0], w.pts[i][1] - w.pts[i - 1][1]));
      // (a main road keeps its short pieces: OSM cuts the Nagykörút into
      // dozens between Oktogon and Blaha, and dropping those under 40 m left
      // the boulevard with no through traffic: owner, Oct 2026)
      if (cum[cum.length - 1] < (w.cls <= 3 ? 2.0 : 35)) continue;
      const lanes = w.lanes || (w.cls <= 2 ? 2 : 1);
      const lpd = w.oneway ? lanes : Math.max(1, Math.floor(lanes / 2));
      const hw = Math.max(ROAD_W[w.cls] || 6, (w.lanes || 0) * 3.25) * 0.5;
      const endNearTileEdge = [RoadTraffic.nearTileEdge(w.pts[0]), RoadTraffic.nearTileEdge(w.pts[w.pts.length - 1])];
      this.ways.push({
        pts: w.pts, cum, len: cum[cum.length - 1], cls: w.cls, bridge: w.bridge, src: w,
        gates: [], lanes, lpd, oneway: !!w.oneway, hw, endNearTileEdge,
        cityTile: Boolean(owner)
      });
    }
    const touched = new Set();
    for (let wi = first; wi < this.ways.length; wi++) {
      this.index(wi);
      for (const p of this.ways[wi].pts) {
        const gx = Math.floor(p[0] / this.cell), gy = Math.floor(p[1] / this.cell);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++)
          for (const [wj] of this.grid.get(this.gk(gx + dx, gy + dy)) || [])
            if (wj < first && !this.ways[wj].dead) touched.add(wj);
      }
    }
    for (let wi = first; wi < this.ways.length; wi++) this.link(wi);
    for (const wj of touched) this.link(wj);
    if (this.lightGrid) for (let wi = first; wi < this.ways.length; wi++) this.lightWay(this.ways[wi]);
    if (owner) this.owned.set(owner, Array.from({ length: this.ways.length - first }, (_, i) => first + i));
  }
  /** Traffic signals (tools/bake_traffic_lights.py): junctions as {x, n, r}.
   *  Each runs one 64 s cycle, offset by its index: the roads running more
   *  north-south get green, then amber, all red, then the east-west ones.
   *  A way through a junction's circle gets a stop line where it enters. */
  setLights(list) {
    this.lights = list; this.clock = this.clock || 0;
    this.lightGrid = new Map();
    list.forEach((L, li) => {
      const c = 96, x0 = Math.floor((L.x - L.r) / c), x1 = Math.floor((L.x + L.r) / c),
        y0 = Math.floor((L.n - L.r) / c), y1 = Math.floor((L.n + L.r) / c);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const k = x * 100003 + y; let a = this.lightGrid.get(k); if (!a) this.lightGrid.set(k, a = []); a.push(li);
      }
    });
    for (const w of this.ways) this.lightWay(w);
  }
  lightWay(w) {
    w.tl = null;
    if (!this.lightGrid || w.dead) return;
    const found = new Map();                 // junction -> [sIn, sOut, heading x, y at entry]
    for (let i = 0; i + 1 < w.pts.length; i++) {
      const a = w.pts[i], b = w.pts[i + 1], L = w.cum[i + 1] - w.cum[i];
      const n = Math.max(1, Math.ceil(L / 6));
      for (let k = 0; k <= n; k++) {
        const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n, sAt = w.cum[i] + L * k / n;
        for (const li of this.lightGrid.get(Math.floor(x / 96) * 100003 + Math.floor(y / 96)) || []) {
          const J = this.lights[li];
          if (Math.hypot(x - J.x, y - J.n) > J.r) continue;
          const f = found.get(li);
          if (!f) found.set(li, [sAt, sAt, b[0] - a[0], b[1] - a[1], x, y, x, y, b[0] - a[0], b[1] - a[1]]);
          else { f[1] = sAt; f[6] = x; f[7] = y; f[8] = b[0] - a[0]; f[9] = b[1] - a[1]; }
        }
      }
    }
    if (!found.size) return;
    w.tl = [];
    for (const [li, [sIn, sOut, hx, hy, ex, ey, lx, ly, kx, ky]] of found) {
      // a way that only starts or ends inside the junction still has its line
      const axis = Math.abs(hx) > Math.abs(hy) ? 1 : 0;
      w.tl.push({ li, sIn, sOut, axis });
      // a pole at the kerb by each stop line, on the right of the traffic
      // it faces (up to eight a junction, none within 5 m of another)
      const J = this.lights[li], poles = J.poles || (J.poles = []);
      const add = (x, y, dx, dy, side) => {
        const L = Math.hypot(dx, dy) || 1, px = x + dy / L * side * (w.hw + 1.2), py = y - dx / L * side * (w.hw + 1.2);
        if (typeof window !== "undefined" && typeof window.__onRoadCarriageway === "function" && window.__onRoadCarriageway(px, py, 0.4)) return;
        if (poles.length < 8 && !poles.some(q => Math.hypot(q.x - px, q.n - py) < 5)) poles.push({ x: px, n: py });
      };
      if (sIn > 3) add(ex, ey, hx, hy, 1);
      if (!w.oneway && sOut < w.len - 3) add(lx, ly, kx, ky, -1);
    }
  }
  /** 0 red, 1 amber, 2 green for the roads of one axis at a junction. */
  lightState(li, axis) {
    const t = (((this.clock || 0) + li * 17.3) % 64 + 64) % 64, u = axis ? (t + 32) % 64 : t;
    return u < 26 ? 2 : u < 29 ? 1 : 0;
  }
  /** A tile unloaded: its ways leave the grid (so nothing links or spawns
   *  onto them) and the vehicles on them go; the entries wait, dead, in case
   *  the tile comes back. */
  removeOwner(owner) {
    const ids = this.owned && this.owned.get(owner);
    if (!ids) return;
    const gone = new Set(ids);
    for (const wi of ids) {
      const w = this.ways[wi], cell = this.cell;
      w.dead = true;
      for (let k = 1; k < w.pts.length; k++) {
        const a = w.pts[k - 1], b = w.pts[k];
        const i0 = Math.floor(Math.min(a[0], b[0]) / cell), i1 = Math.floor(Math.max(a[0], b[0]) / cell);
        const j0 = Math.floor(Math.min(a[1], b[1]) / cell), j1 = Math.floor(Math.max(a[1], b[1]) / cell);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          const kk = this.gk(i, j), L = this.grid.get(kk);
          if (!L) continue;
          const keep = L.filter(e => e[0] !== wi);
          if (keep.length) this.grid.set(kk, keep); else this.grid.delete(kk);
        }
      }
    }
    for (let i = this.vehicles.length - 1; i >= 0; i--) if (gone.has(this.vehicles[i].wi)) this.vehicles.splice(i, 1);
  }

  /** A vehicle has reached an end of its way: carry on into a joining way,
   *  weighted towards the bigger road and away from turning back the way it
   *  came, or turn round only if the end is a genuine dead end. */
  turnAtEnd(v, atEnd) {
    const w = this.ways[v.wi];
    const opts = w.links[atEnd ? 1 : 0];
    const choices = [];
    // (the next piece of the same big road is by far the likeliest: a car
    // on Váci út stays on Váci út, it does not dive into a car park)
    const CW = [10, 9, 6, 3, 0.9, 0.08, 0.02];
    const wSeg = this.sampleSeg(w, atEnd ? w.len : 0);
    const wNx = atEnd ? wSeg.tx : -wSeg.tx;
    const wNz = atEnd ? wSeg.ty : -wSeg.ty;
    for (const [wj, sAt] of opts) {
      if (wj === v.wi) continue;                   // do not immediately reverse down the same way
      const u = this.ways[wj];
      if (u.dead || u.len < 0.2) continue;         // its tile has gone or degenerate
      if (u.cls > v.type.cls) continue;            // a bus does not take a farm track
      const base = (CW[u.cls] || 0.02) * (u.cls === w.cls ? 3.0 : 1.0);
      const uSeg = this.sampleSeg(u, sAt);
      const uNx = uSeg.tx, uNz = uSeg.ty;
      const eps = Math.min(1.0, u.len * 0.25);
      if (sAt < u.len - eps) {
        const dot = wNx * uNx + wNz * uNz;
        if (dot > -0.5) choices.push({ wj, s: sAt, dir: 1, w: base * (dot + 1.2) });
      }
      if (sAt > eps && !u.oneway) {
        const dot = -(wNx * uNx + wNz * uNz);
        if (dot > -0.5) choices.push({ wj, s: sAt, dir: -1, w: base * (dot + 1.2) });
      }
    }
    if (!choices.length) {                          // dead end
      // Most ends without a junction are not cul-de-sacs: the bake cut the
      // road off (about 60% of way ends). A U-turn at every one looked silly
      // (the owner: let them "continue on false terrain until either getting
      // back on road or timing out"). So most carry on straight over the
      // ground and look for a road that lines up; the rest turn round.
      // (only on through roads: a residential or service road that stops is
      // usually a real cul-de-sac, and a third of all traffic ended up in fields)
      // Only when there is a road to reach: one lining up within 70 m ahead
      // (a gap in the mapped network). Where the bake simply cut the road
      // off, there is nothing to find, and a car heading into the fields for
      // eight seconds is worse than a U-turn.
      const q = this.place(v);
      if (w.cls <= 4 && this.roadAhead(q, v.wi, v.type.cls)) {
        v.free = { x: q.x, z: q.z, fx: q.fx, fz: q.fz, t: 0, look: 0 };
        v.v = Math.max(5, Math.min(v.v, 11));
        return;
      }
      if (w.oneway) { v.gone = true; return; }
      v.dir = -v.dir; v.s = atEnd ? w.len : 0;
      v.waitTurn = 0; v.turnWaitTotal = 0; delete v._turnAtEnd;
      return;
    }
    const freeChoices = [];
    for (const o of choices) {
      const cu = this.ways[o.wj];
      const stepIn = Math.min(0.5, cu.len * 0.2);
      const sTarget = Math.max(0, Math.min(cu.len, o.s + o.dir * stepIn));
      const tp = this.place({ wi: o.wj, s: sTarget, dir: o.dir, lane: 1 });
      if (this.hasClearance(v, o.wj, sTarget, o.dir, tp)) {
        freeChoices.push({ o, sTarget, tp });
      }
    }
    if (!freeChoices.length) {
      if ((v.turnWaitTotal || 0) > 5.0 && !v._atRailGate) {
        v.gone = true;
        return;
      }
      // Wait cleanly at the stop line instead of piling on top of a turning vehicle
      v.s = atEnd ? Math.max(0, w.len - 0.5) : Math.min(w.len, 0.5);
      v.v = 0;
      v.waitTurn = 0.25;
      v._turnAtEnd = atEnd;
      return;
    }
    let r = Math.random() * freeChoices.reduce((a, x) => a + x.o.w, 0);
    let pick = freeChoices[freeChoices.length - 1];
    for (const x of freeChoices) { r -= x.o.w; if (r <= 0) { pick = x; break; } }
    const c = pick.o;
    v.wi = c.wj; v.s = pick.sTarget; v.dir = c.dir;
    v.waitTurn = 0; v.turnWaitTotal = 0; v.stuck = 0;
    delete v._turnAtEnd;
    if (this.trackPos) this.trackPos(v, pick.tp); else v._pos = pick.tp;
    v.v = Math.min(v.v, 6);                          // slow for the turn
  }

  /**
   * Vehicles are streamed around the camera rather than scattered over every
   * way in range. The first version picked a way, then a random point along
   * the whole of it, so on a five-kilometre road almost every vehicle landed
   * somewhere you could not see and the visible stretch stayed empty.
   *
   * Now each way is reduced to its closest point to the camera, and a vehicle
   * is placed within a band around that point. Anything that drifts outside
   * the radius is recycled rather than tracked — there is no reason to
   * simulate a bus forty kilometres away, and a bicycle that leaves the view
   * and never comes back is exactly as lifelike as one that does.
   */
  populate(cx, cz, radius) {
    const near = [];
    for (let wi = 0; wi < this.ways.length; wi++) {
      const w = this.ways[wi];
      if (w.dead) continue;
      // closest approach of this way to the camera, and where along it
      let bd = 1e12, bs = 0;
      const stride = Math.max(1, (w.pts.length / 24) | 0);
      for (let i = 0; i < w.pts.length; i += stride) {
        const d = Math.hypot(w.pts[i][0] - cx, w.pts[i][1] - cz);
        if (d < bd) { bd = d; bs = w.cum[i]; }
      }
      if (bd < radius) near.push({ wi, s: bs, d: bd });
    }
    if (!near.length) { this.vehicles.length = 0; return; }
    // A road's share of the traffic is not one vehicle per way. The 12 that
    // runs beside the line carries far more than the cul-de-sac behind the
    // church, and picking a way uniformly gave them the same — which is why
    // the main road read as empty while the side streets had cars on them.
    // Weight by class, and by how much of the way is actually near you.
    // 0 motorway/trunk · 1 primary · 2 secondary · 3 tertiary
    // 4 unclassified/residential · 5 service. A village has forty residential
    // ways and two primaries, so a gentle weighting still leaves the main
    // road empty and every back lane busy; it has to be steep.
    //
    // It is vehicles per kilometre of road, not per way: in the city a
    // boulevard is a string of short ways and there are thousands of side
    // streets and service lanes, so even a steep per-way weight left most
    // cars on the back streets and car-park aisles while Váci út stood
    // empty. The weight is now the length of road near you times how many
    // vehicles a kilometre of that class carries.
    const PER_KM = [48, 44, 28, 12, 1.4, 0.10, 0];
    let wTotal = 0, perKm = 0;
    for (const o of near) {
      const w = this.ways[o.wi];
      perKm += (PER_KM[w.cls] || 0.05) * Math.min(w.len, 1040) / 1000;
      const lanes = Math.max(1, Math.min(4, w.lanes || 1));
      o.weight = (PER_KM[w.cls] || 0.05)
        * Math.min(w.len, 1040) / 1000
        * (0.6 + 0.4 * lanes)
        * (w.gates.length ? 2.0 : 1)
        * (1.4 - Math.min(1.0, o.d / radius));   // nearer roads first
      wTotal += o.weight;
    }
    const pickWay = () => {
      let r = Math.random() * wTotal;
      for (const o of near) { r -= o.weight; if (r <= 0) return o; }
      return near[near.length - 1];
    };
    const byWay = new Map(near.map(o => [o.wi, o]));
    // drop anything that has wandered out of range or off a way we dropped;
    // when saturated near cap, tighten the keep radius so local streets around
    // the camera always have budget to spawn after fast teleports/tile loads
    const keepR = this.vehicles.length > this.cap * 0.7 ? Math.min(radius * 0.85, 950) : radius * 1.35;
    this.vehicles = this.vehicles.filter(v => {
      if (v.blast) return Math.hypot(v.blast.x - cx, v.blast.z - cz) < radius * 1.5;
      if (v.free) return Math.hypot(v.free.x - cx, v.free.z - cz) < keepR;
      const w = this.ways[v.wi];
      if (!w || w.dead) return false;
      const p = this.place(v);
      return Math.hypot(p.x - cx, p.z - cz) < keepR;
    });
    // roads with a crossing on them are the interesting ones and there are
    // only a couple, so they get a share out of proportion to their number
    const want = Math.min(this.cap, Math.round(55 + perKm * 5.0));
    const placedXZ = this.vehicles.map(u => { const p = this.place(u); return [p.x, p.z, u.type.len]; });
    let guard = 0;
    while (this.vehicles.length < want && guard++ < 3000) {
      const o = pickWay();
      const w = this.ways[o.wi];
      // uniform along shorter ways/segments so short boulevard pieces near endpoints never fail half their spawns
      const band = Math.min(520, w.len * 0.5);
      const s = w.len < 360 ? Math.random() * w.len : o.s + (Math.random() * 2 - 1) * band;
      if (s < 0 || s > w.len) continue;
      // When in cab view or outside train, keep the distance; in city foot/car/hero/fly mode allow nearby street traffic
      const pCand = this.posOnWay(w, s);
      const minDist = this.closeTraffic ? 14 : 90;
      if (pCand && Math.hypot(pCand[0] - cx, pCand[1] - cz) < minDist) continue;
      // Do not spawn directly on top of active obstacles (trams, player car)
      if (this.obstacles && this.obstacles.length && pCand) {
        if (this.obstacles.some(o => Math.hypot(o.x - pCand[0], o.n - pCand[1]) < 14)) continue;
      }
      // room for it: generous gap so cars never spawn on top of each other (even across intersections)
      const onWay = this.vehicles.filter(u => u.wi === o.wi);
      if (onWay.length >= Math.max(1, w.len / 18)) continue;
      if (onWay.some(u => Math.abs(u.s - s) < 18)) continue;
      const type = pickVehicle(w.cls);
      if (pCand && placedXZ.some(q => {
        const minGap = (type.len + q[2]) * 0.5 + 4.5;
        return (q[0] - pCand[0]) ** 2 + (q[1] - pCand[1]) ** 2 < minGap * minGap;
      })) continue;
      if (pCand) placedXZ.push([pCand[0], pCand[1], type.len]);
      this.vehicles.push({
        wi: o.wi, s, dir: w.oneway || Math.random() < 0.5 ? 1 : -1,
        v: type.v * (0.7 + Math.random() * 0.3), type,
        col: CAR_COLS[(Math.random() * CAR_COLS.length) | 0],
        want: type.v * (0.75 + Math.random() * 0.45),
      });
    }
  }

  posOnWay(w, s) {
    let i = 1;
    while (i < w.cum.length - 1 && w.cum[i] < s) i++;
    const s0 = w.cum[i - 1], s1 = w.cum[i];
    const u = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
    const a = w.pts[i - 1], b = w.pts[i];
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  }

  /** closed: a Set of crossing indices whose booms are down.
   *
   *  Each way is one-dimensional, so a vehicle's world is two lists: the
   *  vehicles going its way, sorted by arc length, and the ones coming
   *  towards it. Following means looking up the next one in its own list.
   *  The first version looked only at the adjacent vehicle in one combined
   *  list and skipped it if it was oncoming, so a car with an oncoming one
   *  between it and the car ahead drove straight through the car ahead.
   *
   *  Overtaking. On a road wide enough for two lanes (see `place`), a vehicle
   *  held up by a slower one pulls into the other lane when the oncoming lane
   *  is clear for as far as the pass needs, goes by, and pulls back in once
   *  it has a car length and a gap in hand. If something appears the other
   *  way it gives up and drops back. Not near a closed crossing, and never a
   *  bus or lorry. `v.lane` is the lateral position, 1 in its own lane and
   *  -1 in the other, eased so the move across is visible.
   */
  /** A vehicle off the end of its road: straight on over the ground, and
   *  every 0.4 s a look for a road within 6 m running within 40° of its
   *  heading, which it joins. After 8 s it gives up and goes. */
  roadAhead(q, notWi, maxCls) {
    for (let d = 10; d <= 70; d += 10) {
      const x = q.x + q.fx * d, z = q.z + q.fz * d;
      for (const [wj, k] of this.grid.get(this.gk(Math.floor(x / this.cell), Math.floor(z / this.cell))) || []) {
        const u = this.ways[wj];
        if (wj === notWi || u.dead || u.cls > maxCls) continue;
        const a = u.pts[k - 1], b = u.pts[k], ex = b[0] - a[0], ez = b[1] - a[1], ll = Math.hypot(ex, ez);
        if (ll < 1 || Math.abs((ex * q.fx + ez * q.fz) / ll) < 0.77) continue;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ll * ll)));
        if (Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z) < 8) return true;
      }
    }
    return false;
  }
  /** true when two ways share the same vertical level (not separated by a bridge deck or underpass) */
  sameLevel(w, vp, uw, up) {
    if (!w || !uw || (w.bridge || 0) === (uw.bridge || 0)) return true;
    const wayY = (ww, p) => {
      if (ww.bridge === 3 && ww.src && ww.src.floorAt) return ww.src.floorAt(p.x, p.z);
      if (ww.bridge && ww.src && ww.src.deckAt) return ww.src.deckAt(p.x, p.z) + 0.05;
      return this.surfaceAt ? this.surfaceAt(p.x, p.z) : null;
    };
    const y1 = wayY(w, vp), y2 = wayY(uw, up);
    if (y1 != null && y2 != null && isFinite(y1) && isFinite(y2)) {
      return Math.abs(y1 - y2) <= 2.2;
    }
    return (w.bridge === 3) === (uw.bridge === 3);
  }
  /** 1D arc-length and 2D world clearance before placing v onto target way wj at (sTarget, dir, tp) */
  hasClearance(v, wj, sTarget, dir, tp) {
    const ow = this.ways[wj];
    const checkVeh = (u) => {
      if (u === v || u.blast || u.gone) return true;
      const up = u._pos || this.place(u);
      if (!v.free && !u.free && u.wi === v.wi && u.dir === v.dir && (v.s - u.s) * v.dir > 0.1) {
        return true;
      }
      const sameOppLane = !u.free && u.wi === wj && !ow.oneway && ow.lanes > 1 && u.dir !== dir;
      if (!u.free && u.wi === wj && !sameOppLane) {
        if (Math.abs(u.s - sTarget) < (v.type.len + u.type.len) * 0.5 + 4.5) return false;
      }
      const uw = u.free ? null : this.ways[u.wi];
      if (!this.sameLevel(ow, tp, uw, up)) return true;
      const ddx = up.x - tp.x, ddz = up.z - tp.z;
      const dist2D = Math.hypot(ddx, ddz);
      if (dist2D < (v.type.len + u.type.len) * 0.5 + 3.0) {
        const dot = tp.fx * up.fx + tp.fz * up.fz;
        const side = Math.abs(ddx * tp.fz - ddz * tp.fx);
        if (dot < -0.75 && side > (v.type.wid + u.type.wid) * 0.42) return true;
        if (!u.free && u.wi !== wj && (u.waitTurn > 0 || u._turningPending) && u.wi > v.wi) return true;
        return false;
      }
      return true;
    };
    if (this._posGrid) {
      const pgCell = 12;
      const cx = Math.floor(tp.x / pgCell), cz = Math.floor(tp.z / pgCell);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
        const bucket = this._posGrid.get(this.gk(cx + dx, cz + dz));
        if (!bucket) continue;
        for (const u of bucket) if (!checkVeh(u)) return false;
      }
      return true;
    }
    for (const u of this.vehicles) if (!checkVeh(u)) return false;
    return true;
  }
  stepFree(v, dt) {
    const f = v.free;
    f.t += dt; f.x += f.fx * v.v * dt; f.z += f.fz * v.v * dt;
    if ((v.waitFree && f.t > 5) || f.t > 8) { v.gone = true; return; }
    if ((f.look -= dt) > 0) return;
    f.look = 0.4;
    const cell = this.cell, cand = this.grid.get(this.gk(Math.floor(f.x / cell), Math.floor(f.z / cell))) || [];
    for (const [wj, k] of cand) {
      const u = this.ways[wj];
      if (u.dead || u.cls > v.type.cls || (wj === v.wi && f.t < 3)) continue;
      const a = u.pts[k - 1], b = u.pts[k];
      const ex = b[0] - a[0], ez = b[1] - a[1], ll = Math.hypot(ex, ez);
      if (ll < 1) continue;
      const t = Math.max(0, Math.min(1, ((f.x - a[0]) * ex + (f.z - a[1]) * ez) / (ll * ll)));
      if (Math.hypot(a[0] + ex * t - f.x, a[1] + ez * t - f.z) > 6) continue;
      const c = (ex * f.fx + ez * f.fz) / ll;
      if (Math.abs(c) < 0.77) continue;                   // more than 40° off
      const dir = c > 0 ? 1 : -1;
      if (u.oneway && dir < 0) continue;
      const sTarget = u.cum[k - 1] + t * ll;
      const tp = this.place({ wi: wj, s: sTarget, dir, lane: 1 });
      if (!this.hasClearance(v, wj, sTarget, dir, tp)) {
        if (f.t > 5) { v.gone = true; return; }
        v.waitFree = true; v.v = 0;
        return;
      }
      v.wi = wj; v.s = sTarget; v.dir = dir; v.free = null; v.waitFree = false; v.lane = 1;
      v.waitTurn = 0; v.turnWaitTotal = 0; v.stuck = 0;
      delete v._turnAtEnd;
      if (this.trackPos) this.trackPos(v, tp); else v._pos = tp;
      return;
    }
    if (v.waitFree) { v.waitFree = false; v.v = Math.max(5, Math.min(v.want || 8, 11)); }
  }
  step(dt, closed) {
    this.clock = (this.clock || 0) + dt;
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v.blast) {
        const b = v.blast;
        b.vy -= 26 * dt;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.y += b.vy * dt;
        b.rot += b.spin * dt;
        b.life -= dt;
        const gy = (this.surfaceAt ? this.surfaceAt(b.x, b.z) : (this.demAt ? this.demAt(b.x, b.z) : 100)) + 0.35
          + (this.craterDip ? this.craterDip(b.x, b.z) : 0);
        if (b.y <= gy) {
          b.y = gy;
          b.vy = Math.abs(b.vy) * 0.32;
          b.vx *= 0.65;
          b.vz *= 0.65;
          b.spin *= 0.6;
          if (b.vy < 1.5) { b.vy = 0; b.landed = true; }
        }
        if (b.landed) {                       // skids to a halt and lies there
          const k = Math.max(0, 1 - dt * 2.5);
          b.vx *= k; b.vz *= k; b.spin *= k;
        }
        if (b.rider) {
          const rr = b.rider;
          rr.vy -= 22 * dt;
          rr.x += rr.vx * dt; rr.z += rr.vz * dt; rr.y += rr.vy * dt;
          rr.pitch += rr.spin * dt; rr.roll += rr.spin * 0.7 * dt;
          const ry = (this.surfaceAt ? this.surfaceAt(rr.x, rr.z) : (this.demAt ? this.demAt(rr.x, rr.z) : 100)) + 0.18
            + (this.craterDip ? this.craterDip(rr.x, rr.z) : 0);
          if (rr.y <= ry) {
            rr.y = ry; rr.vy = Math.abs(rr.vy) * 0.34;
            rr.vx *= 0.62; rr.vz *= 0.62; rr.spin *= 0.52;
            if (rr.vy < 1.2) { rr.vy = 0; rr.landed = true; }
          }
          if (rr.landed) {
            const kr = Math.max(0, 1 - dt * 3.0);
            rr.vx *= kr; rr.vz *= kr; rr.spin *= kr;
          }
        }
        // gone once it has lain a while (it used to vanish after 6 s
        // wherever it was, often in the air)
        if (b.life <= -20 && b.landed) this.vehicles.splice(i, 1);
      }
    }
    const turning = [];
    const byWay = new Map();
    const posGrid = new Map();
    const pgCell = 12;
    this._posGrid = posGrid;
    this.trackPos = (v, p) => {
      if (v._pgKey !== undefined) {
        const prev = posGrid.get(v._pgKey);
        if (prev) {
          const idx = prev.indexOf(v);
          if (idx >= 0) prev.splice(idx, 1);
        }
      }
      v._pos = p;
      if (!p || v.blast || v.gone) { v._pgKey = undefined; return; }
      const key = this.gk(Math.floor(p.x / pgCell), Math.floor(p.z / pgCell));
      v._pgKey = key;
      let arr = posGrid.get(key);
      if (!arr) posGrid.set(key, arr = []);
      arr.push(v);
    };
    for (const v of this.vehicles) {
      v._pgKey = undefined;
      if (v.blast || v.gone) continue;
      this.trackPos(v, this.place(v));
    }
    for (const v of this.vehicles) if (v.free && !v.blast && !v.gone) this.stepFree(v, dt);
    for (const v of this.vehicles) {
      if (v.free || v.blast || v.gone) continue;
      if (!byWay.has(v.wi)) byWay.set(v.wi, { up: [], down: [] });
      byWay.get(v.wi)[v.dir > 0 ? "up" : "down"].push(v);
    }
    for (const [wi, g] of byWay) {
      const w = this.ways[wi];
      const twoLane = w.lpd >= 2 || ((w.hw * 2) > 5.2 && w.cls <= 4 && !w.oneway);
      // with a second lane in our own direction a pass needs no gap in the
      // oncoming traffic, and a one-way has none
      const ownLane = w.lpd >= 2;
      g.up.sort((a, b) => a.s - b.s);
      g.down.sort((a, b) => b.s - a.s);      // both lists now run front-to-back reversed
      for (const [same, other] of [[g.up, g.down], [g.down, g.up]]) {
        // Iterate front-to-back so signal-queue state and rear-backup clearance stay consistent
        for (let i = same.length - 1; i >= 0; i--) {
          const v = same[i];
          if (v.lane === undefined) v.lane = 1;
          const fwd = (x) => (x.s - v.s) * v.dir;   // distance ahead along travel
          let cap = v.want;

          let railGateAhead = false, tlAhead = false, gateAhead = false, gateNear = false;
          for (const gt of w.gates) {
            const d = (gt.s - v.s) * v.dir - 7.0;
            if (d > -3 && d < 260) gateNear = true;
            if (!closed.has(gt.ci)) continue;
            if (d < -3 || d > 140) continue;
            cap = Math.min(cap, Math.sqrt(Math.max(0, d) * 2 * 1.9));
            railGateAhead = true;
            gateAhead = true;
          }

          // a red light ahead: brake to its stop line; amber only if there
          // is room to stop; never for one already past the line
          if (w.tl) for (const g of w.tl) {
            const stopDist = (v.dir > 0 ? g.sIn - 1.5 : g.sOut + 1.5);
            const d = (stopDist - v.s) * v.dir;
            if (d < -2 || d > 120) continue;
            const st = this.lightState(g.li, g.axis);
            if (st === 2 || (st === 1 && d < 12)) continue;
            gateNear = true;
            if (d < 35) { tlAhead = true; gateAhead = true; } // Anti-stuck timer never violates red lights!
            if (d <= 0.8) {
              cap = 0;
            } else {
              cap = Math.min(cap, Math.sqrt(Math.max(0, d - 0.8) * 2 * 2.0));
            }
          }

          v._atRailGate = railGateAhead;
          if (v.waitTurn > 0) {
            v._atSignal = Boolean(railGateAhead || tlAhead);
            v.waitTurn -= dt;
            v.turnWaitTotal = (v.turnWaitTotal || 0) + dt;
            v.v = 0;
            if (v.turnWaitTotal > 5.0 && !railGateAhead) { v.gone = true; continue; }
            if (v.waitTurn <= 0) { v._turningPending = true; turning.push(v); }
            continue;
          }

          let ahead = null, aheadGap = 1e9;
          for (let j = i + 1; j < same.length; j++) {
            const u = same[j];
            const gap = fwd(u) - (v.type.len + u.type.len) * 0.5 - 2.5;
            if (gap > 120) break;
            // while passing, only a vehicle also out in our lane counts
            if (v.passing && u === v.passing) continue;
            if (v.passing && u.lane > 0 && gap > -2) continue;
            // and one out in the other lane passing us is not in our way
            if (!v.passing && u.lane < 0) continue;
            ahead = u; aheadGap = gap; break;
          }
          const sameAhead = ahead, sameAheadGap = aheadGap;

          // 2D spatial check for vehicles on crossing or merging ways
          const vp = v._pos;
          let overlapU = null;
          if (vp) {
            const vcx = Math.floor(vp.x / pgCell), vcz = Math.floor(vp.z / pgCell);
            for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
              const bucket = posGrid.get(this.gk(vcx + dx, vcz + dz));
              if (!bucket) continue;
              for (const u of bucket) {
                if (u === v || u.blast || u.gone || (u.wi === v.wi && !u.free)) continue;
                const up = u._pos;
                if (!up) continue;
                const uw = u.free ? null : this.ways[u.wi];
                if (!this.sameLevel(w, vp, uw, up)) continue;
                const ddx = up.x - vp.x, ddz = up.z - vp.z;
                const along = ddx * vp.fx + ddz * vp.fz;
                const side = Math.abs(ddx * vp.fz - ddz * vp.fx);
                const dot = vp.fx * up.fx + vp.fz * up.fz;
                const widSum = v.type.wid + u.type.wid;
                const lenSum = v.type.len + u.type.len;
                const ovLat = Math.abs(dot) > 0.85 ? widSum * 0.45 : widSum * 0.5 + 0.5;
                if (Math.hypot(ddx, ddz) < lenSum * 0.34 && side < ovLat) {
                  if (!overlapU || u.wi < overlapU.wi) overlapU = u;
                }
                const latTol = dot < -0.75 ? widSum * 0.5 + 0.15 : widSum * 0.5 + 0.85;
                if (along > 0.2 && along < 24.0 && side < latTol) {
                  const uAlong = -ddx * up.fx - ddz * up.fz;
                  if (u.free || u.v < v.v - 0.5 || u.v < 1.0 || u.wi < v.wi || uAlong < -0.2) {
                    const gap2D = along - lenSum * 0.5 - 2.2;
                    if (gap2D < aheadGap) { ahead = u; aheadGap = gap2D; }
                  }
                }
                // Converging-trajectory ray crossing check for angled Y-merges and X-junctions
                const det = vp.fx * up.fz - vp.fz * up.fx;
                if (Math.abs(det) > 0.25) {
                  const tV = (ddx * up.fz - ddz * up.fx) / det;
                  const tU = (ddx * vp.fz - ddz * vp.fx) / det;
                  const remV = v.dir > 0 ? w.len - v.s : v.s;
                  const remU = u.free ? 24 : (u.dir > 0 ? uw.len - u.s : u.s);
                  if (tV > 0.2 && tV < 28.0 && tV <= remV + 8.0 && tU > -u.type.len * 0.6 && tU < 28.0 && tU <= remU + 8.0) {
                    const uInZone = tU < u.type.len * 0.5 + 3.5;
                    const uEarlier = tU < tV - 2.0 || (Math.abs(tU - tV) <= 2.0 && u.wi < v.wi);
                    if (uInZone || uEarlier || (u.v < 1.0 && Math.abs(tU) < u.type.len * 0.5 + 3.5)) {
                      const gapCross = tV - (v.type.len + u.type.wid) * 0.5 - 3.2;
                      if (gapCross < aheadGap) { ahead = u; aheadGap = gapCross; }
                    }
                  }
                }
              }
            }
          }

          // oncoming traffic within `look` metres, in the lane we might use
          const oncomingWithin = (look) => {
            if (ownLane) return false;
            for (const u of other) {
              const d = fwd(u);
              if (d > -5 && d < look && u.lane > -0.2) return true;
            }
            return false;
          };

          // decide to pull out (never overtake crossing/merging traffic or near junction ends)
          const distToEnd = v.dir > 0 ? w.len - v.s : v.s;
          const canPass = twoLane && !gateNear && distToEnd > 35 && (!ahead || (ahead.wi === v.wi && !ahead.free && !ahead.waitTurn)) && (ownLane || v.type.len < 10) && v.type.kind !== "bike";
          if (!v.passing && canPass && ahead && aheadGap < 26
            && ahead.v < v.want - 3.0 && ahead.lane > 0.5) {
            v.blocked = (v.blocked || 0) + dt;
            // the pass needs the gap, the other vehicle, a car length and the
            // distance the oncoming lane closes while we do it
            const need = (aheadGap + ahead.type.len + v.type.len + 14) * 2.2 + 40;
            if (v.blocked > 2.5 && !oncomingWithin(need)) {
              v.passing = ahead; v.blocked = 0;
            }
          } else if (!v.passing) v.blocked = 0;

          if (v.passing) {
            const p = v.passing;
            const lead = fwd(p) * -1 - (v.type.len + p.type.len) * 0.5;   // how far we are past it
            cap = Math.max(cap, v.want * 1.18);
            if (!this.vehicles.includes(p) || lead > 8) {
              v.passing = null;                                  // done: pull back in
            } else if (oncomingWithin(70) && lead < 0) {
              v.passing = null; cap = Math.min(cap, p.v * 0.9);  // abort and drop back
            }
          }
          if (ahead && !v.passing)
            cap = Math.min(cap, Math.max(0, Math.sqrt(Math.max(0, aheadGap) * 2 * 2.2)));
          else if (ahead && v.passing && aheadGap < 30)
            cap = Math.min(cap, Math.max(0, Math.sqrt(Math.max(0, aheadGap) * 2 * 2.2)));

          // Obstacle avoidance (player car, trams, crossing vehicles — filtered by vertical overpass separation):
          let waitingForObs = false;
          if (this.obstacles && this.obstacles.length) {
            const q = vp || this.place(v);
            const curY = (w.bridge === 3 && w.src && w.src.floorAt) ? w.src.floorAt(q.x, q.z)
              : (w.bridge && w.src && w.src.deckAt) ? w.src.deckAt(q.x, q.z)
                : (this.surfaceAt ? this.surfaceAt(q.x, q.z) : (this.demAt ? this.demAt(q.x, q.z) : 105));
            for (const o of this.obstacles) {
              if (o.y != null && isFinite(curY) && Math.abs(o.y - curY) > 3.2) continue;
              const dx = o.x - q.x, dn = o.n - q.z;
              const along = dx * q.fx + dn * q.fz, side = Math.abs(dx * q.fz - dn * q.fx);
              const obsR = (o.r || 2.6) + 1.4;
              if (along > -3.5 && along < 60 && side < obsR) {
                const stopDist = Math.max(0, along - v.type.len * 0.5 - 3.5);
                const limit = Math.sqrt(2 * 3.0 * stopDist);
                if (limit < cap) {
                  cap = limit;
                  if (cap < 0.5) waitingForObs = true;
                }
              }
            }
          }
          const decel = aheadGap < 5 || cap < 1.5 ? 9.5 : 4.8;
          if (v.v < cap) v.v = Math.min(cap, v.v + 2.2 * dt);
          else v.v = Math.max(cap, v.v - decel * dt);
          v.v = Math.max(0, v.v);
          v.s += v.dir * v.v * dt;
          const laneTo = v.passing ? -1 : 1;
          v.lane += Math.max(-dt * 0.9, Math.min(dt * 0.9, laneTo - v.lane));

          v._atSignal = Boolean(railGateAhead || tlAhead || waitingForObs || (sameAhead && sameAhead._atSignal && sameAheadGap < 8));

          // Anti-pileup / overlap resolver: back out overlapping trailing vehicles or recycle stalled ones
          const sameOverlap = Boolean(sameAhead && sameAheadGap < -0.4);
          const gridOverlap = Boolean(overlapU && v.v < 0.4);
          if (v.v < 0.05 || sameOverlap || gridOverlap) {
            v.stuck = (v.stuck || 0) + dt;
          } else {
            v.stuck = 0;
          }
          if (sameOverlap || gridOverlap || v.stuck > 6.0) {
            const op = overlapU && overlapU._pos;
            const isTrailing = sameOverlap || (gridOverlap && (
              v.wi > overlapU.wi ||
              (vp && op && (op.x - vp.x) * vp.fx + (op.z - vp.z) * vp.fz > 0.1) ||
              overlapU.v > v.v + 0.3
            ));
            if (isTrailing && (sameOverlap || gridOverlap)) {
              const behind = i > 0 ? same[i - 1] : null;
              const backGap = behind ? (v.s - behind.s) * v.dir - (v.type.len + behind.type.len) * 0.5 : 1e9;
              const roomBehind = backGap > 1.8 && (v.dir > 0 ? v.s > 1.5 : v.s < w.len - 1.5);
              if (roomBehind) {
                v.s = Math.max(0, Math.min(w.len, v.s - v.dir * 1.5 * dt));
                v.v = 0;
              }
            }
            if (!railGateAhead && v.stuck > 5.0 && ((sameOverlap || gridOverlap) || !v._atSignal)) {
              v.gone = true;
            } else if (v.stuck > 12 && !gateAhead && !waitingForObs && (!ahead || aheadGap >= 15)) {
              v.s = Math.max(0, Math.min(w.len, v.s + v.dir * 9)); v.stuck = 0;
            }
          }
          if (!v.gone && (v.s < 0 || v.s > w.len)) {
            v.s = Math.max(0, Math.min(w.len, v.s));
            v.passing = null; v.lane = 1;
            v._turningPending = true;
            turning.push(v);
          }
        }
      }
    }
    for (const v of turning) {
      const atEnd = v._turnAtEnd !== undefined ? v._turnAtEnd : v.s >= this.ways[v.wi].len - 0.01;
      delete v._turningPending;
      if (!v.gone) this.turnAtEnd(v, atEnd);
    }
    for (const v of this.vehicles) {
      if (v.type && v.type.kind === "bus_artic" && !v.blast && !v.gone) {
        const p = v._pos || this.place(v);
        const hdg = Math.atan2(p.fx, p.fz);
        if (v.trailerYaw == null) v.trailerYaw = hdg;
        let dTra = hdg - v.trailerYaw;
        while (dTra > Math.PI) dTra -= Math.PI * 2;
        while (dTra < -Math.PI) dTra += Math.PI * 2;
        v.trailerYaw += Math.sin(dTra) * (Math.max(0.4, v.v) * dt / 6.2);
      }
    }
    this._posGrid = null;
    this.trackPos = null;
    if (this.vehicles.some(v => v.gone)) this.vehicles = this.vehicles.filter(v => !v.gone);
  }

  /** Knock/launch an AI road vehicle physically when rammed by a heavy bus, tram, or explosion */
  shove(v, vx, vz, vy = 2.2, spin = 3.0) {
    if (!v || v.gone) return;
    if (v.blast) {
      v.blast.vx += vx * 0.5;
      v.blast.vz += vz * 0.5;
      v.blast.vy = Math.max(v.blast.vy, vy * 0.8);
      v.blast.spin += spin * 0.4;
      v.blast.landed = false;
      v.blast.life = Math.max(v.blast.life, 5.0);
      return;
    }
    const q = this.place(v);
    const w0 = !v.free && this.ways ? this.ways[v.wi] : null;
    const gy = (w0 && w0.bridge && w0.src && w0.src.deckAt)
      ? w0.src.deckAt(q.x, q.z) + 0.05
      : (this.surfaceAt ? this.surfaceAt(q.x, q.z) : (this.demAt ? this.demAt(q.x, q.z) : 105));
    v.blast = { x: q.x, y: (isFinite(gy) ? gy : 105) + 0.15, z: q.z, vx, vy, vz, rot: 0, spin, life: 6.5, landed: false };
    if (v.type && (v.type.kind === "bike" || v.type.kind === "scooter" || v.type.kind === "biker")) {
      v.blast.rider = {
        x: q.x, y: (isFinite(gy) ? gy : 105) + 1.0, z: q.z,
        vx: vx * 1.25 + (Math.random() - 0.5) * 3.0,
        vy: vy + 2.8,
        vz: vz * 1.25 + (Math.random() - 0.5) * 3.0,
        pitch: 0, roll: 0, spin: (Math.random() >= 0.5 ? 1 : -1) * 10, landed: false
      };
    }
    v.v = Math.hypot(vx, vz);
  }

  /** world position and heading of a vehicle */
  place(v) {
    if (v.blast) {
      const curYaw = (v.yaw || 0) + v.blast.rot;
      return { x: v.blast.x, z: v.blast.z, fx: Math.sin(curYaw), fz: -Math.cos(curYaw), i: null, u: 0 };
    }
    if (v.free) return { x: v.free.x, z: v.free.z, fx: v.free.fx, fz: v.free.fz, i: null, u: 0 };
    const w = this.ways[v.wi];
    let i = 1;
    while (i < w.cum.length - 1 && w.cum[i] < v.s) i++;
    const s0 = w.cum[i - 1], s1 = w.cum[i];
    const u = s1 > s0 ? (v.s - s0) / (s1 - s0) : 0;
    const a = w.pts[i - 1], b = w.pts[i];
    const x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u;
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const L = Math.hypot(dx, dz) || 1;
    // Lateral position from the real lanes. v.lane is 1 in the kerb lane of
    // our direction and -1 one lane further out: the oncoming lane on a
    // two-lane road, our own second lane on a wider one.
    const W = this.ways[v.wi];
    const laneW = (W.hw * 2) / W.lanes;
    const lp = (1 - (v.lane === undefined ? 1 : v.lane)) * 0.5;
    // a single-lane two-way road: everyone uses the middle; bikes/e-scooters ride near outer kerb edge
    let lane = W.lanes === 1 && !W.oneway ? 0 : W.hw - (lp + 0.5) * laneW;
    if (v.type && (v.type.kind === "bike" || v.type.kind === "scooter")) {
      lane = (W.lanes === 1 && !W.oneway) ? Math.max(0.4, W.hw - 0.55) : Math.min(W.hw - 0.42, lane + laneW * 0.30);
    }
    const offx = -dz / L * lane * v.dir, offz = dx / L * lane * v.dir;
    return { x: x + offx, z: z + offz, fx: dx / L * v.dir, fz: dz / L * v.dir, i, u };
  }
}

/** Geometry for everything currently on the road, near the camera. */
/**
 * @param reach  how far vehicles are drawn. From the cab, 560 m is generous —
 *               you are two metres above the rail and a car at 600 m is two
 *               pixels. From the chase view, and much more from the free
 *               camera, you are looking down a whole valley and the cars stop
 *               dead in a circle around you, which is what Mark saw. The
 *               caller passes a reach that grows with how high the camera is.
 */
/** The signals near the camera: a pole at the kerb by each stop line of a
 *  junction, a head with three lamps on each of its four faces. The faces
 *  looking north and south show the north-south roads' light, the others the
 *  east-west one. The lit lamp is authored above 1.0 so it blooms. */
const TL_BUF = { V: new FBuf(2048), C: new FBuf(2048) };

export function buildTrafficLights(rt, camX, camZ, groundAt, reach = 420) {
  const V = TL_BUF.V.reset(), C = TL_BUF.C.reset();
  if (!rt.lights) return { verts: V.view(), cols: C.view(), count: 0 };
  const push = (p, c) => { V.push(p[0], p[1], -p[2]); C.push(c[0], c[1], c[2]); };
  const quad = (a, b, c, d, col) => { push(a, col); push(b, col); push(c, col); push(a, col); push(c, col); push(d, col); };
  const POLE = [0.22, 0.24, 0.26], HEAD = [0.07, 0.08, 0.08];
  const LIT = [[2.6, 0.25, 0.2], [2.6, 1.7, 0.2], [0.3, 2.4, 0.6]], DIM = [[0.22, 0.05, 0.05], [0.22, 0.16, 0.04], [0.05, 0.18, 0.08]];
  const c0 = Math.floor((camX - reach) / 96), c1 = Math.floor((camX + reach) / 96),
    r0 = Math.floor((camZ - reach) / 96), r1 = Math.floor((camZ + reach) / 96), done = new Set();
  for (let cx = c0; cx <= c1; cx++) for (let cy = r0; cy <= r1; cy++) {
    for (const li of rt.lightGrid.get(cx * 100003 + cy) || []) {
      if (done.has(li)) continue; done.add(li);
      const J = rt.lights[li];
      if (Math.hypot(J.x - camX, J.n - camZ) > reach) continue;
      for (const pl of J.poles || []) {
        const x = pl.x, n = pl.n, g = groundAt(x, n);
        if (!isFinite(g)) continue;
        const w = 0.09, H = 3.3;   // (pole half-width, height)
        quad([x - w, g, n], [x + w, g, n], [x + w, g + H, n], [x - w, g + H, n], POLE);
        quad([x, g, n - w], [x, g, n + w], [x, g + H, n + w], [x, g + H, n - w], POLE);
        const hw = 0.19, y0 = g + H, y1 = g + H + 0.95;
        // four faces: [normal x, normal n, axis]
        for (const [nx, nn, axis] of [[0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, 1]]) {
          const tx = -nn, tn = nx, fx = x + nx * hw, fn = n + nn * hw;
          quad([fx - tx * hw, y0, fn - tn * hw], [fx + tx * hw, y0, fn + tn * hw],
            [fx + tx * hw, y1, fn + tn * hw], [fx - tx * hw, y1, fn - tn * hw], HEAD);
          const st = rt.lightState(li, axis), ex = fx + nx * 0.015, en = fn + nn * 0.015;
          for (let k = 0; k < 3; k++) {                  // red on top, amber, green
            const cy0 = y1 - 0.08 - k * 0.29 - 0.2, on = (k === 0 && st === 0) || (k === 1 && st === 1) || (k === 2 && st === 2);
            quad([ex - tx * 0.11, cy0, en - tn * 0.11], [ex + tx * 0.11, cy0, en + tn * 0.11],
              [ex + tx * 0.11, cy0 + 0.22, en + tn * 0.11], [ex - tx * 0.11, cy0 + 0.22, en - tn * 0.11], on ? LIT[k] : DIM[k]);
          }
        }
      }
    }
  }
  return { verts: V.view(), cols: C.view(), count: V.length / 3 };
}

// The car mesh is rebuilt every frame. Building it into fresh JS arrays and
// copying them into new typed arrays made garbage by the megabyte (code
// audit 4.1): it now writes into two typed buffers kept between frames, which
// grow when they must, and hands out views of them. upload() copies the view
// to the GPU straight away, so reusing the buffer next frame is safe.
const RT_BUF = { v: new Float32Array(1 << 16), c: new Float32Array(1 << 16), n: 0 };
function rtPush(x, y, z, r, g, b) {
  const B = RT_BUF;
  if (B.n + 3 > B.v.length) {
    const v = new Float32Array(B.v.length * 2), c = new Float32Array(B.c.length * 2);
    v.set(B.v); c.set(B.c); B.v = v; B.c = c;
  }
  B.v[B.n] = x; B.v[B.n + 1] = y; B.v[B.n + 2] = z;
  B.c[B.n] = r; B.c[B.n + 1] = g; B.c[B.n + 2] = b;
  B.n += 3;
}
// Heavy weather: the cars near the camera that are fast enough to throw
// spray off a wet road, as [x, y, north, fx, fz, speed, half width, half
// length] each. Filled by buildRoadTraffic; main.js turns them into particles.
export const RT_SPRAY = { a: new Float32Array(48 * 8), n: 0 };

export function buildRoadTraffic(rt, camX, camZ, demAt, night, reach, surfaceAt, models, snowy, fleet = null) {
  RT_BUF.n = 0;
  RT_SPRAY.n = 0;
  // Cars with a textured model (models/cars.json & models/fleet.json) go out as
  // instanced meshes into inst[] / fleetInst[]. Only night lamps & animated riders draw here.
  const inst = models ? models.map(() => []) : null;
  const fleetInst = fleet ? fleet.map(() => []) : null;
  const fleetIdx = (nm) => fleet ? fleet.findIndex(m => m.name === nm) : -1;
  const smoothYaw = (v, tgtYaw) => {
    if (v.blast) { if (v.yaw == null) v.yaw = tgtYaw - v.blast.rot; }
    else if (v.yaw == null) v.yaw = tgtYaw;
    else {
      let dy = tgtYaw - v.yaw;
      while (dy > Math.PI) dy -= 2 * Math.PI;
      while (dy < -Math.PI) dy += 2 * Math.PI;
      v.yaw += dy * 0.28;
    }
    return v.blast ? tgtYaw : v.yaw;
  };
  const push = (p, col) => rtPush(p[0], p[1], -p[2], col[0], col[1], col[2]);
  const quad = (a, b, c, d, col) => {
    push(a, col); push(b, col); push(c, col);
    push(a, col); push(c, col); push(d, col);
  };
  const GLASSV = night > 0.5 ? [0.10, 0.11, 0.13] : [0.09, 0.11, 0.14];
  const TYRE = [0.10, 0.10, 0.11];
  const HEAD = [1.9 * (0.35 + night), 1.85 * (0.35 + night), 1.6 * (0.35 + night)];
  const TAIL = [1.5 * (0.35 + night), 0.10, 0.09];
  const WHITE = [0.86, 0.88, 0.90];

  for (const v of rt.vehicles) {
    // A car at half a kilometre is three pixels. Simulating it is cheap;
    // rebuilding its geometry every frame is not, so cull before place().
    const w0 = v.free ? {} : rt.ways[v.wi];
    const p0 = v.blast ? [v.blast.x, v.blast.z] : v.free ? [v.free.x, v.free.z] : (w0 ? w0.pts[Math.min(w0.pts.length - 1, (v.s / w0.len * (w0.pts.length - 1)) | 0)] : [0, 0]);
    const R = reach || 560;
    if (Math.abs(p0[0] - camX) > R + 60 || Math.abs(p0[1] - camZ) > R + 60) continue;
    const q = rt.place(v);
    if (Math.hypot(q.x - camX, q.z - camZ) > R) continue;

    // Elevation: on ground roads use demRidge + offset; on bridges ride the elevated deck; on blast follow physics
    // (a crater dips the ground and the roads on it, not bridge decks)
    const dip = rt.craterDip && !v.blast && !(w0 && w0.bridge) ? rt.craterDip(q.x, q.z) : 0;
    let y = v.blast ? v.blast.y
      : v.free ? demAt(q.x, q.z) + 0.05
        : surfaceAt ? surfaceAt(q.x, q.z) : demRidge(demAt, q.x, q.z) + 0.345;
    // The road mesh is flat between its points; the ground under the car is
    // not. In a dip the car sat under the drawn road and vanished from above,
    // so it rides the higher of the two: the ground, or the road's chord.
    if (!v.blast) {
      if (surfaceAt && q.i != null) {
        const ys = w0.ys || (w0.ys = []);
        const a = w0.pts[q.i - 1], b = w0.pts[q.i];
        if (ys[q.i - 1] == null) ys[q.i - 1] = surfaceAt(a[0], a[1]);
        if (ys[q.i] == null) ys[q.i] = surfaceAt(b[0], b[1]);
        const chord = ys[q.i - 1] + (ys[q.i] - ys[q.i - 1]) * q.u;
        if (isFinite(chord)) y = chord;
      }
      if (w0.bridge === 3) {
        // an underpass: the road is dug below the line (geom.js underpassDip)
        y = w0.src && w0.src.floorAt ? w0.src.floorAt(q.x, q.z)
          : demRidge(demAt, q.x, q.z) + 0.345 + (rt.dipAt ? rt.dipAt(q.x, q.z) : 0);
      } else if (w0.bridge && w0.src && w0.src.deckAt) {
        // the same deck the bridge mesh was built on (geom.js buildRoads)
        y = w0.src.deckAt(q.x, q.z) + 0.05;
      }
    }
    y += dip;
    if (!isFinite(y)) continue;
    const t = v.type;
    const hw = t.wid * 0.5, hl = t.len * 0.5;
    const fx = q.fx, fz = q.fz, rx = -fz, rz = fx;
    if (!v.blast && v.v > 4 && RT_SPRAY.n < 48 && Math.abs(q.x - camX) < 160 && Math.abs(q.z - camZ) < 160) {
      const o = RT_SPRAY.n++ * 8, A = RT_SPRAY.a;
      A[o] = q.x; A[o + 1] = y; A[o + 2] = q.z; A[o + 3] = fx; A[o + 4] = fz;
      A[o + 5] = v.v; A[o + 6] = hw; A[o + 7] = hl;
    }
    const elevAt = (wx, wz) => {
      if (w0 && w0.bridge === 3 && w0.src && w0.src.floorAt) return w0.src.floorAt(wx, wz);
      if (w0 && w0.bridge && w0.src && w0.src.deckAt) return w0.src.deckAt(wx, wz) + 0.05;
      return surfaceAt ? surfaceAt(wx, wz) : demRidge(demAt, wx, wz) + 0.345;
    };
    const yFwd = v.blast || v.free ? y : elevAt(q.x + fx * 3.0, q.z + fz * 3.0);
    const yAft = v.blast || v.free ? y : elevAt(q.x - fx * 3.0, q.z - fz * 3.0);
    const slopeY = (!v.blast && isFinite(yFwd) && isFinite(yAft))
      ? Math.max(-0.22, Math.min(0.22, (yFwd - yAft) / 6.0)) : 0;
    const P = (along, across, up) => [
      q.x + fx * along + rx * across, y + along * slopeY + up, q.z + fz * along + rz * across];

    if (!v.blast && t.kind !== "bike" && t.kind !== "biker") {
      quad(P(-hl * 0.94, -hw * 0.90, 0.03), P(hl * 0.94, -hw * 0.90, 0.03),
        P(hl * 0.94, hw * 0.90, 0.03), P(-hl * 0.94, hw * 0.90, 0.03), [0.05, 0.05, 0.06]);
    }

    if (inst && t.kind !== "bus" && t.kind !== "bus_artic" && t.kind !== "bike" && t.kind !== "scooter" && t.kind !== "biker") {
      if (v.mdl === undefined) {
        const useFleetPref = fleetInst && ((v.wi + (v.dir > 0 ? 1 : 0) + (t.cls || 0)) % 9 < 8);
        if (useFleetPref) {
          const fCand = [];
          fleet.forEach((m, i) => { if (m.kinds.includes(t.kind)) fCand.push(i); });
          if (fCand.length) {
            v.mdl = fCand[(Math.random() * fCand.length) | 0];
            v.useFleet = true;
            // Highlight Budapest Yellow Taxi on ~24% of city cee_car_1
            const isTaxi = fleet[v.mdl].name === "cee_car_1" && w0.cityTile && Math.random() < 0.24;
            v.skinK = isTaxi ? 0.5 : (Math.random() < 0.50 ? 0.1 : 0.85);
          }
        }
        if (v.mdl === undefined) {
          const cand = [];
          models.forEach((m, i) => { if (m.kinds.includes(t.kind)) cand.push(i); });
          v.mdl = cand.length ? cand[(Math.random() * cand.length) | 0] : -1;
          v.useFleet = false;
          if (v.mdl >= 0) v.skinK = Math.random();
        }
      }
      if (v.mdl >= 0) {
        const srcList = v.useFleet && fleet ? fleet : models;
        const outInst = v.useFleet && fleetInst ? fleetInst : inst;
        const m = srcList[v.mdl];
        const pool = snowy && m.snow && m.snow.length ? m.snow : m.skins;
        const cell = pool[Math.min(pool.length - 1, (v.skinK * pool.length) | 0)];
        const curYaw = smoothYaw(v, Math.atan2(fx, fz));
        outInst[v.mdl].push(q.x, y, -q.z, curYaw, t.len, cell, 0, 0);
        if (night > 0.05) {
          for (const sg of [-1, 1]) {
            quad(P(hl + 0.02, sg * hw * 0.62 - 0.16, 0.55), P(hl + 0.02, sg * hw * 0.62 + 0.16, 0.55),
              P(hl + 0.02, sg * hw * 0.62 + 0.16, 0.75), P(hl + 0.02, sg * hw * 0.62 - 0.16, 0.75), HEAD);
            quad(P(-hl - 0.02, sg * hw * 0.62 + 0.14, 0.62), P(-hl - 0.02, sg * hw * 0.62 - 0.14, 0.62),
              P(-hl - 0.02, sg * hw * 0.62 - 0.14, 0.78), P(-hl - 0.02, sg * hw * 0.62 + 0.14, 0.78), TAIL);
          }
        }
        continue;
      }
    }

    if (t.kind === "bike") {
      // Detailed 3D MOL Bubi / commuter bicycle (3D baked model when available + animated 3D cyclist)
      const isBubi = (v.wi + (v.dir > 0 ? 1 : 0)) % 2 === 0;
      const FRAME = isBubi ? [0.48, 0.80, 0.14] : v.col;
      const JACKET = v.col, PANTS = [0.14, 0.16, 0.22], HELMET = isBubi ? [0.22, 0.24, 0.28] : [0.88, 0.90, 0.92];
      const RIM = [0.76, 0.78, 0.82], SKIN_C = [0.84, 0.66, 0.54], DARK_C = [0.16, 0.18, 0.20];
      const bikeFi = !v.blast && fleetInst ? fleetIdx("bubi_bike") : -1;
      const has3DBike = bikeFi >= 0;
      if (has3DBike) {
        const bm = fleet[bikeFi];
        const bSkin = isBubi ? bm.skins[0] : bm.skins[1 + (v.wi % Math.max(1, bm.skins.length - 1))] ?? bm.skins[0];
        const curYaw = smoothYaw(v, Math.atan2(fx, fz));
        fleetInst[bikeFi].push(q.x, y, -q.z, curYaw, t.len, bSkin, 0, 0);
      }
      const pBox = (a0, a1, c0, c1, u0, u1, col) => {
        quad(P(a0, c0, u0), P(a1, c0, u0), P(a1, c0, u1), P(a0, c0, u1), col);
        quad(P(a1, c1, u0), P(a0, c1, u0), P(a0, c1, u1), P(a1, c1, u1), col);
        quad(P(a1, c0, u0), P(a1, c1, u0), P(a1, c1, u1), P(a1, c0, u1), col);
        quad(P(a0, c1, u0), P(a0, c0, u0), P(a0, c0, u1), P(a0, c1, u1), col);
        quad(P(a0, c0, u1), P(a1, c0, u1), P(a1, c1, u1), P(a0, c1, u1), col);
      };
      if (!has3DBike) {
        for (const wx of [-0.56, 0.56]) {
          for (let k = 0; k < 8; k++) {
            const a0 = k * Math.PI * 0.25, a1 = (k + 1) * Math.PI * 0.25;
            const x0o = wx + Math.cos(a0) * 0.31, z0o = 0.31 + Math.sin(a0) * 0.31;
            const x1o = wx + Math.cos(a1) * 0.31, z1o = 0.31 + Math.sin(a1) * 0.31;
            const x0i = wx + Math.cos(a0) * 0.24, z0i = 0.31 + Math.sin(a0) * 0.24;
            const x1i = wx + Math.cos(a1) * 0.24, z1i = 0.31 + Math.sin(a1) * 0.24;
            quad(P(x0i, -0.028, z0i), P(x0o, -0.028, z0o), P(x1o, -0.028, z1o), P(x1i, -0.028, z1i), TYRE);
            quad(P(x1i, 0.028, z1i), P(x1o, 0.028, z1o), P(x0o, 0.028, z0o), P(x0i, 0.028, z0i), TYRE);
            quad(P(x0o, -0.028, z0o), P(x0o, 0.028, z0o), P(x1o, 0.028, z1o), P(x1o, -0.028, z1o), TYRE);
            if (k % 2 === 0) quad(P(x0i, -0.01, z0i), P(wx, -0.01, 0.31), P(wx, 0.01, 0.31), P(x0i, 0.01, z0i), RIM);
          }
          pBox(wx - 0.04, wx + 0.04, -0.04, 0.04, 0.27, 0.35, DARK_C);
        }
        pBox(-0.56, 0.36, -0.03, 0.03, 0.34, 0.72, FRAME);
        pBox(-0.24, -0.15, -0.03, 0.03, 0.34, 0.84, FRAME);
        pBox(-0.29, -0.14, -0.07, 0.07, 0.84, 0.89, DARK_C);
        pBox(0.30, 0.38, -0.26, 0.26, 0.94, 0.99, DARK_C);
        if (isBubi) pBox(0.42, 0.66, -0.15, 0.15, 0.72, 0.90, DARK_C);
        pBox(0.62, 0.68, -0.04, 0.04, 0.78, 0.86, HEAD);
        pBox(-0.84, -0.80, -0.04, 0.04, 0.48, 0.56, TAIL);
      }
      // 3D animated 2-segment pedaling cyclist (or detached tumbling AI ragdoll when shoved)
      const drawAiRagdoll = (rr, rJacket, rPants, rHead) => {
        const rbBox = (lx0, lx1, ly0, ly1, lz0, lz1, col) => {
          const cp = Math.cos(rr.pitch), sp = Math.sin(rr.pitch), cr = Math.cos(rr.roll), sr = Math.sin(rr.roll);
          const RP = (lx, ly, lz) => {
            const x1 = lx * cr - ly * sr, y1 = lx * sr + ly * cr, z1 = lz;
            const y2 = y1 * cp - z1 * sp, z2 = y1 * sp + z1 * cp;
            return [rr.x + x1, rr.y + y2, rr.z + z2];
          };
          quad(RP(lx0, ly0, lz0), RP(lx1, ly0, lz0), RP(lx1, ly1, lz0), RP(lx0, ly1, lz0), col);
          quad(RP(lx1, ly0, lz1), RP(lx0, ly0, lz1), RP(lx0, ly1, lz1), RP(lx1, ly1, lz1), col);
          quad(RP(lx0, ly0, lz1), RP(lx0, ly0, lz0), RP(lx0, ly1, lz0), RP(lx0, ly1, lz1), col);
          quad(RP(lx1, ly0, lz0), RP(lx1, ly0, lz1), RP(lx1, ly1, lz1), RP(lx1, ly1, lz0), col);
          quad(RP(lx0, ly1, lz0), RP(lx1, ly1, lz0), RP(lx1, ly1, lz1), RP(lx0, ly1, lz1), col);
        };
        const fl = rr.landed ? 0.25 : Math.sin(this.clock * 14 || 0);
        rbBox(-0.16, 0.16, -0.24, 0.24, -0.14, 0.14, rJacket);
        rbBox(-0.10, 0.10, 0.24, 0.46, -0.10, 0.10, rHead);
        for (const sd of [-1, 1]) {
          const sFl = sd * fl;
          rbBox(sd * 0.16, sd * 0.34, 0.10 + sFl * 0.2, 0.26 + sFl * 0.2, -0.06 + sFl * 0.25, 0.08 + sFl * 0.25, rJacket);
          rbBox(sd * 0.05, sd * 0.17, -0.66 - sFl * 0.15, -0.22, -0.08 - sFl * 0.2, 0.08 - sFl * 0.2, rPants);
        }
      };
      if (v.blast && v.blast.rider) {
        drawAiRagdoll(v.blast.rider, JACKET, PANTS, HELMET);
        continue;
      }
      const thB = v.s * 3.0;
      const drawAiLeg = (c0, c1, th) => {
        const fa = -0.18 + Math.cos(th) * 0.15, fu = 0.34 + Math.sin(th) * 0.15;
        const ha = -0.23, hu = 0.86;
        const ka = (ha + fa) * 0.5 + 0.16, ku = (hu + fu) * 0.5 + 0.08;
        pBox(Math.min(ha, ka) - 0.03, Math.max(ha, ka) + 0.03, c0, c1, ku - 0.04, hu, PANTS);
        pBox(Math.min(ka, fa) - 0.03, Math.max(ka, fa) + 0.03, c0, c1, fu, ku + 0.04, PANTS);
      };
      drawAiLeg(-0.14, -0.06, thB);
      drawAiLeg(0.06, 0.14, thB + Math.PI);
      pBox(-0.30, 0.06, -0.17, 0.17, 0.84, 1.24, JACKET);
      for (const sd of [-1, 1]) {
        quad(P(-0.04, sd * 0.14, 1.15), P(-0.04, sd * 0.19, 1.21), P(0.32, sd * 0.24, 0.99), P(0.32, sd * 0.19, 0.94), JACKET);
        quad(P(0.32, sd * 0.19, 0.94), P(0.32, sd * 0.24, 0.99), P(-0.04, sd * 0.19, 1.21), P(-0.04, sd * 0.14, 1.15), JACKET);
      }
      pBox(-0.04, 0.14, -0.09, 0.09, 1.24, 1.40, SKIN_C);
      pBox(-0.06, 0.16, -0.11, 0.11, 1.38, 1.50, HELMET);
      continue;
    }

    if (t.kind === "scooter") {
      // 3D Lime / Tier / Dott / Personal E-Scooter (baked 3D scooter when available + standing rider)
      const brand = (v.wi + (v.dir > 0 ? 1 : 0)) % 4;
      const SC_COL = brand === 0 ? [0.30, 0.82, 0.16] : brand === 1 ? [0.08, 0.64, 0.58] : brand === 2 ? [0.12, 0.48, 0.88] : [0.22, 0.23, 0.26];
      const JACKET = v.col, PANTS = [0.15, 0.17, 0.22], HEAD_C = [0.82, 0.66, 0.54], HAIR_C = [0.18, 0.14, 0.11], DARK_C = [0.14, 0.15, 0.17];
      const scFi = !v.blast && fleetInst ? fleetIdx("escooter") : -1;
      const has3DSc = scFi >= 0;
      if (has3DSc) {
        const sm = fleet[scFi];
        const sSkin = sm.skins[brand === 0 ? 2 : brand === 1 ? 1 : 0] ?? sm.skins[0];
        const curYaw = smoothYaw(v, Math.atan2(fx, fz));
        fleetInst[scFi].push(q.x, y, -q.z, curYaw, t.len * 1.05, sSkin, 0, 0);
      }
      const pBox = (a0, a1, c0, c1, u0, u1, col) => {
        quad(P(a0, c0, u0), P(a1, c0, u0), P(a1, c0, u1), P(a0, c0, u1), col);
        quad(P(a1, c1, u0), P(a0, c1, u0), P(a0, c1, u1), P(a1, c1, u1), col);
        quad(P(a1, c0, u0), P(a1, c1, u0), P(a1, c1, u1), P(a1, c0, u1), col);
        quad(P(a0, c1, u0), P(a0, c0, u0), P(a0, c0, u1), P(a0, c1, u1), col);
        quad(P(a0, c0, u1), P(a1, c0, u1), P(a1, c1, u1), P(a0, c1, u1), col);
      };
      if (!has3DSc) {
        for (const wx of [-0.46, 0.46]) {
          for (let k = 0; k < 8; k++) {
            const a0 = k * Math.PI * 0.25, a1 = (k + 1) * Math.PI * 0.25;
            const x0o = wx + Math.cos(a0) * 0.125, z0o = 0.125 + Math.sin(a0) * 0.125;
            const x1o = wx + Math.cos(a1) * 0.125, z1o = 0.125 + Math.sin(a1) * 0.125;
            const x0i = wx + Math.cos(a0) * 0.065, z0i = 0.125 + Math.sin(a0) * 0.065;
            const x1i = wx + Math.cos(a1) * 0.065, z1i = 0.125 + Math.sin(a1) * 0.065;
            quad(P(x0i, -0.032, z0i), P(x0o, -0.032, z0o), P(x1o, -0.032, z1o), P(x1i, -0.032, z1i), TYRE);
            quad(P(x1i, 0.032, z1i), P(x1o, 0.032, z1o), P(x0o, 0.032, z0o), P(x0i, 0.032, z0i), TYRE);
            quad(P(x0o, -0.032, z0o), P(x0o, 0.032, z0o), P(x1o, 0.032, z1o), P(x1o, -0.032, z1o), TYRE);
          }
          pBox(wx - 0.04, wx + 0.04, -0.04, 0.04, 0.08, 0.17, [0.76, 0.78, 0.82]);
        }
        pBox(-0.48, 0.38, -0.11, 0.11, 0.11, 0.16, SC_COL);
        pBox(0.28, 0.39, -0.03, 0.03, 0.16, 1.14, SC_COL);
        pBox(0.26, 0.33, -0.22, 0.22, 1.12, 1.17, DARK_C);
        pBox(0.36, 0.41, -0.03, 0.03, 1.02, 1.10, HEAD);
        pBox(-0.52, -0.48, -0.03, 0.03, 0.14, 0.22, TAIL);
      }
      if (v.blast && v.blast.rider) {
        const rr = v.blast.rider;
        const rbBox = (lx0, lx1, ly0, ly1, lz0, lz1, col) => {
          const cp = Math.cos(rr.pitch), sp = Math.sin(rr.pitch), cr = Math.cos(rr.roll), sr = Math.sin(rr.roll);
          const RP = (lx, ly, lz) => {
            const x1 = lx * cr - ly * sr, y1 = lx * sr + ly * cr, z1 = lz;
            const y2 = y1 * cp - z1 * sp, z2 = y1 * sp + z1 * cp;
            return [rr.x + x1, rr.y + y2, rr.z + z2];
          };
          quad(RP(lx0, ly0, lz0), RP(lx1, ly0, lz0), RP(lx1, ly1, lz0), RP(lx0, ly1, lz0), col);
          quad(RP(lx1, ly0, lz1), RP(lx0, ly0, lz1), RP(lx0, ly1, lz1), RP(lx1, ly1, lz1), col);
          quad(RP(lx0, ly0, lz1), RP(lx0, ly0, lz0), RP(lx0, ly1, lz0), RP(lx0, ly1, lz1), col);
          quad(RP(lx1, ly0, lz0), RP(lx1, ly0, lz1), RP(lx1, ly1, lz1), RP(lx1, ly1, lz0), col);
          quad(RP(lx0, ly1, lz0), RP(lx1, ly1, lz0), RP(lx1, ly1, lz1), RP(lx0, ly1, lz1), col);
        };
        const fl = rr.landed ? 0.25 : Math.sin(this.clock * 14 || 0);
        rbBox(-0.16, 0.16, -0.24, 0.24, -0.14, 0.14, JACKET);
        rbBox(-0.10, 0.10, 0.24, 0.46, -0.10, 0.10, HEAD_C);
        for (const sd of [-1, 1]) {
          const sFl = sd * fl;
          rbBox(sd * 0.16, sd * 0.34, 0.10 + sFl * 0.2, 0.26 + sFl * 0.2, -0.06 + sFl * 0.25, 0.08 + sFl * 0.25, JACKET);
          rbBox(sd * 0.05, sd * 0.17, -0.66 - sFl * 0.15, -0.22, -0.08 - sFl * 0.2, 0.08 - sFl * 0.2, PANTS);
        }
        continue;
      }
      // 3D standing rider: staggered legs, torso, backpack, reaching arms, head + hair
      pBox(-0.20, -0.02, -0.12, -0.01, 0.16, 0.86, PANTS);
      pBox(-0.08, 0.10, 0.01, 0.12, 0.16, 0.86, PANTS);
      pBox(-0.20, 0.08, -0.16, 0.16, 0.86, 1.38, JACKET);
      pBox(-0.28, -0.19, -0.13, 0.13, 0.94, 1.32, [0.18, 0.20, 0.25]); // commuter backpack
      for (const sd of [-1, 1]) {
        quad(P(0.04, sd * 0.13, 1.26), P(0.04, sd * 0.18, 1.32), P(0.28, sd * 0.20, 1.17), P(0.28, sd * 0.15, 1.12), JACKET);
        quad(P(0.28, sd * 0.15, 1.12), P(0.28, sd * 0.20, 1.17), P(0.04, sd * 0.18, 1.32), P(0.04, sd * 0.13, 1.26), JACKET);
      }
      pBox(-0.10, 0.08, -0.10, 0.10, 1.38, 1.56, HEAD_C);
      pBox(-0.12, 0.09, -0.105, 0.105, 1.53, 1.62, HAIR_C);
      continue;
    }

    if (t.kind === "bus" || t.kind === "bus_artic") {
      const isArtic = t.kind === "bus_artic";
      const isRegional = !w0 || !w0.cityTile || (w0.cls <= 1 && v.wi % 6 === 0);
      const citaroFi = fleetInst ? fleetIdx("citaro_bus") : -1;
      const ikarusFi = fleetInst ? fleetIdx("ikarus_bus") : -1;
      if (!v.blast && fleetInst && (citaroFi >= 0 || ikarusFi >= 0)) {
        const useIkarus = !isArtic && ikarusFi >= 0 && (citaroFi < 0 || (v.wi + (v.dir > 0 ? 1 : 0)) % 10 >= 7);
        const useFi = useIkarus ? ikarusFi : (citaroFi >= 0 ? citaroFi : ikarusFi);
        const fm = fleet[useFi];
        const skin = isRegional ? (fm.skins[useIkarus ? 0 : 2] ?? fm.skins[0]) : fm.skins[0];
        const curYaw = smoothYaw(v, Math.atan2(fx, fz));
        if (isArtic && citaroFi >= 0) {
          // Real 3D hinged articulated Citaro (lead + black accordion bellows + trailer)
          fleetInst[citaroFi].push(q.x + fx * 4.6, y + 0.05, -(q.z + fz * 4.6), curYaw, 9.8, skin, 0, 0);
          fleetInst[citaroFi].push(q.x - fx * 4.9, y + 0.05, -(q.z - fz * 4.9), curYaw, 8.6, skin, 0, 0);
          for (const sgn of [-1, 1])
            quad(P(-1.35, sgn * 1.04, 0.38), P(-0.05, sgn * 1.04, 0.38), P(-0.05, sgn * 1.04, 2.84), P(-1.35, sgn * 1.04, 2.84), [0.10, 0.11, 0.12]);
          quad(P(-1.35, -1.04, 2.84), P(-0.05, -1.04, 2.84), P(-0.05, 1.04, 2.84), P(-1.35, 1.04, 2.84), [0.16, 0.17, 0.19]);
        } else {
          fleetInst[useFi].push(q.x, y + 0.05, -q.z, curYaw, 11.6, skin, 0, 0);
        }
        const bLen = isArtic ? 18.4 : 11.6;
        if (night > 0.05) {
          for (const sg of [-1, 1]) {
            quad(P(bLen * 0.505, sg * 0.85 - 0.16, 0.55), P(bLen * 0.505, sg * 0.85 + 0.16, 0.55),
              P(bLen * 0.505, sg * 0.85 + 0.16, 0.78), P(bLen * 0.505, sg * 0.85 - 0.16, 0.78), HEAD);
            quad(P(-bLen * 0.505, sg * 0.90 + 0.14, 0.62), P(-bLen * 0.505, sg * 0.90 - 0.14, 0.62),
              P(-bLen * 0.505, sg * 0.90 - 0.14, 0.96), P(-bLen * 0.505, sg * 0.90 + 0.14, 0.96), TAIL);
          }
        }
        continue;
      }
      // Detailed low-floor BKK Mercedes Citaro / Solaris Urbino / Conecto G 18m (with true hinged articulation + flexing bellows)
      const isArriva = !isRegional && ((v.wi + (v.dir > 0 ? 0 : 1)) % 3 === 0);
      const busCol = isRegional ? [0.92, 0.72, 0.12] : [0.07, 0.56, 0.88];
      const beltCol = isArriva ? [0.08, 0.24, 0.44] : busCol;
      const BUMP = [0.18, 0.20, 0.22], DARK = [0.08, 0.09, 0.11], RIM = [0.76, 0.78, 0.82];
      const BUS_GLASS = night > 0.5 ? [0.30, 0.28, 0.21] : [0.09, 0.14, 0.21];
      const BUS_HEAD = [1.6, 1.55, 1.35], AMBER_SIGN = [1.35, 0.88, 0.20], AMBER_IND = [1.15, 0.65, 0.10];
      const BUS_TAIL = v.v < 1.0 ? [2.1, 0.16, 0.12] : [1.35, 0.12, 0.10];
      const ROOF_WHITE = [0.88, 0.89, 0.91], ROOF_CROWN = [0.80, 0.82, 0.84], AC_COL = [0.74, 0.76, 0.78];

      const roofH = t.hi, skirtLo = 0.22, skirtHi = 0.44, bodyHi = 1.08, winHi = 2.62;
      const coveMid = 2.84, coveHi = 3.05, archR = 0.62, archTop = 0.96;

      const drawBusModule = (mP, x0Sec, x1Sec, hasFront, hasRear, axles, doors, pillars, acList) => {
        const frontNose = x1Sec - 0.05, frontTop = x1Sec - 0.22, headTop = x1Sec - 0.28, crownFront = x1Sec - 0.52;
        const mSideQuad = (yOff, ax0, ax1, z0, z1, col) => quad(mP(ax0, yOff, z0), mP(ax1, yOff, z0), mP(ax1, yOff, z1), mP(ax0, yOff, z1), col);
        const mBox3 = (ax0, ax1, y0, y1, z0, z1, col) => {
          quad(mP(ax0, y0, z0), mP(ax1, y0, z0), mP(ax1, y0, z1), mP(ax0, y0, z1), col);
          quad(mP(ax0, y1, z0), mP(ax1, y1, z0), mP(ax1, y1, z1), mP(ax0, y1, z1), col);
          quad(mP(ax1, y0, z0), mP(ax1, y1, z0), mP(ax1, y1, z1), mP(ax1, y0, z1), col);
          quad(mP(ax0, y0, z0), mP(ax0, y1, z0), mP(ax0, y1, z1), mP(ax0, y0, z1), col);
          quad(mP(ax0, y0, z1), mP(ax1, y0, z1), mP(ax1, y1, z1), mP(ax0, y1, z1), col);
          quad(mP(ax0, y0, z0), mP(ax1, y0, z0), mP(ax1, y1, z0), mP(ax0, y1, z0), col);
        };
        for (const sgn of [-1, 1]) {
          const o = sgn * hw, covW = sgn * hw * 0.86, crnW = sgn * hw * 0.72;
          const spans = [];
          let curX = x0Sec;
          const cutPts = axles.map(ax => [ax - archR, ax + archR]);
          if (sgn === 1) for (const [d0, d1] of doors) cutPts.push([d0, d1]);
          cutPts.sort((a, b) => a[0] - b[0]);
          for (const [c0, c1] of cutPts) {
            if (c0 > curX + 0.02) spans.push([curX, c0]);
            curX = Math.max(curX, c1);
          }
          if (x1Sec > curX + 0.02) spans.push([curX, x1Sec]);
          for (const [sx0, sx1] of spans) {
            const topX1 = hasFront && Math.abs(sx1 - x1Sec) < 0.01 ? frontNose : sx1;
            mSideQuad(o, sx0, sx1, skirtLo, skirtHi, BUMP);
            quad(mP(sx0, o, skirtHi), mP(sx1, o, skirtHi), mP(topX1, o, bodyHi), mP(sx0, o, bodyHi), beltCol);
          }
          for (const wx of axles) {
            mSideQuad(o, wx - archR, wx + archR, archTop, bodyHi, busCol);
            mSideQuad(o - sgn * 0.16, wx - archR, wx + archR, skirtLo, archTop, DARK);
            quad(mP(wx - archR, o - sgn * 0.16, archTop), mP(wx + archR, o - sgn * 0.16, archTop),
              mP(wx + archR, o, archTop), mP(wx - archR, o, archTop), DARK);
            mSideQuad(o + sgn * 0.015, wx - archR - 0.03, wx + archR + 0.03, archTop, archTop + 0.06, BUMP);
            const to = o - sgn * 0.03, ti = o - sgn * 0.15, tr = 0.44, tb = 0.28;
            mSideQuad(to, wx - tr, wx + tr, 0.17, 0.75, TYRE);
            quad(mP(wx - tb, to, 0.02), mP(wx + tb, to, 0.02), mP(wx + tr, to, 0.17), mP(wx - tr, to, 0.17), TYRE);
            quad(mP(wx - tr, to, 0.75), mP(wx + tr, to, 0.75), mP(wx + tb, to, 0.90), mP(wx - tb, to, 0.90), TYRE);
            quad(mP(wx - tr, to, 0.17), mP(wx - tr, ti, 0.17), mP(wx - tr, ti, 0.75), mP(wx - tr, to, 0.75), TYRE);
            quad(mP(wx + tr, to, 0.17), mP(wx + tr, ti, 0.17), mP(wx + tr, ti, 0.75), mP(wx + tr, to, 0.75), TYRE);
            quad(mP(wx - tb, to, 0.90), mP(wx + tb, to, 0.90), mP(wx + tb, ti, 0.90), mP(wx - tb, ti, 0.90), TYRE);
            mSideQuad(o - sgn * 0.016, wx - 0.23, wx + 0.23, 0.23, 0.69, RIM);
            mSideQuad(o - sgn * 0.005, wx - 0.09, wx + 0.09, 0.37, 0.55, DARK);
          }
          const gStart = hasRear ? x0Sec + 0.24 : x0Sec;
          const gEnd = hasFront ? frontTop : x1Sec;
          if (sgn === 1) {
            let gc = gStart;
            for (const [d0, d1] of doors) {
              if (d0 > gc + 0.02) quad(mP(gc, o - sgn * 0.005, bodyHi), mP(d0, o - sgn * 0.005, bodyHi), mP(d0, o - sgn * 0.005, winHi), mP(gc, o - sgn * 0.005, winHi), BUS_GLASS);
              gc = Math.max(gc, d1);
            }
            if (gEnd > gc + 0.01) {
              const bx1 = hasFront ? frontNose : gEnd;
              quad(mP(gc, o - sgn * 0.005, bodyHi), mP(bx1, o - sgn * 0.005, bodyHi), mP(gEnd, o - sgn * 0.005, winHi), mP(gc, o - sgn * 0.005, winHi), BUS_GLASS);
            }
            for (const [d0, d1] of doors) {
              const dm = (d0 + d1) * 0.5;
              mSideQuad(o, d0, d1, skirtLo, 0.32, BUMP);
              mSideQuad(o, d0, d1, 2.54, winHi, DARK);
              mSideQuad(o - sgn * 0.018, d0 + 0.04, dm - 0.025, 0.32, 2.54, BUS_GLASS);
              mSideQuad(o - sgn * 0.018, dm + 0.025, d1 - 0.04, 0.32, 2.54, BUS_GLASS);
              mSideQuad(o, d0, d0 + 0.05, 0.32, 2.54, DARK);
              mSideQuad(o, dm - 0.025, dm + 0.025, 0.32, 2.54, DARK);
              mSideQuad(o, d1 - 0.05, d1, 0.32, 2.54, DARK);
              mSideQuad(o - sgn * 0.008, d0 + 0.04, d1 - 0.04, 0.32, 0.40, BUMP);
            }
          } else {
            const bx1 = hasFront ? frontNose : gEnd;
            quad(mP(gStart, o - sgn * 0.005, bodyHi), mP(bx1, o - sgn * 0.005, bodyHi), mP(gEnd, o - sgn * 0.005, winHi), mP(gStart, o - sgn * 0.005, winHi), BUS_GLASS);
          }
          if (hasRear) mSideQuad(o, x0Sec, x0Sec + 0.24, bodyHi, winHi, busCol);
          for (const px of pillars) mSideQuad(o + sgn * 0.014, px - 0.08, px + 0.08, bodyHi, winHi, DARK);
          const fCovTop = hasFront ? frontTop : x1Sec, fCovHead = hasFront ? headTop : x1Sec, fCrown = hasFront ? crownFront + 0.10 : x1Sec;
          if (hasFront) {
            quad(mP(frontNose - 0.14, o + sgn * 0.012, 1.02), mP(frontNose, o + sgn * 0.012, 1.02),
              mP(frontTop, o + sgn * 0.012, 2.52), mP(frontTop - 0.14, o + sgn * 0.012, 2.52), DARK);
            quad(mP(frontNose - 0.06, o, 2.26), mP(frontNose + 0.16, o + sgn * 0.18, 2.30),
              mP(frontNose + 0.16, o + sgn * 0.18, 2.35), mP(frontNose - 0.06, o, 2.32), DARK);
            mBox3(frontNose + 0.12, frontNose + 0.25, o + sgn * 0.11, o + sgn * 0.24, 1.88, 2.34, BUMP);
          }
          quad(mP(x0Sec, o, winHi), mP(fCovTop, o, winHi), mP(fCovHead, o, coveMid), mP(x0Sec, o, coveMid), ROOF_WHITE);
          quad(mP(x0Sec, o, coveMid), mP(fCovHead, o, coveMid), mP(fCrown, covW, coveHi), mP(x0Sec, covW, coveHi), ROOF_WHITE);
          quad(mP(x0Sec, covW, coveHi), mP(fCrown, covW, coveHi), mP(hasFront ? crownFront : x1Sec, crnW, roofH), mP(x0Sec, crnW, roofH), ROOF_CROWN);
        }
        quad(mP(x0Sec, -hw * 0.72, roofH), mP(hasFront ? crownFront : x1Sec, -hw * 0.72, roofH),
          mP(hasFront ? crownFront : x1Sec, hw * 0.72, roofH), mP(x0Sec, hw * 0.72, roofH), ROOF_CROWN);
        for (const acX of acList) {
          mBox3(acX - 1.15, acX + 1.15, -hw * 0.56, hw * 0.56, roofH, roofH + 0.20, AC_COL);
          quad(mP(acX - 0.85, -hw * 0.34, roofH + 0.21), mP(acX + 0.85, -hw * 0.34, roofH + 0.21),
            mP(acX + 0.85, hw * 0.34, roofH + 0.21), mP(acX - 0.85, hw * 0.34, roofH + 0.21), DARK);
        }
        if (hasFront) {
          quad(mP(x1Sec, -hw, skirtLo), mP(x1Sec, hw, skirtLo), mP(x1Sec, hw, skirtHi), mP(x1Sec, -hw, skirtHi), BUMP);
          quad(mP(x1Sec, -hw, skirtHi), mP(x1Sec, hw, skirtHi), mP(frontNose, hw, 1.02), mP(frontNose, -hw, 1.02), busCol);
          quad(mP(x1Sec, -0.52, 0.50), mP(x1Sec, 0.52, 0.50), mP(frontNose + 0.03, 0.48, 0.76), mP(frontNose + 0.03, -0.48, 0.76), DARK);
          for (const lx of [-hw + 0.28, hw - 0.28]) {
            quad(mP(x1Sec + 0.01, lx - 0.15, 0.50), mP(x1Sec + 0.01, lx + 0.15, 0.50),
              mP(frontNose + 0.04, lx + 0.15, 0.70), mP(frontNose + 0.04, lx - 0.15, 0.70), BUS_HEAD);
          }
          quad(mP(frontNose, -hw + 0.06, 1.02), mP(frontNose, hw - 0.06, 1.02), mP(frontTop, hw - 0.06, 2.52), mP(frontTop, -hw + 0.06, 2.52), BUS_GLASS);
          quad(mP(frontTop, -hw, 2.52), mP(frontTop, hw, 2.52), mP(headTop, hw, 2.88), mP(headTop, -hw, 2.88), DARK);
          quad(mP(frontTop + 0.01, -0.56, 2.58), mP(frontTop + 0.01, 0.56, 2.58), mP(headTop + 0.04, 0.56, 2.82), mP(headTop + 0.04, -0.56, 2.82), AMBER_SIGN);
          quad(mP(headTop, -hw, 2.88), mP(headTop, hw, 2.88), mP(crownFront, hw * 0.72, roofH), mP(crownFront, -hw * 0.72, roofH), ROOF_WHITE);
        } else {
          quad(mP(x1Sec, -hw, skirtHi), mP(x1Sec, hw, skirtHi), mP(x1Sec, hw, coveMid), mP(x1Sec, -hw, coveMid), DARK);
        }
        if (hasRear) {
          quad(mP(x0Sec, -hw, skirtLo), mP(x0Sec, hw, skirtLo), mP(x0Sec, hw, skirtHi), mP(x0Sec, -hw, skirtHi), BUMP);
          quad(mP(x0Sec, -hw, skirtHi), mP(x0Sec, hw, skirtHi), mP(x0Sec, hw, 2.02), mP(x0Sec, -hw, 2.02), busCol);
          quad(mP(x0Sec, -hw, 2.02), mP(x0Sec, -hw + 0.20, 2.02), mP(x0Sec, -hw + 0.20, winHi), mP(x0Sec, -hw, winHi), busCol);
          quad(mP(x0Sec, hw - 0.20, 2.02), mP(x0Sec, hw, 2.02), mP(x0Sec, hw, winHi), mP(x0Sec, hw - 0.20, winHi), busCol);
          quad(mP(x0Sec, -hw + 0.20, 2.02), mP(x0Sec, hw - 0.20, 2.02), mP(x0Sec, hw - 0.20, winHi), mP(x0Sec, -hw + 0.20, winHi), BUS_GLASS);
          quad(mP(x0Sec, -hw, winHi), mP(x0Sec, hw, winHi), mP(x0Sec, hw * 0.86, coveHi), mP(x0Sec, -hw * 0.86, coveHi), ROOF_WHITE);
          quad(mP(x0Sec, -hw * 0.86, coveHi), mP(x0Sec, hw * 0.86, coveHi), mP(x0Sec, hw * 0.72, roofH), mP(x0Sec, -hw * 0.72, roofH), ROOF_CROWN);
          for (const gz of [0.56, 0.70, 0.84, 0.98]) {
            quad(mP(x0Sec - 0.015, -0.78, gz), mP(x0Sec - 0.015, 0.78, gz), mP(x0Sec - 0.015, 0.78, gz + 0.06), mP(x0Sec - 0.015, -0.78, gz + 0.06), DARK);
          }
          for (const rx of [-hw + 0.19, hw - 0.19]) {
            quad(mP(x0Sec - 0.02, rx - 0.09, 0.56), mP(x0Sec - 0.02, rx + 0.09, 0.56), mP(x0Sec - 0.02, rx + 0.09, 1.00), mP(x0Sec - 0.02, rx - 0.09, 1.00), BUS_TAIL);
            quad(mP(x0Sec - 0.02, rx - 0.09, 1.02), mP(x0Sec - 0.02, rx + 0.09, 1.02), mP(x0Sec - 0.02, rx + 0.09, 1.16), mP(x0Sec - 0.02, rx - 0.09, 1.16), AMBER_IND);
          }
        } else {
          quad(mP(x0Sec, -hw, skirtHi), mP(x0Sec, hw, skirtHi), mP(x0Sec, hw, coveMid), mP(x0Sec, -hw, coveMid), DARK);
        }
      };

      if (isArtic) {
        drawBusModule(P, -1.6, hl, true, false, [-0.3, hl - 2.6], [[1.2, 2.4], [4.5, 5.7], [hl - 2.3, hl - 1.1]], [0.6, 2.5, 4.4, 6.2], [0.8, 4.6]);
        const tYaw = !v.blast && v.trailerYaw != null ? v.trailerYaw : Math.atan2(fx, fz);
        const tfx = Math.sin(tYaw), tfz = Math.cos(tYaw), trx = -tfz, trz = tfx;
        const pivX = q.x - fx * 1.9, pivZ = q.z - fz * 1.9, pivY = y - 1.9 * slopeY;
        const Pr = (along, across, up) => [pivX + tfx * along + trx * across, pivY + along * slopeY + up, pivZ + tfz * along + trz * across];
        // Flexing accordion bellows stitched directly between front tail (-1.6) and trailer hitch (-0.35)
        const B_DARK = [0.15, 0.16, 0.18], bw = hw * 0.86;
        quad(P(-1.6, -bw, skirtHi), Pr(-0.35, -bw, skirtHi), Pr(-0.35, -bw, coveMid), P(-1.6, -bw, coveMid), B_DARK);
        quad(Pr(-0.35, bw, skirtHi), P(-1.6, bw, skirtHi), P(-1.6, bw, coveMid), Pr(-0.35, bw, coveMid), B_DARK);
        quad(P(-1.6, -bw, coveMid), Pr(-0.35, -bw, coveMid), Pr(-0.35, bw, coveMid), P(-1.6, bw, coveMid), B_DARK);
        drawBusModule(Pr, -7.0, -0.35, false, true, [-4.8], [[-3.3, -2.1]], [-5.5, -1.6], [-3.8]);
      } else {
        drawBusModule(P, -hl, hl, true, true, [-hl * 0.56, hl - 2.6], [[-5.58, -4.32], [-0.66, 0.66], [4.30, 5.56]], [-4.16, -2.56, -0.82, 0.82, 2.48, 4.16], [-2.4, 1.8]);
      }
    } else if (t.kind === "biker") {
      // Motorcyclist with detailed motorcycle, wheels, handlebars, and rider in helmet & jacket
      const BIKE_CHASSIS = [0.18, 0.18, 0.20], HELMET = v.col, JACKET = [0.16, 0.22, 0.32];
      const CHROME = [0.82, 0.84, 0.88];
      // Front and rear wheels
      for (const wx of [-hl * 0.65, hl * 0.65]) {
        quad(P(wx - 0.30, 0, 0.05), P(wx + 0.30, 0, 0.05),
          P(wx + 0.30, 0, 0.65), P(wx - 0.30, 0, 0.65), TYRE);
      }
      // Fuel tank & central bike frame
      quad(P(-hl * 0.4, -0.18, 0.45), P(hl * 0.3, -0.18, 0.45),
        P(hl * 0.3, 0.18, 0.45), P(-hl * 0.4, 0.18, 0.45), BIKE_CHASSIS);
      quad(P(-hl * 0.2, -0.18, 0.45), P(hl * 0.2, -0.18, 0.45),
        P(hl * 0.2, -0.18, 0.85), P(-hl * 0.2, -0.18, 0.85), v.col);
      quad(P(hl * 0.2, 0.18, 0.45), P(-hl * 0.2, 0.18, 0.45),
        P(-hl * 0.2, 0.18, 0.85), P(hl * 0.2, 0.18, 0.85), v.col);
      quad(P(-hl * 0.2, -0.18, 0.85), P(hl * 0.2, -0.18, 0.85),
        P(hl * 0.2, 0.18, 0.85), P(-hl * 0.2, 0.18, 0.85), v.col);
      // Handlebars
      quad(P(hl * 0.25, -0.36, 0.88), P(hl * 0.25, 0.36, 0.88),
        P(hl * 0.25, 0.36, 0.94), P(hl * 0.25, -0.36, 0.94), CHROME);
      // Rider Body & Legs (leaned forward)
      quad(P(-hl * 0.35, -0.22, 0.65), P(hl * 0.05, -0.22, 0.75),
        P(hl * 0.05, 0.22, 0.75), P(-hl * 0.35, 0.22, 0.65), JACKET);
      quad(P(-hl * 0.35, -0.20, 0.75), P(0, -0.20, 1.25),
        P(0, 0.20, 1.25), P(-hl * 0.35, 0.20, 0.75), JACKET);
      // Helmet with dark visor
      quad(P(-0.15, -0.16, 1.25), P(0.15, -0.16, 1.25),
        P(0.15, 0.16, 1.25), P(-0.15, 0.16, 1.25), HELMET);
      quad(P(-0.14, -0.14, 1.25), P(0.14, -0.14, 1.25),
        P(0.14, -0.14, 1.55), P(-0.14, -0.14, 1.55), HELMET);
      quad(P(0.14, 0.14, 1.25), P(-0.14, 0.14, 1.25),
        P(-0.14, 0.14, 1.55), P(0.14, 0.14, 1.55), HELMET);
      quad(P(0.15, -0.14, 1.30), P(0.15, 0.14, 1.30),
        P(0.15, 0.14, 1.48), P(0.15, -0.14, 1.48), [0.08, 0.09, 0.10]);
    } else if (t.kind === "hatchback") {
      // Sloped rear tailgate hatchback
      const bonnet = hl * 0.30, cowl = hl * 0.25, rearCowl = -hl * 0.30, tailgate = -hl * 0.88;
      const waistH = 0.76, roofH = t.hi;
      for (const sgn of [-1, 1]) {
        const o = sgn * hw;
        quad(P(-hl, o, 0.24), P(hl, o, 0.24), P(hl, o, waistH), P(-hl, o, waistH), v.col);
        quad(P(rearCowl, o * 0.94, waistH), P(cowl, o * 0.94, waistH),
          P(cowl * 0.6, o * 0.84, roofH), P(rearCowl * 0.85, o * 0.84, roofH), GLASSV);
        for (const wx of [-hl * 0.62, hl * 0.62])
          quad(P(wx - 0.32, o * 1.02, 0.05), P(wx + 0.32, o * 1.02, 0.05),
            P(wx + 0.32, o * 1.02, 0.60), P(wx - 0.32, o * 1.02, 0.60), TYRE);
      }
      quad(P(bonnet, -hw, waistH), P(hl, -hw, waistH * 0.86), P(hl, hw, waistH * 0.86), P(bonnet, hw, waistH), v.col);
      quad(P(cowl * 0.4, -hw * 0.88, roofH), P(bonnet, -hw * 0.94, waistH),
        P(bonnet, hw * 0.94, waistH), P(cowl * 0.4, hw * 0.88, roofH), GLASSV);
      quad(P(rearCowl * 0.7, -hw * 0.85, roofH), P(cowl * 0.4, -hw * 0.85, roofH),
        P(cowl * 0.4, hw * 0.85, roofH), P(rearCowl * 0.7, hw * 0.85, roofH), v.col);
      // Slanted rear tailgate glass
      quad(P(tailgate, -hw * 0.90, waistH), P(rearCowl * 0.7, -hw * 0.85, roofH),
        P(rearCowl * 0.7, hw * 0.85, roofH), P(tailgate, hw * 0.90, waistH), GLASSV);
      quad(P(-hl, -hw, 0.24), P(tailgate, -hw, waistH), P(tailgate, hw, waistH), P(-hl, hw, 0.24), v.col);
      quad(P(hl, -hw, 0.24), P(hl, hw, 0.24), P(hl, hw, waistH * 0.86), P(hl, -hw, waistH * 0.86), v.col);
    } else if (t.kind === "suv") {
      // Tall chunky SUV / Crossover with roof rails
      const bonnet = hl * 0.35, cowl = hl * 0.30, rearCowl = -hl * 0.75;
      const waistH = 0.92, roofH = t.hi;
      for (const sgn of [-1, 1]) {
        const o = sgn * hw;
        quad(P(-hl, o, 0.32), P(hl, o, 0.32), P(hl, o, waistH), P(-hl, o, waistH), v.col);
        quad(P(rearCowl, o * 0.95, waistH), P(cowl, o * 0.95, waistH),
          P(cowl * 0.7, o * 0.88, roofH), P(rearCowl, o * 0.88, roofH), GLASSV);
        for (const wx of [-hl * 0.65, hl * 0.65])
          quad(P(wx - 0.40, o * 1.02, 0.05), P(wx + 0.40, o * 1.02, 0.05),
            P(wx + 0.40, o * 1.02, 0.76), P(wx - 0.40, o * 1.02, 0.76), TYRE);
      }
      quad(P(bonnet, -hw, waistH), P(hl, -hw, waistH * 0.92), P(hl, hw, waistH * 0.92), P(bonnet, hw, waistH), v.col);
      quad(P(cowl * 0.5, -hw * 0.90, roofH), P(bonnet, -hw * 0.96, waistH),
        P(bonnet, hw * 0.96, waistH), P(cowl * 0.5, hw * 0.90, roofH), GLASSV);
      quad(P(rearCowl, -hw * 0.88, roofH), P(cowl * 0.5, -hw * 0.88, roofH),
        P(cowl * 0.5, hw * 0.88, roofH), P(rearCowl, hw * 0.88, roofH), v.col);
      quad(P(-hl * 0.95, -hw * 0.92, waistH), P(rearCowl, -hw * 0.88, roofH),
        P(rearCowl, hw * 0.88, roofH), P(-hl * 0.95, hw * 0.92, waistH), GLASSV);
      quad(P(-hl, -hw, 0.32), P(-hl, hw, 0.32), P(-hl, hw, waistH), P(-hl, -hw, waistH), v.col);
      quad(P(hl, -hw, 0.32), P(hl, hw, 0.32), P(hl, hw, waistH * 0.92), P(hl, -hw, waistH * 0.92), v.col);
      // Silver roof rack bars
      for (const ro of [-hw * 0.75, hw * 0.75]) {
        quad(P(rearCowl + 0.2, ro, roofH + 0.08), P(cowl * 0.3, ro, roofH + 0.08),
          P(cowl * 0.3, ro, roofH + 0.14), P(rearCowl + 0.2, ro, roofH + 0.14), [0.85, 0.87, 0.90]);
      }
    } else if (t.kind === "sports") {
      // Low-slung aerodynamic sports car with rear spoiler
      const bonnet = hl * 0.40, cowl = hl * 0.32, rearCowl = -hl * 0.42, boot = -hl * 0.85;
      const waistH = 0.65, roofH = t.hi;
      for (const sgn of [-1, 1]) {
        const o = sgn * hw;
        quad(P(-hl, o, 0.18), P(hl, o, 0.18), P(hl, o, waistH), P(-hl, o, waistH), v.col);
        quad(P(rearCowl, o * 0.92, waistH), P(cowl, o * 0.92, waistH),
          P(cowl * 0.4, o * 0.80, roofH), P(rearCowl * 0.7, o * 0.80, roofH), GLASSV);
        for (const wx of [-hl * 0.66, hl * 0.66])
          quad(P(wx - 0.35, o * 1.02, 0.05), P(wx + 0.35, o * 1.02, 0.05),
            P(wx + 0.35, o * 1.02, 0.58), P(wx - 0.35, o * 1.02, 0.58), TYRE);
      }
      quad(P(bonnet, -hw, waistH), P(hl, -hw, waistH * 0.75), P(hl, hw, waistH * 0.75), P(bonnet, hw, waistH), v.col);
      quad(P(0, -hw * 0.84, roofH), P(bonnet, -hw * 0.92, waistH),
        P(bonnet, hw * 0.92, waistH), P(0, hw * 0.84, roofH), GLASSV);
      quad(P(rearCowl * 0.7, -hw * 0.80, roofH), P(0, -hw * 0.80, roofH),
        P(0, hw * 0.80, roofH), P(rearCowl * 0.7, hw * 0.80, roofH), v.col);
      quad(P(boot, -hw * 0.88, waistH), P(rearCowl * 0.7, -hw * 0.80, roofH),
        P(rearCowl * 0.7, hw * 0.80, roofH), P(boot, hw * 0.88, waistH), GLASSV);
      quad(P(-hl, -hw, waistH * 0.85), P(boot, -hw, waistH), P(boot, hw, waistH), P(-hl, hw, waistH * 0.85), v.col);
      // Rear Wing Spoiler
      quad(P(-hl * 0.92, -hw * 0.85, waistH + 0.28), P(-hl * 0.75, -hw * 0.85, waistH + 0.28),
        P(-hl * 0.75, hw * 0.85, waistH + 0.28), P(-hl * 0.92, hw * 0.85, waistH + 0.28), [0.15, 0.15, 0.16]);
    } else if (t.kind === "small") {
      // Small city minicar (Trabant / Fiat style)
      const bonnet = hl * 0.25, cowl = hl * 0.20, rearCowl = -hl * 0.75;
      const waistH = 0.72, roofH = t.hi;
      for (const sgn of [-1, 1]) {
        const o = sgn * hw;
        quad(P(-hl, o, 0.22), P(hl, o, 0.22), P(hl, o, waistH), P(-hl, o, waistH), v.col);
        quad(P(rearCowl, o * 0.92, waistH), P(cowl, o * 0.92, waistH),
          P(cowl * 0.7, o * 0.84, roofH), P(rearCowl, o * 0.84, roofH), GLASSV);
        for (const wx of [-hl * 0.60, hl * 0.60])
          quad(P(wx - 0.28, o * 1.02, 0.05), P(wx + 0.28, o * 1.02, 0.05),
            P(wx + 0.28, o * 1.02, 0.52), P(wx - 0.28, o * 1.02, 0.52), TYRE);
      }
      quad(P(bonnet, -hw, waistH), P(hl, -hw, waistH * 0.90), P(hl, hw, waistH * 0.90), P(bonnet, hw, waistH), v.col);
      quad(P(cowl * 0.4, -hw * 0.86, roofH), P(bonnet, -hw * 0.92, waistH),
        P(bonnet, hw * 0.92, waistH), P(cowl * 0.4, hw * 0.86, roofH), GLASSV);
      // Contrasting white/cream roof
      quad(P(rearCowl, -hw * 0.84, roofH), P(cowl * 0.4, -hw * 0.84, roofH),
        P(cowl * 0.4, hw * 0.84, roofH), P(rearCowl, hw * 0.84, roofH), WHITE);
      quad(P(-hl * 0.92, -hw * 0.88, waistH), P(rearCowl, -hw * 0.84, roofH),
        P(rearCowl, hw * 0.84, roofH), P(-hl * 0.92, hw * 0.88, waistH), GLASSV);
      quad(P(-hl, -hw, 0.22), P(-hl, hw, 0.22), P(-hl, hw, waistH), P(-hl, -hw, waistH), v.col);
    } else if (t.kind === "car") {
      // Aerodynamic passenger car: bonnet, raked windscreen, roof, rear windscreen & boot
      const bonnet = hl * 0.32, cowl = hl * 0.28, rearCowl = -hl * 0.34, boot = -hl * 0.68;
      const waistH = 0.78, roofH = t.hi;
      for (const sgn of [-1, 1]) {
        const o = sgn * hw;
        // lower side body
        quad(P(-hl, o, 0.25), P(hl, o, 0.25), P(hl, o, waistH), P(-hl, o, waistH), v.col);
        // side glass
        quad(P(rearCowl, o * 0.94, waistH), P(cowl, o * 0.94, waistH),
          P(cowl * 0.6, o * 0.84, roofH), P(rearCowl * 0.8, o * 0.84, roofH), GLASSV);
        // wheels
        for (const wx of [-hl * 0.64, hl * 0.64])
          quad(P(wx - 0.34, o * 1.02, 0.05), P(wx + 0.34, o * 1.02, 0.05),
            P(wx + 0.34, o * 1.02, 0.62), P(wx - 0.34, o * 1.02, 0.62), TYRE);
      }
      // bonnet / hood
      quad(P(bonnet, -hw, waistH), P(hl, -hw, waistH * 0.88), P(hl, hw, waistH * 0.88), P(bonnet, hw, waistH), v.col);
      // windscreen
      quad(P(rearCowl * 0.2, -hw * 0.88, roofH), P(bonnet, -hw * 0.94, waistH),
        P(bonnet, hw * 0.94, waistH), P(rearCowl * 0.2, hw * 0.88, roofH), GLASSV);
      // roof
      quad(P(rearCowl * 0.8, -hw * 0.85, roofH), P(rearCowl * 0.2, -hw * 0.85, roofH),
        P(rearCowl * 0.2, hw * 0.85, roofH), P(rearCowl * 0.8, hw * 0.85, roofH), v.col);
      // rear window
      quad(P(boot, -hw * 0.92, waistH), P(rearCowl * 0.8, -hw * 0.85, roofH),
        P(rearCowl * 0.8, hw * 0.85, roofH), P(boot, hw * 0.92, waistH), GLASSV);
      // boot lid
      quad(P(-hl, -hw, waistH * 0.92), P(boot, -hw, waistH), P(boot, hw, waistH), P(-hl, hw, waistH * 0.92), v.col);
      // front and rear bumpers
      quad(P(hl, -hw, 0.25), P(hl, hw, 0.25), P(hl, hw, waistH * 0.88), P(hl, -hw, waistH * 0.88), v.col);
      quad(P(-hl, -hw, 0.25), P(-hl, hw, 0.25), P(-hl, hw, waistH * 0.92), P(-hl, -hw, waistH * 0.92), v.col);
    } else {
      // Lorry / Van
      const body = t.hi - 0.50, roof = t.hi;
      const cabFrom = t.kind === "lorry" ? hl - 2.8 : -hl * 0.3;
      for (const sgn of [-1, 1]) {
        const o = sgn * hw;
        quad(P(-hl, o, 0.28), P(hl, o, 0.28), P(hl, o, body), P(-hl, o, body), v.col);
        quad(P(cabFrom, o, body), P(hl, o, body), P(hl, o, roof), P(cabFrom, o, roof), GLASSV);
        if (t.kind === "lorry") {
          quad(P(-hl, o, body), P(cabFrom, o, body),
            P(cabFrom, o, roof - 0.15), P(-hl, o, roof - 0.15), [0.70, 0.71, 0.72]);
        }
        for (const wx of [-hl * 0.66, hl * 0.66])
          quad(P(wx - 0.38, o * 1.02, 0.06), P(wx + 0.38, o * 1.02, 0.06),
            P(wx + 0.38, o * 1.02, 0.72), P(wx - 0.38, o * 1.02, 0.72), TYRE);
      }
      quad(P(-hl, -hw, roof), P(hl, -hw, roof), P(hl, hw, roof), P(-hl, hw, roof),
        t.kind === "lorry" ? [0.72, 0.73, 0.74] : v.col);
      quad(P(hl, -hw, 0.28), P(hl, hw, 0.28), P(hl, hw, body), P(hl, -hw, body), v.col);
      quad(P(-hl, -hw, 0.28), P(-hl, hw, 0.28), P(-hl, hw, body), P(-hl, -hw, body), v.col);
    }

    // lamps: white headlights forward, red taillights back (bus renders its own recessed/vertical lamps)
    if (t.kind !== "bus") {
      for (const lx of [-hw * 0.66, hw * 0.66]) {
        quad(P(hl, lx - 0.16, 0.46), P(hl, lx + 0.16, 0.46),
          P(hl, lx + 0.16, 0.68), P(hl, lx - 0.16, 0.68), HEAD);
        quad(P(-hl, lx - 0.16, 0.48), P(-hl, lx + 0.16, 0.48),
          P(-hl, lx + 0.16, 0.68), P(-hl, lx - 0.16, 0.68),
          v.v < 1.0 ? [TAIL[0] * 1.7, TAIL[1], TAIL[2]] : TAIL);
      }
    }
  }
  return { verts: RT_BUF.v.subarray(0, RT_BUF.n), cols: RT_BUF.c.subarray(0, RT_BUF.n), count: RT_BUF.n / 3, inst, fleetInst };
}

// ----------------------------------------------------------- river traffic
//
// The Danube through the Bend is a working waterway, and from a train window
// the barge convoys are as much a part of it as the road. Nothing about the
// river is shipped as data, so the fairway is derived at load from the land
// cover raster that is already baked: at every kilometre along the line, cast
// a ray out to each side, measure how far the water class runs, and if the
// span is wide enough to be a river rather than a pond, take its midpoint.
// The result is a real centreline down the middle of the actual water.

export function danubeLane(trackPts, coverAt, demAt) {
  const raw = [];
  const step = 400;
  const m0 = trackPts[0][3], m1 = trackPts[trackPts.length - 1][3];
  const at = (m) => {
    const f = (m - m0) / 10;
    const i = Math.max(0, Math.min(trackPts.length - 2, Math.floor(f)));
    const u = f - i, a = trackPts[i], b = trackPts[i + 1];
    return [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])];
  };
  for (let m = m0 + step; m < m1 - step; m += step) {
    const p = at(m), q = at(m + 20);
    const dx = q[0] - p[0], dy = q[1] - p[1];
    const L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L;
    let best = null;
    for (const sg of [-1, 1]) {
      // walk out until water starts, then until it ends
      let a = -1, b = -1;
      for (let d = 30; d < 2600; d += 15) {
        const wet = coverAt(p[0] + nx * sg * d, p[1] + ny * sg * d) === 9;
        if (wet && a < 0) a = d;
        else if (!wet && a >= 0) { b = d; break; }
      }
      if (a < 0) continue;
      if (b < 0) b = 2600;
      const span = b - a;
      if (span < 160) continue;                 // a pond, a backwater, a lake
      if (!best || span > best.span) best = { span, mid: (a + b) / 2, sg };
    }
    if (!best) continue;
    raw.push([p[0] + nx * best.sg * best.mid, p[1] + ny * best.sg * best.mid, best.span]);
  }
  if (raw.length < 4) return null;
  // smooth: the raster is 26 m per pixel and the midpoint jitters with it
  const pts = [];
  for (let i = 0; i < raw.length; i++) {
    let sx = 0, sy = 0, sw = 0, n = 0;
    for (let k = Math.max(0, i - 2); k <= Math.min(raw.length - 1, i + 2); k++) {
      sx += raw[k][0]; sy += raw[k][1]; sw += raw[k][2]; n++;
    }
    pts.push([sx / n, sy / n, sw / n]);
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, len: cum[cum.length - 1] };
}

const VESSEL = [
  // a pushed convoy: the pusher is short and blunt, the barges are the length
  { kind: "convoy", len: 76, wid: 11.0, v: 4.2, w: 34 },
  { kind: "cruise", len: 110, wid: 11.4, v: 5.4, w: 22 },
  { kind: "cargo", len: 82, wid: 9.6, v: 4.6, w: 26 },
  { kind: "launch", len: 14, wid: 3.6, v: 7.5, w: 18 },
];

export class RiverTraffic {
  constructor(lane) {
    this.lane = lane;
    this.ships = [];
    this.ferries = [];
    if (!lane) return;
    // a working river, not a regatta
    const n = Math.max(4, Math.round(lane.len / 4500));
    for (let i = 0; i < n; i++) {
      let r = Math.random() * VESSEL.reduce((a, v) => a + v.w, 0), type = VESSEL[0];
      for (const v of VESSEL) { r -= v.w; if (r <= 0) { type = v; break; } }
      this.ships.push({
        s: Math.random() * lane.len, dir: Math.random() < 0.5 ? 1 : -1,
        type, v: type.v * (0.85 + Math.random() * 0.3),
        // upstream is slower than down; the Danube runs about 4 km/h here
        seed: (Math.random() * 1e6) | 0,
      });
    }
  }
  /** The Nagymaros–Visegrád ferry, which is a real fixture and runs straight
   *  across the fairway a few hundred metres from the line. Its path is the
   *  river's own width at that point, taken perpendicular to the lane. */
  addFerry(nearX, nearZ, name) {
    const L = this.lane;
    if (!L) return;
    let bi = 1, bd = 1e12;
    for (let i = 1; i < L.pts.length; i++) {
      const d = Math.hypot(L.pts[i][0] - nearX, L.pts[i][1] - nearZ);
      if (d < bd) { bd = d; bi = i; }
    }
    const a = L.pts[bi - 1], b = L.pts[bi];
    const dx = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dx, dz) || 1;
    const w = b[2] * 0.46;
    // if the fairway does not reach here, there is nothing to cross
    if (!(w > 20)) return;
    this.ferries.push({
      name, x: b[0], z: b[1], nx: -dz / n, nz: dx / n, halfW: Math.max(140, w),
      u: Math.random() * 2 - 1, dir: Math.random() < 0.5 ? 1 : -1,
      wait: Math.random() * 60, v: 0,
    });
  }

  step(dt) {
    if (!this.lane) return;
    for (const f of this.ferries) {
      if (f.wait > 0) { f.wait -= dt; f.v = 0; }
      else {
        // slow away from the ramp, full speed across, slow into the far ramp
        const dEnd = (f.dir > 0 ? (1 - f.u) : (f.u + 1)) * f.halfW;
        const cap = Math.min(4.2, Math.sqrt(Math.max(0, dEnd) * 2 * 0.5) + 0.4);
        f.v = Math.min(cap, f.v + 0.6 * dt);
        f.u += f.dir * (f.v / f.halfW) * dt;
        if (f.u >= 1) { f.u = 1; f.dir = -1; f.wait = 90; f.v = 0; }
        if (f.u <= -1) { f.u = -1; f.dir = 1; f.wait = 90; f.v = 0; }
      }
    }
    for (const sh of this.ships) {
      const drift = sh.dir > 0 ? 1.10 : 0.78;    // with the current, or against
      sh.s += sh.dir * sh.v * drift * dt;
      if (sh.s < 0) { sh.s = 0; sh.dir = 1; }
      if (sh.s > this.lane.len) { sh.s = this.lane.len; sh.dir = -1; }
    }
  }
  place(sh) {
    const L = this.lane;
    let i = 1;
    while (i < L.cum.length - 1 && L.cum[i] < sh.s) i++;
    const s0 = L.cum[i - 1], s1 = L.cum[i];
    const u = s1 > s0 ? (sh.s - s0) / (s1 - s0) : 0;
    const a = L.pts[i - 1], b = L.pts[i];
    const x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u;
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const n = Math.hypot(dx, dz) || 1;
    // keep to the right of the fairway, as river rules require
    const off = (a[2] + (b[2] - a[2]) * u) * 0.16 * sh.dir;
    return { x: x - dz / n * off, z: z + dx / n * off, fx: dx / n * sh.dir, fz: dz / n * sh.dir };
  }
}

const RIVER_BUF = { V: new FBuf(1 << 14), C: new FBuf(1 << 14) };

export function buildRiverTraffic(rt, camX, camZ, waterY, night, fleet = null, fleetInst = null) {
  const V = RIVER_BUF.V.reset(), C = RIVER_BUF.C.reset();
  if (!rt || !rt.lane) return { verts: new Float32Array(0), cols: new Float32Array(0), count: 0 };
  const fleetIdx = (nm) => fleet ? fleet.findIndex(m => m.name === nm) : -1;
  const push = (p, col) => { V.push(p[0], p[1], -p[2]); C.push(col[0], col[1], col[2]); };
  const quad = (a, b, c, d, col) => {
    push(a, col); push(b, col); push(c, col);
    push(a, col); push(c, col); push(d, col);
  };
  const HULL = [0.20, 0.20, 0.22], DECK = [0.34, 0.31, 0.27];
  const WHITE = [0.84, 0.86, 0.88], WIN = night > 0.4 ? [1.5, 1.32, 0.86] : [0.10, 0.12, 0.15];
  const RUST = [0.32, 0.24, 0.19];
  const NAVG = [0.2, 1.7, 0.35], NAVR = [1.7, 0.15, 0.12];

  for (const sh of rt.ships) {
    const q = rt.place(sh);
    if (Math.hypot(q.x - camX, q.z - camZ) > 6000) continue;
    const t = sh.type, hl = t.len * 0.5, hw = t.wid * 0.5;
    const fx = q.fx, fz = q.fz, rx = -fz, rz = fx;
    const P = (along, across, up) => [
      q.x + fx * along + rx * across, waterY + up, q.z + fz * along + rz * across];
    const draft = -0.7, free = t.kind === "launch" ? 0.9 : 1.9;
    const bow = hl - t.len * 0.10;
    let drew3D = false;
    if (fleet && fleetInst) {
      const yaw = Math.atan2(fx, fz);
      if (t.kind === "cruise") {
        const fi = fleetIdx("ship_cruise");
        if (fi >= 0) { fleetInst[fi].push(q.x, waterY - 0.35, -q.z, yaw, t.len, fleet[fi].skins[0], 0, 0); drew3D = true; }
      } else if (t.kind === "cargo") {
        const fi = fleetIdx("ship_cargo");
        if (fi >= 0) { fleetInst[fi].push(q.x, waterY - 0.35, -q.z, yaw, t.len, fleet[fi].skins[0], 0, 0); drew3D = true; }
      } else if (t.kind === "convoy") {
        const fiB = fleetIdx("ship_convoy"), fiT = fleetIdx("ship_tug");
        if (fiB >= 0 && fiT >= 0) {
          fleetInst[fiB].push(q.x + fx * t.len * 0.11, waterY - 0.35, -(q.z + fz * t.len * 0.11), yaw, t.len * 0.78, fleet[fiB].skins[0], 0, 0);
          fleetInst[fiT].push(q.x - fx * hl * 0.72, waterY - 0.30, -(q.z - fz * hl * 0.72), yaw, t.len * 0.25, fleet[fiT].skins[0], 0, 0);
          drew3D = true;
        }
      } else {
        const fi = fleetIdx((sh.seed % 2) === 0 ? "ship_launch" : "ship_sail");
        if (fi >= 0) { fleetInst[fi].push(q.x, waterY - 0.25, -q.z, yaw, t.len, fleet[fi].skins[0], 0, 0); drew3D = true; }
      }
    }
    if (!drew3D) {
      // hull: a shallow box with a raked bow, sitting low in the water
      for (const sgn of [-1, 1]) {
        quad(P(-hl, sgn * hw, draft), P(bow, sgn * hw, draft),
          P(bow, sgn * hw, free), P(-hl, sgn * hw, free), t.kind === "cruise" ? WHITE : HULL);
        quad(P(bow, sgn * hw, draft), P(hl, sgn * hw * 0.25, draft),
          P(hl, sgn * hw * 0.25, free), P(bow, sgn * hw, free), t.kind === "cruise" ? WHITE : HULL);
      }
      quad(P(-hl, -hw, draft), P(bow, -hw, draft), P(bow, hw, draft), P(-hl, hw, draft), HULL);
      quad(P(-hl, -hw, free), P(bow, -hw, free), P(bow, hw, free), P(-hl, hw, free), DECK);
      quad(P(bow, -hw, free), P(hl, -hw * 0.25, free), P(hl, hw * 0.25, free), P(bow, hw, free), DECK);
      quad(P(-hl, -hw, draft), P(-hl, hw, draft), P(-hl, hw, free), P(-hl, -hw, free), HULL);
      if (t.kind === "cruise") {
        for (let d = 0; d < 3; d++) {
          const y0 = free + d * 2.5, y1 = y0 + 2.5;
          for (const sgn of [-1, 1]) {
            quad(P(-hl * 0.94, sgn * hw * 0.96, y0), P(hl * 0.86, sgn * hw * 0.96, y0),
              P(hl * 0.86, sgn * hw * 0.96, y0 + 0.7), P(-hl * 0.94, sgn * hw * 0.96, y0 + 0.7), WHITE);
            quad(P(-hl * 0.94, sgn * hw * 0.96, y0 + 0.7), P(hl * 0.86, sgn * hw * 0.96, y0 + 0.7),
              P(hl * 0.86, sgn * hw * 0.96, y0 + 1.9), P(-hl * 0.94, sgn * hw * 0.96, y0 + 1.9), WIN);
            quad(P(-hl * 0.94, sgn * hw * 0.96, y0 + 1.9), P(hl * 0.86, sgn * hw * 0.96, y0 + 1.9),
              P(hl * 0.86, sgn * hw * 0.96, y1), P(-hl * 0.94, sgn * hw * 0.96, y1), WHITE);
          }
          for (const ee of [-hl * 0.94, hl * 0.86])
            quad(P(ee, -hw * 0.96, y0), P(ee, hw * 0.96, y0), P(ee, hw * 0.96, y1), P(ee, -hw * 0.96, y1), WHITE);
          quad(P(-hl * 0.94, -hw * 0.96, y1), P(hl * 0.86, -hw * 0.96, y1), P(hl * 0.86, hw * 0.96, y1), P(-hl * 0.94, hw * 0.96, y1), WHITE);
        }
      } else if (t.kind === "convoy" || t.kind === "cargo") {
        const hold = free + 1.5;
        for (const sgn of [-1, 1])
          quad(P(-hl * 0.72, sgn * hw * 0.92, free), P(hl * 0.80, sgn * hw * 0.92, free),
            P(hl * 0.80, sgn * hw * 0.92, hold), P(-hl * 0.72, sgn * hw * 0.92, hold), RUST);
        for (const ee of [-hl * 0.72, hl * 0.80])
          quad(P(ee, -hw * 0.92, free), P(ee, hw * 0.92, free), P(ee, hw * 0.92, hold), P(ee, -hw * 0.92, hold), RUST);
        const laden = (sh.seed % 3) !== 0;
        quad(P(-hl * 0.70, -hw * 0.88, laden ? hold - 0.25 : free + 0.2),
          P(hl * 0.78, -hw * 0.88, laden ? hold - 0.25 : free + 0.2),
          P(hl * 0.78, hw * 0.88, laden ? hold - 0.25 : free + 0.2),
          P(-hl * 0.70, hw * 0.88, laden ? hold - 0.25 : free + 0.2),
          laden ? [0.28, 0.24, 0.18] : [0.14, 0.13, 0.12]);
        const wx0 = -hl * 0.96, wx1 = -hl * 0.76;
        for (const sgn of [-1, 1]) {
          quad(P(wx0, sgn * 2.4, free), P(wx1, sgn * 2.4, free), P(wx1, sgn * 2.4, free + 1.2), P(wx0, sgn * 2.4, free + 1.2), WHITE);
          quad(P(wx0, sgn * 2.4, free + 1.2), P(wx1, sgn * 2.4, free + 1.2), P(wx1, sgn * 2.4, free + 3.0), P(wx0, sgn * 2.4, free + 3.0), WIN);
        }
        for (const ee of [wx0, wx1])
          quad(P(ee, -2.4, free), P(ee, 2.4, free), P(ee, 2.4, free + 3.0), P(ee, -2.4, free + 3.0), WHITE);
        quad(P(wx0, -2.4, free + 3.0), P(wx1, -2.4, free + 3.0), P(wx1, 2.4, free + 3.0), P(wx0, 2.4, free + 3.0), WHITE);
      } else {
        for (const sgn of [-1, 1])
          quad(P(-2.2, sgn * hw * 0.8, free), P(2.2, sgn * hw * 0.8, free), P(2.2, sgn * hw * 0.8, free + 1.5), P(-2.2, sgn * hw * 0.8, free + 1.5), WIN);
        quad(P(-2.2, -hw * 0.8, free + 1.5), P(2.2, -hw * 0.8, free + 1.5), P(2.2, hw * 0.8, free + 1.5), P(-2.2, hw * 0.8, free + 1.5), WHITE);
      }
    }
    // navigation lights: green to starboard, red to port, as they must be
    const lz = free + (t.kind === "cruise" ? 7.6 : 3.2);
    quad(P(bow * 0.9, hw * 0.9, lz), P(bow * 0.9 + 0.5, hw * 0.9, lz),
      P(bow * 0.9 + 0.5, hw * 0.9, lz + 0.5), P(bow * 0.9, hw * 0.9, lz + 0.5),
      [NAVG[0] * (0.3 + night), NAVG[1] * (0.3 + night), NAVG[2] * (0.3 + night)]);
    quad(P(bow * 0.9, -hw * 0.9, lz), P(bow * 0.9 + 0.5, -hw * 0.9, lz),
      P(bow * 0.9 + 0.5, -hw * 0.9, lz + 0.5), P(bow * 0.9, -hw * 0.9, lz + 0.5),
      [NAVR[0] * (0.3 + night), NAVR[1] * (0.3 + night), NAVR[2] * (0.3 + night)]);
    // wake: a pale wedge trailing astern, on the water surface
    if (sh.v > 0.5) {
      const wake = [0.72, 0.78, 0.80];
      quad(P(-hl, -hw * 0.5, 0.06), P(-hl - t.len * 0.9, -hw * 2.4, 0.05),
        P(-hl - t.len * 0.9, hw * 2.4, 0.05), P(-hl, hw * 0.5, 0.06), wake);
    }
  }

  // the ferry: a blunt open deck with a wheelhouse to one side and, more
  // often than not, a couple of cars sitting on it
  for (const f of (rt.ferries || [])) {
    if (Math.hypot(f.x - camX, f.z - camZ) > 6000) continue;
    const cx = f.x + f.nx * f.halfW * f.u, cz = f.z + f.nz * f.halfW * f.u;
    const fx = f.nx * f.dir, fz = f.nz * f.dir, rx = -fz, rz = fx;
    const P = (a2, b2, u2) => [cx + fx * a2 + rx * b2, waterY + u2, cz + fz * a2 + rz * b2];
    const fiF = fleetInst ? fleetIdx("ship_ferry") : -1;
    if (fiF >= 0) {
      fleetInst[fiF].push(cx, waterY - 0.25, -cz, Math.atan2(fx, fz), 28.0, fleet[fiF].skins[0], 0, 0);
      continue;
    }
    const hl = 17, hw = 5.4, free = 1.3;
    for (const sgn of [-1, 1]) {
      quad(P(-hl, sgn * hw, -0.5), P(hl, sgn * hw, -0.5),
        P(hl, sgn * hw, free), P(-hl, sgn * hw, free), [0.22, 0.26, 0.30]);
    }
    for (const ee of [-hl, hl])
      quad(P(ee, -hw, -0.5), P(ee, hw, -0.5), P(ee, hw, free), P(ee, -hw, free),
        [0.20, 0.23, 0.27]);
    quad(P(-hl, -hw, free), P(hl, -hw, free), P(hl, hw, free), P(-hl, hw, free),
      [0.30, 0.29, 0.28]);
    quad(P(-hl, -hw, -0.5), P(hl, -hw, -0.5), P(hl, hw, -0.5), P(-hl, hw, -0.5),
      [0.16, 0.16, 0.18]);
    // wheelhouse on the starboard side
    for (const sgn of [-1, 1])
      quad(P(-2.0, hw * 0.55 + sgn * 0.9, free), P(2.0, hw * 0.55 + sgn * 0.9, free),
        P(2.0, hw * 0.55 + sgn * 0.9, free + 2.4), P(-2.0, hw * 0.55 + sgn * 0.9, free + 2.4),
        WIN);
    quad(P(-2.0, hw * 0.55 - 0.9, free + 2.4), P(2.0, hw * 0.55 - 0.9, free + 2.4),
      P(2.0, hw * 0.55 + 0.9, free + 2.4), P(-2.0, hw * 0.55 + 0.9, free + 2.4), WHITE);
    // a car or two on the deck
    for (let i = 0; i < 2; i++) {
      const cxo = -8 + i * 8;
      const col = i ? [0.55, 0.15, 0.13] : [0.72, 0.73, 0.75];
      for (const sgn of [-1, 1])
        quad(P(cxo - 2.1, sgn * 0.9 - 1.6, free + 0.3), P(cxo + 2.1, sgn * 0.9 - 1.6, free + 0.3),
          P(cxo + 2.1, sgn * 0.9 - 1.6, free + 1.6), P(cxo - 2.1, sgn * 0.9 - 1.6, free + 1.6), col);
      quad(P(cxo - 2.1, -0.7 - 1.6, free + 1.6), P(cxo + 2.1, -0.7 - 1.6, free + 1.6),
        P(cxo + 2.1, 0.7 - 1.6, free + 1.6), P(cxo - 2.1, 0.7 - 1.6, free + 1.6), col);
    }
  }
  return { verts: V.view(), cols: C.view(), count: V.length / 3 };
}
