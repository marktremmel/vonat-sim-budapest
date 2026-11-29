import { FBuf } from "./engine.js";
import { metresPerDegree } from "./city.js";

// ------------------------------------------------------------ metro.js
// Budapest Metro Network (Runs 5 + 9):
//   - M1 (Millennium Underground / Földalatti): Vörösmarty tér <-> Mexikói út
//   - M2 (Red East-West Deep Metro): Déli pályaudvar <-> Örs vezér tere
//   - M3 (Blue North-South Metro): Kőbánya-Kispest <-> Újpest-központ
//   - M4 (Green Driverless Deep Metro): Kelenföld vasútállomás <-> Keleti pályaudvar
//
// All top-level symbols use the METRO_ prefix for flat-bundle uniqueness.

export const METRO_LINES = [
  {
    ref: "M1",
    color: [0.97, 0.78, 0.08],
    depth: -6.5,
    trackOff: 1.85,
    cruise: 12.5,
    from: "Vörösmarty tér",
    to: "Mexikói út",
    stations: [
      { name: "Vörösmarty tér", lat: 47.4967, lon: 19.0507 },
      { name: "Deák Ferenc tér", lat: 47.4979, lon: 19.0543 },
      { name: "Bajcsy-Zsilinszky út", lat: 47.5002, lon: 19.0567 },
      { name: "Opera", lat: 47.5026, lon: 19.0592 },
      { name: "Oktogon", lat: 47.5053, lon: 19.0634 },
      { name: "Vörösmarty utca", lat: 47.5076, lon: 19.0668 },
      { name: "Kodály körönd", lat: 47.5096, lon: 19.0695 },
      { name: "Bajza utca", lat: 47.5122, lon: 19.0734 },
      { name: "Hősök tere", lat: 47.5146, lon: 19.0772 },
      { name: "Széchenyi fürdő", lat: 47.5180, lon: 19.0823 },
      { name: "Mexikói út", lat: 47.5230, lon: 19.0910 },
    ],
  },
  {
    ref: "M2",
    color: [0.88, 0.14, 0.16],
    depth: -18.0,
    trackOff: 3.4,
    cruise: 18.0,
    from: "Déli pályaudvar",
    to: "Örs vezér tere",
    stations: [
      { name: "Déli pályaudvar", lat: 47.5005, lon: 19.0252 },
      { name: "Széll Kálmán tér", lat: 47.5071, lon: 19.0243 },
      { name: "Batthyány tér", lat: 47.5064, lon: 19.0389 },
      { name: "Kossuth Lajos tér", lat: 47.5055, lon: 19.0470 },
      { name: "Deák Ferenc tér", lat: 47.4979, lon: 19.0543 },
      { name: "Astoria", lat: 47.4945, lon: 19.0604 },
      { name: "Blaha Lujza tér", lat: 47.4966, lon: 19.0706 },
      { name: "Keleti pályaudvar", lat: 47.5004, lon: 19.0830 },
      { name: "Puskás Ferenc Stadion", lat: 47.5004, lon: 19.1038 },
      { name: "Pillangó utca", lat: 47.5000, lon: 19.1225 },
      { name: "Örs vezér tere", lat: 47.5030, lon: 19.1362 },
    ],
  },
  {
    ref: "M3",
    color: [0.00, 0.36, 0.68],
    depth: -13.5,
    trackOff: 3.4,
    cruise: 19.0,
    from: "Kőbánya-Kispest",
    to: "Újpest-központ",
    stations: [
      { name: "Kőbánya-Kispest", lat: 47.4647, lon: 19.1486 },
      { name: "Határ út", lat: 47.4645, lon: 19.1265 },
      { name: "Pöttyös utca", lat: 47.4694, lon: 19.1190 },
      { name: "Ecseri út", lat: 47.4728, lon: 19.1095 },
      { name: "Népliget", lat: 47.4754, lon: 19.0989 },
      { name: "Nagyvárad tér", lat: 47.4796, lon: 19.0897 },
      { name: "Semmelweis Klinikák", lat: 47.4828, lon: 19.0785 },
      { name: "Corvin-negyed", lat: 47.4860, lon: 19.0706 },
      { name: "Kálvin tér", lat: 47.4896, lon: 19.0617 },
      { name: "Ferenciek tere", lat: 47.4932, lon: 19.0558 },
      { name: "Deák Ferenc tér", lat: 47.4979, lon: 19.0545 },
      { name: "Arany János utca", lat: 47.5029, lon: 19.0548 },
      { name: "Nyugati pályaudvar", lat: 47.5105, lon: 19.0566 },
      { name: "Lehel tér", lat: 47.5177, lon: 19.0601 },
      { name: "Dózsa György út", lat: 47.5236, lon: 19.0650 },
      { name: "Göncz Árpád városközpont", lat: 47.5320, lon: 19.0672 },
      { name: "Forgách utca", lat: 47.5387, lon: 19.0707 },
      { name: "Gyöngyösi utca", lat: 47.5471, lon: 19.0748 },
      { name: "Újpest-városkapu", lat: 47.5535, lon: 19.0827 },
      { name: "Újpest-központ", lat: 47.5608, lon: 19.0900 },
    ],
  },
  {
    ref: "M4",
    color: [0.04, 0.62, 0.36],
    depth: -22.0,
    trackOff: 3.4,
    cruise: 18.5,
    from: "Kelenföld vasútállomás",
    to: "Keleti pályaudvar",
    stations: [
      { name: "Kelenföld vasútállomás", lat: 47.4646, lon: 19.0218 },
      { name: "Bikás park", lat: 47.4646, lon: 19.0329 },
      { name: "Újbuda-központ", lat: 47.4742, lon: 19.0468 },
      { name: "Móricz Zsigmond körtér", lat: 47.4773, lon: 19.0464 },
      { name: "Szent Gellért tér", lat: 47.4838, lon: 19.0531 },
      { name: "Fővám tér", lat: 47.4867, lon: 19.0579 },
      { name: "Kálvin tér", lat: 47.4896, lon: 19.0616 },
      { name: "Rákóczi tér", lat: 47.4926, lon: 19.0714 },
      { name: "II. János Pál pápa tér", lat: 47.4960, lon: 19.0772 },
      { name: "Keleti pályaudvar", lat: 47.5004, lon: 19.0830 },
    ],
  },
];

