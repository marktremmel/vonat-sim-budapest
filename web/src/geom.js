import { norm, FBuf } from "./engine.js";

// Everything that is built once and drawn as a mesh: the track, the
// corridor, roads, buildings, yard tracks, stations, signals, crossings
// and the people on the platforms.
// ---------------------------------------------------------------- track mesh
export function buildTrack(route, pts, opts = {}) {
  const V = new FBuf(), C = new FBuf();
  const railGauge = 1.435, railTop = 0.16, ballastTop = 2.6, ballastBot = 4.6;
  const colBallast = [0.34, 0.31, 0.28], colSleeper = [0.26, 0.22, 0.19],
        colRail = [0.42, 0.40, 0.40];
  const push = (p, c) => { V.push(p[0], p[1], p[2]); C.push(c[0], c[1], c[2]); };
  const quad = (a, b, c, d, col) => { push(a,col); push(b,col); push(c,col);
                                      push(a,col); push(c,col); push(d,col); };
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1];
    const dir = norm([q[0]-p[0], 0, q[1]-p[1]]);
    const rt = [ -dir[2], 0, dir[0] ];
    // world z runs south, so the north component is negated on the way out
    const P = (pt, off, dy) => [pt[0] + rt[0]*off, pt[2] + dy, -(pt[1] + rt[2]*off)];
    // ballast shoulder
    quad(P(p,-ballastBot,-0.65), P(q,-ballastBot,-0.65), P(q,-ballastTop,0.0), P(p,-ballastTop,0.0), colBallast);
    quad(P(p,-ballastTop,0.0), P(q,-ballastTop,0.0), P(q,ballastTop,0.0), P(p,ballastTop,0.0), colSleeper);
    quad(P(p,ballastTop,0.0), P(q,ballastTop,0.0), P(q,ballastBot,-0.65), P(p,ballastBot,-0.65), colBallast);
    for (const s of [-1, 1]) {
      const o = s * railGauge / 2;
      quad(P(p,o-0.04,0.0), P(q,o-0.04,0.0), P(q,o-0.04,railTop), P(p,o-0.04,railTop), colRail);
      quad(P(p,o-0.04,railTop), P(q,o-0.04,railTop), P(q,o+0.04,railTop), P(p,o+0.04,railTop), colRail);
      quad(P(p,o+0.04,railTop), P(q,o+0.04,railTop), P(q,o+0.04,0.0), P(p,o+0.04,0.0), colRail);
    }
  }
  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}

// ------------------------------------------------------------- earthworks
// The DEM knows nothing about the railway, so left alone the ground either
// swallows the track or leaves it floating. This lays a formation over the
// terrain: ballast crown, a stone ditch each side, then a slope that blends
// back to the DEM — which becomes an embankment where the ground is low and a
// cutting where it is high, without having to decide which.
const FORMATION = [
  [-24.0, null, 2], [-16.0, null, 2], [-10.5, -2.05, 2], [-8.0, -2.05, 1],
  [-6.4, -1.70, 1], [-5.0, -0.20, 1], [-4.6, 0.00, 0], [0.0, 0.06, 0],
  [4.6, 0.00, 0], [5.0, -0.20, 1], [6.4, -1.70, 1], [8.0, -2.05, 1],
  [10.5, -2.05, 2], [16.0, null, 2], [24.0, null, 2],
];
const SKIRT_FROM = 10.5, SKIRT_TO = 24.0;
const FORM_COL = [
  [0.35, 0.32, 0.29],   // 0 ballast
  [0.46, 0.44, 0.41],   // 1 ditch, stone lined
  [0.33, 0.40, 0.24],   // 2 grass slope
];

// Must stay in step with `coverColour` in the terrain shader, and it was two
// short: park and sand were added to the bake and to the shader but not here,
// so the corridor clamped them to 12 and drew every park beside the line in
// the dark grey of railway ballast.
export const COVER_COL = [
  [0.42,0.46,0.29],[0.16,0.28,0.15],[0.31,0.37,0.22],[0.45,0.52,0.28],
  [0.55,0.51,0.29],[0.37,0.45,0.26],[0.48,0.46,0.26],[0.46,0.42,0.38],
  [0.40,0.39,0.38],[0.20,0.30,0.34],[0.52,0.49,0.45],[0.34,0.42,0.33],
  [0.36,0.33,0.30],[0.30,0.45,0.24],[0.72,0.68,0.55],[0.80,0.75,0.60],
  [0.68,0.67,0.65],
];

// One surface near the line, instead of two fighting each other.
//
// The terrain rings sample the 25.7 m DEM on a 17 m grid; the old formation
// ribbon sat on top of that and the two disagreed by whatever the interpolation
// happened to do, which is every bit of clipping seen so far. This builds a
// single high-resolution corridor — ballast, ditch, bank, then natural ground
// out to 100 m — and the terrain shader discards everything inside 86 m, so
// there is nothing left to poke through.
// The corridor is built along the DOWN line, and the terrain discards itself
// wherever the cover raster says it is within 86 m of EITHER running line.
// The two lines part by up to 29 m at the stations, so a point can be 86 m
// from the up line — terrain gone — and 115 m from the down line, which is
// outside a corridor that stopped at 100. That band was simply missing: holes
// in the ground beside the platforms, which is what Mark saw where the two
// layers meet. The corridor now reaches past anything the raster can discard
// (it only records distance out to 90 m), with margin.
const CORRIDOR = [
  -124, -100, -76, -60, -46, -34, -24, -16, -10.5, -8.0, -6.4, -5.0, -4.6,
  0,
  4.6, 5.0, 6.4, 8.0, 10.5, 16, 24, 34, 46, 60, 76, 100, 124,
];
export const CORRIDOR_HALF = 124.0;
// denser across the slopes, for a line with a tall embankment: a road cut
// through 7 m of bank sampled every 8-12 m came out as a fan of spikes
const CORRIDOR_DENSE = [
  -124, -100, -76, -60, -46, -40, -34, -30, -27, -24, -21, -18.5, -16, -14.5, -12.5, -10.5, -8.0, -6.4, -5.0, -4.6,
  0,
  4.6, 5.0, 6.4, 8.0, 10.5, 12.5, 14.5, 16, 18.5, 21, 24, 27, 30, 34, 40, 46, 60, 76, 100, 124,
];
const SKIRT_IN = 10.5, SKIRT_OUT = 46.0;

// Where a raised stretch (raise_profile.py) carries sidings or a second line
// beside the running tracks, the embankment's top is widened on that side to
// take them: fn(m, side) -> extra metres of flat top (side > 0 left of the
// down line). Set by main.js; null leaves every line as it was.
// raisedAt(m) says whether chainage m is on such a stretch: the steep slope,
// roads kept in the street and capped underpass walls apply only there.
let shoulderAt = null, raisedAt = null;
export function setShoulders(fn, raised) { shoulderAt = fn; raisedAt = raised; }
const shoulderOf = (r) => (shoulderAt && r && isFinite(r.m) ? shoulderAt(r.m, r.s || 0) : 0);
const isRaised = (m) => !!(raisedAt && isFinite(m) && raisedAt(m));

function corridorHeight(off, top, dem, ext = 0, steep = false) {
  let a = Math.abs(off);
  if (ext > 0 && a > 4.6) {
    if (a <= 4.6 + ext) return top - 0.25;               // the formation the sidings stand on
    a -= ext;
  }
  if (a <= 4.6) return top + (a < 1 ? 0.06 : 0.0);
  if (a <= 5.0) return top - 0.20;
  if (a <= 6.4) return top - 1.70;
  if (a <= SKIRT_IN) return top - 2.05;
  if (a >= SKIRT_OUT) return dem;
  // a tall embankment (S21 through Zugló, raise_profile.py) has a real slope,
  // about 1:1.5, not the 36 m ease that hides DEM noise on low ones; that
  // would bury the streets at its foot. Below 3 m nothing changes; from 3 to
  // 4.5 m it blends over.
  const H = Math.abs(top - 2.05 - dem);                // a bank, or a cutting's depth
  if (steep && H > 3) {
    const k = Math.min(1, (H - 3) / 1.5);
    const w = 35.5 * (1 - k) + (H * 1.5 + 2) * k;
    if (a >= SKIRT_IN + w) return dem;
    const s = (a - SKIRT_IN) / w;
    return (top - 2.05) * (1 - s) + dem * s;
  }
  let t = (a - SKIRT_IN) / (SKIRT_OUT - SKIRT_IN);
  t = t * t * (3 - 2 * t);
  const h = (top - 2.05) * (1 - t) + dem * t;
  const ceiling = top + 0.4 + (a - 12.0) * 0.85;      // a cutting wall may not
  return Math.min(h, ceiling);                        // climb across the rails
}

function corridorColour(off, coverAt, cx, cy) {
  const a = Math.abs(off);
  if (a <= 4.6) return FORM_COL[0];
  if (a <= 8.0) return FORM_COL[1];
  const cls = coverAt(cx, cy) | 0;
  let cover = COVER_COL[Math.min(COVER_COL.length - 1, cls)] || FORM_COL[2];
  // residential: the same patchwork of gardens and yards the terrain shader
  // draws (TERRAIN_FS), so the strip beside the line matches what is beyond it
  if (cls === 7) {
    const px = Math.floor(cx / 14), pz = Math.floor(-cy / 17);
    const h1 = ((Math.sin(px * 127.1 + pz * 311.7) * 43758.5453) % 1 + 1) % 1;
    const city = Math.max(0, Math.min(1, (16000 - cy) / 5000));
    const P = h1 < 0.45 ? [0.33,0.44,0.22] : h1 < 0.62 ? [0.42,0.40,0.25]
            : h1 < 0.78 ? [0.22,0.33,0.16] : [0.47,0.45,0.42];
    cover = P.map((v, i) => v + ([0.47,0.45,0.42][i] - v) * city * 0.75);
  }
  if (a >= 24) return cover;
  const t = (a - 8.0) / 16.0;
  return [FORM_COL[2][0]*(1-t) + cover[0]*t,
          FORM_COL[2][1]*(1-t) + cover[1]*t,
          FORM_COL[2][2]*(1-t) + cover[2]*t];
}

/** @param bridges  [[m0, m1], ...] chainage ranges on a bridge: no corridor
 *                  there, or the formation becomes a dam across the river
 *  @param unders   roads passing under the line (prepareUnderpasses): the
 *                  corridor digs a cutting to their floor, rows are densified
 *                  to 2 m around each crossing so the cutting has edges, and a
 *                  deck carries the track over it */
export function buildCorridor(pts, demAt, coverAt, stride = 1, bridges = [], unders = [], dense = false, tunnels = []) {
  const inTunnel = (m) => tunnels.some(([a, b]) => m > a && m < b);
  const LAT = dense ? CORRIDOR_DENSE : CORRIDOR;
  const nLat = LAT.length;
  // where each underpass crosses the line: the chainage of the track point
  // nearest to the road, and the road's direction there
  const cross = [];
  for (const u of unders) {
    let best = 1e9, bi = -1, bj = 0;
    for (let j = 0; j < u.pts.length; j++) {
      for (let i = 0; i < pts.length; i += 2) {
        const d = Math.abs(pts[i][0] - u.pts[j][0]) + Math.abs(pts[i][1] - u.pts[j][1]);
        if (d < best) { best = d; bi = i; bj = j; }
      }
    }
    if (bi < 0 || best > 200) continue;
    const q0 = u.pts[Math.max(0, bj - 1)], q1 = u.pts[Math.min(u.pts.length - 1, bj + 1)];
    const t0 = pts[Math.max(0, bi - 1)], t1 = pts[Math.min(pts.length - 1, bi + 1)];
    const rx = q1[0] - q0[0], ry = q1[1] - q0[1], tx = t1[0] - t0[0], ty = t1[1] - t0[1];
    const sin = Math.abs(rx * ty - ry * tx) / ((Math.hypot(rx, ry) * Math.hypot(tx, ty)) || 1);
    cross.push({ u, m: pts[bi][3], half: (u.hw + 3) / Math.max(0.35, sin) });
  }
  // densified sample points: every 2 m within 40 m of a crossing
  const P = [];
  for (let i = 0; i < pts.length; i += stride) {
    P.push(pts[i]);
    const nx = pts[Math.min(pts.length - 1, i + stride)];
    if (nx === pts[i]) continue;
    const near = cross.some(c => Math.abs(pts[i][3] - c.m) < c.half + 40 || Math.abs(nx[3] - c.m) < c.half + 40);
    if (!near) continue;
    const L = nx[3] - pts[i][3], n = Math.floor(L / 2);
    for (let k = 1; k < n; k++) {
      const f = k / n;
      P.push([pts[i][0] + (nx[0] - pts[i][0]) * f, pts[i][1] + (nx[1] - pts[i][1]) * f,
              pts[i][2] + (nx[2] - pts[i][2]) * f, pts[i][3] + L * f]);
    }
  }
  const distSeg = (x, y, poly) => {
    let b = 1e9;
    for (let k = 0; k + 1 < poly.length; k++) {
      const [ax, ay] = poly[k], [bx, by] = poly[k + 1];
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
      b = Math.min(b, Math.hypot(x - ax - dx * t, y - ay - dy * t));
    }
    return b;
  };
  const rows = [];
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[Math.min(P.length - 1, i + 1)], o = P[Math.max(0, i - 1)];
    const dx = q[0] - o[0], dy = q[1] - o[1];
    const L = Math.hypot(dx, dy) || 1;
    const rx = -dy / L, ry = dx / L;
    const top = p[2] - 0.05;
    const row = new Float64Array(nLat * 4);
    const cs = cross.filter(c => Math.abs(p[3] - c.m) < c.half + 60);
    for (let j = 0; j < nLat; j++) {
      const off = LAT[j];
      const wx = p[0] + rx * off, wy = p[1] + ry * off;
      let h = corridorHeight(off, top, demAt(wx, wy), shoulderAt ? shoulderAt(p[3], off) : 0, isRaised(p[3]));
      // A tunnel (route.tunnels; line 2's Kopár-hágói alagút): the corridor
      // is the hillside OVER the line here, not a cutting. The heightmap has
      // the line's cutting baked in for about 45 m either side, so the roof is
      // carried across from the ground 62 m out on each side, and never less
      // than 8.5 m over the rail. The tube itself is built further down.
      if (inTunnel(p[3])) {
        const gl = demAt(p[0] - rx * 62, p[1] - ry * 62), gr = demAt(p[0] + rx * 62, p[1] + ry * 62);
        const a = Math.abs(off);
        h = a >= 62 ? demAt(wx, wy) : Math.max(top + 8.5, gl + (gr - gl) * (off + 62) / 124);
      }
      // the cutting: inside the road's width the ground goes down to its floor
      for (const c of cs) {
        const d = distSeg(wx, wy, c.u.pts);
        if (d < c.u.hw + 1.2) h = Math.min(h, c.u.floorAt(wx, wy) - 0.38);
        else if (d < c.u.hw + 6) h = Math.min(h, Math.max(c.u.floorAt(wx, wy) - 0.38, h - (c.u.hw + 6 - d) * 1.4));
      }
      row[j*4] = wx; row[j*4+1] = h;
      row[j*4+2] = wy; row[j*4+3] = off;
    }
    rows.push(row);
  }
  const V = new FBuf(), C = new FBuf();
  const onBridge = (m) => bridges.some(([b0, b1]) => m >= b0 - 10 && m <= b1 + 10);
  for (let i = 0; i < rows.length - 1; i++) {
    const A = rows[i], B = rows[i + 1];
    if (onBridge(P[i][3])) continue;
    for (let j = 0; j < nLat - 1; j++) {
      const off = (A[j*4+3] + A[(j+1)*4+3]) * 0.5;
      // (over a tunnel there is no ballast up on the hill: the land cover's colour)
      // and the cover of the hillside 124 m out, not the railway land's grey
      const tun = inTunnel(P[i][3]), je = off < 0 ? 0 : nLat - 1;
      if (!tun && Math.abs(off) >= 10.5 &&
          (coverAt(A[j*4], A[j*4+2]) === 9 || coverAt(A[(j+1)*4], A[(j+1)*4+2]) === 9 ||
           coverAt(B[j*4], B[j*4+2]) === 9 || coverAt(B[(j+1)*4], B[(j+1)*4+2]) === 9)) continue;
      const col = tun ? corridorColour(Math.sign(off || 1) * 60, coverAt, A[je*4], A[je*4+2])
                      : corridorColour(off, coverAt, A[j*4], A[j*4+2]);
      const pick = [[A,j],[B,j],[A,j+1],[A,j+1],[B,j],[B,j+1]];
      for (const [R, jj] of pick) {
        V.push(R[jj*4], R[jj*4+1], -R[jj*4+2]);
        C.push(col[0], col[1], col[2]);
      }
    }
  }
  // a deck under the track across each cutting: slab, girders, abutments
  const quad = (a, b, c, d, col) => { for (const k of [a, b, c, a, c, d]) { V.push(k[0], k[1], -k[2]); C.push(col[0], col[1], col[2]); } };
  // ---- the tunnels: a ballast floor, two walls, an arch in three facets, and
  // a stone portal face at each end up to the hillside above it
  {
    const BAL = FORM_COL[0], WALL = [0.30, 0.29, 0.28], ARCH = [0.20, 0.20, 0.20], STONE = [0.55, 0.53, 0.49], DARK = [0.03, 0.03, 0.035];
    const HW = 4.9, WH = 4.6, CR = 7.3;
    for (const [m0, m1] of tunnels) {
      const idx = []; for (let i = 0; i < P.length; i++) if (P[i][3] >= m0 && P[i][3] <= m1) idx.push(i);
      if (idx.length < 2) continue;
      const sec = (i) => {
        const p = P[i], q = P[Math.min(P.length - 1, i + 1)], o = P[Math.max(0, i - 1)];
        const L = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, rx = -(q[1] - o[1]) / L, ry = (q[0] - o[0]) / L;
        return (off, up) => [p[0] + rx * off, p[2] - 0.05 + up, p[1] + ry * off];
      };
      for (let k = 0; k + 1 < idx.length; k++) {
        const a = sec(idx[k]), b = sec(idx[k + 1]);
        quad(a(-HW, -0.3), b(-HW, -0.3), b(HW, -0.3), a(HW, -0.3), BAL);
        quad(a(-HW, -0.3), a(-HW, WH), b(-HW, WH), b(-HW, -0.3), WALL);
        quad(a(HW, -0.3), b(HW, -0.3), b(HW, WH), a(HW, WH), WALL);
        quad(a(-HW, WH), a(-HW * 0.55, CR), b(-HW * 0.55, CR), b(-HW, WH), ARCH);
        quad(a(-HW * 0.55, CR), a(HW * 0.55, CR), b(HW * 0.55, CR), b(-HW * 0.55, CR), ARCH);
        quad(a(HW * 0.55, CR), a(HW, WH), b(HW, WH), b(HW * 0.55, CR), ARCH);
      }
      for (const i of [idx[0], idx[idx.length - 1]]) {
        const a = sec(i), top = Math.max(CR + 1.6, rows[i][1 + 4 * ((nLat - 1) >> 1)] - (P[i][2] - 0.05) + 0.6);
        const W2 = HW + 7;
        quad(a(-W2, -0.3), a(-HW, -0.3), a(-HW, top), a(-W2, top), STONE);          // left pier
        quad(a(HW, -0.3), a(W2, -0.3), a(W2, top), a(HW, top), STONE);              // right pier
        quad(a(-HW, CR), a(HW, CR), a(HW, top), a(-HW, top), STONE);                // the head wall
        quad(a(-HW, WH), a(-HW * 0.55, CR), a(-HW, CR), a(-HW, WH), STONE);         // the arch's corners
        quad(a(HW, WH), a(HW, CR), a(HW * 0.55, CR), a(HW, WH), STONE);
      }
    }
  }
  const DECK = [0.46, 0.45, 0.43], GIRD = [0.36, 0.36, 0.37], ABUT = [0.55, 0.54, 0.51];
  const at = (m) => {
    const f = (m - pts[0][3]) / ((pts[pts.length - 1][3] - pts[0][3]) / (pts.length - 1));
    const i = Math.max(0, Math.min(pts.length - 2, Math.floor(f)));
    const u = f - i, a = pts[i], b = pts[i + 1];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, z: a[2] + (b[2] - a[2]) * u,
             rx: -(b[1] - a[1]) / L, ry: (b[0] - a[0]) / L };
  };
  for (const c of cross) {
    const m0 = c.m - c.half, m1 = c.m + c.half, N = Math.max(2, Math.ceil((m1 - m0) / 3));
    for (let k = 0; k < N; k++) {
      const a = at(m0 + (m1 - m0) * k / N), b = at(m0 + (m1 - m0) * (k + 1) / N);
      const W = (p, o, up) => [p.x + p.rx * o, p.z - 0.05 + up, p.y + p.ry * o];
      quad(W(a, -4.4, 0), W(b, -4.4, 0), W(b, 4.4, 0), W(a, 4.4, 0), DECK);            // ballast deck
      quad(W(a, -4.4, -1.6), W(b, -4.4, -1.6), W(b, 4.4, -1.6), W(a, 4.4, -1.6), GIRD);   // soffit
      for (const sg of [-1, 1]) {
        quad(W(a, sg * 4.4, -1.6), W(b, sg * 4.4, -1.6), W(b, sg * 4.4, 1.0), W(a, sg * 4.4, 1.0), GIRD);  // edge girder / parapet
      }
    }
    // abutments at each end, down to the road floor
    for (const mm of [m0, m1]) {
      const p = at(mm), fl = c.u.floorAt(p.x, p.y) - 0.4;
      const W = (o, y) => [p.x + p.rx * o, y, p.y + p.ry * o];
      quad(W(-5.5, fl), W(5.5, fl), W(5.5, p.z - 1.6), W(-5.5, p.z - 1.6), ABUT);
    }
  }
  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}

// ------------------------------------------------------------------ roads
const ROAD_COL = [
  [0.26, 0.26, 0.27], [0.28, 0.27, 0.27], [0.30, 0.29, 0.28],
  [0.31, 0.30, 0.29], [0.33, 0.32, 0.31], [0.34, 0.33, 0.31],
  [0.42, 0.38, 0.31],
];

const KERB_COL = [0.52, 0.51, 0.48];
// The pavement's colour is also a marker: TRACK_FS lays paving slabs on it
// (as on SOLAR). Keep the two in step.
export const PAVE_COL = [0.560, 0.540, 0.505];
const MARK_COL = [0.80, 0.78, 0.70];

// The terrain mesh is a triangle grid at ~17 m; a road sampled only at its own
// vertices sinks under those triangles on uneven ground. Take the highest DEM
// value in a small neighbourhood so the carriageway always sits on top.
export function demRidge(demAt, x, y) {
  let m = -1e9;
  for (const [dx, dy] of [[0,0],[9,0],[-9,0],[0,9],[0,-9],[6,6],[-6,6],[6,-6],[-6,-6]])
    m = Math.max(m, demAt(x + dx, y + dy));
  return m;
}

/**
 * @param waterAt  metres above sea level of the river at a given northing, or
 *                 null. A bridge over water cannot take its deck height from
 *                 the ground beneath it, because the ground beneath it is the
 *                 river bed: Margit híd came out laid along the bottom of the
 *                 Danube. Where the span is over water the deck clears the
 *                 water instead, and the abutment wall becomes a pier.
 */
/** The height of a road surface at a point: the corridor grade near the
 *  railway, the ground (ridge-sampled) elsewhere, plus the asphalt's lift.
 *  buildRoads lays the road on exactly this, and vehicles must drive on it
 *  too — they used the raw DEM, which is why near the line a car sat half
 *  under the road. */
export function roadSurfaceAt(demAt, railDistAt, x, y) {
  const dem = demRidge(demAt, x, y);
  if (!railDistAt) return dem + 0.345;
  const r = railDistAt(x, y);
  if (!r || !isFinite(r.d)) return dem + 0.345;
  const lift = r.d < 6.0 ? 0.14 : r.d < 12.0 ? 0.24 : 0.345;
  const ext = shoulderOf(r);
  if (r.d > SKIRT_OUT + ext || !isFinite(r.railY)) return dem + lift;
  const st = isRaised(r.m), h = corridorHeight(r.d, r.railY - 0.05, dem, ext, st);
  // a road never climbs a raised stretch's embankment (there are no level
  // crossings on one): it stays in the street, and passes under where the
  // line is opened
  return (st && Math.abs(h - dem) > 3 ? dem : h) + lift;
}

/** How far an underpass (`bridge === 3`) is dug below the ground at a point:
 *  5.6 m under the formation at the track, easing to nothing 55 m out.
 *  `railDistAt` returns {d, railY}; this used to treat it as a number, so
 *  isFinite() was always false and no underpass was ever dug. */
export function underpassDip(railDistAt, x, y) {
  const r = railDistAt ? railDistAt(x, y) : null;
  const d = r && typeof r === "object" ? r.d : r;
  if (!isFinite(d) || d > 55) return 0;
  const t = d / 55, e = 1 - t * t * (3 - 2 * t);      // smooth to zero
  return -5.6 * e;
}

/**
 * Roads that pass under the railway (`bridge === 3`: tagged tunnel, below
 * layer 0, or crossing a railway bridge). Each gets a FLOOR: the natural
 * ground either side of the line (sampled 45–95 m out, where the corridor no
 * longer levels it to the rails), but never less than 6.6 m under the rail —
 * so under a line on an embankment the road stays on the ground, and under a
 * line at grade (Dózsa György út) it is dug. `way.floorAt(x, y)` eases from
 * the ordinary road surface 62 m out down to that floor 12 m from the rail;
 * the road mesh, the cars and the corridor's cutting all use it.
 */
