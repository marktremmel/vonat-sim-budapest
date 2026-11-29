import { tt } from "./i18n.js";
// The scorecard of a run. Five things a driver is judged on, each 0..100:
//
//   pontosság   punctuality: lateness at each call against the booked path
//   megállás    stop accuracy: metres from the stop mark; a missed stop is 0
//   biztonság   safety: signals passed at danger, overspeed, vigilance brakes
//   kényelem    comfort: hard acceleration and braking, the emergency brake
//   energia     energy: net traction energy per tonne-km (the ED brake's
//               feedback counts back)
//
// Only what you drive yourself is scored. Distance run on the automatic
// driver is counted, and a run with more than a tenth of it on automatic is
// "assisted": it gets its card but no stars and no personal best.

const W = { punct: 0.30, stop: 0.25, safety: 0.25, comfort: 0.10, energy: 0.10 };
export const CATS = [
  ["punct", tt("Pontosság", "Punctuality")], ["stop", tt("Megállás", "Stopping")], ["safety", tt("Biztonság", "Safety")],
  ["comfort", tt("Kényelem", "Comfort")], ["energy", tt("Energia", "Energy")],
];
export const starsFor = total => total >= 88 ? 3 : total >= 72 ? 2 : total >= 55 ? 1 : 0;
const clamp100 = x => Math.max(0, Math.min(100, x));

export class RunScore {
  constructor(driver) {
    this.driver = driver;
    this.ev = driver.events.length;         // events before this run are not ours
    this.e0 = driver.eTr; this.r0 = driver.eRegen;
    this.calls = [];                        // {name, late}
    this.stops = [];                        // {name, err} or {name, miss: true}
    this.spads = 0; this.evm = 0; this.emerg = 0;
    this.overPts = 0; this.overT = 0;       // overspeed: penalty points, and the current stretch
    this.harsh = 0; this.jerks = 0;
    this.manualM = 0; this.autoM = 0;
    this.aLast = 0; this.jerkCool = 0;
    this.wasEmerg = false; this.wasVig = false;
    this.messages = [];                     // {text, t}
  }
  say(text, t = 4, tone = "") { this.messages.push({ text, t, tone }); }

  /** Every running frame. limit in km/h. */
  step(dt, limit) {
    const d = this.driver;
    if (dt <= 0) return;
    const dm = d.v * dt;
    if (d.auto) { this.autoM += dm; this.aLast = d.aEff; this.pullEvents(true); return; }
    this.manualM += dm;
    // overspeed: a grace of 3 km/h, then points by the second and by how far over
    const over = d.v * 3.6 - limit;
    if (over > 3) {
      this.overPts += dt * (1 + over / 5);
      if (this.overT === 0) this.say(tt(`Sebességtúllépés: ${Math.round(d.v * 3.6)} km/h, szabad ${Math.round(limit)}`, `Overspeed: ${Math.round(d.v * 3.6)} km/h, limit ${Math.round(limit)}`), 3, "bad");
      this.overT += dt;
    } else this.overT = 0;
    // comfort: more than 1.2 m/s² either way is felt in the aisle; a sudden
    // change of acceleration (jerk) spills the coffee
    if (Math.abs(d.aEff) > 1.2 && d.v > 0.5) this.harsh += dt;
    const jerk = (d.aEff - this.aLast) / dt;
    this.aLast = d.aEff;
    this.jerkCool -= dt;
    if (Math.abs(jerk) > 3.0 && d.v > 1 && this.jerkCool <= 0) { this.jerks++; this.jerkCool = 1.5; }
    if (d.emergency && !this.wasEmerg && d.v > 1) { this.emerg++; this.say(tt("Vészfékezés", "Emergency brake"), 3, "bad"); }
    this.wasEmerg = d.emergency;
    if (d.vigPenalty > 0 && !this.wasVig) { this.evm++; this.say(tt("Éberségi kényszerfékezés (EVM)", "Vigilance penalty brake (EVM)"), 5, "bad"); }
    this.wasVig = d.vigPenalty > 0;
    this.pullEvents(false);
  }
  pullEvents(auto) {
    const E = this.driver.events;
    for (; this.ev < E.length; this.ev++) {
      const e = E[this.ev];
      if (e.auto || auto) continue;
      if (e.type === "stop") {
        this.stops.push({ name: e.name, err: e.err });
        const a = Math.abs(e.err);
        this.say(a < 2 ? `${e.name}: ${tt("pontosan a jelnél", "right on the mark")}` : `${e.name}: ${a.toFixed(0)} m ${e.err > 0 ? tt("rövid", "short") : tt("túlfutás", "overrun")}`, 4,
                 a < 5 ? "good" : a > 15 ? "bad" : "");
      } else if (e.type === "miss") {
        this.stops.push({ name: e.name, miss: true });
        this.say(`${e.name}: ${tt("kihagytad a megállót!", "you missed the stop!")}`, 6, "bad");
      }
    }
  }
  spad() { if (!this.driver.auto) { this.spads++; this.say(tt("Megállj-t mutató jelző meghaladása!", "Signal passed at danger!"), 8, "bad"); } }
  onCall(name, late) {
    if (this.driver.auto) return;
    this.calls.push({ name, late });
    const m = Math.round(late / 60);
    this.say(Math.abs(late) < 60 ? `${name}: ${tt("menetrend szerint", "on time")}` : `${name}: ${m > 0 ? "+" : ""}${m} min`, 3.5,
             Math.abs(late) < 60 ? "good" : late > 180 ? "bad" : "");
  }