function metroSampleCorridor(line, near, demAt, stepM = 12) {
  const [mlat, mlon] = metresPerDegree(near.frame_lat ?? (near.south + near.north) / 2);
  const rawPts = line.stations.map((s) => ({
    x: (s.lon - near.west) * mlon,
    n: (s.lat - near.south) * mlat,
    name: s.name,
  }));

  const samples = [];
  const stationMeta = [];
  let cumDist = 0;

  for (let i = 0; i < rawPts.length - 1; i++) {
    const a = rawPts[i], b = rawPts[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.n - a.n);
    const steps = Math.max(1, Math.ceil(segLen / stepM));
    if (i === 0) stationMeta.push({ name: a.name, x: a.x, n: a.n, s: 0 });
    for (let k = (i === 0 ? 0 : 1); k <= steps; k++) {
      const f = k / steps;
      const x = a.x + (b.x - a.x) * f;
      const n = a.n + (b.n - a.n) * f;
      if (samples.length) {
        const prev = samples[samples.length - 1];
        cumDist += Math.hypot(x - prev.x, n - prev.n);
      }
      const g = demAt(x, n);
      const baseG = isFinite(g) ? Math.min(g, 102.0) : 100.0;
      samples.push({ x, n, yRaw: baseG + line.depth, s: cumDist });
    }
    stationMeta.push({ name: b.name, x: b.x, n: b.n, s: cumDist });
  }

  // Smooth vertical profile across neighboring samples so deep tubes glide smoothly under hills & Danube
  const ys = samples.map((q) => q.yRaw);
  for (let pass = 0; pass < 4; pass++) {
    const nxt = [...ys];
    for (let i = 1; i < ys.length - 1; i++) {
      nxt[i] = ys[i - 1] * 0.25 + ys[i] * 0.50 + ys[i + 1] * 0.25;
    }
    for (let i = 0; i < ys.length; i++) ys[i] = nxt[i];
  }
  for (let i = 0; i < samples.length; i++) {
    samples[i].y = ys[i];
    const p0 = samples[Math.max(0, i - 1)];
    const p1 = samples[Math.min(samples.length - 1, i + 1)];
    const dx = p1.x - p0.x, dn = p1.n - p0.n, L = Math.hypot(dx, dn) || 1;
    samples[i].fx = dx / L;
    samples[i].fn = dn / L;
    samples[i].nx = -dn / L;
    samples[i].nn = dx / L;
  }
  for (const st of stationMeta) {
    let best = samples[0], bd = Infinity;
    for (const q of samples) {
      const d = Math.abs(q.s - st.s);
      if (d < bd) { bd = d; best = q; }
    }
    st.y = best.y; st.fx = best.fx; st.fn = best.fn; st.nx = best.nx; st.nn = best.nn;
  }
  return { samples, stationMeta, totalLen: cumDist };
}