export function prepareUnderpasses(ways, widths, demAt, railDistAt) {
  const out = [];
  if (!railDistAt) return out;
  for (const w of ways) {
    if (w.bridge !== 3 || w.pts.length < 2) continue;
    const hw = (w.lanes ? Math.max(widths[w.cls] || 6, w.lanes * 3.25) : (widths[w.cls] || 6)) * 0.5;
    let railY = NaN, closest = 1e9, natural = 1e9;
    for (let i = 0; i < w.pts.length - 1; i++) {
      const [ax, ay] = w.pts[i], [bx, by] = w.pts[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
      for (let k = 0; k <= n; k++) {
        const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n;
        const r = railDistAt(x, y);
        if (!r || !isFinite(r.d)) continue;
        if (r.d < closest) { closest = r.d; railY = r.railY; }
        if (r.d > 45 && r.d < 95) natural = Math.min(natural, demAt(x, y));
      }
    }
    if (!isFinite(railY) || closest > 30) continue;
    if (natural > 1e8) natural = railY;
    const floor = Math.min(natural, railY - 6.6);
    const surf = (x, y) => roadSurfaceAt(demAt, railDistAt, x, y);
    w.floorAt = (x, y) => {
      const r = railDistAt(x, y);
      const d = r && isFinite(r.d) ? r.d : 999;
      let t = Math.max(0, Math.min(1, (d - 12) / 50));
      t = t * t * (3 - 2 * t);
      return surf(x, y) * t + (floor + 0.345) * (1 - t);
    };
    out.push({ pts: w.pts, hw, floorAt: w.floorAt, railY, floor });
  }
  return out;
}

// Where a bridge model hangs its deck from cables (the Erzsébet híd, one
// 290 m span), the road layer must not stand its own piers in the river.
let noPierAt = null;
export function setNoPierAt(fn) { noPierAt = fn; }

const ROAD_SPATIAL_CACHE = new WeakMap();
const TRAM_GRID_CACHE = new WeakMap();
const SPATIAL_CELL = 24;

function insertSegCells(grid, minX, maxX, minY, maxY, ax, ay, bx, by, seg) {
  const stepX = Math.floor(maxX / SPATIAL_CELL) - Math.floor(minX / SPATIAL_CELL) + 1;
  const stepY = Math.floor(maxY / SPATIAL_CELL) - Math.floor(minY / SPATIAL_CELL) + 1;
  if (stepX * stepY <= 16) {
    const cx0 = Math.floor(minX / SPATIAL_CELL), cx1 = Math.floor(maxX / SPATIAL_CELL);
    const cy0 = Math.floor(minY / SPATIAL_CELL), cy1 = Math.floor(maxY / SPATIAL_CELL);
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
      const k = cx + "," + cy;
      let a = grid.get(k); if (!a) { a = []; grid.set(k, a); }
      a.push(seg);
    }
    return;
  }
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 12));
  const seenCell = new Set();
  for (let i = 0; i <= n; i++) {
    const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n;
    const cx = Math.floor(x / SPATIAL_CELL), cy = Math.floor(y / SPATIAL_CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const k = (cx + dx) + "," + (cy + dy);
      if (seenCell.has(k)) continue;
      seenCell.add(k);
      let a = grid.get(k); if (!a) { a = []; grid.set(k, a); }
      a.push(seg);
    }
  }
}

function getRoadSpatial(demAt, ways, widths) {
  let state = (typeof demAt === "function" || (typeof demAt === "object" && demAt !== null))
    ? ROAD_SPATIAL_CACHE.get(demAt) : null;
  if (!state) {
    state = { seen: new WeakSet(), wayGrid: new Map(), brGrid: new Map() };
    if (typeof demAt === "function" || (typeof demAt === "object" && demAt !== null))
      ROAD_SPATIAL_CACHE.set(demAt, state);
  }
  for (const w of ways) {
    if (!w || state.seen.has(w) || !w.pts || w.pts.length < 2) continue;
    state.seen.add(w);
    const baseW = widths[w.cls] || 4;
    const hw = w.lanes ? Math.max(baseW, w.lanes * 3.25) * 0.5 : baseW * 0.5;
    const isBr = !!(w.bridge && w.bridge !== 3 && w.cls <= 4);
    for (let i = 0; i < w.pts.length - 1; i++) {
      const [ax, ay] = w.pts[i], [bx, by] = w.pts[i + 1];
      const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
      if (L < 0.2) continue;
      const ux = dx / L, uy = dy / L;
      const seg = { ax, ay, bx, by, dx, dy, l2: dx * dx + dy * dy, ux, uy, hw, w };
      const minX = Math.min(ax, bx), maxX = Math.max(ax, bx);
      const minY = Math.min(ay, by), maxY = Math.max(ay, by);
      insertSegCells(state.wayGrid, minX, maxX, minY, maxY, ax, ay, bx, by, seg);
      if (isBr) insertSegCells(state.brGrid, minX, maxX, minY, maxY, ax, ay, bx, by, seg);
    }
  }
  return state;
}

function segClosest(px, py, s) {
  const t = Math.max(0, Math.min(1, ((px - s.ax) * s.dx + (py - s.ay) * s.dy) / s.l2));
  const qx = s.ax + s.dx * t, qy = s.ay + s.dy * t;
  return { qx, qy, d: Math.hypot(qx - px, qy - py), t };
}

function hitsOtherRoad(wayGrid, px, py, ownWay) {
  const cx = Math.floor(px / SPATIAL_CELL), cy = Math.floor(py / SPATIAL_CELL);
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const arr = wayGrid.get((cx + dx) + "," + (cy + dy));
    if (!arr) continue;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (s.w === ownWay || s.w.cls > 4) continue;
      if (segClosest(px, py, s).d < s.hw + 1.2) return true;
    }
  }
  return false;
}

function oppositeOneWaySide(wayGrid, px, py, ux, uy, nx, ny, ownWay) {
  if (!ownWay.oneway) return null;
  let bestD = 22.0, bestLat = null;
  const cx = Math.floor(px / SPATIAL_CELL), cy = Math.floor(py / SPATIAL_CELL);
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const arr = wayGrid.get((cx + dx) + "," + (cy + dy));
    if (!arr) continue;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (s.w === ownWay || s.w.cls > 4 || !s.w.oneway) continue;
      if (ux * s.ux + uy * s.uy > -0.5) continue;
      const c = segClosest(px, py, s);
      if (c.d < bestD) {
        bestD = c.d;
        bestLat = (c.qx - px) * nx + (c.qy - py) * ny;
      }
    }
  }
  return bestLat;
}

function nearRoadBridge(brGrid, px, py, maxD = 15) {
  const cx = Math.floor(px / SPATIAL_CELL), cy = Math.floor(py / SPATIAL_CELL);
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const arr = brGrid.get((cx + dx) + "," + (cy + dy));
    if (!arr) continue;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (segClosest(px, py, s).d < maxD) return true;
    }
  }
  return false;
}

function underRoadBridge(brGrid, px, py, groundAt) {
  const cx = Math.floor(px / SPATIAL_CELL), cy = Math.floor(py / SPATIAL_CELL);
  const g = groundAt(px, py);
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const arr = brGrid.get((cx + dx) + "," + (cy + dy));
    if (!arr) continue;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (segClosest(px, py, s).d < s.hw + 3.0) {
        if (!s.w.deckAt || s.w.deckAt(px, py) > g + 1.0) return true;
      }
    }
  }
  return false;
}

function bridgeCrossesRoad(wayGrid, gw, free) {
  const gwSet = new Set(gw);
  for (const w of gw) {
    for (let i = 0; i < w.pts.length - 1; i++) {
      const [ax, ay] = w.pts[i], [bx, by] = w.pts[i + 1];
      const dx = bx - ax, dy = by - ay;
      if (dx * dx + dy * dy < 0.04) continue;
      const cx0 = Math.floor(Math.min(ax, bx) / SPATIAL_CELL) - 1;
      const cx1 = Math.floor(Math.max(ax, bx) / SPATIAL_CELL) + 1;
      const cy0 = Math.floor(Math.min(ay, by) / SPATIAL_CELL) - 1;
      const cy1 = Math.floor(Math.max(ay, by) / SPATIAL_CELL) + 1;
      for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
        const arr = wayGrid.get(cx + "," + cy);
        if (!arr) continue;
        for (let k = 0; k < arr.length; k++) {
          const s = arr[k];
          if (gwSet.has(s.w)) continue;
          if (s.w.bridge && s.w.bridge !== 3) continue;
          if (s.w.cls > 4 && s.w.bridge !== 3) continue;
          const denom = dx * (s.by - s.ay) - dy * (s.bx - s.ax);
          if (Math.abs(denom) < 1e-6) continue;
          const t = ((s.ax - ax) * (s.by - s.ay) - (s.ay - ay) * (s.bx - s.ax)) / denom;
          const u = ((s.ax - ax) * dy - (s.ay - ay) * dx) / denom;
          if (t >= -0.02 && t <= 1.02 && u >= -0.02 && u <= 1.02) {
            const ix = ax + t * dx, iy = ay + t * dy;
            if (s.w.bridge === 3 || free.every(e => Math.hypot(ix - e[0], iy - e[1]) > 2.5)) {
              return true;
            }
          }
        }
      }
    }
  }
  return false;
}

function findInnerBridgePartner(brGrid, way, ax, ay, bx, by, ux, uy, nx, ny, sg, hw) {
  const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5;
  const cx = Math.floor(mx / SPATIAL_CELL), cy = Math.floor(my / SPATIAL_CELL);
  const cands = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const arr = brGrid.get((cx + dx) + "," + (cy + dy));
    if (!arr) continue;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (s.w === way || s.w.cls > 4) continue;
      if (Math.abs(ux * s.ux + uy * s.uy) > 0.65) cands.push(s);
    }
  }
  if (!cands.length) return null;
  const sx = nx * sg, sy = ny * sg;
  let best = null, bestDist = 21.0;
  for (let d = 2; d <= 20; d += 2) {
    const px = mx + sx * d, py = my + sy * d;
    for (let i = 0; i < cands.length; i++) {
      const s = cands[i];
      const cp = segClosest(px, py, s);
      if (cp.d > s.hw + 1.5) continue;
      const cm = segClosest(mx, my, s);
      const qx = cm.qx - mx, qy = cm.qy - my, dCenter = Math.hypot(qx, qy);
      if (dCenter < 1.8 || dCenter > 20.5) continue;
      const lat = qx * sx + qy * sy;
      if (lat / dCenter <= 0.70) continue;
      if (lat < Math.max(1.8, Math.abs(hw - s.hw) + 0.5)) continue;
      if (dCenter < bestDist) {
        bestDist = dCenter;
        best = { hw2: s.hw, innerGap: Math.max(0, dCenter - hw - s.hw) };
      }
    }
  }
  return best;
}

function nearTramTrack(cx, cy, minD) {
  const tr = typeof window !== "undefined" && window.__trams;
  if (!tr || !tr.routes || !tr.routes.length) return false;
  let grid = TRAM_GRID_CACHE.get(tr.routes);
  if (!grid) {
    grid = new Map();
    for (const r of tr.routes) {
      const P = r.P;
      if (!P || P.length < 2) continue;
      for (let i = 0; i < P.length - 1; i++) {
        const ax = P[i][0], ay = P[i][1], bx = P[i + 1][0], by = P[i + 1][1];
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        if (l2 < 0.04) continue;
        const seg = { ax, ay, bx, by, dx, dy, l2 };
        insertSegCells(grid, Math.min(ax, bx), Math.max(ax, bx), Math.min(ay, by), Math.max(ay, by), ax, ay, bx, by, seg);
      }
    }
    TRAM_GRID_CACHE.set(tr.routes, grid);
  }
  const gx = Math.floor(cx / SPATIAL_CELL), gy = Math.floor(cy / SPATIAL_CELL);
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const arr = grid.get((gx + dx) + "," + (gy + dy));
    if (!arr) continue;
    for (let i = 0; i < arr.length; i++) {
      if (segClosest(cx, cy, arr[i]).d < minD) return true;
    }
  }
  return false;
}

function emitOrientedBox(quad, cx, cy, fx, fy, hl, hw, y0, y1, col) {
  const nx = -fy, ny = fx;
  const p = (sl, sw, y) => [cx + fx * sl + nx * sw, y, cy + fy * sl + ny * sw];
  const a0 = p(-hl, -hw, y0), a1 = p(hl, -hw, y0), a2 = p(hl, hw, y0), a3 = p(-hl, hw, y0);
  const b0 = p(-hl, -hw, y1), b1 = p(hl, -hw, y1), b2 = p(hl, hw, y1), b3 = p(-hl, hw, y1);
  quad(a0, a1, b1, b0, col);
  quad(a1, a2, b2, b1, col);
  quad(a2, a3, b3, b2, col);
  quad(a3, a0, b0, b3, col);
  quad(b0, b1, b2, b3, col);
}

const PED_COATS = [
  [0.14, 0.16, 0.22], [0.42, 0.14, 0.16], [0.22, 0.23, 0.25],
  [0.24, 0.30, 0.20], [0.56, 0.44, 0.22], [0.68, 0.65, 0.58],
];

function emitBridgePedestrian(quad, cx, cy, baseY, fx, fy, seed) {
  const h = 1.66 + (seed % 7) * 0.025;
  const legH = h * 0.47, bodyH = h * 0.37, headH = h * 0.14;
  const nx = -fy, ny = fx;
  const stride = ((seed % 3) - 1) * 0.09;
  const pants = [0.14, 0.15, 0.18], skin = [0.82, 0.67, 0.56], hair = [0.18, 0.13, 0.10];
  const coat = PED_COATS[seed % PED_COATS.length];
  emitOrientedBox(quad, cx + fx * stride - nx * 0.09, cy + fy * stride - ny * 0.09, fx, fy, 0.07, 0.06, baseY, baseY + legH, pants);
  emitOrientedBox(quad, cx - fx * stride + nx * 0.09, cy - fy * stride + ny * 0.09, fx, fy, 0.07, 0.06, baseY, baseY + legH, pants);
  emitOrientedBox(quad, cx, cy, fx, fy, 0.12, 0.20, baseY + legH, baseY + legH + bodyH, coat);
  emitOrientedBox(quad, cx, cy, fx, fy, 0.10, 0.10, baseY + legH + bodyH, baseY + legH + bodyH + headH, skin);
  emitOrientedBox(quad, cx - fx * 0.02, cy - fy * 0.02, fx, fy, 0.11, 0.11, baseY + legH + bodyH + headH * 0.65, baseY + legH + bodyH + headH * 1.15, hair);
}

function emitBridgeCyclist(quad, cx, cy, baseY, fx, fy, seed) {
  const TIRE = [0.13, 0.13, 0.14];
  const FRAME = (seed % 2 === 0) ? [0.76, 0.22, 0.18] : [0.20, 0.44, 0.72];
  const JACKET = PED_COATS[(seed + 3) % PED_COATS.length];
  const HELMET = (seed % 2 === 0) ? [0.90, 0.82, 0.18] : [0.88, 0.28, 0.18];
  const SKIN = [0.82, 0.67, 0.56], PANTS = [0.15, 0.16, 0.19];
  for (const ws of [-0.48, 0.48]) {
    emitOrientedBox(quad, cx + fx * ws, cy + fy * ws, fx, fy, 0.28, 0.04, baseY + 0.02, baseY + 0.62, TIRE);
  }
  emitOrientedBox(quad, cx, cy, fx, fy, 0.42, 0.03, baseY + 0.46, baseY + 0.80, FRAME);
  emitOrientedBox(quad, cx + fx * 0.34, cy + fy * 0.34, fx, fy, 0.05, 0.22, baseY + 0.88, baseY + 0.96, [0.24, 0.25, 0.27]);
  emitOrientedBox(quad, cx - fx * 0.08, cy - fy * 0.08, fx, fy, 0.10, 0.13, baseY + 0.36, baseY + 0.90, PANTS);
  emitOrientedBox(quad, cx + fx * 0.06, cy + fy * 0.06, fx, fy, 0.15, 0.19, baseY + 0.90, baseY + 1.42, JACKET);
  emitOrientedBox(quad, cx + fx * 0.14, cy + fy * 0.14, fx, fy, 0.10, 0.10, baseY + 1.42, baseY + 1.60, SKIN);
  emitOrientedBox(quad, cx + fx * 0.14, cy + fy * 0.14, fx, fy, 0.13, 0.12, baseY + 1.56, baseY + 1.68, HELMET);
}

function emitBridgeRailing(quad, ax, ay, bx, by, y0, y1, L, ux, uy, nx, ny, oOut, sg) {
  const PLINTH = [0.48, 0.49, 0.50], MID_RAIL = [0.32, 0.35, 0.36], HANDRAIL = [0.36, 0.39, 0.40];
  const oIn = oOut - sg * 0.10;
  const P = (x, y, o, up, yb) => [x + nx * o, yb + up, y + ny * o];
  const railBand = (oA, oB, u0, u1, col) => {
    quad(P(ax, ay, oA, u0, y0), P(bx, by, oA, u0, y1), P(bx, by, oA, u1, y1), P(ax, ay, oA, u1, y0), col);
    quad(P(ax, ay, oB, u0, y0), P(bx, by, oB, u0, y1), P(bx, by, oB, u1, y1), P(ax, ay, oB, u1, y0), col);
    quad(P(ax, ay, oA, u1, y0), P(bx, by, oA, u1, y1), P(bx, by, oB, u1, y1), P(ax, ay, oB, u1, y0), col);
  };
  railBand(oOut, oIn, 0.0, 0.22, PLINTH);
  railBand(oOut - sg * 0.02, oIn + sg * 0.02, 0.56, 0.64, MID_RAIL);
  railBand(oOut, oIn - sg * 0.04, 1.02, 1.12, HANDRAIL);
  const oWeb = oOut - sg * 0.04;
  const oRib0 = oWeb - sg * 0.04, oRib1 = oWeb + sg * 0.04;
  const nBay = Math.max(1, Math.round(L / 2.0));
  for (let k = 0; k <= nBay; k++) {
    const f = k / nBay, px = ax + (bx - ax) * f, py = ay + (by - ay) * f, yb = y0 + (y1 - y0) * f;
    quad([px - ux * 0.06 + nx * oWeb, yb + 0.18, py - uy * 0.06 + ny * oWeb],
         [px + ux * 0.06 + nx * oWeb, yb + 0.18, py + uy * 0.06 + ny * oWeb],
         [px + ux * 0.06 + nx * oWeb, yb + 1.12, py + uy * 0.06 + ny * oWeb],
         [px - ux * 0.06 + nx * oWeb, yb + 1.12, py - uy * 0.06 + ny * oWeb], HANDRAIL);
    quad([px + nx * oRib0, yb + 0.18, py + ny * oRib0],
         [px + nx * oRib1, yb + 0.18, py + ny * oRib1],
         [px + nx * oRib1, yb + 1.12, py + ny * oRib1],
         [px + nx * oRib0, yb + 1.12, py + ny * oRib0], HANDRAIL);
    if (k < nBay) {
      const f2 = (k + 1) / nBay, qx = ax + (bx - ax) * f2, qy = ay + (by - ay) * f2, qb = y0 + (y1 - y0) * f2;
      quad([px + nx * oWeb, yb + 0.22, py + ny * oWeb], [px + nx * oWeb, yb + 0.28, py + ny * oWeb],
           [qx + nx * oWeb, qb + 1.02, qy + ny * oWeb], [qx + nx * oWeb, qb + 0.96, qy + ny * oWeb], MID_RAIL);
      quad([px + nx * oWeb, yb + 0.96, py + ny * oWeb], [px + nx * oWeb, yb + 1.02, py + ny * oWeb],
           [qx + nx * oWeb, qb + 0.28, qy + ny * oWeb], [qx + nx * oWeb, qb + 0.22, qy + ny * oWeb], MID_RAIL);
    }
  }
}

function emitLifebuoy(quad, cx, cy, baseY, ux, uy, nx, ny, oRail, sg) {
  const ORANGE = [0.92, 0.34, 0.12], BAND = [0.94, 0.94, 0.92];
  const ob = oRail - sg * 0.09;
  const rOut = 0.275, rIn = 0.145, yc = baseY + 0.62;
  for (let k = 0; k < 8; k++) {
    const a0 = k * Math.PI * 0.25 - Math.PI * 0.125;
    const a1 = a0 + Math.PI * 0.25;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const col = (k % 2 === 0) ? BAND : ORANGE;
    const pt = (r, c, s) => [cx + ux * (r * c) + nx * ob, yc + r * s, cy + uy * (r * c) + ny * ob];
    quad(pt(rIn, c0, s0), pt(rOut, c0, s0), pt(rOut, c1, s1), pt(rIn, c1, s1), col);
  }
}

