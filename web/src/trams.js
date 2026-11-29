import { FBuf } from "./engine.js";
import { metresPerDegree } from "./city.js";
import { roadSurfaceAt, underpassDip } from "./geom.js";
import { buildMetroRoutes } from "./metro.js";

const TRAM_BUF = { V: new FBuf(1 << 16), C: new FBuf(1 << 16) };

const TRAM_HEADWAY = {
  "4": 240, "6": 240, "1": 360, "2": 540, "3": 480, "56": 600, "61": 600,
  "7E": 240, "9": 300, "16": 420, "105": 360,
  "70": 360, "72": 360, "76": 420,
  "M1": 180, "M2": 200, "M3": 180, "M4": 210,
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
  "M1": [2, 14.2, 0.32, 2.78, "metro_m1"],
  "M2": [5, 16.5, 0.35, 3.32, "metro_m2"],
  "M3": [5, 16.8, 0.38, 3.35, "metro_m3"],
  "M4": [4, 16.5, 0.35, 3.32, "metro_m4"],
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
    pts: [[47.51974, 19.10752], [47.51856, 19.10912], [47.51811, 19.10841], [47.51798, 19.1076], [47.51723, 19.10786], [47.51692, 19.10737], [47.51666, 19.10774], [47.51242, 19.10027], [47.51145, 19.09878], [47.50793, 19.09421], [47.50474, 19.08997], [47.50459, 19.08966], [47.50415, 19.08907], [47.50396, 19.08889], [47.50198, 19.08472], [47.50178, 19.08444], [47.50107, 19.08297], [47.50001, 19.08102], [47.50002, 19.08057], [47.49961, 19.07961], [47.49942, 19.07899], [47.49803, 19.07367], [47.4972, 19.07068], [47.49703, 19.07044], [47.49661, 19.06894], [47.49655, 19.06843], [47.4954, 19.06434], [47.49367, 19.05743], [47.49269, 19.05808], [47.49219, 19.0568], [47.49201, 19.05656], [47.49163, 19.05558], [47.49138, 19.05413], [47.49071, 19.05199], [47.4913, 19.05136], [47.49148, 19.05125], [47.49142, 19.05149], [47.49146, 19.05183], [47.49196, 19.05333], [47.49211, 19.05337], [47.49216, 19.05322], [47.49215, 19.05287], [47.4901, 19.04694], [47.49002, 19.04645], [47.49003, 19.04623], [47.49011, 19.04602], [47.4905, 19.04549], [47.49082, 19.04504], [47.4909, 19.0448], [47.49086, 19.04454], [47.49074, 19.04439], [47.49033, 19.04417], [47.49025, 19.04397], [47.49029, 19.0432], [47.4906, 19.0413], [47.4907, 19.04033], [47.4907, 19.03923], [47.49058, 19.03836], [47.49043, 19.03781], [47.48985, 19.03639], [47.48976, 19.03639], [47.49042, 19.0381], [47.49055, 19.03868], [47.49063, 19.03941], [47.49059, 19.04075], [47.49022, 19.04322], [47.49015, 19.04456], [47.49019, 19.04521], [47.49012, 19.04562], [47.48961, 19.04612], [47.4893, 19.04656], [47.48904, 19.04737], [47.48765, 19.04975], [47.48522, 19.05236], [47.48457, 19.05274], [47.48405, 19.05338], [47.48381, 19.05343], [47.4833, 19.05298], [47.48116, 19.05215], [47.47963, 19.05102], [47.47936, 19.05069], [47.47869, 19.04954], [47.47803, 19.04793], [47.4777, 19.04682], [47.4774, 19.04604], [47.47729, 19.04597], [47.47736, 19.04619]],
    stopPts: [[47.5193, 19.1072], [47.5096, 19.0954], [47.5004, 19.0825], [47.4966, 19.0706], [47.4945, 19.0604], [47.4926, 19.0554], [47.4911, 19.051], [47.4904, 19.0464], [47.4839, 19.0531], [47.4773, 19.0464]],
    names: ["Bosnyák tér", "Zugló vá.", "Keleti pályaudvar", "Blaha Lujza tér", "Astoria", "Ferenciek tere", "Erzsébet híd", "Döbrentei tér", "Szt. Gellért tér", "Móricz Zsigmond körtér"],
  },
  {
    ref: "9", mode: "bus", from: "Margit híd budai hídfő", to: "Deák tér · Kálvin tér",
    pts: [[47.51471, 19.03863], [47.5147, 19.03943], [47.51464, 19.0397], [47.51461, 19.03956], [47.51458, 19.03971], [47.51464, 19.04345], [47.51323, 19.04759], [47.51307, 19.04779], [47.51292, 19.04781], [47.51252, 19.04759], [47.51226, 19.04757], [47.51165, 19.04738], [47.51147, 19.04845], [47.51076, 19.05302], [47.51127, 19.05321], [47.51059, 19.0551], [47.51053, 19.05556], [47.51055, 19.05578], [47.51047, 19.05605], [47.51054, 19.05584], [47.50992, 19.05535], [47.50959, 19.05521], [47.50848, 19.05513], [47.5081, 19.05505], [47.50381, 19.05494], [47.49842, 19.05479], [47.49798, 19.0547], [47.49787, 19.05456], [47.49784, 19.05443], [47.49789, 19.05471], [47.49734, 19.0558], [47.49599, 19.05877], [47.49575, 19.05905], [47.49455, 19.05993], [47.49448, 19.06007], [47.49444, 19.06046], [47.49434, 19.06007], [47.49145, 19.06159], [47.4906, 19.06179], [47.49013, 19.06187], [47.48966, 19.06175], [47.48944, 19.0616]],
    stopPts: [[47.515, 19.0389], [47.5142, 19.0437], [47.5127, 19.0485], [47.5105, 19.0562], [47.5042, 19.0555], [47.4979, 19.0543], [47.4945, 19.0604], [47.4896, 19.0615]],
    names: ["Margit híd, budai hídfő", "Margitsziget", "Jászai Mari tér", "Nyugati pályaudvar", "Arany János utca", "Deák Ferenc tér", "Astoria", "Kálvin tér"],
  },
  {
    ref: "105", mode: "bus", from: "Clark Ádám tér", to: "Andrássy út · Hősök tere",
    pts: [[47.49822, 19.04019], [47.49814, 19.04039], [47.49814, 19.04053], [47.49821, 19.0407], [47.49834, 19.04078], [47.49847, 19.041], [47.49951, 19.04642], [47.49962, 19.04663], [47.4998, 19.04673], [47.50019, 19.04659], [47.50039, 19.04658], [47.50051, 19.04674], [47.50055, 19.04706], [47.50042, 19.04733], [47.49971, 19.04757], [47.49872, 19.04827], [47.4987, 19.04859], [47.49896, 19.0514], [47.49755, 19.0517], [47.49747, 19.05182], [47.49745, 19.05198], [47.49754, 19.05278], [47.49775, 19.05367], [47.49787, 19.05456], [47.49798, 19.0547], [47.49842, 19.05479], [47.49951, 19.05484], [47.50017, 19.05575], [47.50936, 19.0695], [47.51444, 19.07711], [47.51403, 19.07761], [47.51431, 19.07806]],
    stopPts: [[47.4982, 19.0403], [47.4989, 19.0437], [47.4998, 19.0472], [47.4979, 19.0543], [47.5015, 19.0582], [47.5053, 19.0634], [47.5096, 19.0695], [47.5147, 19.0778]],
    names: ["Clark Ádám tér", "Lánchíd", "Széchenyi István tér", "Deák Ferenc tér", "Opera", "Oktogon", "Kodály körönd", "Hősök tere"],
  },
  {
    ref: "16", mode: "bus", from: "Deák Ferenc tér", to: "Budavári Palota (Dísz tér)",
    pts: [[47.49784, 19.05443], [47.49779, 19.0539], [47.49754, 19.05278], [47.49745, 19.05198], [47.49747, 19.05182], [47.49755, 19.0517], [47.49896, 19.0514], [47.4987, 19.04859], [47.49872, 19.04827], [47.49971, 19.04757], [47.50042, 19.04733], [47.50055, 19.04706], [47.50051, 19.04674], [47.50039, 19.04658], [47.50019, 19.04659], [47.4998, 19.04673], [47.49962, 19.04663], [47.49951, 19.04642], [47.49847, 19.041], [47.49834, 19.04078], [47.49821, 19.0407], [47.49814, 19.04053], [47.49814, 19.04039], [47.50156, 19.03384]],
    stopPts: [[47.4979, 19.0543], [47.4998, 19.0472], [47.4982, 19.0403], [47.4982, 19.0369], [47.5015, 19.0339]],
    names: ["Deák Ferenc tér", "Széchenyi István tér", "Clark Ádám tér", "Dísz tér", "Szentháromság tér (Mátyás-templom)"],
  },
  {
    ref: "70", mode: "trolley", from: "Kossuth Lajos tér", to: "Városliget (Olof Palme)",
    pts: [[47.50742, 19.04495], [47.50562, 19.04475], [47.50441, 19.04484], [47.50357, 19.04504], [47.50369, 19.04507], [47.50464, 19.04492], [47.50474, 19.04494], [47.50477, 19.04502], [47.50506, 19.04818], [47.50529, 19.04819], [47.5055, 19.04859], [47.50579, 19.04877], [47.50589, 19.04906], [47.50619, 19.05201], [47.50615, 19.05234], [47.50644, 19.05502], [47.50293, 19.05492], [47.50141, 19.05488], [47.50303, 19.05738], [47.50226, 19.05842], [47.50205, 19.0586], [47.50333, 19.06051], [47.50185, 19.06248], [47.50233, 19.0634], [47.50331, 19.06559], [47.50714, 19.07198], [47.50537, 19.07432], [47.50551, 19.07435], [47.50572, 19.07422], [47.50593, 19.07441], [47.51054, 19.08463], [47.51067, 19.08477], [47.51097, 19.08484], [47.51171, 19.08476], [47.51223, 19.08509], [47.51236, 19.08522], [47.51244, 19.08541]],
    stopPts: [[47.5072, 19.0468], [47.506, 19.0522], [47.5052, 19.058], [47.503, 19.0648], [47.5056, 19.0748], [47.5094, 19.0815], [47.5128, 19.0856]],
    names: ["Kossuth Lajos tér", "Báthory utca", "Nagymező utca", "Király utca / Erzsébet krt.", "Lövölde tér", "Dózsa György út", "Városliget (Zene Háza)"],
  },
  {
    ref: "72", mode: "trolley", from: "Kálvin tér", to: "Nyugati · Állatkert",
    pts: [[47.48944, 19.0616], [47.48966, 19.06175], [47.49013, 19.06187], [47.4906, 19.06179], [47.49145, 19.06159], [47.49434, 19.06007], [47.49444, 19.06046], [47.49448, 19.06007], [47.49455, 19.05993], [47.49575, 19.05905], [47.49599, 19.05877], [47.49734, 19.0558], [47.49789, 19.05471], [47.49784, 19.05443], [47.49787, 19.05456], [47.49798, 19.0547], [47.49842, 19.05479], [47.50381, 19.05494], [47.5081, 19.05505], [47.50848, 19.05513], [47.50959, 19.05521], [47.50992, 19.05535], [47.51054, 19.05584], [47.51047, 19.05605], [47.51006, 19.05679], [47.50895, 19.0582], [47.51142, 19.06225], [47.51155, 19.06213], [47.51166, 19.06216], [47.51181, 19.0623], [47.51251, 19.06349], [47.51259, 19.06354], [47.51281, 19.06346], [47.51276, 19.06374], [47.5128, 19.06398], [47.51345, 19.06508], [47.5135, 19.06533], [47.51339, 19.06553], [47.51474, 19.0678], [47.51341, 19.0695], [47.51683, 19.07614], [47.51717, 19.07731], [47.51751, 19.07767]],
    stopPts: [[47.4896, 19.0615], [47.4945, 19.0604], [47.4979, 19.0543], [47.5042, 19.0555], [47.5105, 19.0568], [47.5122, 19.0628], [47.5145, 19.0708], [47.5177, 19.0773]],
    names: ["Kálvin tér", "Astoria", "Deák Ferenc tér", "Arany János utca", "Nyugati pályaudvar", "Podmaniczky utca", "Munkácsy Mihály utca", "Állatkert"],
  },
  {
    ref: "76", mode: "trolley", from: "Keleti pályaudvar", to: "Oktogon · Jászai Mari tér",
    pts: [[47.50062, 19.0821], [47.50001, 19.08102], [47.50002, 19.08057], [47.49983, 19.08015], [47.49981, 19.07967], [47.49992, 19.07943], [47.50112, 19.07836], [47.50124, 19.07814], [47.50266, 19.07687], [47.5016, 19.07511], [47.50423, 19.07203], [47.50586, 19.06985], [47.5034, 19.06576], [47.50508, 19.06377], [47.50849, 19.05886], [47.5093, 19.06008], [47.50976, 19.05952], [47.50887, 19.05807], [47.50953, 19.05722], [47.50996, 19.05651], [47.51043, 19.0555], [47.50992, 19.05512], [47.50959, 19.05498], [47.50976, 19.05386], [47.51013, 19.05138], [47.51097, 19.05166], [47.51147, 19.04845], [47.51263, 19.04884]],
    stopPts: [[47.5004, 19.0825], [47.5022, 19.0785], [47.5038, 19.0725], [47.5053, 19.0634], [47.509, 19.0596], [47.5108, 19.054], [47.5127, 19.0485]],
    names: ["Keleti pályaudvar", "Garay utca", "Rottenbiller utca", "Oktogon", "Podmaniczky utca", "Nyugati tér", "Jászai Mari tér"],
  },
];