export function buildMetroRoutes(near, demAt) {
  const routes = [];
  for (const line of METRO_LINES) {
    const { samples, stationMeta, totalLen } = metroSampleCorridor(line, near, demAt, 14);
    for (const dir of [1, -1]) {
      const seq = dir > 0 ? samples : [...samples].reverse();
      const off = dir * line.trackOff;
      const P = [], ys = [], cum = [0];
      for (let i = 0; i < seq.length; i++) {
        const q = seq[i];
        const px = q.x + q.nx * off, pn = q.n + q.nn * off;
        P.push([px, pn]);
        ys.push(q.y);
        if (i > 0) cum.push(cum[i - 1] + Math.hypot(px - P[i - 1][0], pn - P[i - 1][1]));
      }
      const len = cum[cum.length - 1] || totalLen;
      const stList = dir > 0 ? stationMeta : [...stationMeta].reverse();
      const stops = stList.map((st) => dir > 0 ? st.s : Math.max(0, totalLen - st.s));
      const names = stList.map((st) => st.name);
      routes.push({
        ref: line.ref,
        mode: "metro",
        to: dir > 0 ? line.to : line.from,
        P,
        ys,
        cum,
        len,
        stops,
        stop_names: names,
        cruise: line.cruise,
      });
    }
  }
  return routes;
}