  categories() {
    const d = this.driver;
    const avg = (xs) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
    // punctuality: a minute either way is on time; five minutes late is 0;
    // early is only half as bad (you wait, but you should not have run early)
    const punct = avg(this.calls.map(c => {
      const l = c.late > 0 ? c.late : -c.late * 0.5;
      return clamp100(100 - Math.max(0, l - 60) / 240 * 100);
    }));
    // stops: within 2 m is perfect, 30 m is nothing
    const stop = avg(this.stops.map(s => s.miss ? 0 : clamp100(100 - Math.max(0, Math.abs(s.err) - 2) / 28 * 100)));
    const safety = this.derailed ? 0 : clamp100(100 - 60 * this.spads - 25 * this.evm - 1.5 * this.overPts);
    const comfort = clamp100(100 - 4 * this.harsh - 3 * this.jerks - 20 * this.emerg);
    // energy per tonne-km, Wh; a gentle EMU run is ~15, a thrashed one 40+
    const km = this.manualM / 1000;
    let energy = null;
    if (km > 0.5) {
      const wh = Math.max(0, (d.eTr - this.e0) - (d.eRegen - this.r0)) / 3600 / (d.s.massT * km);
      this.whtkm = wh;
      energy = clamp100(100 - Math.max(0, wh - 15) / 30 * 100);
    }
    return { punct, stop, safety, comfort, energy };
  }
  result() {
    const c = this.categories();
    let tot = 0, w = 0;
    for (const [k] of CATS) if (c[k] != null) { tot += c[k] * W[k]; w += W[k]; }
    const total = w ? Math.round(tot / w) : 0;
    const auto = this.autoM > 0.1 * (this.autoM + this.manualM), short = this.manualM < 500;
    const assisted = auto || short;
    const why = this.derailed ? tt("A kisiklás nem kap csillagot.", "No stars for a derailment.")
              : auto ? tt("Az automata vezetett — ez a menet nem kap csillagot.", "The automatic driver drove — no stars for this run.")
              : short ? tt("Fél kilométernél rövidebb menet nem kap csillagot.", "No stars for a run under half a kilometre.") : "";
    return { cats: c, total, assisted, why, stars: assisted || this.derailed ? 0 : starsFor(total),
             km: this.manualM / 1000, whtkm: this.whtkm };
  }
}

const BKK_W = { stop: 0.30, dwell: 0.25, time: 0.20, comfort: 0.15, safety: 0.10 };
export const BKK_CATS = [
  ["stop", tt("Megállás", "Stop align")],
  ["dwell", tt("Ajtók & csere", "Doors & dwell")],
  ["time", tt("Menetrend", "Timetable")],
  ["comfort", tt("Komfort", "Comfort")],
  ["safety", tt("Biztonság", "Door safety")],
];

export const BKK_DWELL_TARGET = 4.0;

/** Scored BKK tram / bus / metro timetable shift. */
export class BkkRunScore {
  constructor(mission, stops, startSimSec = 0) {
    this.mission = mission;
    this.startSec = startSimSec;
    this.elapsed = 0;
    this.idx = 0;
    this.finished = false;
    this.comfortPenalty = 0;
    this.safetyPenalty = 0;
    const cruise = mission.mode === "metro" ? 13.0 : mission.mode === "bus" ? 9.0 : 8.5;
    let curSec = 0;
    let prevS = stops.length ? Math.max(0, stops[0].s - 120) : 0;
    this.stops = stops.map((st) => {
      const dist = Math.max(40, st.s - prevS);
      curSec += dist / cruise + 14;
      prevS = st.s;
      return {
        s: st.s,
        name: st.name,
        schedSec: curSec,
        done: false,
        missed: false,
        chimePlayed: false,
        alignErr: null,
        dwellSec: 0,
        lateSec: 0,
        doneNotified: false,
      };
    });
  }