export function buildRoads(ways, widths, demAt, waterAt, railDistAt) {
  // Where a road runs near the line it must sit on the CORRIDOR, not on the
  // raw DEM. The corridor is graded to rail level and the DEM is not, so the
  // two surfaces disagree by anything up to a couple of metres — and where
  // they happen to agree to within a few centimetres, which is most of a
  // level crossing, they z-fight and the whole approach fizzes with speckle.
  // That was the noise Mark photographed. Same profile function the corridor
  // itself is built from, so by construction there is nothing to fight.
  const groundAt = (x, y) => {
    const dem = demRidge(demAt, x, y);
    if (!railDistAt) return dem;
    const r = railDistAt(x, y);
    const ext = shoulderOf(r);
    if (!r || !isFinite(r.d) || r.d > SKIRT_OUT + ext || !isFinite(r.railY)) return dem;
    const st = isRaised(r.m), h = corridorHeight(r.d, r.railY - 0.05, dem, ext, st);
    return st && Math.abs(h - dem) > 3 ? dem : h;        // (as roadSurfaceAt)
  };
  // Pedestrian paths and park walkways sit flush with the true terrain (no
  // 0.35 m demRidge embankment that turned sloped park paths into dark walls).
  const footAt = (x, y) => {
    const dem = demAt(x, y);
    if (!railDistAt) return dem + 0.06;
    const r = railDistAt(x, y);
    if (!r || !isFinite(r.d) || r.d > 18 || !isFinite(r.railY)) return dem + 0.06;
    const ext = shoulderOf(r), st = isRaised(r.m);
    const h = corridorHeight(r.d, r.railY - 0.05, dem, ext, st);
    return (st && Math.abs(h - dem) > 3 ? dem : h) + 0.06;
  };
  // and the road is laid thinner over the ballast than it is out in a field,
  // because at a crossing the asphalt is flush with the railhead
  const liftAt = (x, y) => {
    if (!railDistAt) return 0.345;
    const r = railDistAt(x, y);
    if (!r || !isFinite(r.d)) return 0.345;
    return r.d < 6.0 ? 0.14 : r.d < 12.0 ? 0.24 : 0.345;
  };
  // a road is a carriageway, a kerb strip either side, and on anything above
  // tertiary a broken centre line. Segments are split so they follow the
  // ground instead of bridging over it.
  const V = new FBuf(), C = new FBuf(), streetLamps = [];
  // a quad from four world points, for the bridges, which do not follow the
  // ground and so cannot use the strip helper
  const quad = (a, b, c, d, col) => {
    for (const k of [a, b, c, a, c, d]) {
      V.push(k[0], k[1], -k[2]);
      C.push(col[0], col[1], col[2]);
    }
  };
  const strip = (ax, ay, bx, by, o0, o1, lift, col, foot = false) => {
    const dx = bx - ax, dy = by - ay;
    const L = Math.hypot(dx, dy);
    if (L < 0.3) return;
    const nx = -dy / L, ny = dx / L;
    const P = (x, y, o) => {
      const px = x + nx * o, py = y + ny * o;
      const gy = foot ? footAt(px, py) + (lift < 0 ? (lift + 1) : lift)
                      : groundAt(px, py) + (lift < 0 ? liftAt(px, py) + (lift + 1) : lift);
      return [px, gy, py];
    };
    const q = [P(ax, ay, o0), P(ax, ay, o1), P(bx, by, o1), P(bx, by, o0)];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      V.push(q[k][0], q[k][1], -q[k][2]);
      C.push(col[0], col[1], col[2]);
    }
  };
  // a cap at each end of every way: without them T-junctions leave a notch
  // and a village reads as a pile of disconnected sticks
  const cap = (x, y, r, lift, col, foot = false) => {
    const N = 6, base = [];
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2;
      base.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
    const cy_ = foot ? footAt(x, y) + (lift < 0 ? (lift + 1) : lift)
                     : groundAt(x, y) + (lift < 0 ? liftAt(x, y) + (lift + 1) : lift);
    for (let i = 0; i < N; i++) {
      const p1 = base[i], p2 = base[(i + 1) % N];
      for (const q of [[x, y], p1, p2]) {
        V.push(q[0], cy_, -q[1]);
        C.push(col[0], col[1], col[2]);
      }
    }
  };
  // A long bridge arrives as a chain of short ways — Margit híd is eight of
  // them, 11 m to 230 m — and decking each one flat off its own ends built a
  // staircase across the river and a step at every overpass. Bridge ways that
  // touch are one structure, and each structure gets ONE deck function:
  //   * a plateau high enough for what it crosses — the river (water + 8.5 m,
  //     which the landmark models are built to), the railway (7.4 m over the
  //     lowest ground under it: 6.1 m gauge and the girder) or a road (5.2 m);
  //   * ramps from each free end down to the road surface there, at 6 % or
  //     steeper if the structure is short, so the deck meets its approaches
  //     instead of hanging a metre over them.
  // Vehicles drive on the same function (way.deckAt), so a car on Margit híd
  // is on Margit híd and not in the Danube under it.
  const surfAt = (x, y) => groundAt(x, y) + liftAt(x, y);
  // no pavement on the ballast at a level crossing
  const nearRail = (x, y) => { if (!railDistAt) return false; const r = railDistAt(x, y); return !!r && r.d < 9; };
  const { wayGrid, brGrid } = getRoadSpatial(demAt, ways, widths);
  {
    const br = ways.filter(w => w.bridge && w.bridge !== 3 && w.pts.length > 1);
    const parent = br.map((_, i) => i);
    const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const bucket = new Map();
    const ends = [];                                    // [x, y, wayIndex, ox, oy]
    const outDir = (pts, atEnd) => {
      const a = pts[atEnd ? pts.length - 1 : 0];
      for (let k = 1; k < pts.length; k++) {
        const b = pts[atEnd ? pts.length - 1 - k : k];
        const dx = a[0] - b[0], dy = a[1] - b[1], L = Math.hypot(dx, dy);
        if (L > 0.5) return [dx / L, dy / L];
      }
      return [0, 0];
    };
    br.forEach((w, i) => {
      for (const atEnd of [0, 1]) {
        const p = w.pts[atEnd ? w.pts.length - 1 : 0];
        const [ox, oy] = outDir(w.pts, atEnd);
        ends.push([p[0], p[1], i, ox, oy]);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          const k = (Math.round(p[0] / 12) + dx) + "," + (Math.round(p[1] / 12) + dy);
          for (const j of bucket.get(k) || []) {
            const q = br[j];
            const near = [q.pts[0], q.pts[q.pts.length - 1]].some(r => Math.hypot(r[0] - p[0], r[1] - p[1]) < 12);
            if (near) { const a = find(i), b = find(j); if (a !== b) parent[a] = b; }
          }
        }
        const k0 = Math.round(p[0] / 12) + "," + Math.round(p[1] / 12);
        if (!bucket.has(k0)) bucket.set(k0, []);
        bucket.get(k0).push(i);
      }
    });
    // Non-bridge vertex index so bridge ends split at a tile boundary don't look
    // grounded merely by passing over a lower quay road underneath.
    const nbrBucket = new Map();
    for (const w of ways) {
      if (w.bridge || w.pts.length < 2) continue;
      for (const p of w.pts) {
        const k = Math.round(p[0] / 10) + "," + Math.round(p[1] / 10);
        let a = nbrBucket.get(k); if (!a) { a = []; nbrBucket.set(k, a); }
        a.push(p);
      }
    }
    const hasNonBridgeAt = (x, y, rad = 8) => {
      const cx = Math.round(x / 10), cy = Math.round(y / 10);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const a = nbrBucket.get((cx + dx) + "," + (cy + dy));
        if (a) for (const q of a) if (Math.hypot(q[0] - x, q[1] - y) <= rad) return true;
      }
      return false;
    };
    const isWaterPt = (x, y) => {
      if (!waterAt) return false;
      const wy = waterAt(y), g = demAt(x, y);
      return isFinite(wy) && isFinite(g) && g < wy + 2.2;
    };
    const isWaterNear = (x, y, rad = 18) => {
      if (!waterAt) return false;
      for (let ox = -rad; ox <= rad; ox += 6) for (let oy = -rad; oy <= rad; oy += 6) {
        if (ox * ox + oy * oy <= rad * rad && isWaterPt(x + ox, y + oy)) return true;
      }
      return false;
    };
    const hitsWaterOutward = (e, maxD = 120) => {
      if (!waterAt || (!e[3] && !e[4])) return false;
      for (let d = 6; d <= maxD; d += 6) if (isWaterPt(e[0] + e[3] * d, e[1] + e[4] * d)) return true;
      return false;
    };
    const groups = new Map();
    br.forEach((w, i) => { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(i); });
    // an end is free when no other way of the structure ends within 12 m
    for (const e of ends) {
      e.free = true;
      for (let dx = -1; dx <= 1 && e.free; dx++) for (let dy = -1; dy <= 1 && e.free; dy++) {
        const k = (Math.round(e[0] / 12) + dx) + "," + (Math.round(e[1] / 12) + dy);
        for (const j of bucket.get(k) || []) {
          if (j === e[2]) continue;
          const q = br[j];
          if ([q.pts[0], q.pts[q.pts.length - 1]].some(r => Math.hypot(r[0] - e[0], r[1] - e[1]) < 12)) { e.free = false; break; }
        }
      }
    }
    const endsOf = new Map();
    for (const e of ends) if (e.free) { const g = find(e[2]); if (!endsOf.has(g)) endsOf.set(g, []); endsOf.get(g).push(e); }
    for (const [g, idx] of groups) {
      const gw = idx.map(i => br[i]);
      // free ends: not within 12 m of another way's end in the same structure
      const free = endsOf.get(g) || [];
      let lowest = 1e9, wet = -1e9, rail = false, len = 0, railTop = -1e9, railRaised = false;
      const railPts = [];
      const waterPts = [];
      for (const w of gw) {
        for (let i = 0; i < w.pts.length; i++) {
          const q = w.pts[i];
          lowest = Math.min(lowest, demAt(q[0], q[1]));
          if (i) {
            const p = w.pts[i - 1];
            const seg = Math.hypot(q[0] - p[0], q[1] - p[1]);
            len += seg;
            if (waterAt) {
              const ns = Math.max(1, Math.ceil(seg / 6));
              for (let s = 0; s <= ns; s++) {
                const sx = p[0] + (q[0] - p[0]) * s / ns, sy = p[1] + (q[1] - p[1]) * s / ns;
                const wy = waterAt(sy), gg = demAt(sx, sy);
                if (isFinite(wy) && isFinite(gg) && gg < wy + 2.2) {
                  wet = Math.max(wet, wy + 8.5);
                  waterPts.push([sx, sy]);
                }
              }
            }
          }
        }
        if (w.bridge === 2) {
          rail = true;
          // clearance over the RAILS, not over the lowest ground: at the
          // Nyugati throat the ground under Ferdinánd híd was below the rails
          // and the deck came out at train-roof height
          if (railDistAt) for (let i = 0; i + 1 < w.pts.length; i++) {
            const [ax, ay] = w.pts[i], [bx, by] = w.pts[i + 1];
            const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
            for (let k = 0; k <= n; k++) {
              const r = railDistAt(ax + (bx - ax) * k / n, ay + (by - ay) * k / n);
              if (r && r.d < 14 && isFinite(r.railY)) {
                railTop = Math.max(railTop, r.railY);
                if (isRaised(r.m)) railRaised = true;
                railPts.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
              }
            }
          }
        }
      }
      // a single way this long is a mis-tagged road, not a bridge; a group can
      // be long (Megyeri híd with its viaducts is 1.9 km, and the ramps at
      // Margit híd join it to the embankment flyovers)
      if (gw.some(w => { let L = 0; for (let i = 1; i < w.pts.length; i++) L += Math.hypot(w.pts[i][0] - w.pts[i-1][0], w.pts[i][1] - w.pts[i-1][1]); return L > 2000; })) continue;
      if (len > 9000) continue;
      // River bridges split at 1 km tile boundaries may land with one side's
      // endpoints still near or on the bank before intersecting open water.
      if (wet < -1e8 && waterAt && gw.some(w => w.cls <= 3)) {
        for (const e of free) {
          if (br[e[2]].cls > 3) continue;
          const wyE = waterAt(e[1]), gE0 = demAt(e[0], e[1]);
          if (!hasNonBridgeAt(e[0], e[1]) &&
              ((isFinite(wyE) && isFinite(gE0) && gE0 < wyE + 3.8) ||
               isWaterNear(e[0], e[1], 18) || hitsWaterOutward(e, 120))) {
            if (isFinite(wyE)) wet = Math.max(wet, wyE + 8.5);
          }
        }
      }
      const isWet = wet > -1e8;
      let deckAt;
      if (isWet) {
        const H = wet;
        const pts = gw.flatMap(w => w.pts);
        const ramps = [];
        for (const e of free) {
          const wyE = waterAt ? waterAt(e[1]) : H - 8.5;
          const gE0 = demAt(e[0], e[1]);
          const onSeam = !hasNonBridgeAt(e[0], e[1]);
          const pinned = isWaterPt(e[0], e[1]) ||
            (onSeam && ((isFinite(wyE) && isFinite(gE0) && gE0 < wyE + 9.5) ||
                        isWaterNear(e[0], e[1], 45) || hitsWaterOutward(e, 120)));
          if (pinned) continue;
          const targetY = Math.max(H - 9, Math.min(H + 4.5, surfAt(e[0], e[1])));
          const dmax = Math.max(...pts.map(q => Math.hypot(q[0] - e[0], q[1] - e[1])));
          const toW = waterPts.length ? Math.min(...waterPts.map(q => Math.hypot(q[0] - e[0], q[1] - e[1]))) - 6 : 80;
          const rLen = Math.min(80, Math.max(12, Math.min(toW, dmax * 0.85)));
          ramps.push([e[0], e[1], targetY, rLen]);
        }
        deckAt = (x, y) => {
          let h = H, bestW = 0;
          for (const [rx, ry, ty, rLen] of ramps) {
            const d = Math.hypot(x - rx, y - ry);
            if (d < rLen) {
              const t = d / rLen;
              const w = 1 - t * t * (3 - 2 * t);
              if (w > bestW) { bestW = w; h = H + (ty - H) * w; }
            }
          }
          return h;
        };
      } else {
        const gE = free.map(e => surfAt(e[0], e[1]));
        // Culverts & stream crossings vs. major railway/highway flyovers:
        // A bridge over a stream, ditch, or park ravine stays flush with its road
        // approaches (max(gE) + 0.15 m), rather than vaulting 5.2 m into the air.
        let minClearance = 0.6;
        if (rail) {
          minClearance = (railPts.length && isFinite(railTop))
            ? (railRaised ? (railTop - lowest + 7.4) : Math.max(7.4, railTop - lowest + 8.2))
            : 8.2;
        } else if (bridgeCrossesRoad(wayGrid, gw, free)) {
          minClearance = 5.2;
        } else {
          minClearance = (gw.some(w => w.cls <= 2) && len > 50) ? 4.8 : 0.6;
        }
        const H = Math.max(lowest + minClearance, gE.length ? Math.max(...gE) + 0.15 : lowest + minClearance);
        const pts = gw.flatMap(w => w.pts);
        const K = free.map((e, i) => {
          const dmax = Math.max(...pts.map(q => Math.hypot(q[0] - e[0], q[1] - e[1])));
          // over the railway the deck must be at full height BEFORE it reaches
          // the tracks: OSM often maps only the span as the bridge, its ramps
          // being ordinary road, so the ramp has to happen inside it
          const toRail = railPts.length ? Math.min(...railPts.map(q => Math.hypot(q[0] - e[0], q[1] - e[1]))) - 6 : 1e9;
          return Math.max(0.04, (H - gE[i]) / Math.max(10, Math.min(dmax * 0.45, toRail)));
        });
        deckAt = (x, y) => {
          let h = H;
          for (let i = 0; i < free.length; i++)
            h = Math.min(h, gE[i] + K[i] * Math.hypot(x - free[i][0], y - free[i][1]));
          return h;
        };
      }
      for (const w of gw) { w.deckAt = deckAt; w.wet = isWet; w.waterY = isWet ? wet - 8.5 : null; }
    }
  }

  const roadBuckets = new Map();
  for (const way of ways) {
    if (!way.pts || !way.pts.length) continue;
    const cx = Math.floor(way.pts[0][0] / 1000), cy = Math.floor(way.pts[0][1] / 1000);
    const k = cx + "," + cy;
    let b = roadBuckets.get(k);
    if (!b) { b = { cx, cy, list: [] }; roadBuckets.set(k, b); }
    b.list.push(way);
  }
  const roadCells = [];
  for (const b of roadBuckets.values()) {
    const rStart = V.length / 3;
    for (const way of b.list) {
    const { cls, pts, bridge, lanes, oneway } = way;
    // 3.25 m a lane where OSM says how many, the class default otherwise
    const hw = lanes ? Math.max(widths[cls], lanes * 3.25) * 0.5 : widths[cls] * 0.5;
    const col = ROAD_COL[cls];
    const paved = cls <= 4;

    if (bridge && bridge !== 3) {
      const deckAt = way.deckAt;
      if (!deckAt) continue;
      // the deck, cut every 8 m so the ramps bend with the function
      const P = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        const L = Math.hypot(bx - ax, by - ay);
        const n = Math.max(1, Math.ceil(L / 8));
        for (let k = 0; k < n; k++) P.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
      }
      P.push(pts[pts.length - 1]);
      let run = 0;
      const buoyRun = [10, 30], pedRun = [6, 20];
      const CYC_COL = [0.58, 0.32, 0.28], WALK_COL = [0.68, 0.67, 0.64],
            BR_KERB = [0.54, 0.53, 0.50], MED_COL = [0.46, 0.47, 0.49];
      for (let i = 0; i < P.length - 1; i++) {
        const [ax, ay] = P[i], [bx, by] = P[i + 1];
        const L = Math.hypot(bx - ax, by - ay);
        if (L < 0.2) continue;
        const ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy, ny = ux;
        const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5;
        // Dedicated foot/cycle ways mapped inside multi-way bridges are already
        // carried by the unified bridge deck & promenade; skip duplicating them.
        if (!paved && nearRoadBridge(brGrid, mx, my, 15)) continue;
        const y0 = deckAt(ax, ay), y1 = deckAt(bx, by);
        const A = (o, up) => [ax + nx * o, y0 + up, ay + ny * o];
        const B = (o, up) => [bx + nx * o, y1 + up, by + ny * o];
        quad(A(-hw, 0), B(-hw, 0), B(hw, 0), A(hw, 0), col);
        quad(A(-hw, -1.3), B(-hw, -1.3), B(hw, -1.3), A(hw, -1.3), [0.34, 0.34, 0.36]);
        const gA = groundAt(ax, ay), gB = groundAt(bx, by);
        const elevated = y0 - gA > 1.2 || y1 - gB > 1.2;
        for (let si = 0; si < 2; si++) {
          const sg = si === 0 ? -1 : 1;
          const o = sg * hw;
          const partner = paved ? findInnerBridgePartner(brGrid, way, ax, ay, bx, by, ux, uy, nx, ny, sg, hw) : null;
          if (partner) {
            if (partner.innerGap > 0.05) {
              const oMed = sg * (hw + partner.innerGap * 0.55);
              quad(A(o, -0.01), B(o, -0.01), B(oMed, -0.01), A(oMed, -0.01), MED_COL);
              quad(A(o, -1.3), B(o, -1.3), B(oMed, -1.3), A(oMed, -1.3), [0.34, 0.34, 0.36]);
            }
          } else if (paved) {
            const oCyc = sg * (hw + 0.85), oOut = sg * (hw + 2.2);
            quad(A(o, 0), B(o, 0), B(o, 0.14), A(o, 0.14), BR_KERB);
            quad(A(o, 0.14), B(o, 0.14), B(oCyc, 0.14), A(oCyc, 0.14), CYC_COL);
            quad(A(oCyc, 0.14), B(oCyc, 0.14), B(oOut, 0.14), A(oOut, 0.14), WALK_COL);
            quad(A(oOut, -1.3), B(oOut, -1.3), B(oOut, 0.14), A(oOut, 0.14), [0.44, 0.44, 0.46]);
            quad(A(o, -1.3), B(o, -1.3), B(oOut, -1.3), A(oOut, -1.3), [0.34, 0.34, 0.36]);
            if (elevated) {
              emitBridgeRailing(quad, ax, ay, bx, by, y0, y1, L, ux, uy, nx, ny, oOut, sg);
              if (way.wet) {
                buoyRun[si] += L;
                if (buoyRun[si] >= 40) {
                  buoyRun[si] %= 40;
                  emitLifebuoy(quad, mx, my, (y0 + y1) * 0.5, ux, uy, nx, ny, oOut, sg);
                }
              }
            }
            if (elevated || way.wet) {
              pedRun[si] += L;
              if (pedRun[si] >= 28) {
                pedRun[si] %= 28;
                const yWalk = (y0 + y1) * 0.5 + 0.14;
                const seedBase = Math.abs(Math.round(mx * 3.1 + my * 5.7)) + si * 17 + i * 7;
                const dirC = sg > 0 ? 1 : -1;
                const oCycMid = sg * (hw + 0.425);
                emitBridgeCyclist(quad, mx + nx * oCycMid, my + ny * oCycMid, yWalk, ux * dirC, uy * dirC, seedBase);
                const nPed = 2 + (seedBase % 2);
                for (let pIdx = 0; pIdx < nPed; pIdx++) {
                  const sp = seedBase + pIdx * 13;
                  const longOff = (pIdx - 0.5 * (nPed - 1)) * 1.4;
                  const latOff = sg * (hw + 1.15 + ((sp % 5) * 0.16));
                  const pDir = (sp % 2 === 0) ? 1 : -1;
                  emitBridgePedestrian(quad, mx + ux * longOff + nx * latOff, my + uy * longOff + ny * latOff,
                    yWalk, ux * pDir, uy * pDir, sp);
                }
              }
            }
          } else {
            quad(A(o, 0), B(o, 0), B(o, -1.3), A(o, -1.3), [0.44, 0.44, 0.46]);
            if (elevated) emitBridgeRailing(quad, ax, ay, bx, by, y0, y1, L, ux, uy, nx, ny, o, sg);
          }
        }
        // piers: in the river every ~65 m, over land every ~26 m where the
        // deck is high enough to need one — but never on the railway
        run += L;
        const spacing = way.wet ? 65 : 26;
        if (run >= spacing) {
          run = 0;
          const top = y1 - 1.3;
          const gnd = way.wet ? Math.min(groundAt(bx, by), way.waterY) - 3 : groundAt(bx, by) - 0.5;
          const rd = railDistAt ? railDistAt(bx, by) : null;
          const onRail = rd && isFinite(rd.d) && rd.d < 5.5;
          if (top - gnd > 3 && !onRail && !(noPierAt && noPierAt(bx, by))) {
            const tw = way.wet ? 2.6 : 0.8, pw = way.wet ? hw * 0.8 : Math.min(hw * 0.7, 3);
            const PC = way.wet ? [0.60, 0.58, 0.54] : [0.56, 0.56, 0.55];
            const c = (a, o, y) => [bx + ux * a + nx * o, y, by + uy * a + ny * o];
            quad(c(-tw, -pw, gnd), c(tw, -pw, gnd), c(tw, -pw, top), c(-tw, -pw, top), PC);
            quad(c(tw, pw, gnd), c(-tw, pw, gnd), c(-tw, pw, top), c(tw, pw, top), PC);
            quad(c(-tw, pw, gnd), c(-tw, -pw, gnd), c(-tw, -pw, top), c(-tw, pw, top), PC);
            quad(c(tw, -pw, gnd), c(tw, pw, gnd), c(tw, pw, top), c(tw, -pw, top), PC);
          }
        }
      }
      continue;
    }

    // A road that passes UNDER the railway has to be dug, not drawn on the
    // ground: the corridor grades the ground to rail level, so a road left on
    // the surface climbs over the track — which is what Dózsa György út did,
    // cars and all. `bridge === 3` marks the ways OSM tags as tunnel or
    // layer<0 within 40 m of the line. They drop to 5.6 m below the formation
    // at the closest approach and come back up over about fifty metres, which
    // is roughly the ramp a real underpass takes.
    if (bridge === 3 && railDistAt) {
      const floorAt = way.floorAt || ((x, y) => demRidge(demAt, x, y) + 0.345 + underpassDip(railDistAt, x, y));
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i+1];
        const L = Math.hypot(bx-ax, by-ay);
        if (L < 0.3) continue;
        const steps = Math.max(1, Math.round(L / 4));       // follow the ramp
        for (let k = 0; k < steps; k++) {
          const t0 = k / steps, t1 = (k + 1) / steps;
          const x0 = ax + (bx-ax)*t0, y0 = ay + (by-ay)*t0;
          const x1 = ax + (bx-ax)*t1, y1 = ay + (by-ay)*t1;
          const nx = -(y1-y0), ny = (x1-x0);
          const nl = Math.hypot(nx, ny) || 1;
          const ux = nx/nl, uy = ny/nl;
          const g0 = floorAt(x0, y0), g1 = floorAt(x1, y1);
          const P = (x, y, g, o) => [x + ux*o, g, y + uy*o];
          quad(P(x0,y0,g0,-hw), P(x1,y1,g1,-hw), P(x1,y1,g1,hw), P(x0,y0,g0,hw), col);
          // retaining walls up to the ground beside it — the corridor's
          // surface near the line, not the raw terrain — so it reads as a cutting
          for (const sg of [-1, 1]) {
            const o = sg * (hw + 0.2);
            // (on a tall embankment the road passes at street level and the
            // corridor is opened above it, so a wall up to the embankment's
            // surface stood in the air as a sliver: cap it at the ground)
            const wallTop = (x, y) => { const s = surfAt(x, y), d = demRidge(demAt, x, y);
                                        return s - d > 3 && isRaised(railDistAt(x, y).m) ? d + 0.5 : s; };
            const s0 = wallTop(x0 + ux*o, y0 + uy*o), s1 = wallTop(x1 + ux*o, y1 + uy*o);
            if (s0 - g0 < 0.6 && s1 - g1 < 0.6) continue;
            quad(P(x0,y0,g0 - 0.3,o), P(x1,y1,g1 - 0.3,o),
                 P(x1,y1,s1,o), P(x0,y0,s0,o), [0.50,0.49,0.47]);
          }
        }
      }
      continue;
    }

    // At a junction two roads overlap at the same height and fought for the
    // pixels, markings and all (the owner's "messy roads"). The bigger road
    // wins cleanly: smaller roads are laid a little lower (1.2 cm a class;
    // lower, not the big ones higher, so no car sinks into a motorway), and
    // the markings and kerbs stop short of each end, where the junctions are.
    const CL = -1 - Math.min(6, cls) * 0.012;
    const isFoot = cls >= 5;
    const wayLen = pts.reduce((a, q, i) => i ? a + Math.hypot(q[0] - pts[i-1][0], q[1] - pts[i-1][1]) : 0, 0);
    const clearEnd = hw + 4;
    const pave = cls >= 1 && cls <= 4 && !bridge ? (cls <= 2 ? 2.6 : cls === 3 ? 2.2 : 1.8) : 0;
    if (wayLen < 2) continue;      // a stub too short to draw: its caps stood alone as grey hexagons
    let along = 0;
    cap(pts[0][0], pts[0][1], hw, CL, col, isFoot);
    cap(pts[pts.length-1][0], pts[pts.length-1][1], hw, CL, col, isFoot);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const L = Math.hypot(bx - ax, by - ay);
      const along0 = along; along += L;
      if (L < 0.5 || L > 600) continue;
      const steps = Math.max(1, Math.min(24, Math.round(L / 18)));
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps;
        const x0 = ax + (bx - ax) * t0, y0 = ay + (by - ay) * t0;
        const x1 = ax + (bx - ax) * t1, y1 = ay + (by - ay) * t1;
        // Tiled, never stacked — the same rule the train bodies follow, and
        // for the same reason. The centre line used to be a ribbon floating
        // 3.5 cm above the carriageway, which at a kilometre is far below
        // what the depth buffer can separate, so every distant road fizzed
        // with z-fighting. Mark photographed it. The carriageway is now cut
        // into lateral bands at ONE height and the line is one of the bands,
        // so there is nothing coplanar left to fight.
        // one mark between every pair of lanes: the centre of a two-way road
        // solid on a main road, the lane lines between same-direction lanes
        // dashed. Each mark is a band cut out of the carriageway, not laid
        // on it (see above).
        const sA = along0 + L * t0, sB = along0 + L * t1;
        const insideMark = sA > clearEnd && sB < wayLen - clearEnd;
        const nl = paved && insideMark ? Math.max(1, lanes || (cls <= 2 ? 2 : 1)) : 1;
        const marks = [];
        for (let li = 1; li < nl; li++) {
          const o = -hw + 2 * hw * li / nl;
          const centre = !oneway && li * 2 === nl;
          if (centre ? (cls <= 2 || k % 2 === 0) : (k % 2 === 0 && cls <= 3)) marks.push(o);
        }
        let from = -hw;
        for (const o of marks) {
          strip(x0, y0, x1, y1, from, o - 0.13, CL, col, isFoot);
          strip(x0, y0, x1, y1, o - 0.13, o + 0.13, CL, MARK_COL, isFoot);
          from = o + 0.13;
        }
        strip(x0, y0, x1, y1, from, hw, CL, col, isFoot);
        // Procedural zebra crossing near intersections on urban streets
        if (cls <= 3 && wayLen > 24 && ((sA > clearEnd - 0.6 && sA < clearEnd + 2.4) || (sB > wayLen - clearEnd - 2.4 && sB < wayLen - clearEnd + 0.6))) {
          const inStripe = (Math.floor(sA / 0.80) % 2 === 0);
          if (inStripe) strip(x0, y0, x1, y1, -hw + 0.35, hw - 0.35, CL + 0.005, MARK_COL);
        }
        const clearPave = Math.min(wayLen * 0.20, hw + 2.5);
        const insidePave = sA > clearPave && sB < wayLen - clearPave;
        if (paved && insidePave) {
          // the kerbs are laterally clear of the carriageway, so they may sit
          // lower without ever overlapping it; then a pavement beyond them
          // (not from OSM: sidewalks are rarely mapped here, so every street
          // above a service road gets one, wider on the bigger roads)
          strip(x0, y0, x1, y1, -hw - 0.3, -hw, CL - 0.07, KERB_COL);
          strip(x0, y0, x1, y1, hw, hw + 0.3, CL - 0.07, KERB_COL);
          if (pave > 0 && !nearRail(x0, y0) && !nearRail(x1, y1)) {
            // Encode street tangent angle in blue channel (0.495..0.515 -> 0..pi)
            // so TRACK_FS rotates paving slabs exactly parallel to the street
            const dx = x1 - x0, dy = y1 - y0;
            const ang = Math.atan2(dy, dx);
            const angNorm = ((ang % Math.PI) + Math.PI) % Math.PI / Math.PI;
            const paveCol = [0.560, 0.540, 0.495 + angNorm * 0.020];
            strip(x0, y0, x1, y1, -hw - 0.3 - pave, -hw - 0.3, CL - 0.08, paveCol);
            strip(x0, y0, x1, y1, hw + 0.3, hw + 0.3 + pave, CL - 0.08, paveCol);
            // Subtle grassy road verge beyond sidewalks outside dense inner Budapest
            if (cls <= 3 && y0 > 14000) {
              const vergeCol = [0.31, 0.37, 0.22];
              strip(x0, y0, x1, y1, -hw - 0.3 - pave - 2.2, -hw - 0.3 - pave, CL - 0.14, vergeCol);
              strip(x0, y0, x1, y1, hw + 0.3 + pave, hw + 0.3 + pave + 2.2, CL - 0.14, vergeCol);
            }
          }
        }
      }
    }

    // Street lighting: place 3D street lamp posts along the road verges
    if (paved && cls <= 4 && !bridge && pts.length >= 2) {
      const isUrban = pts[0][1] < 17000 || cls <= 2;
      const lampPitch = isUrban ? 40.0 : 80.0;
      const lampBlocked = (cx, cy) => {
        if (waterAt) {
          const wy = waterAt(cy), dy = demAt(cx, cy);
          if (isFinite(wy) && (!isFinite(dy) || dy < wy + 2.4)) return true;
        }
        if (railDistAt) {
          const r = railDistAt(cx, cy);
          if (r && isFinite(r.d) && r.d < 5.5) return true;
        }
        if (nearTramTrack(cx, cy, 3.0)) return true;
        if (underRoadBridge(brGrid, cx, cy, groundAt)) return true;
        return hitsOtherRoad(wayGrid, cx, cy, way);
      };
      let acc = Math.abs((pts[0][0] * 17.3 + pts[0][1] * 31.7) % lampPitch);
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        const segL = Math.hypot(bx - ax, by - ay);
        if (segL < 1.0) continue;
        const ux = (bx - ax) / segL, uy = (by - ay) / segL;
        const nx = -uy, ny = ux;
        while (acc < segL) {
          const t = acc / segL;
          const px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
          const oppLat = oppositeOneWaySide(wayGrid, px, py, ux, uy, nx, ny, way);
          let side = oppLat !== null
            ? (oppLat >= 0 ? -1 : 1)
            : (((i + Math.floor(acc / lampPitch)) % 2 === 0) ? 1 : -1);
          let lx = px + nx * (hw + 0.9) * side, ly = py + ny * (hw + 0.9) * side;
          if (lampBlocked(lx, ly)) {
            if (oppLat !== null) { acc += lampPitch; continue; }
            side = -side;
            lx = px + nx * (hw + 0.9) * side;
            ly = py + ny * (hw + 0.9) * side;
            if (lampBlocked(lx, ly)) { acc += lampPitch; continue; }
          }
          const gY = groundAt(lx, ly) + 0.35;
          if (isFinite(gY)) {
            const lampH = isUrban ? 8.8 : 7.2;
            const armX = lx - nx * 1.2 * side, armY = ly - ny * 1.2 * side;
            streetLamps.push([armX, gY + lampH - 0.2, armY]);

            // Solid 3D steel lamp post (crossed vertical planes for 360-degree visibility)
            const POST = [0.26, 0.28, 0.31], HOOD = [0.20, 0.21, 0.23];
            const pw = 0.16;
            quad([lx - pw, gY, ly], [lx + pw, gY, ly],
                 [lx + pw, gY + lampH, ly], [lx - pw, gY + lampH, ly], POST);
            quad([lx, gY, ly - pw], [lx, gY, ly + pw],
                 [lx, gY + lampH, ly + pw], [lx, gY + lampH, ly - pw], POST);

            // Overhanging cantilever arm reaching toward the road
            quad([lx, gY + lampH - 0.25, ly], [armX, gY + lampH - 0.05, armY],
                 [armX, gY + lampH + 0.10, armY], [lx, gY + lampH + 0.10, ly], POST);
            // Luminaire hood housing
            quad([armX - 0.35, gY + lampH - 0.05, armY - 0.35], [armX + 0.35, gY + lampH - 0.05, armY - 0.35],
                 [armX + 0.35, gY + lampH + 0.10, armY + 0.35], [armX - 0.35, gY + lampH + 0.10, armY + 0.35], HOOD);
          }
          acc += lampPitch;
        }
        acc -= segL;
      }
    }
    }
    const rCount = V.length / 3 - rStart;
    if (rCount > 0) roadCells.push({ cx: b.cx, cy: b.cy, start: rStart, count: rCount });
  }
  return { verts: V.arr(), cols: C.arr(), count: V.length / 3, cells: roadCells, lamps: streetLamps };
}

