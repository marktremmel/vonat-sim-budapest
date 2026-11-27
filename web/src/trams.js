import { FBuf } from "./engine.js";
import { metresPerDegree } from "./city.js";
import { roadSurfaceAt, underpassDip } from "./geom.js";
import { buildMetroRoutes } from "./metro.js";

const TRAM_BUF = { V: new FBuf(1 << 16), C: new FBuf(1 << 16) };

const TRAM_HEADWAY = {
  "4": 240, "6": 240, "1": 360, "2": 540, "3": 480, "56": 600, "61": 600,
  "7E": 240, "9": 300, "16": 420, "105": 360,
  "70": 360, "72": 360, "76": 420,
  "M1": 180, "M2": 200, "M4": 210,
};
const TRAM_MODEL = {   // [sections, section length, articulation gap, height, kind]
  "4": [6, 8.85, 0.28, 3.38, "combino"], "6": [6, 8.85, 0.28, 3.38, "combino"],
  "1": [5, 11.0, 0.28, 3.42, "caf"], "3": [3, 11.2, 0.28, 3.40, "caf"],
  "2": [2, 13.0, 0.42, 3.30, "ganz"],
  "56": [2, 14.7, 0.72, 3.25, "tatra"], "61": [2, 14.7, 0.72, 3.25, "tatra"],
  "7E": [2, 8.9, 0.55, 3.16, "bus_artic"], "9": [2, 8.9, 0.55, 3.16, "bus_artic"],
  "16": [1, 11.8, 0.0, 3.12, "bus_solo"], "105": [1, 12.0, 0.0, 3.14, "bus_solo"],
  "70": [1, 12.0, 0.0, 3.28, "trolley_solo"],
  "72": [2, 8.9, 0.55, 3.30, "trolley_artic"],
  "76": [1, 12.0, 0.0, 3.28, "trolley_solo"],
  "M1": [3, 9.8, 0.32, 2.72, "metro_m1"],
  "M2": [5, 13.4, 0.30, 3.45, "metro_m2"],
  "M4": [4, 13.4, 0.30, 3.45, "metro_m4"],
};
const TRAM_YEL = [0.96, 0.76, 0.08], TRAM_YEL_D = [0.78, 0.60, 0.06],
  TRAM_WHITE = [0.92, 0.92, 0.90], TRAM_WIN = [0.09, 0.14, 0.21],
  TRAM_ROOF = [0.60, 0.62, 0.64], TRAM_SKIRT = [0.19, 0.20, 0.22], TRAM_LAMP = [2.2, 2.1, 1.8],
  TRAM_DOOR = [0.14, 0.18, 0.22], TRAM_BOGIE = [0.11, 0.11, 0.12],
  TRAM_TAIL = [1.8, 0.16, 0.12], TRAM_LED = [1.45, 0.92, 0.18],
  TRAM_BKK_BLUE = [0.06, 0.56, 0.88], TRAM_ARRIVA_NAVY = [0.08, 0.26, 0.44],
  TRAM_BKK_RED = [0.78, 0.11, 0.14], TRAM_BKK_RED_D = [0.54, 0.08, 0.10],
  TRAM_RIM = [0.78, 0.80, 0.83];
const TRAM_V_CRUISE = 9.0, TRAM_DWELL = 20;

// Geographically anchored Budapest BKK / Arriva bus & trolleybus lines (both directions)
const BKK_TRANSIT_SPEC = [
  {
    ref: "7E", mode: "bus", from: "Újpalota / Bosnyák tér", to: "Blaha · Móricz Zsigmond körtér",
    pts: [[47.5193, 19.1072], [47.5096, 19.0954], [47.5004, 19.0825], [47.4966, 19.0706],
    [47.4945, 19.0604], [47.4926, 19.0554], [47.4911, 19.0510], [47.4904, 19.0464],
    [47.4900, 19.0442], [47.4839, 19.0531], [47.4773, 19.0464]],
    names: ["Bosnyák tér", "Zugló vá.", "Keleti pályaudvar", "Blaha Lujza tér", "Astoria",
      "Ferenciek tere", "Erzsébet híd", "Döbrentei tér", "Szt. Gellért tér", "Móricz Zsigmond körtér"],
  },
  {
    ref: "9", mode: "bus", from: "Margit híd budai hídfő", to: "Deák tér · Kálvin tér",
    pts: [[47.5150, 19.0389], [47.5142, 19.0437], [47.5127, 19.0485], [47.5105, 19.0562],
    [47.5042, 19.0555], [47.4979, 19.0543], [47.4945, 19.0604], [47.4896, 19.0615]],
    names: ["Margit híd, budai hídfő", "Margitsziget", "Jászai Mari tér", "Nyugati pályaudvar",
      "Arany János utca", "Deák Ferenc tér", "Astoria", "Kálvin tér"],
  },
  {
    ref: "105", mode: "bus", from: "Clark Ádám tér", to: "Andrássy út · Hősök tere",
    pts: [[47.4982, 19.0403], [47.4989, 19.0437], [47.4998, 19.0472], [47.4979, 19.0543],
    [47.5015, 19.0582], [47.5053, 19.0634], [47.5096, 19.0695], [47.5147, 19.0778]],
    names: ["Clark Ádám tér", "Lánchíd", "Széchenyi István tér", "Deák Ferenc tér",
      "Opera", "Oktogon", "Kodály körönd", "Hősök tere"],
  },
  {
    ref: "16", mode: "bus", from: "Deák Ferenc tér", to: "Budavári Palota (Dísz tér)",
    pts: [[47.4979, 19.0543], [47.4998, 19.0472], [47.4989, 19.0437], [47.4982, 19.0403],
    [47.4977, 19.0385], [47.4982, 19.0369], [47.5015, 19.0339]],
    names: ["Deák Ferenc tér", "Széchenyi István tér", "Clark Ádám tér",
      "Dísz tér", "Szentháromság tér (Mátyás-templom)"],
  },
  {
    ref: "70", mode: "trolley", from: "Kossuth Lajos tér", to: "Városliget (Olof Palme)",
    pts: [[47.5072, 19.0468], [47.5060, 19.0522], [47.5052, 19.0580], [47.5030, 19.0648],
    [47.5056, 19.0748], [47.5094, 19.0815], [47.5128, 19.0856]],
    names: ["Kossuth Lajos tér", "Báthory utca", "Nagymező utca", "Király utca / Erzsébet krt.",
      "Lövölde tér", "Dózsa György út", "Városliget (Zene Háza)"],
  },
  {
    ref: "72", mode: "trolley", from: "Kálvin tér", to: "Nyugati · Állatkert",
    pts: [[47.4896, 19.0615], [47.4945, 19.0604], [47.4979, 19.0543], [47.5042, 19.0555],
    [47.5105, 19.0568], [47.5122, 19.0628], [47.5145, 19.0708], [47.5177, 19.0773]],
    names: ["Kálvin tér", "Astoria", "Deák Ferenc tér", "Arany János utca",
      "Nyugati pályaudvar", "Podmaniczky utca", "Munkácsy Mihály utca", "Állatkert"],
  },
  {
    ref: "76", mode: "trolley", from: "Keleti pályaudvar", to: "Oktogon · Jászai Mari tér",
    pts: [[47.5004, 19.0825], [47.5022, 19.0785], [47.5038, 19.0725], [47.5045, 19.0672],
    [47.5053, 19.0634], [47.5090, 19.0596], [47.5108, 19.0540], [47.5127, 19.0485]],
    names: ["Keleti pályaudvar", "Garay utca", "Rottenbiller utca", "Oktogon",
      "Podmaniczky utca", "Nyugati tér", "Jászai Mari tér"],
  },
];