  currentStop() {
    return this.idx < this.stops.length ? this.stops[this.idx] : null;
  }

  /** Step one frame of a BKK shift. Returns event or null. */
  recordStep(dt, { s, v, prevV = v, doors = false, throttle = 0 }) {
    if (this.finished || dt <= 0) return null;
    this.elapsed += dt;
    const cur = this.currentStop();
    if (!cur) {
      this.finished = true;
      return { type: "finished" };
    }

    // Ride comfort: sudden deceleration spikes (> 2.3 m/s^2)
    const decel = (prevV - v) / dt;
    if (decel > 2.3 && v > 1.2) this.comfortPenalty += dt * (decel - 2.0) * 6;

    // Door safety: applying traction with doors open
    if (doors && throttle > 0.08) this.safetyPenalty += dt * 18;

    const err = s - cur.s;
    const inZone = Math.abs(err) <= 22;

    // Missed stop: rolled past > 30 m beyond target stop without finishing dwell
    if (err > 30 && !cur.done) {
      cur.missed = true;
      cur.alignErr = Math.abs(err);
      this.safetyPenalty += 12;
      const missedStop = cur;
      this.idx++;
      if (this.idx >= this.stops.length) {
        this.finished = true;
        return { type: "finished", missedLast: missedStop };
      }
      return { type: "missed", stop: missedStop };
    }

    // Stopped inside platform / stop zone with doors open -> passenger dwell
    if (inZone && v < 0.35 && doors) {
      if (cur.alignErr == null || Math.abs(err) < cur.alignErr) {
        cur.alignErr = Math.abs(err);
      }
      cur.dwellSec += dt;
      if (cur.dwellSec >= BKK_DWELL_TARGET && !cur.done) {
        cur.done = true;
        cur.lateSec = Math.max(0, this.elapsed - cur.schedSec);
        if (!cur.doneNotified) {
          cur.doneNotified = true;
          return { type: "dwell_done", stop: cur, alignErr: cur.alignErr };
        }
      }
    }

    // Closing doors after finishing dwell advances to the next stop (or ends final stop)
    if (cur.done && !doors) {
      this.idx++;
      if (this.idx >= this.stops.length) {
        this.finished = true;
        return { type: "finished" };
      }
      return { type: "departed", stop: cur };
    }

    return null;
  }

  result() {
    const doneStops = this.stops.filter(x => x.done);
    const missedStops = this.stops.filter(x => x.missed);
    const evaluated = this.stops.filter(x => x.done || x.missed);
    const nTot = Math.max(1, this.stops.length);

    const stopScore = evaluated.length
      ? evaluated.reduce((acc, st) => {
          if (st.missed) return acc;
          const e = st.alignErr == null ? 22 : st.alignErr;
          return acc + clamp100(100 - Math.max(0, e - 4) / 18 * 100);
        }, 0) / nTot
      : 100;

    const dwellScore = clamp100(
      (this.stops.reduce((acc, st) => acc + Math.min(1, st.dwellSec / BKK_DWELL_TARGET), 0) / nTot) * 100
    );

    const timeScore = evaluated.length
      ? evaluated.reduce((acc, st) => {
          if (st.missed) return acc + 25;
          return acc + clamp100(100 - Math.max(0, st.lateSec - 12) / 60 * 100);
        }, 0) / nTot
      : 100;

    const comfort = clamp100(100 - this.comfortPenalty);
    const safety = clamp100(100 - this.safetyPenalty - missedStops.length * 10);

    const cats = { stop: stopScore, dwell: dwellScore, time: timeScore, comfort, safety };
    const total = Math.round(
      cats.stop * BKK_W.stop + cats.dwell * BKK_W.dwell + cats.time * BKK_W.time +
      cats.comfort * BKK_W.comfort + cats.safety * BKK_W.safety
    );
    const stopsDone = doneStops.length;
    const stopsMissed = missedStops.length;
    const why = stopsMissed
      ? tt(`${stopsMissed} kihagyott megálló.`, `${stopsMissed} missed stop(s).`)
      : tt(`${stopsDone}/${this.stops.length} megálló teljesítve.`, `${stopsDone}/${this.stops.length} stops completed.`);
    return {
      cats,
      total,
      stars: starsFor(total),
      assisted: false,
      why,
      stopsDone,
      stopsMissed,
      stopsTotal: this.stops.length,
    };
  }
}