// -------------------------------------------------------------- buildings
export function unpackBuildings(b64, count) {
  const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const dv = new DataView(raw.buffer);
  const out = new Float32Array(count * 8);
  for (let i = 0; i < count; i++) {
    const o = i * 18;
    out[i * 8 + 0] = dv.getFloat32(o, true);
    out[i * 8 + 1] = dv.getFloat32(o + 4, true);
    out[i * 8 + 2] = dv.getUint16(o + 8, true) * 0.1;
    out[i * 8 + 3] = dv.getUint16(o + 10, true) * 0.1;
    out[i * 8 + 4] = dv.getUint16(o + 12, true) / 65535 * Math.PI;
    out[i * 8 + 5] = dv.getUint16(o + 14, true) * 0.1;
    out[i * 8 + 6] = raw[o + 16];       // class | façade family << 4, decoded in BLDG_FS
    out[i * 8 + 7] = raw[o + 17];       // flat roof
  }
  return out;
}

/**
 * Buildings big enough that a bounding box is visibly wrong get their real
 * footprint. An L-shaped block of flats, a station with wings, a row of
 * factory halls — all of them read as one rotated rectangle otherwise, which
 * is most of what keeps a city looking like a diagram of a city.
 *
 * The footprint is already triangulated at bake time (ear clipping, so it is
 * correct on concave shapes), and the geometry is built once at load and
 * bucketed into kilometre cells so only what is in range gets drawn.
 */
export function unpackPolyBuildings(b64, count, colours) {
  const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const dv = new DataView(raw.buffer);
  const out = [];
  let o = 0;
  for (let i = 0; i < count; i++) {
    const cx = dv.getFloat32(o, true), cy = dv.getFloat32(o + 4, true);
    const h = dv.getUint16(o + 8, true) * 0.1;
    // the class byte carries the façade family in its top four bits
    // (tools/facade_zones.py)
    const cls = raw[o + 10] & 15, fam = raw[o + 10] >> 4, roof = raw[o + 11];
    const npts = raw[o + 12], ntri = raw[o + 13];
    const rh = dv.getUint16(o + 14, true) * 0.01;
    o += 16;
    const pts = [];
    for (let k = 0; k < npts; k++) {
      pts.push([cx + dv.getInt16(o, true) * 0.1, cy + dv.getInt16(o + 2, true) * 0.1]);
      o += 4;
    }
    const tri = [];
    for (let k = 0; k < ntri; k++) { tri.push([raw[o], raw[o+1], raw[o+2]]); o += 3; }
    out.push({ cx, cy, h, cls, fam, roof, rh, pts, tri });
  }
  // OSM building:colour / roof:colour, where mapped (bake_context osm_colour)
  // Normalize saturated hex swatches toward weathered Central European pastel tones
  for (const [i, wall, roofC] of colours || []) {
    if (!out[i]) continue;
    if (wall) {
      const lum = wall[0] * 0.299 + wall[1] * 0.587 + wall[2] * 0.114;
      const d = [wall[0] * 0.52 + lum * 0.48, wall[1] * 0.52 + lum * 0.48, wall[2] * 0.52 + lum * 0.48];
      out[i].wallCol = [
        Math.min(0.86, Math.max(0.42, d[0] * 0.78 + 0.16)),
        Math.min(0.84, Math.max(0.40, d[1] * 0.78 + 0.15)),
        Math.min(0.80, Math.max(0.36, d[2] * 0.78 + 0.13))
      ];
    }
    if (roofC) {
      const rLum = roofC[0] * 0.299 + roofC[1] * 0.587 + roofC[2] * 0.114;
      out[i].roofCol = [
        Math.min(0.76, roofC[0] * 0.62 + rLum * 0.38),
        Math.min(0.76, roofC[1] * 0.62 + rLum * 0.38),
        Math.min(0.76, roofC[2] * 0.62 + rLum * 0.38)
      ];
    }
  }
  return out;
}

const POLY_WALL = [
  [0.72,0.68,0.60], [0.86,0.83,0.75], [0.74,0.70,0.58], [0.56,0.55,0.53],
  [0.68,0.66,0.62], [0.63,0.64,0.66], [0.52,0.48,0.43], [0.66,0.66,0.64],
  [0.78,0.76,0.70], [0.74,0.69,0.58],
  [0.30,0.36,0.40], [0.74,0.74,0.72], [0.60,0.61,0.60], [0.70,0.66,0.58],
  [0.78,0.78,0.76],
];
const POLY_ROOF_FLATS = [
  [0.54, 0.49, 0.43], // warm gravel / light ochre membrane
  [0.48, 0.42, 0.37], // weathered terracotta-brown bitumen
  [0.46, 0.47, 0.46], // patinated zinc-slate
  [0.56, 0.52, 0.45], // pale limestone pebble roof
  [0.42, 0.39, 0.36], // warm dark charcoal felt
  [0.50, 0.44, 0.38], // dusty clay / gravel mix
];
const POLY_ROOF_TILE = [0.40, 0.23, 0.17];

/**
 * @param sheds  indices of polygons whose roof is drawn elsewhere. A big
 *               `building=train_station` gets a barrel vault here, and over
 *               a 122 m footprint that is a tunnel rather than a trainshed —
 *               so its walls are drawn as any other building's and the vault
 *               is built from the tracks instead, in `buildTrainsheds`.
 */
export function buildPolyBuildings(polys, demAt, sheds) {
  const V = new FBuf(), C = new FBuf(), N = new FBuf(), I = new FBuf(), cells = new Map();
  // Per-vertex building info for the façade shader: [ground y, wall height,
  // class, seed]. Without it the shader measured storeys from a fixed 95 m
  // above sea level, so no row of windows sat on a floor.
  let info = [0, 0, 0, 0];
  // Every triangle carries its own normal, worked out from its own three
  // corners. It used to be left to the fragment shader's screen derivatives,
  // and on a wall seen at a shallow angle those are noise — which is why the
  // whole city fizzed with blue and white speckle. A wall knows which way it
  // faces; there is no reason to make the screen guess.
  const push = (x, y, z, col) => { V.push(x, y, -z); C.push(col[0], col[1], col[2]);
                                   I.push(info[0], info[1], info[2], info[3]); };
  const tri = (a, b, c, col) => {
    push(a[0],a[1],a[2],col); push(b[0],b[1],b[2],col); push(c[0],c[1],c[2],col);
    // world z runs south, so the z components are negated before the cross
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = -(b[2]-a[2]);
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = -(c[2]-a[2]);
    let nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx;
    const L = Math.hypot(nx, ny, nz) || 1;
    nx /= L; ny /= L; nz /= L;
    for (let i = 0; i < 3; i++) N.push(nx, ny, nz);
  };
  const quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };

  // sorted into kilometre cells so a range of the buffer can be drawn
  const order = polys.map((p, i) => i).sort((i, j) => {
    const a = polys[i], b = polys[j];
    const ka = (Math.floor(a.cy / 1000) << 12) + Math.floor(a.cx / 1000);
    const kb = (Math.floor(b.cy / 1000) << 12) + Math.floor(b.cx / 1000);
    return ka - kb;
  });

  for (const oi of order) {
    const B = polys[oi];
    // a trainshed's footprint is drawn whole by `buildTrainsheds` — its walls
    // here stood in front of the glazed street front
    if (sheds && sheds.has(oi)) continue;
    const key = Math.floor(B.cx / 1000) + "," + Math.floor(B.cy / 1000);
    const start = V.length / 3;
    // one ground level for the whole footprint, or a long hall shears — and
    // it is the LOWEST point under it, or the downhill wall floats
    let gmin = demAt(B.cx, B.cy), gmax = gmin;
    for (let k = 0; k < B.pts.length; k += Math.max(1, (B.pts.length / 12) | 0)) {
      const d = demAt(B.pts[k][0], B.pts[k][1]);
      gmin = Math.min(gmin, d); gmax = Math.max(gmax, d);
    }
    // and inside the footprint, halfway to each corner: the terrain between
    // the corners can stand higher than any of them (Buda Castle's edge)
    for (let k = 0; k < B.pts.length; k += Math.max(1, (B.pts.length / 8) | 0)) {
      const d = demAt((B.pts[k][0] + B.cx) * 0.5, (B.pts[k][1] + B.cy) * 0.5);
      gmax = Math.max(gmax, d);
    }
    if (gmax - gmin > 1.5) gmax += 1.0;
    const g = gmin - 0.8;
    // walls from the lowest ground to the height over the HIGHEST ground: on
    // Castle Hill a house measured up from the foot of the slope was buried
    // by its own uphill side
    const slopeLift = Math.min(gmax - gmin, 30);
    const wall = B.wallCol || POLY_WALL[Math.min(B.cls, POLY_WALL.length - 1)];
    const shade = 0.86 + ((oi * 2654435761) % 1000) / 1000 * 0.28;
    const wc = [wall[0]*shade, wall[1]*shade, wall[2]*shade];
    let roof = (sheds && sheds.has(oi)) ? 0 : B.roof;
    // Déli pályaudvar has an open platform throat and flat modern pavilion, not a barrel vault hangar
    if (roof === 3 && B.cls === 2 && (Math.hypot(B.cx - 18930, B.cy - 4838) < 600 || Math.hypot(B.cx - 126, B.cy - 210) < 50)) {
      roof = 0;
    }
    const eave = g + slopeLift + Math.max(2.5, B.h - (roof && roof !== 5 ? B.rh : 0));
    const n = B.pts.length;
    const seed = ((oi * 2654435761) >>> 0) % 997 / 997;
    // a negative seed tells the façade shader the wall colour is OSM's own,
    // not to be replaced by its palette
    info = [g, eave - g, B.cls + 16 * (B.fam || 0), B.wallCol ? -(seed + 0.001) : seed];
    // roofs vary: Pest is terracotta, weathered brown and grey slate
    const RT = [[0.40,0.23,0.17], [0.46,0.27,0.19], [0.33,0.24,0.20], [0.30,0.31,0.33], [0.38,0.30,0.26]];
    const rt = B.roofCol || RT[Math.floor(seed * 5 * 7.3) % 5];
    const clsB = (B.cls || 1) + 16 * (B.fam || 0);

    for (let i = 0; i < n; i++) {
      const a = B.pts[i], b = B.pts[(i + 1) % n];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const wallLen = Math.hypot(dx, dz) || 1;
      const nx = dz / wallLen, nz = dx / wallLen;
      const ga = demAt(a[0], a[1]), gb = demAt(b[0], b[1]);
      const sa = 1.0 + Math.max(0.0, Math.min(40.0, (isFinite(ga) ? ga : g) - g + 2.0));
      const sb = 1.0 + Math.max(0.0, Math.min(40.0, (isFinite(gb) ? gb : g) - g + 2.0));
      info = [g, eave - g, clsB + Math.min(0.999, wallLen / 1024.0), B.wallCol ? -(seed + 0.001) : seed];
      push(a[0], g, a[1], wc); N.push(nx * sa, 0.0, nz * sa);
      push(b[0], g, b[1], wc); N.push(nx * sb, wallLen, nz * sb);
      push(b[0], eave, b[1], wc); N.push(nx * sb, wallLen, nz * sb);
      push(a[0], g, a[1], wc); N.push(nx * sa, 0.0, nz * sa);
      push(b[0], eave, b[1], wc); N.push(nx * sb, wallLen, nz * sb);
      push(a[0], eave, a[1], wc); N.push(nx * sa, 0.0, nz * sa);
    }
    info = [g, -1.0, 0, 0];

    if (roof === 5) {
      // open to the sky (a ruin): the walls only, and their top
    } else if (roof === 0) {
      const fBase = B.roofCol || POLY_ROOF_FLATS[Math.floor(seed * 29.7) % POLY_ROOF_FLATS.length];
      const fTone = 0.93 + ((oi * 17) % 15) * 0.01;
      const fCol = B.roofCol || [fBase[0] * fTone, fBase[1] * fTone, fBase[2] * fTone];
      for (const [i, j, k] of B.tri)
        tri([B.pts[i][0], eave, B.pts[i][1]], [B.pts[j][0], eave, B.pts[j][1]],
            [B.pts[k][0], eave, B.pts[k][1]], fCol);
    } else if (roof === 4) {
      // A dome, and a dome is not a cone. Rings of the footprint drawn in
      // toward the centre on a circular profile, so it bulges instead of
      // tapering — which is the whole difference between the Biodóm and a
      // circus tent.
      // A dome is about as tall as it is deep, not three times the roof
      // height OSM happens to carry. Cap it against the footprint so a
      // 200 m hall does not grow a 60 m circus tent.
      let ext = 0;
      for (const q of B.pts)
        ext = Math.max(ext, Math.hypot(q[0] - B.cx, q[1] - B.cy));
      const RINGS = 5, RISE = Math.max(4, Math.min(ext * 0.42, B.h * 0.85));
      let prev = B.pts;
      for (let r = 1; r <= RINGS; r++) {
        const t = r / RINGS;
        const k = Math.cos(t * Math.PI * 0.5);          // shrink on a circle
        const lift = Math.sin(t * Math.PI * 0.5) * RISE;
        const ring = B.pts.map(q => [B.cx + (q[0]-B.cx)*k, B.cy + (q[1]-B.cy)*k]);
        const shade = 0.86 + t * 0.22;
        const dc = B.roofCol || [0.52, 0.58, 0.56];                 // copper green, unless OSM says
        const col = [dc[0]*shade, dc[1]*shade, dc[2]*shade];
        for (let i = 0; i < n; i++) {
          const a2 = prev[i], b2 = prev[(i + 1) % n];
          const c2 = ring[i], d2 = ring[(i + 1) % n];
          const y0 = eave + (r === 1 ? 0 : Math.sin((r-1)/RINGS * Math.PI * 0.5) * RISE);
          quad([a2[0], y0, a2[1]], [b2[0], y0, b2[1]],
               [d2[0], eave + lift, d2[1]], [c2[0], eave + lift, c2[1]], col);
        }
        prev = ring;
      }

    } else if (roof === 3 || roof === 6) {
      // 3: a trainshed, one barrel vault with glazing. 6: an OSM round roof
      // on a big footprint (a tram depot, a market hall), which is a row of
      // low vaults side by side, not one hangar (Újpesti Kocsiszín, the Határ
      // út depot). Both along the footprint's own long axis: it was the
      // world-axis bounding box, so a building standing at 45° grew a vault
      // half again its size.
      let sxx = 0, syy = 0, sxy = 0;
      for (const q of B.pts) { const dx = q[0] - B.cx, dy = q[1] - B.cy; sxx += dx*dx; syy += dy*dy; sxy += dx*dy; }
      const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      const ax = [Math.cos(th), Math.sin(th)], ay = [-Math.sin(th), Math.cos(th)];
      let e0 = 1e9, e1 = -1e9, c0 = 1e9, c1 = -1e9;
      for (const q of B.pts) {
        const dx = q[0] - B.cx, dy = q[1] - B.cy;
        const a = dx * ax[0] + dy * ax[1], c = dx * ay[0] + dy * ay[1];
        e0 = Math.min(e0, a); e1 = Math.max(e1, a); c0 = Math.min(c0, c); c1 = Math.max(c1, c);
      }
      const W = c1 - c0;
      const NV = roof === 6 ? Math.max(1, Math.round(W / 14)) : 1;
      const SEG = roof === 6 ? 6 : 9;
      const roofTint = B.roofCol || [0.46, 0.47, 0.48];
      for (let v = 0; v < NV; v++) {
        const halfSpan = W / NV * 0.5, mid = c0 + (v + 0.5) * W / NV;
        const rise = roof === 6 ? Math.min(4.5, halfSpan * 0.55) : Math.max(4, Math.min(18, halfSpan * 0.62));
        const P = (o, y, e) => [B.cx + ax[0] * e + ay[0] * (mid + o), y, B.cy + ax[1] * e + ay[1] * (mid + o)];
        for (let sIdx = 0; sIdx < SEG; sIdx++) {
          const t0 = sIdx / SEG, t1 = (sIdx + 1) / SEG;
          const a0 = Math.PI * t0, a1 = Math.PI * t1;
          const o0 = -Math.cos(a0) * halfSpan, o1 = -Math.cos(a1) * halfSpan;
          const y0 = eave + Math.sin(a0) * rise, y1 = eave + Math.sin(a1) * rise;
          if (roof === 6) {
            const sh = 0.9 + 0.12 * Math.sin(a0 + 0.3);
            quad(P(o0, y0, e0), P(o1, y1, e0), P(o1, y1, e1), P(o0, y0, e1),
                 [roofTint[0] * sh, roofTint[1] * sh, roofTint[2] * sh]);
          } else {
            // Alternating iron ribs and glazing along the length, so it reads
            // as a shed rather than as a grey hull dropped over the tracks.
            const BAYS = Math.max(6, Math.round((e1 - e0) / 12));
            for (let b = 0; b < BAYS; b++) {
              const f0 = e0 + (e1 - e0) * b / BAYS, f1 = e0 + (e1 - e0) * (b + 1) / BAYS;
              const rib = (b % 2) === 0;
              quad(P(o0, y0, f0), P(o1, y1, f0), P(o1, y1, f1), P(o0, y0, f1),
                   rib ? [0.30, 0.29, 0.28] : [0.42, 0.52, 0.55]);
            }
          }
          // the gable at each end
          for (const ee of [e0, e1])
            quad(P(o0, y0, ee), P(o1, y1, ee), P(o1, eave, ee), P(o0, eave, ee),
                 roof === 6 ? [0.66, 0.64, 0.60] : [0.50, 0.60, 0.63]);
        }
      }
    } else {
      // a generic hip: the ring drawn in toward the centroid and lifted, which
      // works on any shape including a concave one
      // On a house the ring pulls in half way and the roof reads as a hip. On
      // a big block that makes one enormous pyramid, and a Pest block is not
      // that: it is a pitched roof about seven metres deep round the street
      // edge, with the courtyard (or a flat middle) inside. So the inset is a
      // fixed depth, capped at half way, and the top is flat.
      let ext = 0;
      for (const q of B.pts) ext += Math.hypot(q[0] - B.cx, q[1] - B.cy);
      ext /= n;
      const k = roof === 2 ? 0.02 : Math.max(0.55, 1 - 7.5 / Math.max(ext, 1));
      const big = k > 0.56;
      const ridge = eave + (big ? Math.min(B.rh, 4.2) : B.rh);
      // Pulling the outline toward its centroid folds the roof over itself on
      // any concave shape (an L, a U, a Pest block with a notch): the dark
      // slivers and broken hips seen from above. Concave and big outlines are
      // inset along each corner's bisector instead, by a depth the outline's
      // own width allows; small convex houses keep the centroid hip.
      let area = 0, per = 0, concave = false, sgn = 0;
      for (let i = 0; i < n; i++) {
        const a = B.pts[i], b = B.pts[(i + 1) % n], c = B.pts[(i + 2) % n];
        area += a[0] * b[1] - b[0] * a[1];
        per += Math.hypot(b[0] - a[0], b[1] - a[1]);
        const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        if (Math.abs(cr) > 1e-3) { const sg = Math.sign(cr); if (!sgn) sgn = sg; else if (sg !== sgn) concave = true; }
      }
      area *= 0.5;
      let inner;
      const ccw = area >= 0 ? 1 : -1;
      const eavePts = (per > 0 && Math.abs(area) > 1e-3) ? B.pts.map((q, i) => {
        const pv = B.pts[(i - 1 + n) % n], nx_ = B.pts[(i + 1) % n];
        const e1x = q[0] - pv[0], e1y = q[1] - pv[1], e2x = nx_[0] - q[0], e2y = nx_[1] - q[1];
        const l1 = Math.hypot(e1x, e1y) || 1, l2 = Math.hypot(e2x, e2y) || 1;
        const n1x = -e1y / l1 * ccw, n1y = e1x / l1 * ccw, n2x = -e2y / l2 * ccw, n2y = e2x / l2 * ccw;
        let mx = n1x + n2x, my = n1y + n2y; const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
        const oh = Math.min(0.38, 0.24 / Math.max(0.45, mx * n1x + my * n1y));
        return [q[0] - mx * oh, q[1] - my * oh];
      }) : B.pts;
      if (roof !== 2 && (concave || big) && per > 0) {
        const d = Math.min(7.5, 0.9 * Math.abs(area) / per);
        inner = B.pts.map((q, i) => {
          const pv = B.pts[(i - 1 + n) % n], nx_ = B.pts[(i + 1) % n];
          let e1x = q[0] - pv[0], e1y = q[1] - pv[1], e2x = nx_[0] - q[0], e2y = nx_[1] - q[1];
          const l1 = Math.hypot(e1x, e1y) || 1, l2 = Math.hypot(e2x, e2y) || 1;
          const n1x = -e1y / l1 * ccw, n1y = e1x / l1 * ccw, n2x = -e2y / l2 * ccw, n2y = e2x / l2 * ccw;
          let mx = n1x + n2x, my = n1y + n2y; const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
          const f = d / Math.max(0.35, mx * n1x + my * n1y);
          return [q[0] + mx * f, q[1] + my * f];
        });
      } else {
        inner = B.pts.map(q => [B.cx + (q[0]-B.cx)*k, B.cy + (q[1]-B.cy)*k]);
      }
      const soffit = [rt[0] * 0.58, rt[1] * 0.58, rt[2] * 0.58];
      for (let i = 0; i < n; i++) {
        const wa = B.pts[i], wb = B.pts[(i + 1) % n];
        const a = eavePts[i], b = eavePts[(i + 1) % n];
        const ia = inner[i], ib = inner[(i + 1) % n];
        quad([a[0], eave - 0.05, a[1]], [b[0], eave - 0.05, b[1]],
             [ib[0], ridge, ib[1]], [ia[0], ridge, ia[1]], rt);
        quad([wa[0], eave, wa[1]], [wb[0], eave, wb[1]],
             [b[0], eave - 0.05, b[1]], [a[0], eave - 0.05, a[1]], soffit);
      }
      // a flat roof or a courtyard seen from above is gravel, tar paper or
      // paving, not a hole: it was 0.16 grey, and the blocks read as pits
      const top = big ? [0.44, 0.42, 0.40] : [rt[0]*1.1, rt[1]*1.1, rt[2]*1.1];
      for (const [i, j, kk] of B.tri)
        tri([inner[i][0], ridge, inner[i][1]], [inner[j][0], ridge, inner[j][1]],
            [inner[kk][0], ridge, inner[kk][1]], top);
    }
    const cnt = V.length / 3 - start;
    const cell = cells.get(key);
    if (cell) { cell.count += cnt; }
    else cells.set(key, { start, count: cnt,
                          cx: Math.floor(B.cx/1000), cy: Math.floor(B.cy/1000) });
  }
  return { verts: V.arr(), cols: C.arr(), info: I.arr(),
           nrms: N.arr(), count: V.length / 3,
           cells: [...cells.values()] };
}

/**
 * Every other track: the throat at Nyugati, the whole of Rákosrendező, and
 * the loops and sidings at each station. Only the two running lines were ever
 * drawn, so a fourteen-road throat was bare ballast with two rails down the
 * middle of it — which is most of why the Budapest end read as a country
 * branch rather than the approach to a terminus.
 *
 * Each point carries the chainage and offset from the down line, worked out
 * at bake time. Inside the corridor a yard is graded to rail level, so the
 * height comes from the route profile; outside it, from the ground.
 */
export function unpackRails(b64, count) {
  const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const dv = new DataView(raw.buffer);
  const ways = [];
  let o = 0;
  for (let i = 0; i < count; i++) {
    const cls = raw[o]; const n = dv.getUint16(o + 2, true); o += 4;
    const pts = [];
    for (let k = 0; k < n; k++) {
      pts.push([dv.getFloat32(o, true), dv.getFloat32(o + 4, true),
                dv.getFloat32(o + 8, true), dv.getUint16(o + 12, true)]);
      o += 14;
    }
    ways.push({ cls, pts });
  }
  return ways;
}