export function buildMetroUnderground(near, demAt) {
  const V = new FBuf(), C = new FBuf();
  const push = (p, col) => { V.push(p[0], p[1], -p[2]); C.push(col[0], col[1], col[2]); };
  const quad = (a, b, c, d, col) => { push(a, col); push(b, col); push(c, col); push(a, col); push(c, col); push(d, col); };

  const CONC_DARK = [0.14, 0.15, 0.17], CONC_MID = [0.24, 0.25, 0.28], CONC_LIGHT = [0.36, 0.38, 0.41];
  const RIB_DARK = [0.10, 0.11, 0.13], RAIL_COL = [0.42, 0.44, 0.48], BALLAST = [0.16, 0.15, 0.14];
  const M1_TILE = [0.88, 0.84, 0.75], M1_DADO = [0.54, 0.36, 0.20], M1_GREEN = [0.14, 0.36, 0.24];
  const M1_CEIL = [0.72, 0.70, 0.64], M1_LAMP = [1.14, 1.10, 1.04];
  const M2_WALL = [0.82, 0.80, 0.76], M2_RED = [0.84, 0.14, 0.16], M2_LAMP = [1.12, 1.14, 1.18];
  const M3_WALL = [0.85, 0.86, 0.88], M3_BLUE = [0.00, 0.36, 0.68], M3_PYLON = [0.24, 0.46, 0.72], M3_LAMP = [1.14, 1.18, 1.24];
  const M4_WALL = [0.44, 0.46, 0.48], M4_TRUSS = [0.28, 0.30, 0.33], M4_GRN = [0.06, 0.60, 0.36];
  const M4_GELL = [0.14, 0.58, 0.64], M4_LAMP = [1.10, 1.17, 1.14];
  const PLAT_COL = [0.44, 0.43, 0.41], TACTILE = [0.82, 0.68, 0.12], WOOD = [0.52, 0.35, 0.19];

  for (const line of METRO_LINES) {
    const { samples, stationMeta } = metroSampleCorridor(line, near, demAt, 14);
    const isM1 = line.ref === "M1", isM2 = line.ref === "M2", isM3 = line.ref === "M3", isM4 = line.ref === "M4";
    const nearStationAt = (s) => {
      for (const st of stationMeta) {
        if (Math.abs(s - st.s) < 38.0) return st;
      }
      return null;
    };

    const PT = (q, lat, up) => [q.x + q.nx * lat, q.y + up, q.n + q.nn * lat];
    const segQuad = (a, b, lat0, up0, lat1, up1, col) => {
      quad(PT(a, lat0, up0), PT(b, lat0, up0), PT(b, lat1, up1), PT(a, lat1, up1), col);
    };

    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i], b = samples[i + 1];
      const st = nearStationAt((a.s + b.s) * 0.5);

      if (st) {
        // ---- Underground Station Cavern Architecture
        if (isM1) {
          const halfW = 5.45, roofH = 4.35;
          // Trackbed, twin running tracks & cream-Zsolnay side platforms
          segQuad(a, b, -3.1, -0.05, 3.1, -0.05, BALLAST);
          segQuad(a, b, -halfW, -0.05, -halfW, roofH, M1_TILE);
          segQuad(a, b, halfW, -0.05, halfW, roofH, M1_TILE);
          segQuad(a, b, -halfW, -0.05, -halfW, 1.15, M1_DADO);
          segQuad(a, b, halfW, -0.05, halfW, 1.15, M1_DADO);
          segQuad(a, b, -halfW + 0.04, 3.05, -halfW + 0.04, 3.55, line.color);
          segQuad(a, b, halfW - 0.04, 3.05, halfW - 0.04, 3.55, line.color);
          // Vaulted filler ceiling & glowing recessed strip
          segQuad(a, b, -halfW, roofH, halfW, roofH, M1_CEIL);
          segQuad(a, b, -0.55, roofH - 0.04, 0.55, roofH - 0.04, M1_LAMP);
          // Side platforms + yellow tactile strips
          for (const sg of [-1, 1]) {
            const pIn = sg * 3.05, pOut = sg * halfW;
            const lo = Math.min(pIn, pOut), hi = Math.max(pIn, pOut);
            segQuad(a, b, lo, 0.88, hi, 0.88, PLAT_COL);
            segQuad(a, b, pIn, -0.05, pIn, 0.88, CONC_MID);
            segQuad(a, b, sg * 3.08, 0.89, sg * 3.36, 0.89, TACTILE);
          }
          // Signature dark-green cast-iron center columns between tracks
          if (i % 1 === 0) {
            segQuad(a, b, -0.14, 0.0, -0.14, roofH, M1_GREEN);
            segQuad(a, b, 0.14, 0.0, 0.14, roofH, M1_GREEN);
          }
        } else {
          // M2 Vaulted Pylon / M3 Renovated Architecturally-Themed / M4 Brutalist Concrete Masterpiece
          const halfW = 7.45;
          const isM4Truss = isM4 && (st.name.includes("Fővám") || st.name.includes("Rákóczi") || st.name.includes("Kálvin"));
          const isM4Mosaic = isM4 && st.name.includes("Gellért");
          const eaveH = isM4 ? (isM4Truss ? 6.4 : 5.6) : 4.6;
          const crownH = isM4 ? (isM4Truss ? 9.6 : 8.4) : 7.3;

          // Distinct renovated M3 station themes matching real 2023 Budapest Metro M3 refurbishment
          let wallCol = isM4 ? M4_WALL : isM3 ? M3_WALL : M2_WALL;
          let stripeCol = isM2 ? M2_RED : isM3 ? M3_BLUE : (isM4Mosaic ? M4_GELL : M4_GRN);
          let pylonCol = isM4 ? M4_TRUSS : isM3 ? M3_PYLON : CONC_LIGHT;
          let roofAccent = isM4 ? CONC_LIGHT : wallCol;
          if (isM3) {
            if (st.name.includes("Kálvin")) {
              wallCol = [0.26, 0.27, 0.30]; stripeCol = [0.90, 0.42, 0.12]; pylonCol = [0.86, 0.38, 0.10]; roofAccent = [0.22, 0.23, 0.26];
            } else if (st.name.includes("Corvin")) {
              wallCol = [0.88, 0.84, 0.76]; stripeCol = [0.86, 0.62, 0.16]; pylonCol = [0.76, 0.52, 0.14]; roofAccent = [0.82, 0.80, 0.74];
            } else if (st.name.includes("Ferenciek")) {
              wallCol = [0.82, 0.87, 0.90]; stripeCol = [0.08, 0.58, 0.70]; pylonCol = [0.06, 0.44, 0.62]; roofAccent = [0.76, 0.84, 0.88];
            } else if (st.name.includes("Deák")) {
              wallCol = [0.92, 0.91, 0.88]; stripeCol = [0.92, 0.76, 0.14]; pylonCol = [0.20, 0.38, 0.66]; roofAccent = [0.88, 0.88, 0.86];
            } else if (st.name.includes("Arany")) {
              wallCol = [0.84, 0.79, 0.70]; stripeCol = [0.64, 0.42, 0.20]; pylonCol = [0.56, 0.36, 0.18]; roofAccent = [0.78, 0.74, 0.68];
            } else if (st.name.includes("Nyugati")) {
              wallCol = [0.84, 0.88, 0.93]; stripeCol = [0.16, 0.54, 0.84]; pylonCol = [0.68, 0.72, 0.78]; roofAccent = [0.74, 0.82, 0.90];
            } else {
              const stHash = [...st.name].reduce((h, ch) => h + ch.charCodeAt(0), 0);
              const accents = [[0.00, 0.44, 0.76], [0.10, 0.58, 0.64], [0.80, 0.30, 0.24], [0.22, 0.56, 0.48], [0.82, 0.64, 0.16]];
              stripeCol = accents[stHash % accents.length];
              pylonCol = [stripeCol[0] * 0.75 + 0.12, stripeCol[1] * 0.75 + 0.12, stripeCol[2] * 0.75 + 0.12];
            }
          } else if (isM2) {
            const isShallow = st.name.includes("Puskás") || st.name.includes("Pillangó") || st.name.includes("Örs");
            if (isShallow) { wallCol = [0.84, 0.84, 0.82]; pylonCol = M2_RED; }
            else if (st.name.includes("Batthyány") || st.name.includes("Kossuth")) { wallCol = [0.86, 0.80, 0.74]; pylonCol = [0.68, 0.62, 0.58]; }
          }
          const lampCol = isM4 ? M4_LAMP : isM3 ? M3_LAMP : M2_LAMP;

          // Trackbed & central island platform (lat ∈ [-2.15, +2.15])
          segQuad(a, b, -halfW, -0.05, halfW, -0.05, BALLAST);
          segQuad(a, b, -2.15, 1.05, 2.15, 1.05, PLAT_COL);
          segQuad(a, b, -2.15, -0.05, -2.15, 1.05, CONC_MID);
          segQuad(a, b, 2.15, -0.05, 2.15, 1.05, CONC_MID);
          segQuad(a, b, -2.12, 1.06, -1.82, 1.06, TACTILE);
          segQuad(a, b, 1.82, 1.06, 2.12, 1.06, TACTILE);

          // Side walls + station-specific mosaic / architectural frieze bands
          segQuad(a, b, -halfW, -0.05, -halfW, eaveH, wallCol);
          segQuad(a, b, halfW, -0.05, halfW, eaveH, wallCol);
          if (isM4Mosaic) {
            const mCols = [[0.08, 0.52, 0.58], [0.06, 0.64, 0.42], [0.14, 0.34, 0.58], [0.80, 0.68, 0.24]];
            const cA = mCols[i % mCols.length], cB = mCols[(i + 2) % mCols.length];
            segQuad(a, b, -halfW + 0.05, 1.2, -halfW + 0.05, 2.8, cA);
            segQuad(a, b, -halfW + 0.05, 2.8, -halfW + 0.05, 4.4, cB);
            segQuad(a, b, halfW - 0.05, 1.2, halfW - 0.05, 2.8, cB);
            segQuad(a, b, halfW - 0.05, 2.8, halfW - 0.05, 4.4, cA);
          } else {
            segQuad(a, b, -halfW + 0.05, 2.65, -halfW + 0.05, 3.45, stripeCol);
            segQuad(a, b, halfW - 0.05, 2.65, halfW - 0.05, 3.45, stripeCol);
          }

          // Vaulted ceiling ribs / origami ceiling baffles + bright architectural light strip
          const ribRoof = (isM3 && st.name.includes("Kálvin") && i % 2 === 0) ? stripeCol : roofAccent;
          segQuad(a, b, -halfW, eaveH, -3.2, crownH, isM4Mosaic ? stripeCol : wallCol);
          segQuad(a, b, halfW, eaveH, 3.2, crownH, isM4Mosaic ? stripeCol : wallCol);
          segQuad(a, b, -3.2, crownH, 3.2, crownH, ribRoof);
          segQuad(a, b, -1.15, crownH - 0.05, 1.15, crownH - 0.05, lampCol);

          // Upright architectural pylon pillars / M4 X-trusses / benches
          if (i % 2 === 0) {
            const pBox = (qPt, lat0, lat1, y0, y1, halfLen, col) => {
              const pF = { x: qPt.x + qPt.fx * halfLen, y: qPt.y, n: qPt.n + qPt.fn * halfLen, nx: qPt.nx, nn: qPt.nn };
              const pB = { x: qPt.x - qPt.fx * halfLen, y: qPt.y, n: qPt.n - qPt.fn * halfLen, nx: qPt.nx, nn: qPt.nn };
              segQuad(pB, pF, lat0, y0, lat0, y1, col);
              segQuad(pF, pB, lat1, y0, lat1, y1, col);
              quad(PT(pB, lat0, y0), PT(pB, lat1, y0), PT(pB, lat1, y1), PT(pB, lat0, y1), col);
              quad(PT(pF, lat1, y0), PT(pF, lat0, y0), PT(pF, lat0, y1), PT(pF, lat1, y1), col);
            };
            const midQ = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5, n: (a.n + b.n) * 0.5, fx: a.fx, fn: a.fn, nx: a.nx, nn: a.nn };
            for (const pu of [-1.25, 1.25]) {
              pBox(midQ, pu - 0.34, pu + 0.34, 1.05, eaveH, 0.75, pylonCol);
            }
            if (isM4Truss) {
              // Monumental diagonal Fővám/Kálvin overhead concrete X-struts
              quad(PT(a, -halfW + 0.2, 4.2), PT(a, -halfW + 0.6, 4.2), PT(b, halfW - 0.2, crownH - 0.2), PT(b, halfW - 0.6, crownH - 0.2), CONC_LIGHT);
              quad(PT(a, halfW - 0.6, 4.2), PT(a, halfW - 0.2, 4.2), PT(b, -halfW + 0.6, crownH - 0.2), PT(b, -halfW + 0.2, crownH - 0.2), CONC_LIGHT);
            }
            pBox(midQ, -0.30, 0.30, 1.05, 1.50, 1.4, WOOD);
          }
          // Central island escalator vestibule kiosk (strictly on platform, never diagonally across tracks)
          if (Math.abs(a.s - st.s) > 22 && i % 2 === 0) {
            segQuad(a, b, -0.78, 1.05, -0.78, 4.10, CONC_DARK);
            segQuad(a, b, 0.78, 1.05, 0.78, 4.10, CONC_DARK);
            segQuad(a, b, -0.78, 4.10, 0.78, 4.10, CONC_MID);
            segQuad(a, b, -0.58, 4.02, 0.58, 4.02, lampCol);
          }
        }
      } else {
        // ---- Running Tunnel Tube (step = 14 m)
        const halfW = line.trackOff + 2.35;
        const wallH = isM1 ? 3.85 : 4.95;
        const ceilH = isM1 ? 4.25 : 5.65;
        segQuad(a, b, -halfW, -0.05, halfW, -0.05, BALLAST);
        segQuad(a, b, -halfW, -0.05, -halfW, wallH, isM1 ? M1_CEIL : CONC_MID);
        segQuad(a, b, halfW, -0.05, halfW, wallH, isM1 ? M1_CEIL : CONC_MID);
        segQuad(a, b, -halfW, wallH, -halfW * 0.55, ceilH, CONC_DARK);
        segQuad(a, b, halfW, wallH, halfW * 0.55, ceilH, CONC_DARK);
        segQuad(a, b, -halfW * 0.55, ceilH, halfW * 0.55, ceilH, RIB_DARK);
        if (isM1 && i % 2 === 0) {
          segQuad(a, b, -0.10, 0.0, 0.10, ceilH, M1_GREEN);
        }
        // Emissive tunnel ring lamps every ~28 m
        if (i % 2 === 0) {
          segQuad(a, b, -halfW + 0.06, 2.7, -halfW + 0.06, 2.95, isM1 ? M1_LAMP : M2_LAMP);
          segQuad(a, b, halfW - 0.06, 2.7, halfW - 0.06, 2.95, isM1 ? M1_LAMP : M2_LAMP);
        } else {
          // Dark segmental concrete rib accent for strong visual speed sense in tunnels
          segQuad(a, b, -halfW + 0.10, -0.05, -halfW + 0.10, wallH, RIB_DARK);
          segQuad(a, b, halfW - 0.10, -0.05, halfW - 0.10, wallH, RIB_DARK);
        }
      }

      // Twin tracks (running rails + third power rail) continuously along both tunnels & stations
      for (const sgn of [-1, 1]) {
        const tc = sgn * line.trackOff;
        segQuad(a, b, tc - 0.85, -0.02, tc + 0.85, -0.02, CONC_DARK);
        for (const rOff of [-0.72, 0.72]) {
          segQuad(a, b, tc + rOff - 0.05, 0.0, tc + rOff + 0.05, 0.12, RAIL_COL);
        }
        // Glowing warm-yellow or metallic third rail outer conductor
        segQuad(a, b, tc + sgn * 1.15 - 0.04, 0.02, tc + sgn * 1.15 + 0.04, 0.16, TACTILE);
      }
    }
  }

  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}