function buildBkkTransitList(near) {
  const [mlat, mlon] = metresPerDegree(near.frame_lat ?? (near.south + near.north) / 2);
  const segCum = (pts) => {
    const c = [0];
    for (let i = 1; i < pts.length; i++) {
      c.push(c[i - 1] + Math.hypot((pts[i][1] - pts[i - 1][1]) * mlon, (pts[i][0] - pts[i - 1][0]) * mlat));
    }
    return c;
  };
  const projStop = (pts, cum, [la, lo], minS) => {
    const sx = (lo - near.west) * mlon, sy = (la - near.south) * mlat;
    let bestS = minS, bd = 1e18;
    for (let i = 1; i < pts.length; i++) {
      const ax = (pts[i - 1][1] - near.west) * mlon, ay = (pts[i - 1][0] - near.south) * mlat;
      const bx = (pts[i][1] - near.west) * mlon, by = (pts[i][0] - near.south) * mlat;
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      const u = L2 > 1e-4 ? Math.max(0, Math.min(1, ((sx - ax) * dx + (sy - ay) * dy) / L2)) : 0;
      const sCand = cum[i - 1] + u * Math.sqrt(L2);
      if (sCand < minS) continue;
      const d = Math.hypot(ax + dx * u - sx, ay + dy * u - sy);
      if (d < bd) { bd = d; bestS = sCand; }
    }
    return bestS;
  };
  const out = [];
  for (const sp of BKK_TRANSIT_SPEC) {
    for (const rev of [false, true]) {
      const pts = rev ? [...sp.pts].reverse() : sp.pts;
      const nm = rev ? [...sp.names].reverse() : sp.names;
      const spPts = sp.stopPts ? (rev ? [...sp.stopPts].reverse() : sp.stopPts) : null;
      const cum = segCum(pts);
      const tot = cum[cum.length - 1];
      let curMin = 0;
      const stops = spPts
        ? spPts.map((pt, i) => {
          if (i === 0) return 0;
          if (i === spPts.length - 1) return tot;
          const s = projStop(pts, cum, pt, curMin + 20);
          curMin = Math.min(tot - 10, s);
          return curMin;
        })
        : nm.map((_, i) => nm.length > 1 ? tot * i / (nm.length - 1) : 0);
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
  /** Every tram, scheduled BKK bus, trolleybus, or 3D underground metro near (cx, cn). */
  build(t, cx, cn, reach = 3000, night = 0, activeTram = null, fleet = null, fleetInst = null) {
    TRAM_BUF.V.reset(); TRAM_BUF.C.reset();
    const V = TRAM_BUF.V, C = TRAM_BUF.C;
    const push = (p, col) => { V.push(p[0], p[1], -p[2]); C.push(col[0], col[1], col[2]); };
    const quad = (a, b, c, d, col) => { push(a, col); push(b, col); push(c, col); push(a, col); push(c, col); push(d, col); };
    const day0 = 4.5 * 3600, day1 = 24 * 3600;
    if (t < day0 || t > day1) return { verts: new Float32Array(0), cols: new Float32Array(0), count: 0 };
    const metroFi = fleet && fleetInst ? fleet.findIndex(m => m.name === "metro_car") : -1;
    const alstomFi = fleet && fleetInst ? fleet.findIndex(m => m.name === "alstom_metro") : -1;
    const cafFi = fleet && fleetInst ? fleet.findIndex(m => m.name === "caf_tram") : -1;
    const combinoFi = fleet && fleetInst ? fleet.findIndex(m => m.name === "combino_tram") : -1;
    const kcsvFi = fleet && fleetInst ? fleet.findIndex(m => m.name === "kcsv_tram") : -1;
    const tatraFi = fleet && fleetInst ? fleet.findIndex(m => m.name === "tatra_tram") : -1;
    const citaroFi = fleet && fleetInst ? fleet.findIndex(m => m.name === "citaro_bus") : -1;
    const ikarusFi = fleet && fleetInst ? fleet.findIndex(m => m.name === "ikarus_bus") : -1;

    const drawVehicle = (r, ri, front, sec, secL, gap, H, kind) => {
      const isBus = kind === "bus_solo" || kind === "bus_artic";
      const isTrolley = kind === "trolley_solo" || kind === "trolley_artic";
      const isRoadTransit = isBus || isTrolley;
      const isMetro = kind === "metro_m1" || kind === "metro_m2" || kind === "metro_m3" || kind === "metro_m4";
      const isM1 = kind === "metro_m1", isM2 = kind === "metro_m2", isM3 = kind === "metro_m3", isM4 = kind === "metro_m4";
      const isCaf = kind === "caf", isCombino = kind === "combino", isGanz = kind === "ganz", isTatra = kind === "tatra";
      const W = isM1 ? 1.15 : isMetro ? 1.35 : isRoadTransit ? 1.275 : 1.20;
      // Budapest right-hand traffic lane offset (-1.85 m right of street centerline)
      const laneShift = isRoadTransit ? -1.85 : 0;

      // Color schemes matched to Budapest BKK / Arriva / BKV fleets
      const mainCol = isM1 ? [0.97, 0.78, 0.08]
        : (isM2 || isM3 || isM4) ? TRAM_WHITE
          : isBus ? TRAM_BKK_BLUE : isTrolley ? TRAM_BKK_RED : TRAM_YEL;
      const darkCol = isM2 ? TRAM_BKK_RED
        : isM3 ? [0.00, 0.38, 0.72]
          : isM4 ? [0.04, 0.62, 0.36]
            : isBus ? TRAM_ARRIVA_NAVY : isTrolley ? TRAM_BKK_RED_D : TRAM_YEL_D;
      const bandCol = isM1 ? [0.93, 0.90, 0.80]
        : (isM2 || isM3 || isM4) ? darkCol
          : isRoadTransit ? TRAM_WHITE : isCaf ? TRAM_SKIRT : TRAM_WHITE;
      const roofCol = isM1 ? [0.28, 0.30, 0.32]
        : isM3 ? [0.72, 0.74, 0.78]
          : (isM2 || isM4) ? [0.84, 0.85, 0.88]
            : isRoadTransit ? TRAM_WHITE : isCaf ? [0.28, 0.30, 0.33] : TRAM_ROOF;
      const winGlow = isMetro ? TRAM_WIN : night > 0.45 ? [0.22, 0.21, 0.16] : TRAM_WIN;
      const headLamp = isMetro ? [2.4, 2.35, 2.2]
        : [TRAM_LAMP[0] * (0.45 + night), TRAM_LAMP[1] * (0.45 + night), TRAM_LAMP[2] * (0.45 + night)];

      // 3D Instanced Budapest Trams, Alstom M2/M4, White M3 & Hinged BKK Citaro / Trolleybuses!
      // (M1 Millennium Underground intentionally uses the yellow/cream procedural train below)
      const totalLen = sec * secL + Math.max(0, sec - 1) * gap;
      if ((isM2 || isM4) && alstomFi >= 0 && fleetInst) {
        const fm = fleet[alstomFi];
        const skin = fm.skins[isM2 ? 0 : 1] ?? fm.skins[0];
        for (let j = 0; j < sec; j++) {
          const s1 = front - j * (secL + gap), s0 = s1 - secL;
          if (s0 < 0) break;
          const aU = this.at(r, s0), bU = this.at(r, s1);
          const dxU = bU.x - aU.x, dnU = bU.n - aU.n, dLU = Math.hypot(dxU, dnU) || 1;
          let yaw = Math.atan2(dxU / dLU, dnU / dLU);
          if (j === sec - 1 && sec > 1) yaw += Math.PI;
          fleetInst[alstomFi].push((aU.x + bU.x) * 0.5, (aU.y + bU.y) * 0.5 + 0.04, -(aU.n + bU.n) * 0.5, yaw, secL, skin, 0, 0);
          if (j < sec - 1 && s0 > gap + 0.5) {
            const c0 = this.at(r, s0 - gap - 0.15), c1 = this.at(r, s0 + 0.15);
            const gDx = c1.x - c0.x, gDn = c1.n - c0.n, gL = Math.hypot(gDx, gDn) || 1;
            const gnx = -gDn / gL, gnn = gDx / gL, gw = 1.08;
            const Pg = (q, o, u) => [q.x + gnx * o, q.y + u, q.n + gnn * o];
            quad(Pg(c0, -gw, 0.52), Pg(c1, -gw, 0.52), Pg(c1, -gw, 2.95), Pg(c0, -gw, 2.95), TRAM_BOGIE);
            quad(Pg(c0, gw, 0.52), Pg(c1, gw, 0.52), Pg(c1, gw, 2.95), Pg(c0, gw, 2.95), TRAM_BOGIE);
            quad(Pg(c0, -gw, 2.95), Pg(c1, -gw, 2.95), Pg(c1, gw, 2.95), Pg(c0, gw, 2.95), TRAM_SKIRT);
          }
        }
        return;
      }
      if (isCombino && combinoFi >= 0 && fleetInst) {
        const fm = fleet[combinoFi];
        const aU = this.at(r, Math.max(0, front - totalLen)), bU = this.at(r, front);
        const dxU = bU.x - aU.x, dnU = bU.n - aU.n, dLU = Math.hypot(dxU, dnU) || 1;
        const yaw = Math.atan2(dxU / dLU, dnU / dLU);
        fleetInst[combinoFi].push((aU.x + bU.x) * 0.5, (aU.y + bU.y) * 0.5 + 0.04, -(aU.n + bU.n) * 0.5, yaw, totalLen, fm.skins[0], 0, 0);
        return;
      }
      if (isGanz && kcsvFi >= 0 && fleetInst) {
        // Authentic Budapest Ganz KCSV-6/7 articulated tram on Tram 2
        const fm = fleet[kcsvFi];
        const halfGap = 0.65, halfL = (totalLen - halfGap) * 0.5;
        for (let u = 0; u < 2; u++) {
          const u1 = front - u * (halfL + halfGap), u0 = Math.max(0, u1 - halfL);
          const aU = this.at(r, u0), bU = this.at(r, u1);
          const dxU = bU.x - aU.x, dnU = bU.n - aU.n, dLU = Math.hypot(dxU, dnU) || 1;
          let yaw = Math.atan2(dxU / dLU, dnU / dLU);
          if (u === 1) yaw += Math.PI;
          fleetInst[kcsvFi].push((aU.x + bU.x) * 0.5, (aU.y + bU.y) * 0.5 + 0.04, -(aU.n + bU.n) * 0.5, yaw, halfL, fm.skins[0], 0, 0);
        }
        const c0 = this.at(r, front - halfL - halfGap - 0.15), c1 = this.at(r, front - halfL + 0.15);
        const gDx = c1.x - c0.x, gDn = c1.n - c0.n, gL = Math.hypot(gDx, gDn) || 1;
        const gnx = -gDn / gL, gnn = gDx / gL, gw = 1.05;
        const Pg = (q, o, u) => [q.x + gnx * o, q.y + u, q.n + gnn * o];
        quad(Pg(c0, -gw, 0.55), Pg(c1, -gw, 0.55), Pg(c1, -gw, 2.95), Pg(c0, -gw, 2.95), TRAM_BOGIE);
        quad(Pg(c0, gw, 0.55), Pg(c1, gw, 0.55), Pg(c1, gw, 2.95), Pg(c0, gw, 2.95), TRAM_BOGIE);
        quad(Pg(c0, -gw, 2.95), Pg(c1, -gw, 2.95), Pg(c1, gw, 2.95), Pg(c0, gw, 2.95), TRAM_SKIRT);
        return;
      }
      if (isTatra && tatraFi >= 0 && fleetInst) {
        const fm = fleet[tatraFi];
        for (let u = 0; u < sec; u++) {
          const u1 = front - u * (secL + gap), u0 = Math.max(0, u1 - secL);
          const aU = this.at(r, u0), bU = this.at(r, u1);
          const dxU = bU.x - aU.x, dnU = bU.n - aU.n, dLU = Math.hypot(dxU, dnU) || 1;
          let yaw = Math.atan2(dxU / dLU, dnU / dLU);
          if (u === sec - 1 && sec > 1) yaw += Math.PI;
          fleetInst[tatraFi].push((aU.x + bU.x) * 0.5, (aU.y + bU.y) * 0.5 + 0.04, -(aU.n + bU.n) * 0.5, yaw, secL, fm.skins[0], 0, 0);
        }
        return;
      }
      if (isCaf && cafFi >= 0 && fleetInst) {
        const fm = fleet[cafFi];
        const skin = fm.skins[0];
        const nUnits = Math.max(1, Math.round(totalLen / 34));
        const unitGap = nUnits > 1 ? 0.65 : 0;
        const unitL = (totalLen - (nUnits - 1) * unitGap) / nUnits;
        for (let u = 0; u < nUnits; u++) {
          const u1 = front - u * (unitL + unitGap), u0 = Math.max(0, u1 - unitL);
          const aU = this.at(r, u0), bU = this.at(r, u1);
          const dxU = bU.x - aU.x, dnU = bU.n - aU.n, dLU = Math.hypot(dxU, dnU) || 1;
          const yaw = Math.atan2(dxU / dLU, dnU / dLU);
          fleetInst[cafFi].push((aU.x + bU.x) * 0.5, (aU.y + bU.y) * 0.5 + 0.03, -(aU.n + bU.n) * 0.5, yaw, unitL, skin, 0, 0);
        }
        return;
      }
      if (isRoadTransit && citaroFi >= 0 && fleetInst) {
        const isArticRoad = kind === "bus_artic" || kind === "trolley_artic";
        const emitCitaro = (uFront, uLen, fi, skin) => {
          const bU = this.at(r, uFront), aU = this.at(r, Math.max(0, uFront - uLen));
          const dxU = bU.x - aU.x, dnU = bU.n - aU.n, dLU = Math.hypot(dxU, dnU) || 1;
          const fxU = dxU / dLU, fnU = dnU / dLU, nxU = -fnU, nnU = fxU;
          fleetInst[fi].push((aU.x + bU.x) * 0.5 + nxU * laneShift, (aU.y + bU.y) * 0.5 + 0.05, -((aU.n + bU.n) * 0.5 + nnU * laneShift), Math.atan2(fxU, fnU), uLen, skin, 0, 0);
          return { bU, aU, dxU, dnU, fxU, fnU, nxU, nnU };
        };
        const useIkarus = !isTrolley && !isArticRoad && ikarusFi >= 0 && (ri % 3 === 2);
        const useFi = useIkarus ? ikarusFi : citaroFi;
        const fm = fleet[useFi];
        const skin = isTrolley ? (fm.skins[1] ?? fm.skins[0]) : fm.skins[0];
        if (isArticRoad) {
          // Real 3D hinged articulated Citaro G (10.5m lead + black ribbed bellows + 8.6m trailer, sculpted wheels)
          const fLen = 10.5, rLen = 8.6, bGap = 0.20;
          emitCitaro(front, fLen, citaroFi, skin);
          emitCitaro(Math.max(0, front - fLen - bGap), rLen, citaroFi, skin);
          const b0 = this.at(r, Math.max(0, front - fLen - 0.95)), b1 = this.at(r, Math.max(0, front - fLen + 0.35));
          const bDx = b1.x - b0.x, bDn = b1.n - b0.n, bL = Math.hypot(bDx, bDn) || 1;
          const bnx = -bDn / bL, bnn = bDx / bL, bw = 1.04;
          const Pb = (q, o, u) => [q.x + bnx * (o + laneShift), q.y + u, q.n + bnn * (o + laneShift)];
          quad(Pb(b0, -bw, 0.38), Pb(b1, -bw, 0.38), Pb(b1, -bw, 2.84), Pb(b0, -bw, 2.84), TRAM_BOGIE);
          quad(Pb(b0, bw, 0.38), Pb(b1, bw, 0.38), Pb(b1, bw, 2.84), Pb(b0, bw, 2.84), TRAM_BOGIE);
          quad(Pb(b0, -bw, 2.84), Pb(b1, -bw, 2.84), Pb(b1, bw, 2.84), Pb(b0, bw, 2.84), TRAM_SKIRT);
        } else {
          const busLen = Math.min(12.4, Math.max(10.8, secL));
          const st = emitCitaro(front, busLen, useFi, skin);
          if (isTrolley) {
            const P_t = (q, o, up) => [q.x + st.nxU * (o + laneShift), q.y + up, q.n + st.nnU * (o + laneShift)];
            const mBase = { x: st.aU.x + st.dxU * 0.58, y: st.aU.y + (st.bU.y - st.aU.y) * 0.58, n: st.aU.n + st.dnU * 0.58 };
            const tipU = Math.max(0.06, 0.58 - 4.0 / busLen);
            const mTip = { x: st.aU.x + st.dxU * tipU, y: st.aU.y + (st.bU.y - st.aU.y) * tipU, n: st.aU.n + st.dnU * tipU };
            const roofBaseY = busLen * fm.h + 0.04;
            for (const po of [-0.30, 0.30]) {
              quad(P_t(mBase, po - 0.04, roofBaseY), P_t(mBase, po + 0.04, roofBaseY),
                P_t(mTip, po + 0.03, 5.52), P_t(mTip, po - 0.03, 5.52), TRAM_SKIRT);
              quad(P_t(mTip, po - 0.12, 5.50), P_t(mTip, po + 0.12, 5.50),
                P_t(mTip, po + 0.12, 5.58), P_t(mTip, po - 0.12, 5.58), TRAM_BOGIE);
            }
          }
        }
        return;
      }

      let prevA = null, prevNx = 0, prevNn = 0;
      for (let j = 0; j < sec; j++) {
        const s1 = front - j * (secL + gap), s0 = s1 - secL;
        if (s0 < 0) break;
        const a = this.at(r, s0), b = this.at(r, s1);
        // Rigid chord frame so cars & buses NEVER shear or tilt sideways on tight corners
        const dx = b.x - a.x, dn = b.n - a.n, dL = Math.hypot(dx, dn) || 1;
        const fx = dx / dL, fn = dn / dL;
        const nx = -fn, nn = fx;
        const P = (q, o, up) => [q.x + nx * (o + laneShift), q.y + up, q.n + nn * (o + laneShift)];
        const AtU = (u) => ({ x: a.x + dx * u, y: a.y + (b.y - a.y) * u, n: a.n + dn * u });
        const band = (y0, y1, col) => {
          quad(P(a, -W, y0), P(b, -W, y0), P(b, -W, y1), P(a, -W, y1), col);
          quad(P(a, W, y0), P(b, W, y0), P(b, W, y1), P(a, W, y1), col);
        };
        const piece = (u0, u1, y0, y1, col, inset = 0) => {
          const A = AtU(u0), Bq = AtU(u1);
          for (const sg of [-1, 1]) {
            const w = sg * (W - inset);
            quad(P(A, w, y0), P(Bq, w, y0), P(Bq, w, y1), P(A, w, y1), col);
          }
        };
        const pieceSide = (sg, u0, u1, y0, y1, col, inset = 0) => {
          const A = AtU(u0), Bq = AtU(u1);
          const w = sg * (W - inset);
          quad(P(A, w, y0), P(Bq, w, y0), P(Bq, w, y1), P(A, w, y1), col);
        };

        // Ground contact shadow
        quad(P(a, -W * 0.92, 0.04), P(b, -W * 0.92, 0.04), P(b, W * 0.92, 0.04), P(a, W * 0.92, 0.04), [0.05, 0.05, 0.06]);

        // 3D Instanced White M3 81-717.2K Panda when fleetModels loaded (M1 uses procedural train below)
        if (isM3 && metroFi >= 0 && fleetInst) {
          const fm = fleet[metroFi];
          const skin = fm.skins[0];
          const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5, mn = (a.n + b.n) * 0.5;
          let yaw = Math.atan2(fx, fn);
          if (j === sec - 1 && sec > 1) yaw += Math.PI;
          fleetInst[metroFi].push(mx, my + 0.04, -mn, yaw, secL, skin, 0, 0);
          if (j < sec - 1 && s0 > gap + 0.5) {
            const c0 = this.at(r, s0 - gap - 0.15), c1 = this.at(r, s0 + 0.15);
            const gDx = c1.x - c0.x, gDn = c1.n - c0.n, gL = Math.hypot(gDx, gDn) || 1;
            const gnx = -gDn / gL, gnn = gDx / gL, gw = 1.08;
            const Pg = (q, o, u) => [q.x + gnx * o, q.y + u, q.n + gnn * o];
            quad(Pg(c0, -gw, 0.52), Pg(c1, -gw, 0.52), Pg(c1, -gw, 2.95), Pg(c0, -gw, 2.95), TRAM_BOGIE);
            quad(Pg(c0, gw, 0.52), Pg(c1, gw, 0.52), Pg(c1, gw, 2.95), Pg(c0, gw, 2.95), TRAM_BOGIE);
            quad(Pg(c0, -gw, 2.95), Pg(c1, -gw, 2.95), Pg(c1, gw, 2.95), Pg(c0, gw, 2.95), TRAM_SKIRT);
          }
          continue;
        }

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
          const R0 = AtU(0.28), R1 = AtU(0.72);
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
            const R0 = AtU(0.25), R1 = AtU(0.75);
            quad(P(R0, -0.72, H + 0.02), P(R1, -0.72, H + 0.02), P(R1, -0.72, H + 0.34), P(R0, -0.72, H + 0.34), TRAM_ROOF);
            quad(P(R0, 0.72, H + 0.02), P(R1, 0.72, H + 0.02), P(R1, 0.72, H + 0.34), P(R0, 0.72, H + 0.34), TRAM_ROOF);
            quad(P(R0, -0.72, H + 0.34), P(R1, -0.72, H + 0.34), P(R1, 0.72, H + 0.34), P(R0, 0.72, H + 0.34), TRAM_SKIRT);
          }
        }

        // Articulated dark ribbed bellows between previous front `b` (stored in prevB? actually b of j-1 is front, prevA is rear of j-1!)
        if (!isTatra && prevA && gap > 0.05) {
          const bw = W * 0.86, bh0 = 0.42, bh1 = H - 0.24;
          const Pp = (q, o, up) => [q.x + prevNx * (o + laneShift), q.y + up, q.n + prevNn * (o + laneShift)];
          quad(P(b, -bw, bh0), Pp(prevA, -bw, bh0), Pp(prevA, -bw, bh1), P(b, -bw, bh1), TRAM_BOGIE);
          quad(P(b, bw, bh0), Pp(prevA, bw, bh0), Pp(prevA, bw, bh1), P(b, bw, bh1), TRAM_BOGIE);
          quad(P(b, -bw, bh1), Pp(prevA, -bw, bh1), Pp(prevA, bw, bh1), P(b, bw, bh1), TRAM_SKIRT);
        }
        prevA = a; prevNx = nx; prevNn = nn;

        // Ends, noses, LED headsigns, lamps & current collectors
        const end = (q, col) => quad(P(q, -W, 0.26), P(q, W, 0.26), P(q, W, H - 0.22), P(q, -W, H - 0.22), col);
        end(b, j === 0 ? (isM3 ? TRAM_SKIRT : mainCol) : TRAM_SKIRT);
        end(a, j === sec - 1 ? mainCol : TRAM_SKIRT);
        if (j === 0) {
          const f = AtU(1 + 0.03 / secL);
          const fLo = isRoadTransit ? 1.05 : 1.22, fHi = isRoadTransit ? 2.48 : 2.38;
          if (isM3) {
            quad(P(f, -W * 0.99, 0.26), P(f, W * 0.99, 0.26), P(f, W * 0.99, 1.06), P(f, -W * 0.99, 1.06), TRAM_WHITE);
            const fB = AtU(1 + 0.045 / secL);
            quad(P(fB, -W * 0.99, 0.62), P(fB, W * 0.99, 0.62), P(fB, W * 0.99, 0.98), P(fB, -W * 0.99, 0.98), darkCol);
            const fM = AtU(1 + 0.055 / secL);
            quad(P(fM, -W * 0.84, 1.24), P(fM, W * 0.84, 1.24), P(fM, W * 0.84, fHi - 0.04), P(fM, -W * 0.84, fHi - 0.04), winGlow);
          } else {
            quad(P(f, -W * 0.92, fLo), P(f, W * 0.92, fLo), P(f, W * 0.92, fHi), P(f, -W * 0.92, fHi), winGlow);
          }
          quad(P(f, -W * 0.96, 0.24), P(f, W * 0.96, 0.24), P(f, W * 0.96, 0.56), P(f, -W * 0.96, 0.56), TRAM_SKIRT);
          quad(P(f, -0.68, fHi + 0.06), P(f, 0.68, fHi + 0.06), P(f, 0.68, fHi + 0.34), P(f, -0.68, fHi + 0.34), TRAM_SKIRT);
          quad(P(f, -0.58, fHi + 0.10), P(f, 0.58, fHi + 0.10), P(f, 0.58, fHi + 0.30), P(f, -0.58, fHi + 0.30), TRAM_LED);
          for (const o of [-W + 0.26, W - 0.26]) {
            quad(P(f, o - 0.15, 0.60), P(f, o + 0.15, 0.60), P(f, o + 0.15, 0.84), P(f, o - 0.15, 0.84), headLamp);
          }
          if (isRoadTransit) {
            for (const sg of [-1, 1]) {
              quad(P(f, sg * W, 2.02), P(f, sg * (W + 0.24), 2.02), P(f, sg * (W + 0.24), 2.36), P(f, sg * W, 2.36), TRAM_SKIRT);
            }
          }
        }
        if (j === sec - 1) {
          const bk = AtU(-0.03 / secL);
          quad(P(bk, -W * 0.86, 1.30), P(bk, W * 0.86, 1.30), P(bk, W * 0.86, 2.34), P(bk, -W * 0.86, 2.34), winGlow);
          for (const o of [-W + 0.22, W - 0.22]) {
            quad(P(bk, o - 0.11, 0.58), P(bk, o + 0.11, 0.58), P(bk, o + 0.11, 1.04), P(bk, o - 0.11, 1.04), TRAM_TAIL);
          }
        }
        if (!isBus && !isM2 && !isM3 && !isM4 && (j === 0 || (isTatra && j === sec - 1))) {
          if (isTrolley) {
            const mBase = AtU(0.65), mTip = AtU(Math.max(0.05, 0.65 - 4.2 / secL));
            for (const po of [-0.30, 0.30]) {
              quad(P(mBase, po - 0.04, H + 0.24), P(mBase, po + 0.04, H + 0.24),
                P(mTip, po + 0.03, 5.52), P(mTip, po - 0.03, 5.52), TRAM_SKIRT);
              quad(P(mTip, po - 0.12, 5.50), P(mTip, po + 0.12, 5.50),
                P(mTip, po + 0.12, 5.58), P(mTip, po - 0.12, 5.58), TRAM_BOGIE);
            }
          } else {
            const m = AtU(0.5), m0 = AtU(0.5 - 0.95 / secL);
            quad(P(m0, -0.45, H + 0.05), P(m0, 0.45, H + 0.05), P(m, 0.45, H + 0.92), P(m, -0.45, H + 0.92), TRAM_SKIRT);
            quad(P(m, -0.45, H + 0.92), P(m, 0.45, H + 0.92), P(m0, 0.45, H + 1.72), P(m0, -0.45, H + 1.72), TRAM_SKIRT);
            quad(P(m0, -0.78, H + 1.72), P(m0, 0.78, H + 1.72), P(m0, 0.78, H + 1.80), P(m0, -0.78, H + 1.80), TRAM_BOGIE);
          }
        }
      }
    };

    const ridingMetro = !!(activeTram && this.routes[activeTram.ri]?.mode === "metro");
    const activeRef = ridingMetro ? this.routes[activeTram.ri].ref : null;
    for (let ri = 0; ri < this.routes.length; ri++) {
      const r = this.routes[ri];
      if ((r.mode === "metro") !== ridingMetro) continue;
      if (ridingMetro && r.ref !== activeRef) continue;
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
        const sScheduled = this.sAt(r, age);
        if (!isOverride && activeTram && activeTram.manual && activeTram.ri === ri && Math.abs(sScheduled - activeTram.s) < 120) continue;
        const front = isOverride ? activeTram.s : sScheduled;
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