export function buildYardTracks(ways, demAt, railYAt, trackDistAt = null) {
  const V = new FBuf(), C = new FBuf();
  const push = (p, col) => { V.push(p[0], p[1], -p[2]); C.push(col[0], col[1], col[2]); };
  const quad = (a, b, c, d, col) => { push(a,col); push(b,col); push(c,col);
                                      push(a,col); push(c,col); push(d,col); };
  // a siding is not a running line: greyer ballast, duller rail, and the
  // disused ones are more weed than stone
  const COL = [
    { bal: [0.36,0.33,0.30], rail: [0.40,0.38,0.37] },   // rail
    { bal: [0.34,0.32,0.28], rail: [0.38,0.36,0.35] },   // narrow gauge
    { bal: [0.34,0.35,0.26], rail: [0.31,0.28,0.24] },   // disused
    { bal: [0.32,0.36,0.25], rail: [0.28,0.26,0.22] },   // abandoned
  ];
  for (const w of ways) {
    const c = COL[w.cls] || COL[0];
    const gauge = w.cls === 1 ? 0.76 : 1.435;
    const bw = w.cls === 1 ? 1.5 : 2.4;                  // ballast half width
    const yOf = (p) => (p[3] < 110 ? railYAt(p[2], p) : demAt(p[0], p[1]));
    for (let i = 0; i < w.pts.length - 1; i++) {
      const a = w.pts[i], b = w.pts[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const L = Math.hypot(dx, dy);
      if (L < 0.4 || L > 400) continue;
      const nx = -dy / L, ny = dx / L;
      const ya = yOf(a), yb = yOf(b);
      if (!isFinite(ya) || !isFinite(yb)) continue;
      const P = (p, y, o, up) => [p[0] + nx * o, y + up, p[1] + ny * o];
      quad(P(a, ya, -bw, 0.02), P(b, yb, -bw, 0.02),
           P(b, yb, bw, 0.02), P(a, ya, bw, 0.02), c.bal);
      for (const sg of [-1, 1]) {
        const o = sg * gauge * 0.5;
        quad(P(a, ya, o - 0.07, 0.06), P(b, yb, o - 0.07, 0.06),
             P(b, yb, o + 0.07, 0.06), P(a, ya, o + 0.07, 0.06), c.rail);
      }
    }

    // Static Parked Freight & Passenger Rakes on Marshalling Yard Sidings
    // (Rákosrendező, Istvántelek, Dunakeszi, Vác)
    if (w.cls === 0 || w.cls === 2) {
      let trackLen = 0;
      const cum = [0];
      for (let i = 0; i < w.pts.length - 1; i++) {
        const segL = Math.hypot(w.pts[i+1][0] - w.pts[i][0], w.pts[i+1][1] - w.pts[i][1]);
        trackLen += segL;
        cum.push(trackLen);
      }
      const midPt = w.pts[Math.floor(w.pts.length / 2)];
      if (trackLen >= 90 && midPt[3] >= 11 && midPt[3] <= 180) {
        const seed = Math.sin(w.pts[0][0] * 12.9898 + w.pts[0][1] * 78.233) * 43758.5453;
        const rnd = seed - Math.floor(seed);
        if (rnd <= 0.54) {
          const rakeType = Math.floor(rnd * 15) % 5;
          const wagonLen = rakeType === 4 ? 13.97 : (rakeType === 2 ? 23.5 : (rakeType === 1 ? 15.0 : (rakeType === 3 ? 19.5 : 13.5)));
          const numWagons = rakeType === 4 ? (rnd < 0.35 ? 1 : 2) : Math.min(7, Math.max(2, Math.floor((trackLen - 28) / (wagonLen + 0.6))));

          const ptAtS = (s) => {
            let i = 1;
            while (i < cum.length - 1 && cum[i] < s) i++;
            const s0 = cum[i-1], s1 = cum[i];
            const u = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
            const a = w.pts[i-1], b = w.pts[i];
            const x = a[0] + (b[0]-a[0])*u, y = a[1] + (b[1]-a[1])*u;
            const dx = b[0]-a[0], dy = b[1]-a[1], L = Math.hypot(dx, dy) || 1;
            const ya = yOf(a), yb = yOf(b);
            const elev = ya + (yb - ya)*u + 0.15;
            // how far this point of the siding is from the running line
            const off = a[3] + (b[3] - a[3]) * u;
            return { x, y, nx: -dy/L, ny: dx/L, fx: dx/L, fy: dy/L, elev, off };
          };

          let distAcc = 14.0 + (rnd * 12.0);
          for (let wg = 0; wg < numWagons; wg++) {
            const pFront = ptAtS(distAcc);
            const pBack = ptAtS(distAcc + wagonLen);
            const pMid = ptAtS(distAcc + wagonLen * 0.5);
            distAcc += wagonLen + 0.6;
            if (!isFinite(pFront.elev) || !isFinite(pBack.elev)) continue;
            // A siding picked by its middle can run in to the main line at
            // its ends (a turnout): a wagon there stood on the running line,
            // in the way of every train (seen before Rákosrendező).
            if (Math.min(pFront.off, pBack.off, pMid.off) < 9) continue;
            // (the baked `off` is measured from the down line only: where the
            // up line runs apart from it, through Vác and the bigger stations,
            // wagons stood on the up line, 0.7 m from its centre)
            if (trackDistAt && Math.min(trackDistAt(pFront.x, pFront.y), trackDistAt(pBack.x, pBack.y), trackDistAt(pMid.x, pMid.y)) < 4) continue;

            const hw = 1.42;
            const yBase = pMid.elev + 0.45;
            const F = (o, up) => [pFront.x + pFront.nx * o, yBase + up, pFront.y + pFront.ny * o];
            const B = (o, up) => [pBack.x + pBack.nx * o, yBase + up, pBack.y + pBack.ny * o];

            // Bogies
            const BOGIE_COL = [0.18, 0.18, 0.19];
            const pB1 = ptAtS(distAcc - wagonLen + 2.5);
            const pB2 = ptAtS(distAcc - 2.5);
            for (const pb of [pB1, pB2]) {
              const B1 = (o, up) => [pb.x + pb.nx*o - pb.fx*1.1, pb.elev + up, pb.y + pb.ny*o - pb.fy*1.1];
              const B2 = (o, up) => [pb.x + pb.nx*o + pb.fx*1.1, pb.elev + up, pb.y + pb.ny*o + pb.fy*1.1];
              quad(B1(-0.75, 0.35), B2(-0.75, 0.35), B2(0.75, 0.35), B1(0.75, 0.35), BOGIE_COL);
            }

            // graffiti on some standing wagons (not the tank: it is round)
            if (rakeType !== 1) for (const sd of [-1, 1]) {
              const gr = Math.sin(pMid.x * 3.31 + pMid.y * 1.73 + sd * 5.1) * 43758.5453, g01 = gr - Math.floor(gr);
              if (g01 > (rakeType === 2 ? 0.3 : 0.45)) continue;
              const o = (rakeType === 3 ? 1.30 : hw) + 0.035;
              graffitiSpots.push({ x: pMid.x + pMid.nx * sd * o, n: pMid.y + pMid.ny * sd * o, y: yBase + (rakeType === 3 ? 0.45 : 0.2),
                ox: pMid.nx * sd, on: pMid.ny * sd, len: wagonLen - 3, h: rakeType === 2 ? 1.1 : 1.9, seed: g01 * 977 });
            }
            if (rakeType === 0) {
              // Eaos Open Gondola
              const BODY = [0.46, 0.22, 0.16], INT = [0.22, 0.21, 0.20];
              quad(F(-hw, 0), B(-hw, 0), B(-hw, 2.6), F(-hw, 2.6), BODY);
              quad(B(hw, 0), F(hw, 0), F(hw, 2.6), B(hw, 2.6), BODY);
              quad(F(hw, 0), F(-hw, 0), F(-hw, 2.6), F(hw, 2.6), BODY);
              quad(B(-hw, 0), B(hw, 0), B(hw, 2.6), B(-hw, 2.6), BODY);
              quad(F(-hw + 0.1, 2.2), B(-hw + 0.1, 2.2), B(hw - 0.1, 2.2), F(hw - 0.1, 2.2), INT);
            } else if (rakeType === 1) {
              // Zacns Chemical Tanker
              const TANK = [0.66, 0.68, 0.72], CHASSIS = [0.18, 0.18, 0.18];
              quad(F(-hw, 0), B(-hw, 0), B(hw, 0), F(hw, 0), CHASSIS);
              const SEG = 8, R = 1.35;
              for (let s = 0; s < SEG; s++) {
                const a0 = s / SEG * Math.PI * 2, a1 = (s + 1) / SEG * Math.PI * 2;
                const u0 = Math.cos(a0) * R, w0 = 1.45 + Math.sin(a0) * R;
                const u1 = Math.cos(a1) * R, w1 = 1.45 + Math.sin(a1) * R;
                quad(F(u0, w0), B(u0, w0), B(u1, w1), F(u1, w1), (s % 2) ? TANK : [0.58, 0.60, 0.64]);
              }
            } else if (rakeType === 2) {
              // Bhv Retro MÁV Blue Passenger Carriage
              const MAV_BLUE = [0.08, 0.22, 0.44], ROOF = [0.60, 0.62, 0.64];
              const CREAM = [0.86, 0.82, 0.72], GLASS = [0.12, 0.14, 0.18];
              quad(F(-hw, 0), B(-hw, 0), B(-hw, 1.2), F(-hw, 1.2), MAV_BLUE);
              quad(B(hw, 0), F(hw, 0), F(hw, 1.2), B(hw, 1.2), MAV_BLUE);
              quad(F(-hw, 1.2), B(-hw, 1.2), B(-hw, 2.3), F(-hw, 2.3), CREAM);
              quad(B(hw, 1.2), F(hw, 1.2), F(hw, 2.3), B(hw, 2.3), CREAM);
              quad(F(-hw - 0.01, 1.4), B(-hw - 0.01, 1.4), B(-hw - 0.01, 2.1), F(-hw - 0.01, 2.1), GLASS);
              quad(B(hw + 0.01, 1.4), F(hw + 0.01, 1.4), F(hw + 0.01, 2.1), B(hw + 0.01, 2.1), GLASS);
              quad(F(-hw, 2.3), B(-hw, 2.3), B(0, 3.2), F(0, 3.2), ROOF);
              quad(F(0, 3.2), B(0, 3.2), B(hw, 2.3), F(hw, 2.3), ROOF);
              quad(F(hw, 0), F(-hw, 0), F(-hw, 3.0), F(hw, 3.0), MAV_BLUE);
              quad(B(-hw, 0), B(hw, 0), B(hw, 3.0), B(-hw, 3.0), MAV_BLUE);
            } else if (rakeType === 4) {
              // MÁV 117 Bzmot "Piroska" Branchline Diesel Railbus
              const MAV_RED = [0.85, 0.16, 0.14], CAB_YELLOW = [0.96, 0.82, 0.12];
              const ROOF = [0.72, 0.74, 0.76], GLASS = [0.12, 0.14, 0.18], CHASSIS = [0.24, 0.25, 0.27];
              // Underframe chassis & buffer beams
              quad(F(-hw, 0), B(-hw, 0), B(hw, 0), F(hw, 0), CHASSIS);
              // Sides in MÁV red
              quad(F(-hw, 0), B(-hw, 0), B(-hw, 1.25), F(-hw, 1.25), MAV_RED);
              quad(B(hw, 0), F(hw, 0), F(hw, 1.25), B(hw, 1.25), MAV_RED);
              quad(F(-hw, 2.15), B(-hw, 2.15), B(-hw, 2.45), F(-hw, 2.45), MAV_RED);
              quad(B(hw, 2.15), F(hw, 2.15), F(hw, 2.45), B(hw, 2.45), MAV_RED);
              // Passenger windows
              quad(F(-hw - 0.01, 1.25), B(-hw - 0.01, 1.25), B(-hw - 0.01, 2.15), F(-hw - 0.01, 2.15), GLASS);
              quad(B(hw + 0.01, 1.25), F(hw + 0.01, 1.25), F(hw + 0.01, 2.15), B(hw + 0.01, 2.15), GLASS);
              // Rounded roof
              quad(F(-hw, 2.45), B(-hw, 2.45), B(0, 2.95), F(0, 2.95), ROOF);
              quad(F(0, 2.95), B(0, 2.95), B(hw, 2.45), F(hw, 2.45), ROOF);
              // Front and rear ends with bright yellow warning band
              quad(F(hw, 0), F(-hw, 0), F(-hw, 0.95), F(hw, 0.95), MAV_RED);
              quad(F(hw, 0.95), F(-hw, 0.95), F(-hw, 1.55), F(hw, 1.55), CAB_YELLOW);
              quad(F(hw, 1.55), F(-hw, 1.55), F(-hw, 2.25), F(hw, 2.25), GLASS);
              quad(F(hw, 2.25), F(-hw, 2.25), F(-hw, 2.65), F(hw, 2.65), MAV_RED);
              quad(B(-hw, 0), B(hw, 0), B(hw, 0.95), B(-hw, 0.95), MAV_RED);
              quad(B(-hw, 0.95), B(hw, 0.95), B(hw, 1.55), B(-hw, 1.55), CAB_YELLOW);
              quad(B(-hw, 1.55), B(hw, 1.55), B(hw, 2.25), B(-hw, 2.25), GLASS);
              quad(B(-hw, 2.25), B(hw, 2.25), B(hw, 2.65), B(-hw, 2.65), MAV_RED);
            } else {
              // Container Flat Sggrss with 40ft container
              const CONT_COL = (wg % 3 === 0) ? [0.28, 0.52, 0.74] : ((wg % 3 === 1) ? [0.82, 0.40, 0.14] : [0.14, 0.46, 0.28]);
              quad(F(-hw, 0), B(-hw, 0), B(hw, 0), F(hw, 0), [0.18, 0.18, 0.19]);
              const chw = 1.30;
              quad(F(-chw, 0.2), B(-chw, 0.2), B(-chw, 2.8), F(-chw, 2.8), CONT_COL);
              quad(B(chw, 0.2), F(chw, 0.2), F(chw, 2.8), B(chw, 2.8), CONT_COL);
              quad(F(-chw, 2.8), B(-chw, 2.8), B(chw, 2.8), F(chw, 2.8), CONT_COL);
              quad(F(chw, 0.2), F(-chw, 0.2), F(-chw, 2.8), F(chw, 2.8), CONT_COL);
              quad(B(-chw, 0.2), B(chw, 0.2), B(chw, 2.8), B(-chw, 2.8), CONT_COL);
            }
          }
        }
      }
    }
  }
  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}

export function unpackRoads(b64, count, hasLanes = false) {
  const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const dv = new DataView(raw.buffer);
  const ways = [];
  let o = 0;
  for (let i = 0; i < count; i++) {
    const cls = raw[o], bridge = raw[o + 1];
    let lanes = 0, oneway = 0, n;
    if (hasLanes) { lanes = raw[o + 2]; oneway = raw[o + 3]; n = dv.getUint16(o + 4, true); o += 6; }
    else { n = dv.getUint16(o + 2, true); o += 4; }
    const pts = [];
    for (let k = 0; k < n; k++) {
      pts.push([dv.getFloat32(o, true), dv.getFloat32(o + 4, true)]);
      o += 8;
    }
    ways.push({ cls, pts, bridge, lanes, oneway });
  }
  return ways;
}

export const WALL_TOP = 0.70;

export function boxMesh() {
  // walls to WALL_TOP, then a hipped roof to 1.0 — a flat slab reads as a
  // concrete block, and a roof is most of what makes a village legible
  const W_ = WALL_TOP, r = 0.18;
  const f = [
    [[-1,0,-1],[1,0,-1],[1,W_,-1],[-1,W_,-1]],
    [[1,0,1],[-1,0,1],[-1,W_,1],[1,W_,1]],
    [[-1,0,1],[-1,0,-1],[-1,W_,-1],[-1,W_,1]],
    [[1,0,-1],[1,0,1],[1,W_,1],[1,W_,-1]],
    [[-1,W_,-1],[1,W_,-1],[r,1,-r],[-r,1,-r]],
    [[1,W_,1],[-1,W_,1],[-r,1,r],[r,1,r]],
    [[-1,W_,1],[-1,W_,-1],[-r,1,-r],[-r,1,r]],
    [[1,W_,-1],[1,W_,1],[r,1,r],[r,1,-r]],
    [[-r,1,-r],[r,1,-r],[r,1,r],[-r,1,r]],
  ];
  const v = [];
  for (const q of f) for (const k of [0,1,2,0,2,3]) v.push(...q[k]);
  return new Float32Array(v);
}


// -------------------------------------------------------------- stations
// MÁV has not published a track diagram we can read, so platform sides are
// inferred: the platform goes on the far side of the running line from its
// neighbour, which is where a side platform actually sits. Lengths are set by
// what calls there — a KISS is 156 m, so nothing shorter than that is honest.
/**
 * An OSM platform (bake_platforms.py) as cross-sections for buildStations:
 * [track-edge x, y, back-edge x, y, top] every ~6 m, plus whether it is an
 * island. OSM draws a platform either as a line (usually its middle, sometimes
 * its edge) or as an area. For a line, the width comes from the tracks either
 * side: an island fills the gap between them less 1.65 m a side (a track's
 * centre to the platform edge), a side platform gets 3.2 m. For an area, the
 * sections are cut across its long axis.
 * @param tracks  polylines [[x, y], ...] of every track near the line
 * @param railYAt (x, y) -> rail top height nearby
 */
export function osmPlatformSections(pl, tracks, railYAt) {
  const P = pl.pts;
  // the nearest track on each side of a point, looking along its normal
  const sideDist = (x, y, nx, ny) => {
    let l = 1e9, r = 1e9;
    for (const T of tracks) for (let i = 0; i + 1 < T.length; i++) {
      const [ax, ay] = T[i], [bx, by] = T[i + 1];
      if (Math.abs(ax - x) > 40 && Math.abs(bx - x) > 40) continue;
      if (Math.abs(ay - y) > 40 && Math.abs(by - y) > 40) continue;
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
      const qx = ax + dx * t - x, qy = ay + dy * t - y;
      const d = Math.hypot(qx, qy);
      if (d > 12) continue;
      const s = qx * nx + qy * ny;                       // + left, - right
      if (Math.abs(s) < 0.6 * d) continue;               // not across from us
      if (s > 0) l = Math.min(l, d); else r = Math.min(r, d);
    }
    return [l, r];
  };
  const h = Math.max(0.25, Math.min(0.8, pl.h != null ? pl.h : 0.55));
  const secs = [];
  let islandVotes = 0;
  if (!pl.closed) {
    // resample the line every 6 m
    const S = [];
    for (let i = 1; i < P.length; i++) {
      const [ax, ay] = P[i - 1], [bx, by] = P[i];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 6));
      for (let k = 0; k < n; k++) S.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
    }
    S.push(P[P.length - 1]);
    for (let i = 0; i < S.length; i++) {
      const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
      const [x, y] = S[i];
      const [l, r] = sideDist(x, y, nx, ny);
      // a track bounds the platform only if it is close: past 5 m it is the
      // next one over (the neighbour has ended), and the island ran out to it
      const hasL = l < 5, hasR = r < 5;
      let wl, wr;
      if (hasL && hasR) { wl = Math.max(0.4, l - 1.65); wr = Math.max(0.4, r - 1.65); islandVotes++; }
      else if (hasL) { wl = Math.max(0.3, l - 1.65); wr = Math.max(wl, 3.2 - wl); }
      else if (hasR) { wr = Math.max(0.3, r - 1.65); wl = Math.max(wr, 3.2 - wr); }
      else { wl = wr = 1.6; }
      // the track edge first: the nearer track's side
      const left = l <= r;
      const e1 = left ? [x + nx * wl, y + ny * wl] : [x - nx * wr, y - ny * wr];
      const e2 = left ? [x - nx * wr, y - ny * wr] : [x + nx * wl, y + ny * wl];
      secs.push([e1[0], e1[1], e2[0], e2[1], railYAt(x, y) + h]);
    }
  } else {
    // an area: cut across its long axis every 6 m
    let cx = 0, cy = 0;
    for (const q of P) { cx += q[0]; cy += q[1]; }
    cx /= P.length; cy /= P.length;
    let sxx = 0, sxy = 0, syy = 0;
    for (const q of P) { const dx = q[0] - cx, dy = q[1] - cy; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux;
    let s0 = 1e9, s1 = -1e9;
    for (const q of P) { const s = (q[0] - cx) * ux + (q[1] - cy) * uy; s0 = Math.min(s0, s); s1 = Math.max(s1, s); }
    for (let s = s0 + 0.5; s <= s1 - 0.5; s += 6) {
      const ox = cx + ux * s, oy = cy + uy * s;
      let t0 = 1e9, t1 = -1e9;
      for (let i = 0; i + 1 < P.length; i++) {
        const [ax, ay] = P[i], [bx, by] = P[i + 1];
        const da = (ax - ox) * ux + (ay - oy) * uy, db = (bx - ox) * ux + (by - oy) * uy;
        if ((da > 0) === (db > 0)) continue;
        const f = da / (da - db), px = ax + (bx - ax) * f, py = ay + (by - ay) * f;
        const t = (px - ox) * nx + (py - oy) * ny;
        t0 = Math.min(t0, t); t1 = Math.max(t1, t);
      }
      if (t1 - t0 < 0.8 || t1 - t0 > 30) continue;
      const mx = ox + nx * (t0 + t1) / 2, my = oy + ny * (t0 + t1) / 2;
      const [l, r] = sideDist(mx, my, nx, ny);
      if (l < 5 && r < 5) islandVotes++;
      const left = l <= r;
      const eL = [ox + nx * t1, oy + ny * t1], eR = [ox + nx * t0, oy + ny * t0];
      const e1 = left ? eL : eR, e2 = left ? eR : eL;
      secs.push([e1[0], e1[1], e2[0], e2[1], railYAt(mx, my) + h]);
    }
  }
  return { rail: secs, island: islandVotes > secs.length * 0.5, h };
}

/** A steel footbridge over the line (OSM highway=footway, bridge=yes; the
 *  one at Kispest in the owner's photos): a deck 6.9 m over the rails, two
 *  lattice sides, and a stair tower at each end. */
export function buildFootbridges(list, demAt, railYAt) {
  const V = new FBuf(), C = new FBuf();
  const push = (p, c) => { V.push(p[0], p[1], -p[2]); C.push(c[0], c[1], c[2]); };
  const quad = (a, b, c, d, col) => { push(a, col); push(b, col); push(c, col); push(a, col); push(c, col); push(d, col); };
  const STEEL = [0.34, 0.40, 0.38], DECK = [0.42, 0.42, 0.41], STAIR = [0.46, 0.46, 0.45];
  for (const fb of list) {
    const P = fb.pts;
    let top = -1e9;
    for (const [x, y] of P) top = Math.max(top, railYAt(x, y));
    if (!(top > -1e8)) continue;
    const Y = top + 6.9, W = 1.4;
    for (let i = 0; i + 1 < P.length; i++) {
      const [ax, ay] = P[i], [bx, by] = P[i + 1];
      const L = Math.hypot(bx - ax, by - ay); if (L < 0.5) continue;
      const fx = (bx - ax) / L, fy = (by - ay) / L, nx = -fy, ny = fx;
      const Q = (x, y, o, up) => [x + nx * o, Y + up, y + ny * o];
      quad(Q(ax, ay, -W, 0), Q(bx, by, -W, 0), Q(bx, by, W, 0), Q(ax, ay, W, 0), DECK);
      quad(Q(ax, ay, -W, -0.5), Q(bx, by, -W, -0.5), Q(bx, by, W, -0.5), Q(ax, ay, W, -0.5), STEEL);
      for (const sg of [-1, 1]) {
        const o = sg * W;
        // chords, and posts and diagonals every 2.5 m: the lattice
        quad(Q(ax, ay, o, -0.5), Q(bx, by, o, -0.5), Q(bx, by, o, 0), Q(ax, ay, o, 0), STEEL);
        quad(Q(ax, ay, o, 1.15), Q(bx, by, o, 1.15), Q(bx, by, o, 1.3), Q(ax, ay, o, 1.3), STEEL);
        const n = Math.max(1, Math.round(L / 2.5));
        for (let k = 0; k <= n; k++) {
          const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n;
          quad(Q(x - fx * 0.06, y - fy * 0.06, o, 0), Q(x + fx * 0.06, y + fy * 0.06, o, 0),
               Q(x + fx * 0.06, y + fy * 0.06, o, 1.2), Q(x - fx * 0.06, y - fy * 0.06, o, 1.2), STEEL);
          if (k < n) {
            const x2 = ax + (bx - ax) * (k + 1) / n, y2 = ay + (by - ay) * (k + 1) / n;
            const up = k % 2 ? 0 : 1.2;
            quad(Q(x, y, o, up), Q(x, y, o, up + 0.1), Q(x2, y2, o, 1.3 - up), Q(x2, y2, o, 1.2 - up), STEEL);
          }
        }
      }
    }
    // a stair tower at each end, down to the ground
    for (const [e, f] of [[P[0], P[1]], [P[P.length - 1], P[P.length - 2]]]) {
      const L = Math.hypot(e[0] - f[0], e[1] - f[1]) || 1;
      const ux = (e[0] - f[0]) / L, uy = (e[1] - f[1]) / L, nx = -uy, ny = ux;
      const g = demAt(e[0], e[1]);
      const c = (a, b, y) => [e[0] + ux * a + nx * b, y, e[1] + uy * a + ny * b];
      for (const [a0, b0, a1, b1] of [[0, -1.8, 4, -1.8], [4, -1.8, 4, 1.8], [4, 1.8, 0, 1.8], [0, 1.8, 0, -1.8]])
        quad(c(a0, b0, g), c(a1, b1, g), c(a1, b1, Y + 1.3), c(a0, b0, Y + 1.3), STAIR);
      quad(c(0, -1.8, Y + 1.3), c(4, -1.8, Y + 1.3), c(4, 1.8, Y + 1.3), c(0, 1.8, Y + 1.3), STEEL);
    }
  }
  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}