function buildBkkTransitList(near) {
  const [mlat, mlon] = metresPerDegree(near.frame_lat ?? (near.south + near.north) / 2);
  const segLen = (pts) => {
    let s = 0;
    for (let i = 1; i < pts.length; i++) {
      s += Math.hypot((pts[i][1] - pts[i - 1][1]) * mlon, (pts[i][0] - pts[i - 1][0]) * mlat);
    }
    return s;
  };
  const out = [];
  for (const sp of BKK_TRANSIT_SPEC) {
    for (const rev of [false, true]) {
      const pts = rev ? [...sp.pts].reverse() : sp.pts;
      const nm = rev ? [...sp.names].reverse() : sp.names;
      const tot = segLen(pts);
      const stops = nm.map((_, i) => nm.length > 1 ? tot * i / (nm.length - 1) : 0);
      out.push({
        ref: sp.ref, mode: sp.mode, to: rev ? sp.from : sp.to, len: tot,
        pts, stops, stop_names: nm,
      });
    }
  }
  return out;
}

export class Trams {
  /** @param coverIsWater (x, north) → true over the river (the cover raster) */
  constructor(data, near, demAt, waterAt, coverIsWater, railDistAt = null) {
    window.__trams = this;
    const [mlat, mlon] = metresPerDegree(near.frame_lat ?? (near.south + near.north) / 2);
    this.routes = [];
    const deakX = (19.0545 - near.west) * mlon, deakY = (47.4979 - near.south) * mlat;
    const metroRoutes = isFinite(demAt(deakX, deakY)) ? buildMetroRoutes(near, demAt) : [];
    const allRoutes = [...(data.routes || []), ...buildBkkTransitList(near), ...metroRoutes];
    for (const r of allRoutes) {
      if (r.mode === "metro") {
        const events = [];
        const spd = r.cruise || 17.5, dwell = 16;
        let t = 0, s = 0;
        for (const st of r.stops) {
          if (st > s + 1) { t += (st - s) / spd; s = st; events.push([t, s]); }
          t += dwell; events.push([t, s]);
        }
        if (r.len > s + 1) { t += (r.len - s) / spd; events.push([t, r.len]); }
        this.routes.push({
          ref: r.ref, mode: "metro", to: r.to, P: r.P, cum: r.cum, ys: r.ys, len: r.len,
          run: t, events: [[0, 0], ...events],
          stops: r.stops, stopList: r.stops.map((sd, i) => ({ s: sd, name: r.stop_names[i] || r.to || "" })),
          head: TRAM_HEADWAY[r.ref] || 200, model: TRAM_MODEL[r.ref] || TRAM_MODEL["M2"],
          phase: ((r.ref.charCodeAt(1) * 41 + r.len) % 240)
        });
        continue;
      }
      const pts = r.pts.map(([la, lo]) => [(lo - near.west) * mlon, (la - near.south) * mlat]);
      // resample to 5 m, so the height follows the ground and the bridges
      const P = [];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5));
        for (let k = 0; k < n; k++) P.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
      }
      P.push(pts[pts.length - 1]);
      const cum = [0];
      for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      // Height: street routes sit on roadSurfaceAt + underpassDip; Danube crossings ride at water + 8.60 m.
      const crossesDanube = r.ref === "1" || r.ref === "4" || r.ref === "6"
        || r.ref === "7E" || r.ref === "9" || r.ref === "105";
      this.demAt = demAt;
      this.waterAt = waterAt;
      const inDanubeWater = (x, n) => {
        if (!crossesDanube) return false;
        const g = demAt(x, n), wy = waterAt(n);
        return isFinite(g) && isFinite(wy) && g < wy + 2.2;
      };
      const isW = P.map(([x, n]) => inDanubeWater(x, n));
      if (crossesDanube) {
        let lastW = -1;
        for (let i = 0; i < isW.length; i++) if (isW[i]) {
          if (lastW >= 0 && i > lastW + 1 && cum[i] - cum[lastW] <= 140) {
            for (let j = lastW + 1; j < i; j++) isW[j] = true;
          }
          lastW = i;
        }
      }
      const streetY = (x, n) => {
        const dip = railDistAt ? underpassDip(railDistAt, x, n) : 0;
        return roadSurfaceAt(demAt, railDistAt, x, n) + dip + 0.02;
      };
      const groundH = (x, n) => inDanubeWater(x, n) ? waterAt(n) + 8.60 : streetY(x, n);
      const RAMP = 75, MAX_PIT = 160;
      // Sub-segment water boundary fraction matching buildCityExtras's shoreline precision.
      const waterEdgeFrac = (wPt, lPt) => {
        if (!inDanubeWater(wPt[0], wPt[1]) || inDanubeWater(lPt[0], lPt[1])) return 0.5;
        let lo = 0, hi = 1;
        for (let it = 0; it < 5; it++) {
          const mid = 0.5 * (lo + hi);
          if (inDanubeWater(wPt[0] + (lPt[0] - wPt[0]) * mid, wPt[1] + (lPt[1] - wPt[1]) * mid)) lo = mid;
          else hi = mid;
        }
        return 0.5 * (lo + hi);
      };
      const dW = new Float64Array(P.length);
      dW.fill(1e9);
      if (crossesDanube) {
        for (let i = 0; i < P.length; i++) {
          if (isW[i]) dW[i] = 0;
          else if (i > 0 && isW[i - 1]) {
            dW[i] = (1 - waterEdgeFrac(P[i - 1], P[i])) * (cum[i] - cum[i - 1]);
          } else if (i > 0 && dW[i - 1] < 1e8) {
            dW[i] = dW[i - 1] + (cum[i] - cum[i - 1]);
          }
        }
        for (let i = P.length - 2; i >= 0; i--) {
          if (!isW[i]) {
            if (isW[i + 1]) {
              dW[i] = Math.min(dW[i], (1 - waterEdgeFrac(P[i + 1], P[i])) * (cum[i + 1] - cum[i]));
            } else if (dW[i + 1] < 1e8) {
              dW[i] = Math.min(dW[i], dW[i + 1] + (cum[i + 1] - cum[i]));
            }
          }
        }
      }
      const ys = P.map(([x, n], i) => {
        const brY = waterAt(n) + 8.60;
        if (isW[i]) return brY;
        const d = dW[i];
        if (d < MAX_PIT) {
          const step = (i > 0 && dW[i - 1] < d) ? 1 : (i + 1 < P.length && dW[i + 1] < d) ? -1 : 1;
          let k = i;
          while (k + step >= 0 && k + step < P.length && dW[k] < RAMP && dW[k + step] >= dW[k]) k += step;
          let rLen = RAMP, shPt = P[k];
          if (k !== i && dW[k] > RAMP) {
            const pA = P[k - step], pB = P[k], u = (RAMP - dW[k - step]) / (dW[k] - dW[k - step]);
            shPt = [pA[0] + (pB[0] - pA[0]) * u, pA[1] + (pB[1] - pA[1]) * u];
          }
          let sh = streetY(shPt[0], shPt[1]);
          // Span quay pits (e.g. Boraros ter) if the 75 m point sits below the bridge deck
          // while the ramp recovers to >= water + 8.56 m within 160 m.
          if (sh < waterAt(shPt[1]) + 8.4) {
            for (let k2 = k; k2 >= 0 && k2 < P.length && dW[k2] <= MAX_PIT; k2 += step) {
              if (dW[k2] > RAMP) {
                const y2 = streetY(P[k2][0], P[k2][1]);
                if (y2 >= waterAt(P[k2][1]) + 8.56) { rLen = dW[k2]; sh = y2; break; }
              }
              if (k2 + step < 0 || k2 + step >= P.length || dW[k2 + step] < dW[k2]) break;
            }
          }
          if (d < rLen) {
            const t = d / rLen, s = t * t * (3 - 2 * t);
            const y = brY * (1 - s) + sh * s;
            return coverIsWater(x, n) ? Math.max(brY, y) : y;
          }
        }
        const cur = groundH(x, n);
        return (crossesDanube && coverIsWater(x, n)) ? Math.max(brY, cur) : cur;
      });
      if (ys.some(y => !isFinite(y))) continue;
      const len = cum[cum.length - 1];
      // the run: stops by distance, and the time it reaches and leaves each
      const stops = (r.stops || []).filter(s => s > 5 && s < len - 5);
      // every stop with its OSM name (tools/bake_trams.py), termini included;
      // `stops` above, which times the run, leaves out the two ends. (The
      // names were a typed list matched by index, a stop or two out of step.)
      const names = r.stop_names || [];
      const stopList = (r.stops || []).map((sd, i) => ({ s: sd, name: names[i] || r.to || "" }));
      const events = [];                                // [t, s] breakpoints
      let t = 0, s = 0;
      for (const st of stops) {
        t += (st - s) / TRAM_V_CRUISE; s = st; events.push([t, s]);
        t += TRAM_DWELL; events.push([t, s]);
      }
      t += (len - s) / TRAM_V_CRUISE; events.push([t, len]);
      this.routes.push({
        ref: r.ref, mode: r.mode || "tram", to: r.to, P, cum, ys, len, run: t, events: [[0, 0], ...events],
        stops, stopList,
        head: TRAM_HEADWAY[r.ref] || 600, model: TRAM_MODEL[r.ref] || TRAM_MODEL["2"],
        phase: ((r.ref.charCodeAt(0) * 37 + r.len) % 600)
      });
    }
  }
  at(r, s) {
    s = Math.max(0, Math.min(r.len, s));
    let lo = 1, hi = r.cum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (r.cum[m] < s) lo = m + 1; else hi = m; }
    const i = lo, u = (s - r.cum[i - 1]) / Math.max(1e-6, r.cum[i] - r.cum[i - 1]);
    const a = r.P[i - 1], b = r.P[i], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    return { x: a[0] + dx * u, n: a[1] + dy * u, y: r.ys[i - 1] + (r.ys[i] - r.ys[i - 1]) * u, fx: dx / L, fn: dy / L };
  }
  /** where along its route a tram that set out `age` seconds ago is */
  sAt(r, age) {
    const E = r.events;
    let lo = 0, hi = E.length - 1;
    while (lo < hi - 1) { const m = (lo + hi) >> 1; if (E[m][0] <= age) lo = m; else hi = m; }
    const [t0, s0] = E[lo], [t1, s1] = E[hi];
    return t1 > t0 ? s0 + (s1 - s0) * Math.min(1, (age - t0) / (t1 - t0)) : s0;
  }
  /** The tram/bus/trolley on its route nearest (x, n) at time t: { ri, dep, dist }. */
  nearest(t, x, n, onlyRoute = -1) {
    const ok = typeof onlyRoute === "function" ? onlyRoute
      : Array.isArray(onlyRoute) ? (ri) => onlyRoute.includes(ri)
        : (ri) => onlyRoute < 0 || ri === onlyRoute;
    const day0 = 4.5 * 3600;
    if (t < day0 || t > 24 * 3600) return null;
    let best = null;
    this.routes.forEach((r, ri) => {
      if (!ok(ri)) return;
      for (let k = 0; ; k++) {
        const age = ((t - day0 - r.phase) % r.head + r.head) % r.head + k * r.head;
        if (age > r.run) break;
        if (!ok(ri, t - age)) continue;
        const q = this.at(r, this.sAt(r, age));
        const d = Math.hypot(q.x - x, q.n - n);
        if (!best || d < best.dist) best = { ri, dep: t - age, dist: d };
      }
    });
    return best;
  }
  /** Every tram, scheduled BKK bus, and trolleybus near (cx, cn) as a mesh. */
  build(t, cx, cn, reach = 3000, night = 0, activeTram = null) {
    TRAM_BUF.V.reset(); TRAM_BUF.C.reset();
    const V = TRAM_BUF.V, C = TRAM_BUF.C;
    const push = (p, col) => { V.push(p[0], p[1], -p[2]); C.push(col[0], col[1], col[2]); };
    const quad = (a, b, c, d, col) => { push(a, col); push(b, col); push(c, col); push(a, col); push(c, col); push(d, col); };
    const day0 = 4.5 * 3600, day1 = 24 * 3600;
    if (t < day0 || t > day1) return { verts: new Float32Array(0), cols: new Float32Array(0), count: 0 };

    const drawVehicle = (r, ri, front, sec, secL, gap, H, kind) => {
      const isBus = kind === "bus_solo" || kind === "bus_artic";
      const isTrolley = kind === "trolley_solo" || kind === "trolley_artic";
      const isRoadTransit = isBus || isTrolley;
      const isMetro = kind === "metro_m1" || kind === "metro_m2" || kind === "metro_m4";
      const isM1 = kind === "metro_m1", isM2 = kind === "metro_m2", isM4 = kind === "metro_m4";
      const isCaf = kind === "caf", isCombino = kind === "combino", isTatra = kind === "tatra";
      const W = isM1 ? 1.15 : isMetro ? 1.35 : isRoadTransit ? 1.275 : 1.20;

      // Color schemes matched to Budapest BKK / Arriva / BKV fleets
      const mainCol = isM1 ? [0.97, 0.78, 0.08]
        : (isM2 || isM4) ? TRAM_WHITE
          : isBus ? TRAM_BKK_BLUE : isTrolley ? TRAM_BKK_RED : TRAM_YEL;
      const darkCol = isM2 ? TRAM_BKK_RED
        : isM4 ? [0.04, 0.62, 0.36]
          : isBus ? TRAM_ARRIVA_NAVY : isTrolley ? TRAM_BKK_RED_D : TRAM_YEL_D;
      const bandCol = isM1 ? [0.93, 0.90, 0.80]
        : (isM2 || isM4) ? darkCol
          : isRoadTransit ? TRAM_WHITE : isCaf ? TRAM_SKIRT : TRAM_WHITE;
      const roofCol = isM1 ? [0.28, 0.30, 0.32]
        : (isM2 || isM4) ? [0.84, 0.85, 0.88]
          : isRoadTransit ? TRAM_WHITE : isCaf ? [0.28, 0.30, 0.33] : TRAM_ROOF;
      const winGlow = isMetro ? TRAM_WIN : night > 0.45 ? [0.22, 0.21, 0.16] : TRAM_WIN;
      const headLamp = isMetro ? [2.4, 2.35, 2.2]
        : [TRAM_LAMP[0] * (0.45 + night), TRAM_LAMP[1] * (0.45 + night), TRAM_LAMP[2] * (0.45 + night)];

      for (let j = 0; j < sec; j++) {
        const s1 = front - j * (secL + gap), s0 = s1 - secL;
        if (s0 < 0) break;
        const a = this.at(r, s0), b = this.at(r, s1);
        const nx = -a.fn, nn = a.fx;
        const P = (q, o, up) => [q.x + nx * o, q.y + up, q.n + nn * o];
        const band = (y0, y1, col) => {
          quad(P(a, -W, y0), P(b, -W, y0), P(b, -W, y1), P(a, -W, y1), col);
          quad(P(a, W, y0), P(b, W, y0), P(b, W, y1), P(a, W, y1), col);
        };
        const piece = (u0, u1, y0, y1, col, inset = 0) => {
          const A = this.at(r, s0 + secL * u0), Bq = this.at(r, s0 + secL * u1);
          for (const sg of [-1, 1]) {
            const w = sg * (W - inset);
            quad(P(A, w, y0), P(Bq, w, y0), P(Bq, w, y1), P(A, w, y1), col);
          }
        };
        const pieceSide = (sg, u0, u1, y0, y1, col, inset = 0) => {
          const A = this.at(r, s0 + secL * u0), Bq = this.at(r, s0 + secL * u1);
          const w = sg * (W - inset);
          quad(P(A, w, y0), P(Bq, w, y0), P(Bq, w, y1), P(A, w, y1), col);
        };

        // Ground contact shadow
        quad(P(a, -W * 0.92, 0.04), P(b, -W * 0.92, 0.04), P(b, W * 0.92, 0.04), P(a, W * 0.92, 0.04), [0.05, 0.05, 0.06]);

        if (isMetro) {
          // Budapest Metro trains: M1 (yellow/cream Ganz MFAV) or M2/M4 (white Alstom Metropolis + red/green stripe)
          band(0.22, 0.50, TRAM_SKIRT);
          band(0.50, 1.12, mainCol);
          band(1.12, 1.24, bandCol);
          const bays = isM1 ? 4 : 6;
          const doorAt = isM1 ? new Set([1, 2]) : new Set([1, 3, 5]);
          for (let k2 = 0; k2 < bays; k2++) {
            const u0 = k2 / bays, u1 = (k2 + 1) / bays, g2 = 0.06 / bays;
            if (doorAt.has(k2)) {
              piece(u0, u1, 0.50, 2.34, isM1 ? mainCol : darkCol);
              piece(u0 + g2, u1 - g2, 1.18, 2.26, winGlow, -0.015);
              piece((u0 + u1) * 0.5 - 0.004, (u0 + u1) * 0.5 + 0.004, 0.50, 2.26, TRAM_SKIRT, -0.022);
            } else {
              piece(u0, u1, 1.24, 2.34, isM1 ? bandCol : TRAM_SKIRT);
              piece(u0 + g2, u1 - g2, 1.30, 2.28, winGlow, -0.015);
            }
          }
          band(2.34, H - 0.20, isM1 ? bandCol : TRAM_WHITE);
          quad(P(a, -W, H - 0.20), P(b, -W, H - 0.20), P(b, -W * 0.80, H), P(a, -W * 0.80, H), roofCol);
          quad(P(a, W, H - 0.20), P(b, W, H - 0.20), P(b, W * 0.80, H), P(a, W * 0.80, H), roofCol);
          quad(P(a, -W * 0.80, H), P(b, -W * 0.80, H), P(b, W * 0.80, H), P(a, W * 0.80, H), roofCol);
          for (const uc of [0.22, 0.78]) {
            piece(uc - 0.08, uc + 0.08, 0.02, 0.44, TRAM_BOGIE, 0.22);
          }
        } else if (isRoadTransit) {
          // Road transit: lower bumper skirt, sky-blue (BKK/Arriva) or crimson (Trolley) body, white roof cove
          band(0.22, 0.42, TRAM_SKIRT);
          band(0.42, 1.08, isBus && (ri % 2 === 1) && j === 0 ? darkCol : mainCol);
          if (isBus && (ri % 2 === 1)) band(0.42, 0.60, TRAM_ARRIVA_NAVY);
          // Wheel arches, dark tyres & bright silver rims protruding cleanly outside the skirt (negative inset = outward)
          const axles = sec === 1 ? [0.22, 0.78] : (j === 0 ? [0.24, 0.76] : [0.36]);
          for (const uc of axles) {
            const du = 0.62 / secL;
            piece(uc - du, uc + du, 0.94, 1.08, mainCol, -0.008);
            piece(uc - du * 0.95, uc + du * 0.95, 0.22, 0.94, TRAM_BOGIE, -0.012);
            piece(uc - du * 0.74, uc + du * 0.74, 0.02, 0.86, TRAM_BOGIE, -0.028);
            piece(uc - du * 0.38, uc + du * 0.38, 0.20, 0.66, TRAM_RIM, -0.040);
            piece(uc - du * 0.15, uc + du * 0.15, 0.34, 0.52, TRAM_SKIRT, -0.048);
          }
          // Window & kerbside (sgn = -1) double-door bays with glossy reflective glass
          const bays = Math.max(4, Math.round(secL / 1.85));
          const doorBays = sec === 1 ? new Set([0, Math.floor(bays / 2), bays - 1])
            : (j === 0 ? new Set([Math.floor(bays / 2), bays - 1]) : new Set([1]));
          for (let k2 = 0; k2 < bays; k2++) {
            const u0 = k2 / bays, u1 = (k2 + 1) / bays, g2 = 0.06 / secL * 1.85;
            // Street side (sgn = 1): full panoramic reflective windows + slender pillars
            pieceSide(1, u0, u1, 1.08, 2.54, TRAM_SKIRT);
            pieceSide(1, u0 + g2, u1 - g2, 1.12, 2.50, winGlow, -0.015);
            // Kerb side (sgn = -1): doors (painted lower panel + tall reflective glass) & windows
            if (doorBays.has(k2)) {
              pieceSide(-1, u0, u1, 0.32, 2.54, TRAM_SKIRT);
              pieceSide(-1, u0 + g2, u1 - g2, 0.36, 0.62, mainCol, -0.012);
              pieceSide(-1, u0 + g2, u1 - g2, 0.64, 2.48, winGlow, -0.018);
              pieceSide(-1, (u0 + u1) * 0.5 - 0.005, (u0 + u1) * 0.5 + 0.005, 0.36, 2.48, TRAM_SKIRT, -0.024);
            } else {
              pieceSide(-1, u0, u1, 1.08, 2.54, TRAM_SKIRT);
              pieceSide(-1, u0 + g2, u1 - g2, 1.12, 2.50, winGlow, -0.015);
            }
          }
          // Upper livery header strip + white roof cove + slanted roof edges
          band(2.54, 2.66, isBus && (ri % 2 === 1) ? darkCol : mainCol);
          band(2.66, H - 0.22, bandCol);
          quad(P(a, -W, H - 0.22), P(b, -W, H - 0.22), P(b, -W * 0.78, H), P(a, -W * 0.78, H), roofCol);
          quad(P(a, W, H - 0.22), P(b, W, H - 0.22), P(b, W * 0.78, H), P(a, W * 0.78, H), roofCol);
          quad(P(a, -W * 0.78, H), P(b, -W * 0.78, H), P(b, W * 0.78, H), P(a, W * 0.78, H), roofCol);
          // Roof AC pod (+ trolley traction box)
          const R0 = this.at(r, s0 + secL * 0.28), R1 = this.at(r, s0 + secL * 0.72);
          quad(P(R0, -0.76, H + 0.02), P(R1, -0.76, H + 0.02), P(R1, -0.76, H + 0.28), P(R0, -0.76, H + 0.28), TRAM_ROOF);
          quad(P(R0, 0.76, H + 0.02), P(R1, 0.76, H + 0.02), P(R1, 0.76, H + 0.28), P(R0, 0.76, H + 0.28), TRAM_ROOF);
          quad(P(R0, -0.76, H + 0.28), P(R1, -0.76, H + 0.28), P(R1, 0.76, H + 0.28), P(R0, 0.76, H + 0.28), isTrolley ? TRAM_BKK_RED : TRAM_SKIRT);
        } else {
          // Trams (Combino, CAF Urbos, Ganz, Tatra)
          band(0.18, 0.50, TRAM_SKIRT);
          band(0.50, 1.08, mainCol);
          band(1.08, 1.18, bandCol);
          const bays = Math.max(3, Math.round(secL / 1.75));
          const doorAt = isCombino ? (j % 2 === 0 ? new Set([1, 3]) : new Set([2]))
            : isCaf ? (j % 2 === 0 ? new Set([1, bays - 2]) : new Set([2]))
              : new Set([1, bays - 2]);
          for (let k2 = 0; k2 < bays; k2++) {
            const u0 = k2 / bays, u1 = (k2 + 1) / bays, g2 = 0.08 / secL * 1.75;
            if (doorAt.has(k2)) {
              piece(u0, u1, 1.08, 2.38, isCaf || isCombino ? TRAM_SKIRT : TRAM_YEL);
              piece(u0 + g2, u1 - g2, 0.52, 0.78, mainCol, -0.01);
              piece(u0 + g2, u1 - g2, 0.80, 2.32, winGlow, -0.015);
              piece((u0 + u1) / 2 - 0.005, (u0 + u1) / 2 + 0.005, 0.52, 2.32, TRAM_SKIRT, -0.022);
            } else {
              piece(u0, u1, 1.18, 2.38, isCombino || isCaf ? TRAM_SKIRT : TRAM_YEL);
              piece(u0 + g2, u1 - g2, 1.24, 2.32, winGlow, -0.015);
            }
          }
          // Upper cantrail & continuous CAF/Combino flush roof skirt
          band(2.38, isCaf || isCombino ? H - 0.14 : H - 0.26, isCaf || isCombino ? TRAM_YEL : TRAM_YEL);
          if (isCaf || isCombino) {
            band(2.68, H - 0.06, [0.24, 0.26, 0.29]);
          }
          quad(P(a, -W, H - 0.22), P(b, -W, H - 0.22), P(b, -W * 0.82, H), P(a, -W * 0.82, H), roofCol);
          quad(P(a, W, H - 0.22), P(b, W, H - 0.22), P(b, W * 0.82, H), P(a, W * 0.82, H), roofCol);
          quad(P(a, -W * 0.82, H), P(b, -W * 0.82, H), P(b, W * 0.82, H), P(a, W * 0.82, H), roofCol);
          // Bogies & traction equipment pods
          for (const uc of [0.22, 0.78]) {
            piece(uc - 0.08, uc + 0.08, 0.02, 0.44, TRAM_BOGIE, 0.24);
            piece(uc - 0.05, uc - 0.015, 0.02, 0.34, TRAM_RIM, 0.20);
            piece(uc + 0.015, uc + 0.05, 0.02, 0.34, TRAM_RIM, 0.20);
          }
          if (j % 2 === 1 || isCaf) {
            const R0 = this.at(r, s0 + secL * 0.25), R1 = this.at(r, s0 + secL * 0.75);
            quad(P(R0, -0.72, H + 0.02), P(R1, -0.72, H + 0.02), P(R1, -0.72, H + 0.34), P(R0, -0.72, H + 0.34), TRAM_ROOF);
            quad(P(R0, 0.72, H + 0.02), P(R1, 0.72, H + 0.02), P(R1, 0.72, H + 0.34), P(R0, 0.72, H + 0.34), TRAM_ROOF);
            quad(P(R0, -0.72, H + 0.34), P(R1, -0.72, H + 0.34), P(R1, 0.72, H + 0.34), P(R0, 0.72, H + 0.34), TRAM_SKIRT);
          }
        }

        // Articulated dark ribbed bellows between joined modules (not Tatra coupled gap!)
        if (!isTatra && j < sec - 1 && gap > 0.05) {
          const gA = this.at(r, s0 - gap), gB = a;
          const bw = W * 0.86, bh0 = 0.42, bh1 = H - 0.24;
          quad(P(gA, -bw, bh0), P(gB, -bw, bh0), P(gB, -bw, bh1), P(gA, -bw, bh1), TRAM_BOGIE);
          quad(P(gA, bw, bh0), P(gB, bw, bh0), P(gB, bw, bh1), P(gA, bw, bh1), TRAM_BOGIE);
          quad(P(gA, -bw, bh1), P(gB, -bw, bh1), P(gB, bw, bh1), P(gA, bw, bh1), TRAM_SKIRT);
        }

        // Ends, noses, LED headsigns, lamps & current collectors
        const end = (q, col) => quad(P(q, -W, 0.26), P(q, W, 0.26), P(q, W, H - 0.22), P(q, -W, H - 0.22), col);
        end(b, j === 0 ? mainCol : TRAM_SKIRT);
        end(a, j === sec - 1 ? mainCol : TRAM_SKIRT);
        if (j === 0) {
          const f = this.at(r, s1 + 0.03);
          const fLo = isRoadTransit ? 1.05 : 1.22, fHi = isRoadTransit ? 2.48 : 2.38;
          // Aerodynamic black-mask windscreen on Combino / CAF / BKK buses / Trolleys
          quad(P(f, -W * 0.92, fLo), P(f, W * 0.92, fLo), P(f, W * 0.92, fHi), P(f, -W * 0.92, fHi), winGlow);
          // Front bumper/skirt + grille or dark nose mask
          quad(P(f, -W * 0.96, 0.24), P(f, W * 0.96, 0.24), P(f, W * 0.96, 0.56), P(f, -W * 0.96, 0.56), TRAM_SKIRT);
          // Amber FUTÁR / destination LED headsign
          quad(P(f, -0.68, fHi + 0.06), P(f, 0.68, fHi + 0.06), P(f, 0.68, fHi + 0.34), P(f, -0.68, fHi + 0.34), TRAM_SKIRT);
          quad(P(f, -0.58, fHi + 0.10), P(f, 0.58, fHi + 0.10), P(f, 0.58, fHi + 0.30), P(f, -0.58, fHi + 0.30), TRAM_LED);
          // Daytime / night headlights
          for (const o of [-W + 0.26, W - 0.26]) {
            quad(P(f, o - 0.15, 0.60), P(f, o + 0.15, 0.60), P(f, o + 0.15, 0.84), P(f, o - 0.15, 0.84), headLamp);
          }
          // Kerb & street side bus/trolley wing mirrors
          if (isRoadTransit) {
            for (const sg of [-1, 1]) {
              quad(P(f, sg * W, 2.02), P(f, sg * (W + 0.24), 2.02), P(f, sg * (W + 0.24), 2.36), P(f, sg * W, 2.36), TRAM_SKIRT);
            }
          }
        }
        if (j === sec - 1) {
          const bk = this.at(r, s0 - 0.03);
          quad(P(bk, -W * 0.86, 1.30), P(bk, W * 0.86, 1.30), P(bk, W * 0.86, 2.34), P(bk, -W * 0.86, 2.34), winGlow);
          for (const o of [-W + 0.22, W - 0.22]) {
            quad(P(bk, o - 0.11, 0.58), P(bk, o + 0.11, 0.58), P(bk, o + 0.11, 1.04), P(bk, o - 0.11, 1.04), TRAM_TAIL);
          }
        }
        // Pantograph (trams & M1 low bow) or Twin Overhead Collector Poles (trolleybuses); M2/M4 run on third rail
        if (!isBus && !isM2 && !isM4 && (j === 0 || (isTatra && j === sec - 1))) {
          if (isTrolley) {
            // Twin red/charcoal trolley poles sweeping from roof base up to 5.5 m wire height
            const mBase = this.at(r, s1 - secL * 0.35), mTip = this.at(r, Math.max(0, s1 - secL * 0.35 - 4.2));
            for (const po of [-0.30, 0.30]) {
              quad(P(mBase, po - 0.04, H + 0.24), P(mBase, po + 0.04, H + 0.24),
                P(mTip, po + 0.03, 5.52), P(mTip, po - 0.03, 5.52), TRAM_SKIRT);
              quad(P(mTip, po - 0.12, 5.50), P(mTip, po + 0.12, 5.50),
                P(mTip, po + 0.12, 5.58), P(mTip, po - 0.12, 5.58), TRAM_BOGIE);
            }
          } else {
            const m = this.at(r, s1 - secL * 0.5), m0 = this.at(r, Math.max(0, s1 - secL * 0.5 - 0.95));
            quad(P(m0, -0.45, H + 0.05), P(m0, 0.45, H + 0.05), P(m, 0.45, H + 0.92), P(m, -0.45, H + 0.92), TRAM_SKIRT);
            quad(P(m, -0.45, H + 0.92), P(m, 0.45, H + 0.92), P(m0, 0.45, H + 1.72), P(m0, -0.45, H + 1.72), TRAM_SKIRT);
            quad(P(m0, -0.78, H + 1.72), P(m0, 0.78, H + 1.72), P(m0, 0.78, H + 1.80), P(m0, -0.78, H + 1.80), TRAM_BOGIE);
          }
        }
      }
    };

    const ridingMetro = !!(activeTram && this.routes[activeTram.ri]?.mode === "metro");
    for (let ri = 0; ri < this.routes.length; ri++) {
      const r = this.routes[ri];
      if ((r.mode === "metro") !== ridingMetro) continue;
      const mid = r.P[(r.P.length / 2) | 0];
      if (Math.hypot(mid[0] - cx, mid[1] - cn) > reach + r.len * 0.5) continue;
      const [sec, secL, gap, H, kind] = r.model;
      let drewOverride = false;
      for (let k = 0; ; k++) {
        const age = ((t - day0 - r.phase) % r.head + r.head) % r.head + k * r.head;
        if (age > r.run) break;
        const dep = t - age;
        const isOverride = activeTram && activeTram.manual && activeTram.ri === ri && Math.abs(activeTram.dep - dep) < 1;
        if (isOverride) drewOverride = true;
        const front = isOverride ? activeTram.s : this.sAt(r, age);
        const q0 = this.at(r, front);
        if (Math.hypot(q0.x - cx, q0.n - cn) > reach) continue;
        drawVehicle(r, ri, front, sec, secL, gap, H, kind || "ganz");
      }
      if (!drewOverride && activeTram && activeTram.manual && activeTram.ri === ri) {
        const q0 = this.at(r, activeTram.s);
        if (Math.hypot(q0.x - cx, q0.n - cn) <= reach) {
          drawVehicle(r, ri, activeTram.s, sec, secL, gap, H, kind || "ganz");
        }
      }
    }

    this.bridgeVao = null;
    return { verts: V.view(), cols: C.view(), count: V.length / 3 };
  }

  /** Active trams near (cx, cn) as road traffic obstacles so crossing vehicles yield/stop */
  activeObstacles(t, cx, cn, reach = 500) {
    const day0 = 4.5 * 3600, day1 = 24 * 3600;
    if (t < day0 || t > day1) return [];
    const obs = [];
    for (const r of this.routes) {
      if (r.mode === "metro") continue;
      const mid = r.P[(r.P.length / 2) | 0];
      if (Math.hypot(mid[0] - cx, mid[1] - cn) > reach + r.len * 0.5) continue;
      const [sec, secL, gap] = r.model;
      const tramTotalLen = sec * (secL + gap);
      for (let k = 0; ; k++) {
        const age = ((t - day0 - r.phase) % r.head + r.head) % r.head + k * r.head;
        if (age > r.run) break;
        const front = this.sAt(r, age);
        const q0 = this.at(r, front);
        if (Math.hypot(q0.x - cx, q0.n - cn) > reach) continue;
        for (let s = 0; s <= tramTotalLen; s += 6.0) {
          const pt = this.at(r, Math.max(0, front - s));
          obs.push({ x: pt.x, y: pt.y, n: pt.n, r: 3.2, margin: 4.0 });
        }
      }
    }
    return obs;
  }

  /** Solid oriented bounding-box segments for every active tram, bus & trolleybus near (cx, cn) */
  activeBodies(t, cx, cn, reach = 260, activeTram = null) {
    const day0 = 4.5 * 3600, day1 = 24 * 3600;
    if (t < day0 || t > day1) return [];
    const bodies = [];
    for (let ri = 0; ri < this.routes.length; ri++) {
      const r = this.routes[ri];
      if (r.mode === "metro") continue;
      const mid = r.P[(r.P.length / 2) | 0];
      if (Math.hypot(mid[0] - cx, mid[1] - cn) > reach + r.len * 0.5) continue;
      const [sec, secL, gap] = r.model;
      const mode = r.mode || "tram";
      const isRoadTransit = mode === "bus" || mode === "trolley";
      const hw = isRoadTransit ? 1.28 : 1.22;
      const mass = mode === "tram" ? 55 : sec > 1 ? 22 : 14;
      for (let k = 0; ; k++) {
        const age = ((t - day0 - r.phase) % r.head + r.head) % r.head + k * r.head;
        if (age > r.run) break;
        const dep = t - age;
        const isOverride = activeTram && activeTram.manual && activeTram.ri === ri && Math.abs(activeTram.dep - dep) < 1;
        const front = isOverride ? activeTram.s : this.sAt(r, age);
        const q0 = this.at(r, front);
        if (Math.hypot(q0.x - cx, q0.n - cn) > reach) continue;
        const spd = isOverride ? (activeTram.v || 0) : Math.max(0, (this.sAt(r, age + 0.5) - front) * 2.0);
        for (let j = 0; j < sec; j++) {
          const s1 = front - j * (secL + gap), s0 = s1 - secL;
          if (s0 < 0) break;
          const pt = this.at(r, (s0 + s1) * 0.5);
          bodies.push({ x: pt.x, y: pt.y, n: pt.n, fx: pt.fx, fn: pt.fn, hw, hl: secL * 0.5, v: spd, mode, mass, ref: r.ref });
        }
      }
    }
    return bodies;
  }
}