export function buildMetroSurfacePortals(near, demAt) {
  const V = new FBuf(), C = new FBuf();
  const push = (p, col) => { V.push(p[0], p[1], -p[2]); C.push(col[0], col[1], col[2]); };
  const quad = (a, b, c, d, col) => { push(a, col); push(b, col); push(c, col); push(a, col); push(c, col); push(d, col); };

  const STEEL = [0.22, 0.24, 0.27], GLASS = [0.48, 0.62, 0.68], STONE = [0.66, 0.64, 0.60];
  const DARK = [0.12, 0.13, 0.15], M4_GRN = [0.06, 0.62, 0.36], M3_BLU = [0.00, 0.38, 0.70], WHITE = [0.92, 0.92, 0.90];
  const [mlat, mlon] = metresPerDegree(near.frame_lat ?? (near.south + near.north) / 2);

  // Iconic M4 green & M3 blue surface entrance canopies
  const portals = [
    { lat: 47.48675, lon: 19.05815, ang: 0.35, col: M4_GRN }, // Fővám tér (M4)
    { lat: 47.48405, lon: 19.05285, ang: 0.55, col: M4_GRN }, // Szent Gellért tér (M4)
    { lat: 47.48965, lon: 19.06175, ang: 0.22, col: M4_GRN }, // Kálvin tér (M4/M3)
    { lat: 47.49265, lon: 19.07145, ang: 0.18, col: M4_GRN }, // Rákóczi tér (M4)
    { lat: 47.46470, lon: 19.14820, ang: 0.10, col: M3_BLU }, // Kőbánya-Kispest (M3 <-> S21)
    { lat: 47.47545, lon: 19.09920, ang: 0.42, col: M3_BLU }, // Népliget (M3)
    { lat: 47.51030, lon: 19.05600, ang: 0.48, col: M3_BLU }, // Nyugati tér (M3)
    { lat: 47.56080, lon: 19.08970, ang: 0.18, col: M3_BLU }, // Újpest-központ (M3)
  ];

  for (const pt of portals) {
    const ox = (pt.lon - near.west) * mlon, on = (pt.lat - near.south) * mlat;
    const g0 = demAt(ox, on);
    if (!isFinite(g0)) continue;
    const ca = Math.cos(pt.ang), sa = Math.sin(pt.ang);
    const P = (u, v, w) => [ox + u * ca - v * sa, g0 + w, on + u * sa + v * ca];
    const box = (u0, u1, v0, v1, w0, w1, side, top) => {
      quad(P(u0, v0, w0), P(u1, v0, w0), P(u1, v0, w1), P(u0, v0, w1), side);
      quad(P(u1, v1, w0), P(u0, v1, w0), P(u0, v1, w1), P(u1, v1, w1), side);
      quad(P(u0, v1, w0), P(u0, v0, w0), P(u0, v0, w1), P(u0, v1, w1), side);
      quad(P(u1, v0, w0), P(u1, v1, w0), P(u1, v1, w1), P(u1, v0, w1), side);
      quad(P(u0, v0, w1), P(u1, v0, w1), P(u1, v1, w1), P(u0, v1, w1), top || side);
    };

    // Stone plinth curb & dark descending stairwell pit
    box(-5.2, 5.2, -2.8, 2.8, -0.1, 0.35, STONE, STONE);
    box(-4.2, 4.2, -1.9, 1.9, 0.35, 0.42, DARK, DARK);
    // Stairwell glass balustrades
    for (const sv of [-2.05, 2.05]) {
      box(-4.4, 4.4, sv - 0.05, sv + 0.05, 0.35, 1.45, GLASS, STEEL);
    }
    // Steel support pillars & sweeping glass entrance canopy
    for (const su of [-4.6, 0.0, 4.6]) {
      for (const sv of [-2.4, 2.4]) {
        box(su - 0.12, su + 0.12, sv - 0.12, sv + 0.12, 0.35, 3.65, STEEL, STEEL);
      }
    }
    box(-5.4, 5.4, -2.85, 2.85, 3.65, 3.88, STEEL, GLASS);
    // Bold line-coloured M3/M4 metro totems
    box(-6.1, -5.5, -2.7, -2.1, 0.0, 4.6, STEEL, pt.col);
    box(-6.15, -5.45, -2.75, -2.05, 3.65, 4.45, pt.col, WHITE);
  }

  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}