export function buildStations(stops, downPts, upPts, demAt, majors, osmFor = null) {
  const V = new FBuf(), C = new FBuf(), boards = [], lamps = [];
  const PLAT_H = 0.55, INNER = 1.75, OUTER = 5.6;
  const topCol = [0.60, 0.59, 0.57], faceCol = [0.44, 0.43, 0.42];
  const idxAt = m => Math.max(1, Math.min(downPts.length - 2,
    Math.round((m - downPts[0][3]) / 10)));

  // one platform from its cross-sections: [track-edge x, y, back-edge x, y,
  // top height] along it. The deck, its faces, the canopy over the middle,
  // lamp posts, and the name board. An island (tracks both sides) has its
  // columns and lamps down the middle and a flat roof.
  const emit = (rail, major, name, island, ph) => {
    if (rail.length < 2) return;
    const r0 = rail[0], r1 = rail[rail.length - 1];
    const fx0 = (r1[0] + r1[2]) / 2 - (r0[0] + r0[2]) / 2, fy0 = (r1[1] + r1[3]) / 2 - (r0[1] + r0[3]) / 2;
    const fl = Math.hypot(fx0, fy0) || 1, fx = fx0 / fl, fy = fy0 / fl;
    const push = (x, h, z, col) => { V.push(x, h, -z); C.push(col[0], col[1], col[2]); };
    for (let k = 0; k < rail.length - 1; k++) {
      const a = rail[k], b = rail[k + 1];
      push(a[0], a[4], a[1], topCol); push(b[0], b[4], b[1], topCol);
      push(a[2], a[4], a[3], topCol);
      push(a[2], a[4], a[3], topCol); push(b[0], b[4], b[1], topCol);
      push(b[2], b[4], b[3], topCol);
      for (const [ux, uy, vx, vy] of [[a[0],a[1],b[0],b[1]], [b[2],b[3],a[2],a[3]]]) {
        const lo = Math.min(a[4], b[4]) - ph - 0.45;
        push(ux, a[4], uy, faceCol); push(vx, b[4], vy, faceCol);
        push(vx, lo, vy, faceCol);
        push(ux, a[4], uy, faceCol); push(vx, lo, vy, faceCol);
        push(ux, lo, uy, faceCol);
      }
    }
    // ---- furniture
    //
    // A platform with nothing on it is a slab of concrete, and ours were
    // exactly that. What you actually see going through a Hungarian station
    // is the canopy first — a flat deck on a single row of columns down the
    // back of the platform — and then the lamp posts marching away from it.
    //
    // The canopy sits over the middle of the platform, where the doors of a
    // stopping train come to rest, not over the whole length: a 210 m
    // platform with 210 m of roof looks like a shed.
    const quad4 = (a, b, c, d, col) => {
      push(a[0], a[1], a[2], col); push(b[0], b[1], b[2], col);
      push(c[0], c[1], c[2], col);
      push(a[0], a[1], a[2], col); push(c[0], c[1], c[2], col);
      push(d[0], d[1], d[2], col);
    };
    // a point across the platform: t = 0 at the track edge, 1 at the back
    const across = (r, t, up) => [r[0] + (r[2] - r[0]) * t, r[4] + up,
                                  r[1] + (r[3] - r[1]) * t];
    const ROOF = [0.52, 0.53, 0.54], ROOF_U = [0.40, 0.40, 0.39];
    const POST = [0.36, 0.36, 0.35], LAMP_OFF = [0.44, 0.44, 0.43];
    const cMid = (rail.length - 1) / 2;
    // A village halt has a shelter, not a train shed: 30 m of roof there
    // against 90 m at a station where a six-car set stands.
    const cHalf = major ? 4.5 : 1.5;
    for (let k = 0; k < rail.length - 1; k++) {
      const inCanopy = Math.abs(k + 0.5 - cMid) <= cHalf;
      if (inCanopy) {
        const a = rail[k], b = rail[k + 1];
        // The roof falls toward the track, where the gutter would be, and
        // is highest at the back — the way round that keeps it clear of a
        // double-decker's roof line at the platform edge.
        const HI = 4.15, LO = island ? 4.15 : 3.80;
        quad4(across(a, 0.02, LO), across(b, 0.02, LO),
              across(b, 0.98, HI), across(a, 0.98, HI), ROOF);
        quad4(across(a, 0.02, LO - 0.16), across(b, 0.02, LO - 0.16),
              across(b, 0.98, HI - 0.16), across(a, 0.98, HI - 0.16), ROOF_U);
        // the fascia, which is what gives it an edge seen from the side
        quad4(across(a, 0.02, LO), across(b, 0.02, LO),
              across(b, 0.02, LO - 0.16), across(a, 0.02, LO - 0.16), ROOF_U);
        // one column per bay, at the back of the platform
        const cT = island ? 0.5 : 0.88;
        const c0 = across(a, cT, 0), c1 = across(a, cT, HI - 0.20);
        const w = 0.11;
        quad4([c0[0]-w, c0[1], c0[2]], [c0[0]+w, c0[1], c0[2]],
              [c1[0]+w, c1[1], c1[2]], [c1[0]-w, c1[1], c1[2]], POST);
        quad4([c0[0], c0[1], c0[2]-w], [c0[0], c0[1], c0[2]+w],
              [c1[0], c1[1], c1[2]+w], [c1[0], c1[1], c1[2]-w], POST);
      }
      // lamp posts the length of the platform, and closer together than
      // the canopy columns because they have to light the far end too
      if (k % 3 === 1 && !inCanopy) {
        const r = rail[k];
        const lT = island ? 0.5 : 0.80;
        const b0 = across(r, lT, 0), b1 = across(r, lT, 4.40);
        const w = 0.07;
        quad4([b0[0]-w, b0[1], b0[2]], [b0[0]+w, b0[1], b0[2]],
              [b1[0]+w, b1[1], b1[2]], [b1[0]-w, b1[1], b1[2]], POST);
        quad4([b0[0], b0[1], b0[2]-w], [b0[0], b0[1], b0[2]+w],
              [b1[0], b1[1], b1[2]+w], [b1[0], b1[1], b1[2]-w], POST);
        // the head, which the dark version of is what a lamp looks like by
        // day; it is lit from the platform's dynamic pass after dark
        const h0 = across(r, lT - 0.18, 4.30), h1 = across(r, lT + 0.06, 4.44);
        quad4([h0[0], h0[1], h0[2]-0.22], [h1[0], h1[1], h1[2]-0.22],
              [h1[0], h1[1], h1[2]+0.22], [h0[0], h0[1], h0[2]+0.22], LAMP_OFF);
        lamps.push([(h0[0] + h1[0]) / 2, (h0[1] + h1[1]) / 2 - 0.03,
                    (h0[2] + h1[2]) / 2]);
      }
    }

    if (name) {
      const mid = rail[Math.max(0, Math.floor(rail.length * 0.32))];
      boards.push({ name, x: (mid[0] + mid[2]) / 2,
                    y: (mid[1] + mid[3]) / 2, h: mid[4] + 1.15,
                    ang: Math.atan2(fx, fy) });
    }
  };

  for (const st of stops) {
    const m = st.km * 1000;
    if (m < downPts[0][3] + 200 || m > downPts[downPts.length - 1][3] - 200) continue;
    const i = idxAt(m);
    const p = downPts[i], q = downPts[i + 1];
    const dx = q[0] - p[0], dy = q[1] - p[1];
    const L = Math.hypot(dx, dy) || 1;
    const fx = dx / L, fy = dy / L, rx = -fy, ry = fx;

    // which side is the other running line on?
    let best = 1e9, sign = 1;
    for (let k = Math.max(0, i - 60); k < Math.min(upPts.length, i + 60); k++) {
      const u = upPts[k];
      const d = Math.hypot(u[0] - p[0], u[1] - p[1]);
      if (d < best) {
        best = d;
        sign = ((u[0] - p[0]) * rx + (u[1] - p[1]) * ry) > 0 ? -1 : 1;
      }
    }
    const major = majors.has(st.name);
    const half = (major ? 210 : 165) / 2;

    // sweep the deck along the actual alignment: Kismaros is on a curve and a
    // straight slab there sits at an angle to its own platform road
    const i0 = idxAt(m - half), i1 = idxAt(m + half);
    // the second platform belongs on the far side of the other running line;
    // mirroring the first one puts it straight through the tracks
    const sides = major ? [[sign, INNER, OUTER], [-sign, 8.6, 12.4]]
                        : [[sign, INNER, OUTER]];
    // the real platforms from OSM (bake_platforms.py), where the line has them
    const own = osmFor ? osmFor(st, m) : null;
    if (own && own.length) {
      own.forEach((o, j) => emit(o.rail, major, j === 0 ? st.name : null, o.island, o.h));
      continue;
    }
    for (const [sg, inner, outer] of sides) {
      const a0 = inner * sg, a1 = outer * sg;
      const rail = [];
      for (let k = i0; k <= i1; k++) {
        const c = downPts[k], d = downPts[Math.min(downPts.length - 1, k + 1)];
        const ex = d[0] - c[0], ey = d[1] - c[1];
        const el = Math.hypot(ex, ey) || 1;
        const nx = -ey / el, ny = ex / el;
        rail.push([c[0] + nx * a0, c[1] + ny * a0,
                   c[0] + nx * a1, c[1] + ny * a1, c[2] + PLAT_H]);
      }
      emit(rail, major, st.name, false, PLAT_H);
    }
  }
  // the world has to stop somewhere; say so rather than just ending
  for (const [m, text, dir] of [
      [downPts[downPts.length - 1][3] - 120, "SZLOVÁKIA — a pálya folytatódik", 1],
      [downPts[0][3] + 120, "BUDAPEST — a pálya folytatódik", -1]]) {
    const i = idxAt(m);
    const p = downPts[i], q = downPts[i + 1];
    const ex = q[0] - p[0], ey = q[1] - p[1];
    const el = Math.hypot(ex, ey) || 1;
    const fx = ex / el, fy = ey / el, nx = -fy, ny = fx;
    const gate = [0.30, 0.32, 0.34];
    const push = (x, h, z) => { V.push(x, h, -z); C.push(gate[0], gate[1], gate[2]); };
    const bar = (o0, o1, y0, y1) => {
      const c0 = [p[0] + nx * o0, p[1] + ny * o0], c1 = [p[0] + nx * o1, p[1] + ny * o1];
      for (const [a, b] of [[c0, c1]]) {
        push(a[0], y0, a[1]); push(b[0], y0, b[1]); push(b[0], y1, b[1]);
        push(a[0], y0, a[1]); push(b[0], y1, b[1]); push(a[0], y1, a[1]);
      }
    };
    const g = p[2];
    bar(-9.0, -8.2, g, g + 7.4);
    bar(8.2, 9.0, g, g + 7.4);
    bar(-9.0, 9.0, g + 7.0, g + 7.4);
    boards.push({ name: text, x: p[0] + nx * 0.0, y: p[1] + ny * 0.0,
                  h: g + 5.6, ang: Math.atan2(fx, fy) });
  }
  return { mesh: { verts: V.arr(), cols: C.arr(),
                   count: V.length / 3 }, boards, lamps };
}

/**
 * The lit side of a platform lamp. The post and the shade are static — they
 * are there at noon too — so only the light itself is rebuilt, and only when
 * the darkness has moved enough to see. Authored above 1.0 so the bloom is
 * what makes it read as a light rather than a white rectangle, which is the
 * same trick the train lamps and lit windows use.
 */
export function buildPlatformLamps(lamps, night) {
  const V = new FBuf(), C = new FBuf();
  if (!(night > 0.02)) return { verts: V.arr(), cols: C.arr(), count: 0 };
  const k = Math.min(1, night);
  const platCol = [0.55 + 1.85 * k, 0.50 + 1.55 * k, 0.36 + 0.95 * k];
  const streetCol = [0.70 + 2.50 * k, 0.55 + 1.90 * k, 0.25 + 0.90 * k];

  for (const [x, y, z] of lamps) {
    const isStreet = (y > 105.0 || (y % 100) > 6.0);
    const r = isStreet ? 0.55 : 0.26, h = isStreet ? 0.35 : 0.20;
    const col = isStreet ? streetCol : platCol;
    const P = (dx, dy, dz) => { V.push(x + dx, y + dy, -(z + dz));
                                C.push(col[0], col[1], col[2]); };
    const face = (ax, az, bx, bz) => {
      P(ax, 0, az); P(bx, 0, bz); P(bx, -h, bz);
      P(ax, 0, az); P(bx, -h, bz); P(ax, -h, az);
    };
    face(-r, -r,  r, -r); face( r, -r,  r,  r);
    face( r,  r, -r,  r); face(-r,  r, -r, -r);
    P(-r, -h, -r); P(r, -h, -r); P(r, -h, r);
    P(-r, -h, -r); P(r, -h, r); P(-r, -h, r);
  }
  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}

export function boardAtlas(names, W = 512, H = 64) {
  const c = document.createElement("canvas");
  c.width = W; c.height = H * names.length;
  const x = c.getContext("2d");
  names.forEach((n, i) => {
    const y = i * H;
    x.fillStyle = "#0d2438"; x.fillRect(0, y, W, H);
    x.fillStyle = "#e8f1f6"; x.fillRect(0, y + 3, W, 2);
    x.fillRect(0, y + H - 5, W, 2);
    let size = 40;
    x.font = `600 ${size}px "IBM Plex Sans", system-ui, sans-serif`;
    while (x.measureText(n).width > W - 34 && size > 14) {
      size -= 2;
      x.font = `600 ${size}px "IBM Plex Sans", system-ui, sans-serif`;
    }
    x.fillStyle = "#f2f8fb";
    x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(n, W / 2, y + H / 2 + 1);
  });
  return c;
}

/**
 * People on the platforms. Flat dark silhouettes, which is all you can see of
 * somebody standing on a platform two hundred metres away with the sky behind
 * them — and a platform with nobody on it reads as closed.
 *
 * How many depends on the place and the hour: a Budapest terminus at eight in
 * the morning is not Szob at eleven at night. They are placed by hashing the
 * platform position so they do not swim about between frames, and they face
 * the track, because everybody does.
 */
// With `sink` (an array), each person is added to it as twelve numbers for the
// textured, animated models (main.js people3d): x, y, z, yaw, height, a 0..1
// pick of which model, the walk phase (-1 standing), a shade, and how the
// shader moves them (PEOPLE_VS aInst3): mode (0 as given, 1 standing about,
// 2 pacing up and down), a seed, the half length and pace of the pacing, or
// for mode 1 a 1 for somebody who takes out a phone now and then. Only the
// suitcase and the umbrella are then still built as boxes.
// (A sixth of those waiting on a platform pace up and down it; the rest
// stand, each at its own point of shifting weight and looking about.)
export function buildPlatformPeople(stops, downPts, upPts, demAt, hour, majors, rainy = false, osmFor = null, walk = null, sink = null) {
  const V = new FBuf(), C = new FBuf();
  const push = (p, col) => { V.push(p[0], p[1], -p[2]); C.push(col[0], col[1], col[2]); };
  const quad = (a, b, c, d, col) => { push(a,col); push(b,col); push(c,col);
                                      push(a,col); push(c,col); push(d,col); };
  const at = (pts, m) => {
    const f = (m - pts[0][3]) / 10;
    const i = Math.max(0, Math.min(pts.length - 2, Math.floor(f)));
    const u = f - i, a = pts[i], b = pts[i + 1];
    return [a[0] + u*(b[0]-a[0]), a[1] + u*(b[1]-a[1]), a[2] + u*(b[2]-a[2])];
  };
  const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  // the shape of a working day: two peaks, a quiet middle, nothing at night
  const h = ((hour % 24) + 24) % 24;
  const rush = Math.exp(-Math.pow((h - 7.6) / 1.5, 2)) + Math.exp(-Math.pow((h - 16.8) / 1.9, 2));
  const day = h > 5 && h < 23 ? 0.30 + 0.70 * rush : 0.04;
  // A crowd that reads as people, not posts: legs, a body, arms, a head with
  // hair or a hat, sometimes a bag, a backpack or an umbrella; children and
  // older people; mostly dark winter-ish coats with some colour among them.
  // Each is a handful of small boxes, turned to face roughly the track.
  const COATS = [[0.10,0.10,0.12], [0.16,0.15,0.18], [0.08,0.11,0.16], [0.22,0.17,0.13],
                 [0.13,0.17,0.15], [0.26,0.25,0.27], [0.55,0.14,0.12], [0.80,0.62,0.22],
                 [0.20,0.34,0.58], [0.72,0.66,0.55], [0.36,0.44,0.28], [0.85,0.85,0.83]];
  const LEGS = [[0.10,0.11,0.14], [0.16,0.20,0.30], [0.24,0.22,0.20], [0.12,0.12,0.12], [0.34,0.30,0.26]];
  const SKIN = [[0.86,0.68,0.55], [0.78,0.58,0.44], [0.62,0.45,0.33], [0.45,0.31,0.22], [0.90,0.74,0.62]];
  const HAIR = [[0.10,0.08,0.07], [0.30,0.20,0.12], [0.62,0.48,0.28], [0.70,0.70,0.68], [0.20,0.14,0.10]];
  const box = (cx, cy, cz, fx, fy, hw, hd, h0, h1, col) => {
    // a box centred on (cx, cz) facing (fx, fy): hw across, hd along the facing
    const rx = -fy, ry = fx;
    const P = (a, b, y) => [cx + rx * a + fx * b, y, cz + ry * a + fy * b];
    const c = [P(-hw,-hd,h0), P(hw,-hd,h0), P(hw,hd,h0), P(-hw,hd,h0)];
    const t = [P(-hw,-hd,h1), P(hw,-hd,h1), P(hw,hd,h1), P(-hw,hd,h1)];
    for (let k = 0; k < 4; k++) quad(c[k], c[(k+1)%4], t[(k+1)%4], t[k], col);
    quad(t[0], t[1], t[2], t[3], col);
  };
  const person = (x, y, g, fx, fy, r, i, swing = 0, phase = -1, anim = null) => {
    const kid = r(1) < 0.10, old = !kid && r(2) < 0.18;
    const H = kid ? 1.05 + r(3) * 0.25 : (1.58 + r(3) * 0.30) * (old ? 0.96 : 1);
    const W = (kid ? 0.16 : 0.20 + r(4) * 0.06) * (r(5) < 0.2 ? 1.2 : 1);
    const coat = COATS[Math.floor(r(6) * COATS.length)];
    const legs = LEGS[Math.floor(r(7) * LEGS.length)];
    const skin = SKIN[Math.floor(r(8) * SKIN.length)];
    const hair = old ? [0.72,0.72,0.70] : HAIR[Math.floor(r(9) * HAIR.length)];
    const skirt = !kid && r(10) < 0.22;
    const legH = H * 0.47, bodyH = H * 0.33, headH = H * 0.13;
    const lean = old ? 0.06 : 0;
    const bx = x + fx * lean, by = y + fy * lean, hx = bx + fx * lean, hy = by + fy * lean, h0 = g + legH + bodyH;
    if (sink) {
      const m = anim || (phase < 0 ? [1, 0, r(29) < 0.3 ? 1 : 0] : [0, 0, 0]);
      sink.push(x, g, -y, Math.atan2(fx, fy), H, r(26), phase, 0.88 + r(27) * 0.24, m[0], r(28), m[1], m[2]);
      if (m[0] === 2) return;                 // (a pacer carries nothing that would stay behind)
    }
    else {
    if (skirt) box(x, g, y, fx, fy, W * 0.95, W * 0.6, g + legH * 0.45, g + legH, coat);
    for (const sd of [-1, 1]) {                                   // legs
      // (walking: the legs swing against each other along the way they face)
      const lx = x + (-fy) * sd * W * 0.45 + fx * swing * sd * 0.22, ly = y + fx * sd * W * 0.45 + fy * swing * sd * 0.22;
      box(lx, g, ly, fx, fy, W * 0.36, W * 0.4, g, g + legH, skirt ? skin : legs);
    }
    box(bx, g, by, fx, fy, W, W * 0.62, g + legH, g + legH + bodyH, coat);      // body
    for (const sd of [-1, 1]) {                                   // arms
      const ax = bx + (-fy) * sd * W * 1.18, ay = by + fx * sd * W * 1.18;
      box(ax, g, ay, fx, fy, W * 0.2, W * 0.28, g + legH + bodyH * 0.05, g + legH + bodyH * 0.95, coat);
    }
    box(hx, g, hy, fx, fy, W * 0.46, W * 0.5, h0, h0 + headH, skin);            // head
    if (r(11) < 0.16) {                                           // a hat
      box(hx, g, hy, fx, fy, W * 0.56, W * 0.6, h0 + headH * 0.85, h0 + headH * 1.2, r(12) < 0.5 ? coat : [0.12,0.12,0.13]);
    } else {
      box(hx - fx * W * 0.08, g, hy - fy * W * 0.08, fx, fy, W * 0.5, W * 0.46, h0 + headH * 0.7, h0 + headH * 1.08, hair);
    }
    }
    const extra = sink && r(13) < 0.45 ? 0.6 : r(13);
    if (extra < 0.22 && !kid) {                                   // backpack
      box(bx - fx * W * 0.85, g, by - fy * W * 0.85, fx, fy, W * 0.72, W * 0.3, g + legH + bodyH * 0.25, g + legH + bodyH * 0.95, [0.16 + r(14)*0.5, 0.18, 0.22]);
    } else if (extra < 0.45 && !kid) {                            // a bag at the side
      const sd = r(15) < 0.5 ? -1 : 1;
      box(bx + (-fy) * sd * W * 1.5, g, by + fx * sd * W * 1.5, fx, fy, W * 0.16, W * 0.55, g + legH * 0.75, g + legH * 1.2, [0.22,0.17,0.12]);
    } else if (extra < 0.52 && !kid) {                            // a suitcase on wheels
      box(bx + fx * W * 1.6, g, by + fy * W * 1.6, fx, fy, W * 0.6, W * 0.35, g, g + 0.6, [0.18 + r(16)*0.6, 0.20, 0.30]);
    }
    if (rainy && r(17) < 0.55 && !kid) {                           // an umbrella
      const uc = r(18) < 0.6 ? [0.08,0.08,0.10] : COATS[Math.floor(r(19) * COATS.length)];
      box(hx, g, hy, fx, fy, 0.03, 0.03, h0, h0 + headH + 0.35, [0.15,0.15,0.15]);
      const top = h0 + headH + 0.35;
      const P = (a, b, yy) => [hx + (-fy) * a + fx * b, yy, hy + fx * a + fy * b];
      quad(P(-0.5,-0.5,top - 0.12), P(0.5,-0.5,top - 0.12), P(0,0,top + 0.12), P(0,0,top + 0.12), uc);
      quad(P(0.5,-0.5,top - 0.12), P(0.5,0.5,top - 0.12), P(0,0,top + 0.12), P(0,0,top + 0.12), uc);
      quad(P(0.5,0.5,top - 0.12), P(-0.5,0.5,top - 0.12), P(0,0,top + 0.12), P(0,0,top + 0.12), uc);
      quad(P(-0.5,0.5,top - 0.12), P(-0.5,-0.5,top - 0.12), P(0,0,top + 0.12), P(0,0,top + 0.12), uc);
    }
  };

  for (let si = 0; si < stops.length; si++) {
    const st = stops[si];
    const m = st.km * 1000;
    if (m < downPts[0][3] + 30 || m > downPts[downPts.length-1][3] - 30) continue;
    const big = majors && majors.has(st.name);
    const n = Math.round((big ? 38 : 15) * day);
    const half = big ? 100 : 78;
    const p0 = at(downPts, m - 10), p1 = at(downPts, m + 10);
    const dx = p1[0]-p0[0], dy = p1[1]-p0[1];
    const L = Math.hypot(dx, dy) || 1;
    const ux = dx/L, uy = dy/L, nx = -uy, ny = ux;
    const c = at(downPts, m);
    // on the real platforms (OSM) where the stop has them: a random section,
    // somewhere across it, at its own height, facing its track edge
    const own = osmFor ? osmFor(st, m) : null;
    if (own && own.length) {
      for (let i = 0; i < n; i++) {
        const r = (k) => hash(si * 71.3 + i * 13.7 + k * 3.917);
        const pl = own[Math.floor(r(25) * own.length)], R = pl.rail;
        const sec = R[Math.floor(R.length * (0.1 + 0.8 * r(20)))];
        const t = 0.25 + 0.5 * r(22);
        const x = sec[0] + (sec[2] - sec[0]) * t, y = sec[1] + (sec[3] - sec[1]) * t;
        const wx = sec[2] - sec[0], wy = sec[3] - sec[1], wl = Math.hypot(wx, wy) || 1;
        let fx = -wx / wl, fy = -wy / wl;                       // towards the track edge
        if (pl.island && r(21) < 0.5) { fx = -fx; fy = -fy; }
        // a pacer: along the platform from this section to one 12-24 m on
        const j = R.indexOf(sec), j2 = j + (r(30) < 0.5 ? -1 : 1) * (2 + Math.floor(r(31) * 3));
        if (sink && r(32) < 0.17 && j2 >= 0 && j2 < R.length) {
          const s2 = R[j2], x2 = s2[0] + (s2[2] - s2[0]) * t, y2 = s2[1] + (s2[3] - s2[1]) * t, L = Math.hypot(x2 - x, y2 - y) / 2;
          if (L > 4) { person((x + x2) / 2, (y + y2) / 2, (sec[4] + s2[4]) / 2, (x2 - x) / (2 * L), (y2 - y) / (2 * L), r, i, 0, -1, [2, L, 1.0 + r(33) * 0.4]); continue; }
        }
        person(x, y, sec[4], fx, fy, r, i);
      }
      continue;
    }
    for (let i = 0; i < n; i++) {
      const r = (k) => hash(si * 71.3 + i * 13.7 + k * 3.917);
      const along = (r(20) - 0.5) * 2 * half;
      const side = r(21) < 0.5 ? -1 : 1;
      const off = side * (6.4 + r(22) * 3.4);
      const x = c[0] + ux * along + nx * off, y = c[1] + uy * along + ny * off;
      const g = c[2] + 0.55;
      // most face the track, some the other way or along the platform
      const face = r(23);
      let fx = -nx * side, fy = -ny * side;
      if (face > 0.72) { fx = ux * (face > 0.86 ? 1 : -1); fy = uy * (face > 0.86 ? 1 : -1); }
      else if (face > 0.62) { fx = -fx; fy = -fy; }
      const L = 5 + r(31) * 5;
      if (sink && r(32) < 0.17 && Math.abs(along) + L < half) {
        person(x, y, g, ux, uy, r, i, 0, -1, [2, L, 1.0 + r(33) * 0.4]); continue;
      }
      person(x, y, g, fx, fy, r, i);
      // now and then a pair or a family standing together
      if (r(24) < 0.18) person(x + ux * 0.8, y + uy * 0.8, g, fx, fy, (k) => r(k + 40), i);
    }
  }
  // People walking (buildWalkers): along the kerbs of the streets near the
  // camera. Nobody is simulated: each walker's place is its own start plus
  // its pace times the clock, wrapped round the street's length, so the same
  // people are there whenever you look, and it costs only what is drawn.
  if (walk) {
    const { rt, camX, camZ, t, groundAt, reach = 190, max = 110 } = walk;
    let made = 0;
    for (let wi = 0; wi < rt.ways.length && made < max; wi++) {
      const w = rt.ways[wi];
      if (w.dead || w.cls < 1 || w.cls > 5 || w.bridge || w.len < 30) continue;
      const m = w.pts[w.pts.length >> 1];
      if (Math.abs(m[0] - camX) > reach + w.len * 0.5 || Math.abs(m[1] - camZ) > reach + w.len * 0.5) continue;
      const n = Math.round(w.len / (w.cls <= 3 ? 22 : 40) * day);
      for (let k = 0; k < n && made < max; k++) {
        const r = (q) => hash(wi * 71.3 + k * 13.7 + q * 3.917);
        const dir = r(30) < 0.5 ? 1 : -1, pace = 1.05 + r(31) * 0.55;
        const sAt = (((r(32) * w.len + dir * pace * t) % w.len) + w.len) % w.len;
        let i = 1; while (i < w.cum.length - 1 && w.cum[i] < sAt) i++;
        const a = w.pts[i - 1], b = w.pts[i], L = (w.cum[i] - w.cum[i - 1]) || 1, u = (sAt - w.cum[i - 1]) / L;
        const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
        // (a one-way way is usually half of a divided road: its left side is
        // the median, the tram tracks or the other carriageway, so only the right)
        const side = w.oneway ? -1 : (r(33) < 0.5 ? 1 : -1), off = side * (w.hw + 1.3 + r(34) * 1.2);
        const x = a[0] + (b[0] - a[0]) * u - uy * off, y = a[1] + (b[1] - a[1]) * u + ux * off;
        if (Math.hypot(x - camX, y - camZ) > reach) continue;
        const g = groundAt(x, y);
        if (!isFinite(g)) continue;
        // (the model's stride is about 1.45 m a cycle, so the phase follows the
        // distance walked and the feet do not slide)
        const ph = sAt * dir / 1.45 + r(35);
        person(x, y, g - (sink ? 0.05 : 0.2), ux * dir, uy * dir, r, k, Math.sin(t * pace * 3.6 + r(35) * 6.28), ph - Math.floor(ph));
        made++;
      }
    }
  }
  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}