const STUNT_W = { gates: 0.45, speed: 0.25, stunts: 0.20, clean: 0.10 };
export const STUNT_CATS = [
  ["gates", tt("Kapuk", "Checkpoints")],
  ["speed", tt("Időbónusz", "Speed & time")],
  ["stunts", tt("Ugratás", "Jump stunts")],
  ["clean", tt("Tiszta menet", "Clean ride")],
];

/** Scored MOL Bubi / E-Scooter Hero Zone checkpoint & jump stunt run. */
export class StuntRunScore {
  constructor(mission, waypoints) {
    this.mission = mission;
    this.waypoints = waypoints;
    this.idx = 0;
    this.timeLimit = mission.timeLimit || 150;
    this.timeLeft = this.timeLimit;
    this.elapsed = 0;
    this.jumps = 0;
    this.airTime = 0;
    this.stuntPts = 0;
    this.wipeouts = 0;
    this.prevAirY = 0;
    this.prevBail = false;
    this.curJumpAir = 0;
    this.finished = false;
    this.timedOut = false;
  }

  currentWaypoint() {
    return this.idx < this.waypoints.length ? this.waypoints[this.idx] : null;
  }

  /** Step one frame of a Bubi / E-Scooter checkpoint run. */
  recordStep(dt, car) {
    if (this.finished || dt <= 0) return null;
    this.elapsed += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);

    const airY = car.airY || 0;
    const bailed = !!car.bail;
    let jumpEv = null;

    if (airY > 0.05 && !bailed) {
      this.airTime += dt;
      this.curJumpAir += dt;
    }
    if (this.prevAirY > 0.22 && airY <= 0.03 && !bailed) {
      const air = Math.max(0.2, this.curJumpAir);
      const pts = Math.round(120 + Math.min(280, air * 320));
      this.jumps++;
      this.stuntPts += pts;
      jumpEv = { type: "jump", pts, air };
      this.curJumpAir = 0;
    }
    if (airY <= 0.03) this.curJumpAir = 0;
    this.prevAirY = airY;

    if (bailed && !this.prevBail) {
      this.wipeouts++;
    }
    this.prevBail = bailed;

    const wp = this.currentWaypoint();
    if (wp && Math.hypot(car.x - wp.x, car.n - wp.n) <= 13.0) {
      const hitIdx = this.idx + 1;
      const total = this.waypoints.length;
      this.idx++;
      if (this.idx >= total) {
        this.finished = true;
        return { type: "finished", wp, idx: hitIdx, total };
      }
      this.timeLeft = Math.min(this.timeLimit + 30, this.timeLeft + 5);
      return { type: "gate", wp, idx: hitIdx, total };
    }

    if (this.timeLeft <= 0) {
      this.finished = true;
      this.timedOut = true;
      return { type: "timeout" };
    }

    return jumpEv;
  }

  result() {
    const gatesTotal = Math.max(1, this.waypoints.length);
    const gatesHit = this.idx;
    const gates = clamp100((gatesHit / gatesTotal) * 100);
    const speed = this.timedOut ? 0 : clamp100(40 + (this.timeLeft / Math.max(1, this.timeLimit)) * 60);
    const stunts = clamp100(Math.min(100, this.jumps * 22 + this.airTime * 35));
    const clean = clamp100(100 - this.wipeouts * 25);

    const cats = { gates, speed, stunts, clean };
    const total = Math.round(
      cats.gates * STUNT_W.gates + cats.speed * STUNT_W.speed +
      cats.stunts * STUNT_W.stunts + cats.clean * STUNT_W.clean
    );
    const why = this.timedOut
      ? tt(`Lejárt az idő (${gatesHit}/${gatesTotal} kapu).`, `Time expired (${gatesHit}/${gatesTotal} gates).`)
      : tt(`${gatesHit}/${gatesTotal} kapu · ${this.jumps} ugratás (+${this.stuntPts} pt).`, `${gatesHit}/${gatesTotal} gates · ${this.jumps} jumps (+${this.stuntPts} pts).`);
    return {
      cats,
      total,
      stars: starsFor(total),
      assisted: false,
      why,
      gatesHit,
      gatesTotal,
      jumps: this.jumps,
      stuntPts: this.stuntPts,
      wipeouts: this.wipeouts,
      elapsed: this.elapsed,
    };
  }
}