/** Horses standing in their paddocks (tools/bake_horses.py): three to six
 *  round each place, a body on four legs with a neck, a head, a mane and a
 *  tail, in bay, chestnut, grey, black or dun; some with the head down,
 *  grazing. places: [{x, n}] in the line's frame. */
// Places a graffiti piece can go, filled by buildYardTracks (standing wagons)
// and buildWalls: { x, n, y (bottom), ox, on (the way the face looks), len
// (room along the face), h (room up it), seed }. main.js turns them into
// textured quads from the graffiti sheet (tools/bake_stickers.py).
export const graffitiSpots = [];

/** OSM walls, retaining walls and noise barriers beside the line
 *  (tools/bake_walls.py): a slab 24 cm thick on the ground, and graffiti
 *  spots on some stretches of it. */
export function buildWalls(walls, groundAt) {
  const V = new FBuf(), C = new FBuf();
  const push = (p, c) => { V.push(p[0], p[1], -p[2]); C.push(c[0], c[1], c[2]); };
  const quad = (a, b, c, d, col) => { push(a, col); push(b, col); push(c, col); push(a, col); push(c, col); push(d, col); };
  const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const WALL_COL = [[0.64, 0.62, 0.58], [0.54, 0.52, 0.49], [0.58, 0.63, 0.60]];
  const T = 0.12;
  walls.forEach((w, wi) => {
    const base = WALL_COL[w.k] || WALL_COL[0], tone = 0.9 + hash(wi + 0.3) * 0.2;
    const c1 = base.map(v => v * tone), c2 = base.map(v => v * tone * 0.86), c3 = base.map(v => Math.min(1, v * tone * 1.12));
    for (let i = 0; i + 1 < w.pts.length; i++) {
      const a = w.pts[i], b = w.pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.3) continue;
      const ga = groundAt(a[0], a[1]), gb = groundAt(b[0], b[1]);
      if (!isFinite(ga) || !isFinite(gb)) continue;
      const dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L, nx = -dy, ny = dx, h = w.h;
      const P = (q, g, o, up) => [q[0] + nx * o, g + up, q[1] + ny * o];
      quad(P(a, ga, T, -0.3), P(b, gb, T, -0.3), P(b, gb, T, h), P(a, ga, T, h), c1);
      quad(P(b, gb, -T, -0.3), P(a, ga, -T, -0.3), P(a, ga, -T, h), P(b, gb, -T, h), c2);
      quad(P(a, ga, T, h), P(b, gb, T, h), P(b, gb, -T, h), P(a, ga, -T, h), c3);
      if (h < 1.3 || w.ng) continue;
      for (let s0 = 1.5; s0 + 3 < L; s0 += 8) for (const sd of [1, -1]) {
        const r = hash(wi * 13.1 + i * 3.7 + s0 * 0.91 + sd * 0.37);
        if (r > 0.34) continue;
        const len = Math.min(7.5, L - s0 - 1), mid = s0 + len / 2, g = ga + (gb - ga) * (mid / L);
        graffitiSpots.push({ x: a[0] + dx * mid + nx * sd * (T + 0.035), n: a[1] + dy * mid + ny * sd * (T + 0.035),
          y: g + 0.2 + Math.abs(gb - ga) * (len / L) * 0.5, ox: nx * sd, on: ny * sd, len, h: Math.min(h - 0.35, 2.0), seed: r * 2911 });
      }
    }
  });
  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}

export function buildHorses(places, groundAt, mesh) {
  const V = new FBuf(), C = new FBuf();
  const push = (p, c) => { V.push(p[0], p[1], -p[2]); C.push(c[0], c[1], c[2]); };
  const quad = (a, b, c, d, col) => { push(a, col); push(b, col); push(c, col); push(a, col); push(c, col); push(d, col); };
  const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const COAT = [[0.36, 0.20, 0.11], [0.50, 0.28, 0.14], [0.66, 0.64, 0.60], [0.10, 0.09, 0.08], [0.68, 0.55, 0.36]];
  const f32 = b64 => (typeof atob === "function" && b64) ? new Float32Array(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer) : null;
  const vStand = mesh && f32(mesh.stand), vGraze = mesh && f32(mesh.graze);
  places.forEach((pl, pi) => {
    const n = 3 + Math.floor(hash(pi + 0.5) * 4);
    for (let k = 0; k < n; k++) {
      const r = (q) => hash(pi * 31.7 + k * 7.3 + q * 1.93);
      const x = pl.x + (r(1) - 0.5) * 44, y = pl.n + (r(2) - 0.5) * 44, g = groundAt(x, y);
      if (!isFinite(g)) continue;
      const a = r(3) * 6.283, fx = Math.cos(a), fy = Math.sin(a), sx = -fy, sy = fx;
      const coat = COAT[Math.floor(r(4) * COAT.length)], dark = [coat[0] * 0.45, coat[1] * 0.45, coat[2] * 0.45];
      const graze = r(5) < 0.45;
      if (vStand && vGraze) {
        const vArr = graze ? vGraze : vStand;
        for (let i = 0; i < vArr.length; i += 3) {
          const lx = vArr[i], ly = vArr[i + 1], lz = vArr[i + 2];
          const wx = x + fx * lx + sx * lz;
          const wy = g + ly;
          const wz = y + fy * lx + sy * lz;
          const isDark = ly < 0.35 || (lx < -0.70 && ly < 0.85);
          push([wx, wy, wz], isDark ? dark : coat);
        }
      } else {
        const P = (al, ac, up) => [x + fx * al + sx * ac, g + up, y + fy * al + sy * ac];
        const box = (al0, al1, hw, y0, y1, col) => {
          const c = [P(al0, -hw, y0), P(al1, -hw, y0), P(al1, hw, y0), P(al0, hw, y0)];
          const t = [P(al0, -hw, y1), P(al1, -hw, y1), P(al1, hw, y1), P(al0, hw, y1)];
          for (let i = 0; i < 4; i++) quad(c[i], c[(i + 1) % 4], t[(i + 1) % 4], t[i], col);
          quad(t[0], t[1], t[2], t[3], col);
        };
        box(-0.95, 0.85, 0.30, 0.95, 1.55, coat);
        for (const [al, ac] of [[-0.8, -0.2], [-0.8, 0.2], [0.7, -0.2], [0.7, 0.2]]) {
          quad(P(al - 0.08, ac, 0), P(al + 0.08, ac, 0), P(al + 0.08, ac, 1.0), P(al - 0.08, ac, 1.0), dark);
          quad(P(al, ac - 0.07, 0), P(al, ac + 0.07, 0), P(al, ac + 0.07, 1.0), P(al - 0.07, ac, 1.0), dark);
        }
        if (graze) { box(0.85, 1.25, 0.14, 0.75, 1.35, coat); box(1.15, 1.6, 0.12, 0.15, 0.85, coat); }
        else { box(0.75, 1.15, 0.14, 1.35, 2.05, coat); box(1.05, 1.6, 0.12, 1.85, 2.2, coat);
               quad(P(0.72, 0, 1.5), P(0.78, 0, 2.1), P(1.0, 0, 2.15), P(0.95, 0, 1.55), dark); }
        quad(P(-0.95, 0, 1.45), P(-1.05, 0, 1.45), P(-1.2, 0, 0.65), P(-1.02, 0, 0.7), dark);
      }
    }
  });
  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}
/** People walking on the pavements near the camera (see buildPlatformPeople). */
export function buildWalkers(rt, camX, camZ, hour, groundAt, rainy = false, lite = false, sink = null) {
  return buildPlatformPeople([], [], [], null, hour, null, rainy, null,
    { rt, camX, camZ, t: rt.clock || 0, groundAt, reach: lite ? 130 : 240, max: lite ? 50 : 300 }, sink);
}

// -------------------------------------------------------- signal geometry
const LAMP = [
  [0.95, 0.16, 0.12],   // stop
  [0.98, 0.76, 0.16],   // caution
  [0.98, 0.76, 0.16],   // 80
  [0.24, 0.92, 0.42],   // clear
  [0.92, 0.94, 0.96],   // call-on
];

const SIG_BUF = { V: new FBuf(1 << 14), C: new FBuf(1 << 14) };

export function buildSignals(sigs, downPts, upPts, aspectOf) {
  const V = SIG_BUF.V.reset(), C = SIG_BUF.C.reset();
  const post = [0.20, 0.20, 0.20], head = [0.10, 0.10, 0.11];
  const at = (pts, m) => {
    const f = (m - pts[0][3]) / 10;
    const i = Math.max(0, Math.min(pts.length - 2, Math.floor(f)));
    const u = f - i, a = pts[i], b = pts[i + 1];
    return [a[0] + u*(b[0]-a[0]), a[1] + u*(b[1]-a[1]), a[2] + u*(b[2]-a[2])];
  };
  const box = (cx, cy, cz, hx, hy, hz, col) => {
    const P = [
      [cx-hx,cy-hy,cz-hz],[cx+hx,cy-hy,cz-hz],[cx+hx,cy+hy,cz-hz],[cx-hx,cy+hy,cz-hz],
      [cx-hx,cy-hy,cz+hz],[cx+hx,cy-hy,cz+hz],[cx+hx,cy+hy,cz+hz],[cx-hx,cy+hy,cz+hz]];
    const f = [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]];
    for (const q of f) for (const k of [0,1,2,0,2,3]) {
      V.push(P[q[k]][0], P[q[k]][1], -P[q[k]][2]);
      C.push(col[0], col[1], col[2]);
    }
  };
  for (const [dirIdx, pts] of [[0, downPts], [1, upPts]]) {
    const dir = dirIdx === 0 ? 1 : -1;
    if (!pts || pts.length === 0) continue;
    for (const m of sigs) {
      if (m < pts[0][3] + 20 || m > pts[pts.length-1][3] - 20) continue;
      const a = at(pts, m - 10), b = at(pts, m + 10);
      const dx = b[0]-a[0], dy = b[1]-a[1];
      const L = Math.hypot(dx, dy) || 1;
      const side = dir > 0 ? 1 : -1;
      const nx = -dy/L * 3.6 * side, ny = dx/L * 3.6 * side;
      const p = at(pts, m);
      const x = p[0] + nx, z = p[1] + ny, g = p[2];
      box(x, g + 2.1, z, 0.14, 2.1, 0.14, post);
      box(x, g + 4.5, z, 0.42, 0.85, 0.42, head);
      // the lamp has to sit proud of the head, facing the track, or it is
      // simply hidden inside the box
      const fx = -nx / 3.6 * 0.42, fz = -ny / 3.6 * 0.42;
      const col = LAMP[aspectOf(m, dir)];
      box(x + fx, g + 4.85, z + fz, 0.26, 0.26, 0.26, col);
    }
  }
  return { verts: V.view(), cols: C.view(), count: V.length / 3 };
}


// ------------------------------------------------- level crossing furniture
// The crossings with what OSM records for each: barrier full, half, double
// half or none, and crossing:light (tools/patch_crossings.py). On each side
// of the line, on the right of the road for the traffic coming up to it,
// stands the Hungarian road signal: a pale post with the St Andrew's cross
// (white, red rim) on top and under it the light: an upside-down triangle,
// white rim and black face, two red lamps side by side and one white lamp
// under them, each with a hood. With no train near the white lamp blinks
// slowly; when one is near, the two reds blink in turn and the booms come
// down. A crossing tagged light=no has the cross alone; one with no tag
// gets the light (nearly all on these main lines have one). The road is
// taken to cross square to the line, 7 m wide.
const XING_BUF = { V: new FBuf(1 << 15), C: new FBuf(1 << 15) };

export function buildCrossings(crossings, downPts, demAt, trains) {
  const V = XING_BUF.V.reset(), C = XING_BUF.C.reset();
  const at = (m) => {
    const f = (m - downPts[0][3]) / 10;
    const i = Math.max(0, Math.min(downPts.length - 2, Math.floor(f)));
    const u = f - i, a = downPts[i], b = downPts[i + 1];
    return [a[0] + u*(b[0]-a[0]), a[1] + u*(b[1]-a[1]), a[2] + u*(b[2]-a[2])];
  };
  const push = (p, col) => { V.push(p[0], p[1], -p[2]); C.push(col[0], col[1], col[2]); };
  const quad = (a, b, c, d, col) => { push(a, col); push(b, col); push(c, col); push(a, col); push(c, col); push(d, col); };
  const XP_POST = [0.62, 0.63, 0.62], XP_RED = [0.74, 0.10, 0.09], XP_WHITE = [0.90, 0.90, 0.88];
  const XP_BLACK = [0.035, 0.035, 0.04], XP_BACK = [0.34, 0.35, 0.36], XP_GREY = [0.30, 0.31, 0.32];
  const XP_RED_ON = [2.3, 0.22, 0.16], XP_RED_OFF = [0.20, 0.04, 0.04];
  const XP_WHITE_ON = [2.1, 2.05, 1.9], XP_WHITE_OFF = [0.16, 0.16, 0.17];
  const now = performance.now() / 1000;
  const W = 3.5, D = 7.5;                    // half the road; signal from the track's middle

  // (OSM often has two nodes, the road and its footway, or one per track:
  // nodes within 25 m are one crossing, with the most any of them says)
  const RANK = { half: 1, double_half: 2, full: 3 };
  const groups = [];
  for (const x of crossings.slice().sort((a, b) => a.m - b.m)) {
    const g = groups[groups.length - 1];
    if (g && x.m - g.m0 < 25) g.list.push(x); else groups.push({ m0: x.m, list: [x] });
  }
  for (const grp of groups) {
    const m = grp.list[0].m;
    if (m < downPts[0][3] + 20 || m > downPts[downPts.length-1][3] - 20) continue;
    let barrier = null;
    for (const q of grp.list) if (RANK[q.barrier] > (RANK[barrier] || 0)) barrier = q.barrier;
    const light = grp.list.some(q => q.light !== "no") || !!barrier;
    const a = at(m - 10), b = at(m + 10);
    const dx = b[0]-a[0], dy = b[1]-a[1];
    const L = Math.hypot(dx, dy) || 1;
    const fx = dx/L, fy = dy/L, nx = -fy, ny = fx;
    const p = at(m), g0 = p[2];
    // is anything coming?
    let close = false;
    for (const t of trains) {
      const d = Math.abs(t.m - m);
      if (d < 900 && t.v > 1) { close = true; break; }
    }
    const blinkA = Math.floor(now * 1.6) % 2 === 0;
    const whiteOn = !close && now % 1.4 < 0.6;

    for (const sg of [-1, 1]) {
      // u across the road (towards its middle), h up, o towards the cars coming
      const ex = fx * sg, ey = fy * sg, ox = nx * sg, oy = ny * sg;
      const bx = p[0] + ox * D - ex * W, by = p[1] + oy * D - ey * W;
      const gy = g0;                         // (the road is flush with the rails here)
      const Q = (u, h, o) => [bx + ex * u + ox * o, gy + h, by + ey * u + oy * o];
      const box = (u0, u1, h0, h1, o0, o1, col) => {
        quad(Q(u0, h0, o1), Q(u1, h0, o1), Q(u1, h1, o1), Q(u0, h1, o1), col);
        quad(Q(u1, h0, o0), Q(u0, h0, o0), Q(u0, h1, o0), Q(u1, h1, o0), col);
        quad(Q(u0, h0, o0), Q(u0, h0, o1), Q(u0, h1, o1), Q(u0, h1, o0), col);
        quad(Q(u1, h0, o1), Q(u1, h0, o0), Q(u1, h1, o0), Q(u1, h1, o1), col);
        quad(Q(u0, h1, o1), Q(u1, h1, o1), Q(u1, h1, o0), Q(u0, h1, o0), col);
      };
      const top = light ? 3.55 : 2.75;
      box(-0.05, 0.05, 0, top, -0.05, 0.05, XP_POST);
      // the St Andrew's cross: two boards, a red rim round white
      const ch = top - 0.35;
      for (const [k, ang] of [[0, 0.95], [1, -0.95]]) {
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const R = (l, w, o) => Q(l * ca - w * sa, ch + l * sa + w * ca, o);
        const o = 0.07 + k * 0.03;
        quad(R(-0.62, -0.1, o - 0.012), R(0.62, -0.1, o - 0.012), R(0.62, 0.1, o - 0.012), R(-0.62, 0.1, o - 0.012), XP_BACK);
        quad(R(-0.62, -0.1, o), R(0.62, -0.1, o), R(0.62, 0.1, o), R(-0.62, 0.1, o), XP_RED);
        quad(R(-0.57, -0.055, o + 0.006), R(0.57, -0.055, o + 0.006), R(0.57, 0.055, o + 0.006), R(-0.57, 0.055, o + 0.006), XP_WHITE);
      }
      if (light) {
        // the triangle: top edge at 2.55 m, point at 1.62 m, a box 14 cm deep
        const tT = 2.55, tB = 1.62, hw = 0.56, o0 = 0.0, o1 = 0.14;
        const tri = (k, o, col) => {
          const s = k, tt = tT - s * 0.55, tb = tB + s * 1.1, w = hw - s * 0.95;
          quad(Q(0, tb, o), Q(w, tt, o), Q(-w, tt, o), Q(-w, tt, o), col);
        };
        tri(0, o0 - 0.005, XP_BACK);
        tri(0, o1, XP_WHITE);
        tri(0.075, o1 + 0.005, XP_BLACK);
        quad(Q(-hw, tT, o1), Q(hw, tT, o1), Q(hw, tT, o0), Q(-hw, tT, o0), XP_GREY);
        for (const sd of [-1, 1])
          quad(Q(0, tB, o1), Q(sd * hw, tT, o1), Q(sd * hw, tT, o0), Q(0, tB, o0), XP_GREY);
        // the lamps, each a disc with a hood over it
        const lamp = (u, h, r, col) => {
          const o = o1 + 0.012, n = 10;
          for (let i = 0; i < n; i++) {
            const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832;
            quad(Q(u, h, o), Q(u + Math.cos(a0) * r, h + Math.sin(a0) * r, o),
                 Q(u + Math.cos(a1) * r, h + Math.sin(a1) * r, o), Q(u + Math.cos(a1) * r, h + Math.sin(a1) * r, o), col);
          }
          quad(Q(u - r * 1.15, h + r * 1.1, o), Q(u + r * 1.15, h + r * 1.1, o),
               Q(u + r * 1.15, h + r * 0.75, o + r * 1.6), Q(u - r * 1.15, h + r * 0.75, o + r * 1.6), XP_BLACK);
        };
        lamp(-0.2, 2.31, 0.115, close && blinkA ? XP_RED_ON : XP_RED_OFF);
        lamp(0.2, 2.31, 0.115, close && !blinkA ? XP_RED_ON : XP_RED_OFF);
        lamp(0, 1.98, 0.075, whiteOn ? XP_WHITE_ON : XP_WHITE_OFF);
      }
      if (barrier) {
        // the boom: from its drive just behind the post, across the near half
        // of the road (the whole road for a full barrier); upright when open
        const len = barrier === "full" ? 2 * W + 0.4 : W + 0.4, drop = close ? 1 : 0;
        box(0.3, 0.62, 0, 1.05, -0.62, -0.3, XP_GREY);
        const h0 = 0.95;
        for (let seg = 0; seg < 6; seg++) {
          const t0 = seg / 6, t1 = (seg + 1) / 6;
          const P0 = drop ? [0.46 + len * t0, h0] : [0.46, h0 + len * t0];
          const P1 = drop ? [0.46 + len * t1, h0] : [0.46, h0 + len * t1];
          const col = seg % 2 ? XP_WHITE : XP_RED;
          if (drop) box(P0[0], P1[0], h0 - 0.05, h0 + 0.05, -0.5, -0.42, col);
          else box(0.41, 0.51, P0[1], P1[1], -0.5, -0.42, col);
        }
      }
    }
  }
  return { verts: V.view(), cols: C.view(), count: V.length / 3 };
}

/**
 * Buffer stops. Only where the track data actually says a road ends: a way
 * whose last point has no other way's point within three metres, and which is
 * within reach of the start of the route — which is Nyugati, the one terminus
 * on this line.
 *
 * The restriction matters. There are thirty such ends in the first kilometre
 * and most of them are not buffer stops at all: twelve share a chainage of
 * 145 m, which is the edge of the extraction box, and a way clipped by a
 * bounding box looks exactly like a way that stops. Drawing a buffer stop at
 * every dead end would put one across the middle of the throat.
 */
export function buildBufferStops(ends) {
  const V = new FBuf(), C = new FBuf();
  const push = (p, col) => { V.push(p[0], p[1], -p[2]); C.push(col[0], col[1], col[2]); };
  const quad = (a, b, c, d, col) => { push(a,col); push(b,col); push(c,col);
                                      push(a,col); push(c,col); push(d,col); };
  const RED = [0.52, 0.11, 0.09], WHITE = [0.80, 0.79, 0.76];
  const STEEL = [0.33, 0.33, 0.32], SLEEPER = [0.26, 0.22, 0.19];

  for (const e of ends || []) {
    // f points back down the track, the way a train arrives from
    const fx = e.fx, fy = e.fy, nx = -fy, ny = fx;
    const y = e.y;
    // u along the track from the very end, v across it, w up from rail
    const P = (u, v, w) => [e.x + fx * u + nx * v, y + w, e.z + fy * u + ny * v];

    // the sleeper baulks it stands on, and the two rails run into them
    quad(P(0.0, -1.5, 0.05), P(2.6, -1.5, 0.05), P(2.6, 1.5, 0.05), P(0.0, 1.5, 0.05), SLEEPER);
    // the frame: two raking legs and the beam across
    for (const sg of [-1, 1]) {
      const v = sg * 0.78;
      quad(P(0.15, v - 0.09, 0.05), P(1.85, v - 0.09, 0.05),
           P(0.55, v - 0.09, 1.02), P(0.15, v - 0.09, 1.02), STEEL);
      quad(P(0.15, v + 0.09, 0.05), P(1.85, v + 0.09, 0.05),
           P(0.55, v + 0.09, 1.02), P(0.15, v + 0.09, 1.02), STEEL);
    }
    // The face a driver sees, in the red and white bars that mean "the track
    // ends here". Tiled, not stacked: nothing is coplanar with anything.
    const BARS = 5;
    for (let i = 0; i < BARS; i++) {
      const v0 = -1.02 + 2.04 * i / BARS, v1 = -1.02 + 2.04 * (i + 1) / BARS;
      quad(P(0.10, v0, 0.62), P(0.10, v1, 0.62), P(0.10, v1, 1.18), P(0.10, v0, 1.18),
           (i % 2) ? WHITE : RED);
      quad(P(0.30, v0, 0.62), P(0.30, v1, 0.62), P(0.30, v1, 1.18), P(0.30, v0, 1.18),
           (i % 2) ? RED : WHITE);
    }
    quad(P(0.10, -1.02, 1.18), P(0.30, -1.02, 1.18),
         P(0.30, 1.02, 1.18), P(0.10, 1.02, 1.18), STEEL);
  }
  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}


/**
 * The city's extras (tools/bake_cityx.py): every railway and tram line, the
 * pipelines above ground, and solar farms, as one coloured mesh per tile.
 * Stretches within 6 m of this line's own track are left out (they are our
 * own rails, already drawn). Solar panels carry the marker colour SOLAR,
 * which TRACK_FS turns into dark glass that catches the sun.
 */
export const SOLAR = [0.020, 0.030, 0.050];
// skipAt(x, y): true where a hand-modelled railway bridge already carries the
// track (landmarks.js); the extras' own ballast deck there was a second
// bridge z-fighting under the truss (the Northern Railway Bridge on line 70)
export function buildCityExtras(x, tx, demAt, waterAt, railDistAt, skipAt = null, onRoadAt = null) {
  const V = new FBuf(), C = new FBuf();
  const push = (p, col) => { V.push(p[0], p[1], -p[2]); C.push(col[0], col[1], col[2]); };
  const quad = (a, b, c, d, col) => { push(a, col); push(b, col); push(c, col); push(a, col); push(c, col); push(d, col); };
  const BALLAST = [0.36, 0.33, 0.30], RAIL = [0.30, 0.29, 0.28], TRAMBED = [0.44, 0.45, 0.47];
  const pts = (a, maxStep = 0) => {
    const o = [];
    for (let i = 0; i < a.length; i += 2) o.push(tx(a[i], a[i + 1]));
    if (!maxStep || o.length < 2) return o;
    const sub = [o[0]];
    for (let i = 1; i < o.length; i++) {
      const p0 = o[i - 1], p1 = o[i], d = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const n = Math.max(1, Math.ceil(d / maxStep));
      for (let k = 1; k <= n; k++) sub.push([p0[0] + (p1[0] - p0[0]) * k / n, p0[1] + (p1[1] - p0[1]) * k / n]);
    }
    return sub;
  };
  // Track segments in a 20 m grid (separate lookup for trams and mainline rail)
  // so poles never drop between double tracks or into adjacent yard tracks.
  const segGrid = new Map();
  for (const [kind, , flat] of x.rails || []) {
    if (kind !== 2 && kind !== 0) continue;
    const P = pts(flat, 16.0);
    for (let i = 0; i + 1 < P.length; i++) {
      const dx = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], L = Math.hypot(dx, dy);
      if (L < 0.2) continue;
      const k = Math.floor((P[i][0] + P[i + 1][0]) / 40) + "," + Math.floor((P[i][1] + P[i + 1][1]) / 40);
      if (!segGrid.has(k)) segGrid.set(k, []);
      segGrid.get(k).push([P[i], P[i + 1], flat, kind, dx / L, dy / L]);
    }
  }
  // Signed distance to nearest parallel other track of same kind along normal (nx, ny)
  const partner = (px, py, ux, uy, nx, ny, own, kind) => {
    let best = 0, bd = 7.5;
    const cx = Math.floor(px / 20), cy = Math.floor(py / 20);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++)
      for (const [a, b, f, k, sux, suy] of segGrid.get((cx + dx) + "," + (cy + dy)) || []) {
        if (f === own || k !== kind) continue;
        if (Math.abs(ux * sux + uy * suy) <= 0.70) continue;
        const ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1;
        const t = Math.max(0, Math.min(1, ((px - a[0]) * ex + (py - a[1]) * ey) / L2));
        const qx = a[0] + ex * t - px, qy = a[1] + ey * t - py, d = Math.hypot(qx, qy);
        if (d < bd && d > 1.5 && Math.abs((qx * nx + qy * ny) / d) > 0.75) {
          bd = d; best = Math.sign(qx * nx + qy * ny) * d;
        }
      }
    return best;
  };
  const nearAnyTrack = (px, py, own, minD) => {
    const cx = Math.floor(px / 20), cy = Math.floor(py / 20);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++)
      for (const [a, b, f] of segGrid.get((cx + dx) + "," + (cy + dy)) || []) {
        if (f === own) continue;
        const ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1;
        const t = Math.max(0, Math.min(1, ((px - a[0]) * ex + (py - a[1]) * ey) / L2));
        const d = Math.hypot(a[0] + ex * t - px, a[1] + ey * t - py);
        if (d < minD) return true;
      }
    return false;
  };
  const checkRoad = onRoadAt || (typeof window !== "undefined" && window.__onRoadCarriageway) || null;
  const placedCenterMasts = [];
  const nearCenterMast = (cx, cy, minD = 16) => {
    for (let i = 0; i < placedCenterMasts.length; i++) {
      const m = placedCenterMasts[i];
      if (Math.hypot(m[0] - cx, m[1] - cy) < minD) return true;
    }
    return false;
  };
  // A wire as two crossed ribbons (as catenary.js), drawn thicker than it is
  // so it survives the low internal resolution.
  const wire = (p0, p1, r, col) => {
    const dx = p1[0] - p0[0], dz = p1[2] - p0[2], L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L * r, nz = dx / L * r;
    quad([p0[0], p0[1] - r, p0[2]], [p1[0], p1[1] - r, p1[2]], [p1[0], p1[1] + r, p1[2]], [p0[0], p0[1] + r, p0[2]], col);
    quad([p0[0] - nx, p0[1], p0[2] - nz], [p1[0] - nx, p1[1], p1[2] - nz], [p1[0] + nx, p1[1], p1[2] + nz], [p0[0] + nx, p0[1], p0[2] + nz], col);
  };
  const POLE = [0.34, 0.37, 0.35], TWIRE = [0.24, 0.22, 0.20];
  const RAMP = 75;
  const nbrRailEnds = [], brRailEnds = [];
  for (const [kind, bridge, flat] of x.rails || []) {
    if (flat.length < 4) continue;
    const dst = bridge ? brRailEnds : nbrRailEnds;
    dst.push([kind, flat[0], flat[1]], [kind, flat[flat.length - 2], flat[flat.length - 1]]);
  }
  const hasRailEnd = (list, kind, p, skipStart, skipEnd) => {
    for (let i = 0; i < list.length; i++) {
      const [k2, x2, y2] = list[i];
      if (k2 !== kind) continue;
      if (skipStart && Math.hypot(x2 - skipStart[0], y2 - skipStart[1]) < 0.5) continue;
      if (skipEnd && Math.hypot(x2 - skipEnd[0], y2 - skipEnd[1]) < 0.5) continue;
      if (Math.hypot(x2 - p[0], y2 - p[1]) < 4) return true;
    }
    return false;
  };
  for (const [kind, bridge, flat] of x.rails || []) {
    const P = pts(flat, 8.0);
    if (P.length < 2) continue;
    const baseY = (p) => {
      if (kind === 2) return roadSurfaceAt(demAt, railDistAt, p[0], p[1]) + 0.015;
      return demRidge(demAt, p[0], p[1]) + 0.36;
    };
    const nonDanubeY = (p) => {
      if (bridge && kind !== 2) {
        const g = demAt(p[0], p[1]), wy = waterAt ? waterAt(p[1]) : 100.0;
        return Math.max(g + 6.0, wy + 10.0);
      }
      return baseY(p);
    };
    const isWaterPt = (x, y) => {
      if (!waterAt) return false;
      const g = demAt(x, y), wy = waterAt(y);
      return isFinite(g) && isFinite(wy) && g < wy + 2.2;
    };
    let danubeData = null;
    if (bridge && waterAt) {
      const nP = P.length;
      const cum = new Float64Array(nP);
      for (let i = 1; i < nP; i++) cum[i] = cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      const inW = new Uint8Array(nP);
      for (let i = 0; i < nP; i++) if (isWaterPt(P[i][0], P[i][1])) inW[i] = 1;
      // Bridge narrow mid-river islands (e.g. Margitsziget tip) continuously
      let lastW = -1;
      for (let i = 0; i < nP; i++) if (inW[i]) {
        if (lastW >= 0 && i > lastW + 1 && cum[i] - cum[lastW] <= 140) {
          for (let j = lastW + 1; j < i; j++) inW[j] = 1;
        }
        lastW = i;
      }
      const outDir = (atEnd) => {
        const a = P[atEnd ? nP - 1 : 0];
        for (let k = 1; k < nP; k++) {
          const b = P[atEnd ? nP - 1 - k : k];
          const dx = a[0] - b[0], dy = a[1] - b[1], L = Math.hypot(dx, dy);
          if (L > 0.5) return [dx / L, dy / L];
        }
        return [0, 0];
      };
      const probeWater = (atEnd) => {
        if (inW[atEnd ? nP - 1 : 0]) return 0;
        const p = P[atEnd ? nP - 1 : 0], [ux, uy] = outDir(atEnd);
        if (!ux && !uy) return 1e9;
        let prevD = 0, prevEx = demAt(p[0], p[1]) - waterAt(p[1]) - 2.2;
        if (isFinite(prevEx) && prevEx < 0) return 0;
        for (let d = 4; d <= RAMP; d += 4) {
          const px = p[0] + ux * d, py = p[1] + uy * d;
          const ex = demAt(px, py) - waterAt(py) - 2.2;
          if (isFinite(ex) && ex < 0) {
            const f = isFinite(prevEx) && prevEx > ex ? prevEx / (prevEx - ex) : 1;
            return prevD + (d - prevD) * f;
          }
          prevD = d; prevEx = ex;
        }
        return 1e9;
      };
      const dExt0 = probeWater(false), dExt1 = probeWater(true);
      const anyIn = inW.some(Boolean);
      if (anyIn || dExt0 <= RAMP || dExt1 <= RAMP) {
        const dW = new Float64Array(nP);
        dW.fill(1e9);
        const crossFrac = (a, b) => {
          const exA = demAt(a[0], a[1]) - waterAt(a[1]) - 2.2;
          const exB = demAt(b[0], b[1]) - waterAt(b[1]) - 2.2;
          return (isFinite(exA) && isFinite(exB) && exA > 0 && exB < 0) ? exA / (exA - exB) : 1;
        };
        for (let i = 0; i < nP; i++) {
          if (inW[i]) dW[i] = 0;
          else if (i + 1 < nP && inW[i + 1]) {
            const seg = cum[i + 1] - cum[i];
            dW[i] = seg * crossFrac(P[i], P[i + 1]);
          } else if (i > 0 && inW[i - 1]) {
            const seg = cum[i] - cum[i - 1];
            dW[i] = seg * crossFrac(P[i], P[i - 1]);
          }
        }
        for (let i = 1; i < nP; i++) {
          if (dW[i - 1] < 1e8) dW[i] = Math.min(dW[i], dW[i - 1] + (cum[i] - cum[i - 1]));
          if (dExt0 <= RAMP) dW[i] = Math.min(dW[i], dExt0 + cum[i]);
        }
        if (dExt0 <= RAMP) dW[0] = Math.min(dW[0], dExt0);
        for (let i = nP - 2; i >= 0; i--) {
          if (dW[i + 1] < 1e8) dW[i] = Math.min(dW[i], dW[i + 1] + (cum[i + 1] - cum[i]));
          if (dExt1 <= RAMP) dW[i] = Math.min(dW[i], dExt1 + (cum[nP - 1] - cum[i]));
        }
        if (dExt1 <= RAMP) dW[nP - 1] = Math.min(dW[nP - 1], dExt1);
        const shoreSide = (fromStart) => {
          const idxEnd = fromStart ? 0 : nP - 1;
          if (inW[idxEnd] || (fromStart ? dExt0 <= RAMP : dExt1 <= RAMP)) return [0, null];
          const pEnd = P[idxEnd];
          const [p0, p1] = [[flat[0], flat[1]], [flat[flat.length - 2], flat[flat.length - 1]]];
          const rawEnd = fromStart ? p0 : p1;
          const hasNbr = hasRailEnd(nbrRailEnds, kind, rawEnd, null, null);
          const hasBrCont = hasRailEnd(brRailEnds, kind, rawEnd, p0, p1);
          const dAtEnd = dW[idxEnd];
          const extPast = !hasNbr && (hasBrCont || dAtEnd < 50);
          let rLen = extPast ? RAMP : Math.min(RAMP, Math.max(12, dAtEnd));
          let tPt = pEnd;
          if (dAtEnd > rLen) {
            const step = fromStart ? 1 : -1;
            for (let k = idxEnd; k >= 0 && k < nP; k += step) {
              if (dW[k] <= rLen) {
                if (k !== idxEnd && dW[k - step] > rLen) {
                  const a = P[k - step], b = P[k], u = (dW[k - step] - rLen) / (dW[k - step] - dW[k]);
                  tPt = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
                } else tPt = P[k];
                break;
              }
            }
            // Bridge viaducts spanning a lower quay pit (e.g. Boráros tér) up to a higher abutment
            if (baseY(tPt) < waterAt(tPt[1]) + 8.3 && baseY(pEnd) >= waterAt(pEnd[1]) + 8.4) {
              rLen = Math.min(160, dAtEnd);
              tPt = pEnd;
              for (let k = nP - 1; k >= 0; k--) {
                const idx = fromStart ? k : nP - 1 - k;
                if (dW[idx] > RAMP && dW[idx] <= 160 && baseY(P[idx]) >= waterAt(P[idx][1]) + 8.56) {
                  rLen = dW[idx]; tPt = P[idx]; break;
                }
              }
            }
          } else if (extPast && dAtEnd < RAMP) {
            const [ux, uy] = outDir(!fromStart);
            tPt = [pEnd[0] + ux * (RAMP - dAtEnd), pEnd[1] + uy * (RAMP - dAtEnd)];
            if (baseY(tPt) < waterAt(tPt[1]) + 8.3) {
              for (let dd = RAMP + 10; dd <= 160; dd += 10) {
                const q = [pEnd[0] + ux * (dd - dAtEnd), pEnd[1] + uy * (dd - dAtEnd)];
                if (baseY(q) >= waterAt(q[1]) + 8.56) { rLen = dd; tPt = q; break; }
              }
            }
          }
          return [rLen, baseY(tPt)];
        };
        const [rLen0, tY0] = shoreSide(true);
        const [rLen1, tY1] = shoreSide(false);
        const firstW = inW.indexOf(1), lastW = inW.lastIndexOf(1);
        const rLenAt = new Float64Array(nP), tYAt = new Float64Array(nP);
        for (let i = 0; i < nP; i++) {
          let useStart;
          if (anyIn) useStart = i < firstW ? true : i > lastW ? false : true;
          else useStart = dExt1 <= RAMP && dExt0 > RAMP ? true : (dExt0 <= RAMP && dExt1 > RAMP ? false : (tY0 !== null && (tY1 === null || i * 2 < nP)));
          if (useStart && tY0 !== null) { rLenAt[i] = rLen0; tYAt[i] = tY0; }
          else if (!useStart && tY1 !== null) { rLenAt[i] = rLen1; tYAt[i] = tY1; }
          else if (tY0 !== null) { rLenAt[i] = rLen0; tYAt[i] = tY0; }
          else if (tY1 !== null) { rLenAt[i] = rLen1; tYAt[i] = tY1; }
          else { rLenAt[i] = RAMP; tYAt[i] = baseY(P[i]); }
        }
        danubeData = { dW, rLenAt, tYAt };
      }
    }
    const yOf = (p) => {
      if (!danubeData) return nonDanubeY(p);
      const { dW, rLenAt, tYAt } = danubeData;
      // Project onto nearest polyline segment for exact centerline distance & shore target
      let bestK = 0, bestU = 0, bestD2 = 1e18;
      for (let i = 0; i + 1 < P.length; i++) {
        const ax = P[i][0], ay = P[i][1], bx = P[i + 1][0], by = P[i + 1][1];
        const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
        const u = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L2)) : 0;
        const qx = ax + dx * u - p[0], qy = ay + dy * u - p[1], dd = qx * qx + qy * qy;
        if (dd < bestD2) { bestD2 = dd; bestK = i; bestU = u; }
      }
      const d = dW[bestK] * (1 - bestU) + dW[bestK + 1] * bestU;
      const rLen = rLenAt[bestK] * (1 - bestU) + rLenAt[bestK + 1] * bestU;
      const tY = tYAt[bestK] * (1 - bestU) + tYAt[bestK + 1] * bestU;
      const wy = waterAt(p[1]);
      const brY = wy + 8.56;
      if (d <= 0) return brY;
      if (d < rLen) {
        const t = d / rLen, s = t * t * (3 - 2 * t);
        return brY * (1 - s) + tY * s;
      }
      return baseY(p);
    };
    const overDanube = Boolean(danubeData);
    if (kind === 2 || kind === 0) railOverhead(P, Boolean(bridge || overDanube), flat, kind, yOf);
    const gauge = kind === 1 ? 1.0 : 1.435, bw = kind === 2 ? 1.15 : kind === 1 ? 1.9 : 2.7;
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if (railDistAt) { const r = railDistAt(mx, my); if (r && r.d < 6) continue; }
      if ((bridge || overDanube) && skipAt && skipAt(mx, my)) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L, ny = dx / L;
      const ya = yOf(a), yb = yOf(b);
      if (!isFinite(ya) || !isFinite(yb)) continue;
      const Q = (p, y, o, up) => [p[0] + nx * o, y + up, p[1] + ny * o];
      quad(Q(a, ya, -bw, 0), Q(b, yb, -bw, 0), Q(b, yb, bw, 0), Q(a, ya, bw, 0), kind === 2 ? TRAMBED : BALLAST);
      for (const sg of [-1, 1]) {
        const o = sg * gauge / 2;
        const rUp = kind === 2 ? 0.02 : 0.07;
        quad(Q(a, ya, o - 0.07, rUp), Q(b, yb, o - 0.07, rUp), Q(b, yb, o + 0.07, rUp), Q(a, ya, o + 0.07, rUp), RAIL);
      }
      // Ballast shoulders ONLY for mainline railways & HÉV (trams run flush in pavement)
      if (!bridge && !overDanube && kind !== 2) {
        const SHOULDER_COL = [0.42, 0.38, 0.33];
        for (const sg of [-1, 1]) {
          const gEdgeA = demAt(a[0] + nx * sg * (bw + 0.6), a[1] + ny * sg * (bw + 0.6));
          const gEdgeB = demAt(b[0] + nx * sg * (bw + 0.6), b[1] + ny * sg * (bw + 0.6));
          const yaEdge = isFinite(gEdgeA) ? Math.min(ya, gEdgeA) : ya - 0.35;
          const ybEdge = isFinite(gEdgeB) ? Math.min(yb, gEdgeB) : yb - 0.35;
          quad(Q(a, ya, sg * bw, 0), Q(b, yb, sg * bw, 0),
               Q(b, ybEdge, sg * (bw + 0.6), 0), Q(a, yaEdge, sg * (bw + 0.6), 0), SHOULDER_COL);
        }
      }
      if ((bridge || overDanube) && kind !== 2) {
        for (const sg of [-1, 1])
          quad(Q(a, ya, sg * bw, -1.2), Q(b, yb, sg * bw, -1.2), Q(b, yb, sg * bw, 0.1), Q(a, ya, sg * bw, 0.1), [0.40, 0.38, 0.36]);
      }
    }
  }
  // Overhead contact wire + masts for trams (kind 2) and electrified railways (kind 0).
  function railOverhead(P, isBridge, own, kind, yOf) {
    const CW = 5.5, POLE_H = kind === 0 ? 7.6 : 7.2, BASE_OFF = kind === 0 ? 2.8 : 3.1, SPAN = kind === 0 ? 42 : 32;
    const inWater = (cx, cy) => {
      if (!waterAt) return false;
      const wy = waterAt(cy), dy = demAt(cx, cy);
      return isFinite(wy) && (!isFinite(dy) || dy < wy + 1.0);
    };
    const emitPoleShaft = (ox, go, oy, r0, r1) => {
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let k = 0; k < 4; k++) {
        const [u0, v0] = c[k], [u1, v1] = c[(k + 1) % 4];
        quad([ox + u0 * r0, go - 0.3, oy + v0 * r0], [ox + u1 * r0, go - 0.3, oy + v1 * r0],
             [ox + u1 * r1, go + POLE_H, oy + v1 * r1], [ox + u0 * r1, go + POLE_H, oy + v0 * r1], POLE);
      }
    };
    const emitCantilever = (ox, go, oy, tx, gy, ty, dxSign, dySign) => {
      const tip = [tx + dxSign * 0.25, gy + CW + 0.55, ty + dySign * 0.25];
      wire([ox, go + CW + 0.6, oy], tip, 0.05, POLE);
      wire([ox, go + CW + 1.5, oy], [tx - dxSign * 0.9, gy + CW + 0.62, ty - dySign * 0.9], 0.035, POLE);
      wire(tip, [tx, gy + CW, ty], 0.03, TWIRE);
    };
    let acc = SPAN * 0.5 + (Math.abs(P[0][0] * 7.1 + P[0][1] * 3.3) % 9);
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      if (L < 0.2) continue;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if (railDistAt) { const r = railDistAt(mx, my); if (r && r.d < 6) { acc = 0; continue; } }
      const ya = yOf(a), yb = yOf(b);
      if (isFinite(ya) && isFinite(yb))
        wire([a[0], ya + CW, a[1]], [b[0], yb + CW, b[1]], 0.05, TWIRE);
      if (isBridge) continue;
      const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
      acc += L;
      while (acc >= SPAN) {
        acc -= SPAN;
        const t = 1 - acc / L, px = a[0] + dx * t, py = a[1] + dy * t;
        const g = yOf([px, py]);
        if (!isFinite(g)) continue;
        const pd = partner(px, py, ux, uy, nx, ny, own, kind);
        const apd = Math.abs(pd);
        const isTramPair = kind === 2 && apd >= 2.6 && apd <= 5.5;
        if (kind === 2 && apd >= 3.4 && apd <= 5.5) {
          const cx = px + nx * (pd * 0.5), cy = py + ny * (pd * 0.5);
          const centerFree = !(checkRoad && checkRoad(cx, cy, 1.2))
            && !nearAnyTrack(cx, cy, own, 1.55) && !inWater(cx, cy);
          if (centerFree) {
            const vx = cx - px, vy = cy - py;
            const isPrimary = Math.abs(vx + vy) > 1e-3 ? (vx + vy > 0) : (vx > 0);
            if (isPrimary && !nearCenterMast(cx, cy, 16)) {
              const go = demAt(cx, cy);
              if (isFinite(go)) {
                placedCenterMasts.push([cx, cy]);
                emitPoleShaft(cx, go, cy, 0.11, 0.07);
                const dirSign = pd >= 0 ? -1 : 1;
                const d1x = nx * dirSign, d1y = ny * dirSign;
                emitCantilever(cx, go, cy, px, g, py, d1x, d1y);
                emitCantilever(cx, go, cy, px + nx * pd, g, py + ny * pd, -d1x, -d1y);
              }
            }
            continue;
          }
        }
        const off = isTramPair ? 4.2 : BASE_OFF;
        let sg = pd > 0 ? -1 : pd < 0 ? 1 : (i % 2 ? 1 : -1);
        let ox = px + nx * off * sg, oy = py + ny * off * sg;
        const blocked = (cx, cy) => (checkRoad && checkRoad(cx, cy, 1.2))
          || nearAnyTrack(cx, cy, own, 3.0) || inWater(cx, cy);
        if (blocked(ox, oy)) {
          if (isTramPair) continue;
          sg = -sg;
          ox = px + nx * off * sg; oy = py + ny * off * sg;
          if (blocked(ox, oy)) continue;
        }
        const go = demAt(ox, oy);
        if (!isFinite(go)) continue;
        emitPoleShaft(ox, go, oy, 0.15, 0.09);
        emitCantilever(ox, go, oy, px, g, py, -nx * sg, -ny * sg);
      }
    }
  }
  // pipelines on their supports, 1.6 m up
  const PIPE = [0.62, 0.62, 0.60], SUP = [0.40, 0.40, 0.41];
  for (const flat of x.pipes || []) {
    const P = pts(flat);
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L * 0.3, ny = dx / L * 0.3;
      const ga = demAt(a[0], a[1]) + 1.6, gb = demAt(b[0], b[1]) + 1.6;
      quad([a[0] - nx, ga, a[1] - ny], [b[0] - nx, gb, b[1] - ny], [b[0] - nx, gb + 0.55, b[1] - ny], [a[0] - nx, ga + 0.55, a[1] - ny], PIPE);
      quad([a[0] + nx, ga, a[1] + ny], [b[0] + nx, gb, b[1] + ny], [b[0] + nx, gb + 0.55, b[1] + ny], [a[0] + nx, ga + 0.55, a[1] + ny], PIPE);
      quad([a[0] - nx, ga + 0.55, a[1] - ny], [b[0] - nx, gb + 0.55, b[1] - ny], [b[0] + nx, gb + 0.55, b[1] + ny], [a[0] + nx, ga + 0.55, a[1] + ny], PIPE);
      for (let t = 0; t < L; t += 8) {
        const px = a[0] + dx / L * t, py = a[1] + dy / L * t, g = demAt(px, py);
        quad([px - 0.15, g, py], [px + 0.15, g, py], [px + 0.15, g + 1.6, py], [px - 0.15, g + 1.6, py], SUP);
      }
    }
  }
  // solar farms: rows of panels facing south, tilted 25°, 5.5 m apart
  const inside = (poly, x, y) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++)
      if ((poly[i][1] > y) !== (poly[j][1] > y) && x < (poly[j][0] - poly[i][0]) * (y - poly[i][1]) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c;
    return c;
  };
  for (const flat of x.solar || []) {
    const P = pts(flat);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    if ((x1 - x0) * (y1 - y0) > 4e6) continue;          // no 2 km² farms in one tile
    for (let y = y0 + 2; y < y1; y += 5.5)
      for (let xx = x0 + 1; xx < x1; xx += 3.2) {
        if (!inside(P, xx + 1.6, y + 1)) continue;
        const g = demAt(xx + 1.6, y + 1);
        if (!isFinite(g)) continue;
        // south edge low (y is north), north edge raised
        quad([xx, g + 0.6, y], [xx + 3.0, g + 0.6, y], [xx + 3.0, g + 1.75, y + 2.4], [xx, g + 1.75, y + 2.4], SOLAR);
      }
  }
  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}

// Park furniture from the BP Fatár cadastre (tools/bake_trees.py): benches,
// bins, statues, drinking fountains, as small boxes. The cadastre gives only
// a point, so a bench's facing is a guess from its position (stable per spot).
// list: [x, y, kind] in this line's frame; 0 bench, 1 bin, 2 statue, 3 fountain.
export function buildParkThings(list, demAt) {
  const V = new FBuf(), C = new FBuf();
  const push = (p, col) => { V.push(p[0], p[1], -p[2]); C.push(col[0], col[1], col[2]); };
  const quad = (a, b, c, d, col) => { push(a, col); push(b, col); push(c, col); push(a, col); push(c, col); push(d, col); };
  // an upright box round (x, y) turned by ang, half-sizes hx (along) and hz (across)
  const box = (x, y, g, ang, hx, hz, y0, y1, col, top) => {
    const c = Math.cos(ang), s = Math.sin(ang);
    const P = (u, v, h) => [x + c * u - s * v, g + h, y + s * u + c * v];
    const k = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
    for (let i = 0; i < 4; i++) {
      const [u0, v0] = k[i], [u1, v1] = k[(i + 1) % 4];
      quad(P(u0, v0, y0), P(u1, v1, y0), P(u1, v1, y1), P(u0, v0, y1), col);
    }
    quad(P(-hx, -hz, y1), P(hx, -hz, y1), P(hx, hz, y1), P(-hx, hz, y1), top || col);
  };
  const WOOD = [0.42, 0.30, 0.19], IRON = [0.12, 0.14, 0.13], BIN = [0.16, 0.26, 0.18],
        STONE = [0.60, 0.58, 0.54], BRONZE = [0.22, 0.34, 0.28], WATER = [0.30, 0.42, 0.52];
  for (const [x, y, kind] of list) {
    const g = demAt(x, y);
    if (!isFinite(g)) continue;
    const ang = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453 % 1) * Math.PI;
    if (kind === 0) {                      // bench: legs, seat, back
      box(x, y, g, ang, 0.85, 0.05, 0.0, 0.42, IRON);
      box(x, y, g, ang, 0.9, 0.22, 0.42, 0.47, WOOD);
      const bx = x - Math.sin(ang) * 0.2, by = y + Math.cos(ang) * 0.2;
      box(bx, by, g, ang, 0.9, 0.03, 0.55, 0.85, WOOD);
    } else if (kind === 1) {               // bin on a post
      box(x, y, g, ang, 0.04, 0.04, 0.0, 0.5, IRON);
      box(x, y, g, ang, 0.22, 0.22, 0.45, 1.0, BIN, IRON);
    } else if (kind === 2) {               // statue on a plinth
      box(x, y, g, ang, 0.7, 0.7, 0.0, 1.6, STONE);
      box(x, y, g, ang, 0.24, 0.18, 1.6, 2.5, BRONZE);
      box(x, y, g, ang, 0.13, 0.13, 2.5, 2.8, BRONZE);
    } else {                               // drinking fountain
      box(x, y, g, ang, 0.2, 0.2, 0.0, 1.0, STONE);
      box(x, y, g, ang, 0.32, 0.32, 0.85, 1.0, STONE, WATER);
    }
  }
  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}
