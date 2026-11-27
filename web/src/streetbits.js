import { FBuf } from "./engine.js";
// The street's small things in Budapest (tools/bake_streetbits.py →
// data/streetbits.json, all from OSM): bus and tram stop shelters and signs,
// the raised stop platforms, litter bins, benches, recycling bins, fences,
// hedges and guard rails. Simple coloured shapes in the track program, built
// in 1 km chunks round the camera (as streams.js), at most two a frame.
//
// What is a guess: a shelter mapped only as a point (or as `shelter=yes` on
// the stop) is 4 × 1.5 m and faces the nearest road; colours are typical
// BKK ones, not per stop; fences are one height (1.25 m) and drawn solid.
import { metresPerDegree } from "./city.js";

const SB_CHUNK = 1000, SB_GRID = 40, SB_PROP_CELL = 10;
const SB_ROAD_W = [14, 11, 8, 6.5, 5.5, 4.5, 2.5];
const SB_STEEL = [0.30, 0.32, 0.33], SB_GLASS = [0.58, 0.66, 0.70], SB_ROOF = [0.22, 0.24, 0.26],
  SB_BKK = [0.10, 0.27, 0.56], SB_WHITE = [0.86, 0.87, 0.86], SB_BIN = [0.18, 0.26, 0.22],
  SB_BIN_ORANGE = [0.84, 0.36, 0.08], SB_BOLLARD = [0.16, 0.17, 0.19], SB_BOLLARD_CAP = [0.23, 0.24, 0.27],
  SB_WOOD = [0.42, 0.30, 0.19], SB_FENCE = [0.56, 0.58, 0.54], SB_FENCE_TOP = [0.46, 0.48, 0.45],
  SB_PLINTH = [0.68, 0.65, 0.59], SB_PLINTH_CAP = [0.76, 0.74, 0.68], SB_IRON = [0.14, 0.15, 0.17],
  SB_HEDGE = [0.26, 0.42, 0.20], SB_HEDGE_TOP = [0.33, 0.49, 0.25], SB_RAIL = [0.62, 0.63, 0.62],
  SB_PLAT = [0.52, 0.51, 0.49], SB_KERB = [0.62, 0.61, 0.58], SB_KERB_LIGHT = [0.74, 0.73, 0.70],
  SB_TACTILE = [0.88, 0.74, 0.20], SB_TRAMSIGN = [0.92, 0.70, 0.10],
  SB_TOTEM = [0.32, 0.14, 0.36], SB_TOTEM_BEZEL = [0.10, 0.09, 0.12],
  SB_TOTEM_DISP = [1.24, 0.88, 0.24], SB_TOTEM_HEAD = [0.92, 0.92, 0.90],
  SB_POLE_WOOD = [0.36, 0.27, 0.19], SB_POLE_CONC = [0.64, 0.63, 0.60],
  SB_CAR_GLASS = [0.14, 0.18, 0.22], SB_CAR_TIRE = [0.11, 0.12, 0.13];
const SB_RECYCLE = [[0.20, 0.42, 0.22], [0.86, 0.72, 0.14], [0.18, 0.36, 0.62]];
const SB_CAR_COLS = [
  [0.68, 0.70, 0.72], [0.32, 0.34, 0.37], [0.84, 0.85, 0.83], [0.16, 0.22, 0.34],
  [0.46, 0.18, 0.18], [0.44, 0.49, 0.43], [0.48, 0.58, 0.66], [0.68, 0.64, 0.55],
];
const SB_CITYLIGHT_BG = [
  [1.06, 1.00, 0.86], [0.94, 0.98, 1.08], [1.05, 0.92, 0.86], [0.96, 1.04, 0.94],
];
const SB_CITYLIGHT_ACC = [
  [0.14, 0.34, 0.62], [0.76, 0.24, 0.20], [0.22, 0.52, 0.32], [0.68, 0.48, 0.16],
];
const SB_BIKE_COLS = [[0.38, 0.72, 0.22], [0.76, 0.20, 0.18], [0.18, 0.42, 0.74], [0.82, 0.62, 0.14]];
const SB_COAT_COLS = [
  [0.18, 0.22, 0.32], [0.62, 0.52, 0.38], [0.46, 0.18, 0.20], [0.22, 0.34, 0.24],
  [0.24, 0.25, 0.27], [0.68, 0.56, 0.24], [0.56, 0.57, 0.58], [0.78, 0.75, 0.68],
];
const SB_TROUSER_COLS = [[0.14, 0.16, 0.22], [0.20, 0.26, 0.38], [0.22, 0.22, 0.24], [0.38, 0.35, 0.30]];
const SB_SKIN_COLS = [[0.78, 0.62, 0.52], [0.84, 0.69, 0.58]];
const SB_HAIR_COLS = [[0.18, 0.14, 0.11], [0.34, 0.24, 0.16], [0.58, 0.50, 0.36], [0.56, 0.56, 0.58]];
const SB_POST_RED = [0.76, 0.12, 0.10], SB_POST_YEL = [0.94, 0.78, 0.14];
const SB_BUBI_GRN = [0.44, 0.76, 0.16], SB_HYDRANT_GRN = [0.16, 0.34, 0.22], SB_HYDRANT_RED = [0.72, 0.14, 0.12];
const SB_KIOSK_GRN = [0.14, 0.28, 0.19], SB_TABLE_WOOD = [0.58, 0.42, 0.26];
const SB_UMBRELLA_COLS = [[0.90, 0.87, 0.80], [0.54, 0.14, 0.18], [0.15, 0.32, 0.22], [0.18, 0.27, 0.42], [0.76, 0.38, 0.24]];

// Danube bridge spans in Budapest (lat, lon) + half-width corridor radius (m) so props
// never spawn under bridge decks / piers or on the river bed across any route frame.
const SB_BRIDGES_GEO = [
  { r: 26, pts: [[47.51461, 19.03926], [47.51472, 19.04345], [47.51344, 19.04711]] }, // Margit híd (Buda -> Island -> Pest)
  { r: 22, pts: [[47.49836, 19.04078], [47.49958, 19.04654]] },                      // Lánchíd
  { r: 24, pts: [[47.49010, 19.04694], [47.49214, 19.05285]] },                      // Erzsébet híd
  { r: 22, pts: [[47.48482, 19.05315], [47.48664, 19.05669]] },                      // Szabadság híd
];

function sbSegDistSq(px, pn, ax, an, bx, bn) {
  const dx = bx - ax, dn = bn - an, l2 = dx * dx + dn * dn;
  if (l2 < 1e-6) return (px - ax) * (px - ax) + (pn - an) * (pn - an);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pn - an) * dn) / l2));
  const ex = ax + t * dx - px, en = an + t * dn - pn;
  return ex * ex + en * en;
}

function sbHash(x, n) {
  return Math.abs(Math.sin(x * 12.9898 + n * 78.233) * 43758.5453) % 1;
}

export class StreetBits {
  /** @param isRoad (x, north) → true on a road's carriageway
   *  @param railDist (x, north) → metres to this line's own track */
  constructor(data, near, demAt, isRoad, railDist, waterAt = null, ways = null, tramDist = null) {
    const [mlat, mlon] = metresPerDegree(near.frame_lat ?? (near.south + near.north) / 2);
    this.near = near; this.mlat = mlat; this.mlon = mlon;
    this.demAt = demAt; this.isRoad = isRoad; this.railDist = railDist;
    this._waterAt = typeof waterAt === "function" ? waterAt : null;
    this._tramDist = typeof tramDist === "function" ? tramDist : null;
    const X = (lo) => (data.lon0 + lo * 1e-5 - near.west) * mlon, Nn = (la) => (data.lat0 + la * 1e-5 - near.south) * mlat;
    this.chunks = new Map(); this.built = new Map();
    this.wayChunks = new Map(); this.wayGrid = new Map();
    this._seenWays = new WeakSet(); this._citySyncedTiles = new Set();
    this._tramGrid = new Map(); this._tramSegs = 0; this._tramTilesSynced = new Set();
    this.propColliders = new Map(); this.propChunks = new Map();

    // Geographic Budapest bounds mapped to this route's local metres
    this.hasGeo = isFinite(near?.south) && isFinite(near?.west) && near.south > 40 && near.west > 15;
    this.budapestMaxN = this.hasGeo ? (47.5914 - near.south) * mlat : 15000;
    this.budapestMinN = this.hasGeo ? (47.3800 - near.south) * mlat : -8500;
    this.outerDistrictN = this.hasGeo ? (47.5150 - near.south) * mlat : 6500;
    this.bridgeCorridors = [];
    if (this.hasGeo) {
      for (const b of SB_BRIDGES_GEO) {
        const P = b.pts.map(([la, lo]) => [(lo - near.west) * mlon, (la - near.south) * mlat]);
        const segs = [];
        let minX = Infinity, maxX = -Infinity, minN = Infinity, maxN = -Infinity;
        for (let i = 0; i + 1 < P.length; i++) {
          const [ax, an] = P[i], [bx, bn] = P[i + 1];
          segs.push([ax, an, bx, bn]);
          minX = Math.min(minX, ax, bx); maxX = Math.max(maxX, ax, bx);
          minN = Math.min(minN, an, bn); maxN = Math.max(maxN, an, bn);
        }
        this.bridgeCorridors.push({ segs, r2: b.r * b.r, minX: minX - b.r, maxX: maxX + b.r, minN: minN - b.r, maxN: maxN + b.r });
      }
    }

    const put = (x, n, item) => {
      const k = Math.floor(x / SB_CHUNK) + "," + Math.floor(n / SB_CHUNK);
      if (!this.chunks.has(k)) this.chunks.set(k, []);
      this.chunks.get(k).push(item);
    };
    const p = data.p || [];
    for (let i = 0; i < p.length; i += 6) {
      const x = X(p[i + 2]), n = Nn(p[i + 1]);
      put(x, n, { t: "p", kind: p[i], x, n, ang: p[i + 3], len: p[i + 4] / 10, wid: p[i + 5] / 10 });
    }
    for (const f of data.l || []) {
      let la = 0, lo = 0;
      const P = [];
      for (let i = 1; i < f.length; i += 2) { la += f[i]; lo += f[i + 1]; P.push([X(lo), Nn(la)]); }
      // a line goes into the chunk of each of its points (so a long fence is
      // in every chunk it crosses), split into runs per chunk
      let run = null, key = null;
      for (let i = 0; i < P.length; i++) {
        const k = Math.floor(P[i][0] / SB_CHUNK) + "," + Math.floor(P[i][1] / SB_CHUNK);
        if (f[0] === 4) { if (i === 0) put(P[0][0], P[0][1], { t: "l", kind: 4, pts: P }); continue; }
        if (k !== key) {
          if (run) run.pts.push(P[i]);
          key = k; run = { t: "l", kind: f[0], pts: i ? [P[i - 1], P[i]] : [P[i]] };
          put(P[i][0], P[i][1], run);
        } else run.pts.push(P[i]);
      }
    }
    if (ways) this.addWays(ways);
    this._syncSources(null);
  }

  /** Return true if (x, n) is on river water/low riverbank or under Margit híd, Lánchíd, Erzsébet híd, or Szabadság híd. */
  underBridgeOrWater(x, n) {
    const wa = this._waterAt || (typeof window !== "undefined" ? window.__trams?.waterAt : null);
    if (wa) {
      const g = this.demAt(x, n);
      if (!isFinite(g) || g < wa(n) + 2.5) return true;
    } else if (typeof window !== "undefined" && window.SIM?.state?.danube > 0) {
      const g = this.demAt(x, n);
      if (!isFinite(g) || g < window.SIM.state.danube + 2.5) return true;
    }
    for (const b of this.bridgeCorridors) {
      if (x < b.minX || x > b.maxX || n < b.minN || n > b.maxN) continue;
      for (const s of b.segs) if (sbSegDistSq(x, n, s[0], s[1], s[2], s[3]) <= b.r2) return true;
    }
    if (this.wayGrid.size) {
      const cx = Math.floor(x / SB_GRID), cn = Math.floor(n / SB_GRID);
      for (let dx = -1; dx <= 1; dx++) for (let dn = -1; dn <= 1; dn++) {
        const list = this.wayGrid.get((cx + dx) + "," + (cn + dn));
        if (!list) continue;
        for (const s of list) {
          if (!s.w.bridge || s.w.bridge === 3) continue;
          const lim = s.hw + 3.0;
          if (sbSegDistSq(x, n, s.ax, s.an, s.bx, s.bn) <= lim * lim) return true;
        }
      }
    }
    return false;
  }

  /** Return true if (x, n) is within minDist metres of any tram track centreline. */
  nearTramTrack(x, n, minDist = 3.5) {
    if (this._tramDist && this._tramDist(x, n) < minDist) return true;
    if (!this._tramSegs) this._syncTramGrid();
    const r2 = minDist * minDist, cx = Math.floor(x / SB_GRID), cn = Math.floor(n / SB_GRID);
    for (let dx = -1; dx <= 1; dx++) for (let dn = -1; dn <= 1; dn++) {
      const list = this._tramGrid.get((cx + dx) + "," + (cn + dn));
      if (!list) continue;
      for (const s of list) {
        if (sbSegDistSq(x, n, s[0], s[1], s[2], s[3]) < r2) return true;
      }
    }
    return false;
  }

  _indexTramPolys(polys) {
    if (!polys) return;
    for (const P of polys) {
      if (!P || P.length < 2) continue;
      for (let i = 0; i + 1 < P.length; i++) {
        const a = P[i], b = P[i + 1];
        const x0 = Math.floor(Math.min(a[0], b[0]) / SB_GRID), x1 = Math.floor(Math.max(a[0], b[0]) / SB_GRID);
        const n0 = Math.floor(Math.min(a[1], b[1]) / SB_GRID), n1 = Math.floor(Math.max(a[1], b[1]) / SB_GRID);
        const seg = [a[0], a[1], b[0], b[1]];
        for (let ix = x0; ix <= x1; ix++) for (let in_ = n0; in_ <= n1; in_++) {
          const k = ix + "," + in_;
          if (!this._tramGrid.has(k)) this._tramGrid.set(k, []);
          this._tramGrid.get(k).push(seg);
        }
        this._tramSegs++;
      }
    }
  }

  _syncTramGrid() {
    if (typeof window === "undefined") return;
    if (!this._tramRoutesSynced && window.__trams?.routes) {
      this._tramRoutesSynced = true;
      this._indexTramPolys(window.__trams.routes.map((r) => r.P));
    }
    const loaded = window.SIM?.city?.()?.loaded;
    if (loaded) {
      for (const [f, L] of loaded) {
        if (this._tramTilesSynced.has(f)) continue;
        this._tramTilesSynced.add(f);
        if (L?.meshes?.tramRails) this._indexTramPolys(L.meshes.tramRails);
      }
    }
  }

  /** Index road ways for procedural sidewalk furniture and cross-street clearance checks. */
  addWays(ways, freeFn = null) {
    if (!ways || !ways.length) return;
    const dirtyChunks = new Set();
    for (const w of ways) {
      if (!w || !w.pts || w.pts.length < 2 || this._seenWays.has(w)) continue;
      this._seenWays.add(w);
      const baseW = SB_ROAD_W[w.cls] ?? 5.5;
      const hw = (w.lanes ? Math.max(baseW, w.lanes * 3.25) : baseW) * 0.5;
      const P = w.pts;
      for (let i = 0; i + 1 < P.length; i++) {
        const a = P[i], b = P[i + 1], dx = b[0] - a[0], dn = b[1] - a[1], l2 = dx * dx + dn * dn;
        if (l2 < 1e-4) continue;
        const seg = { w, ax: a[0], an: a[1], bx: b[0], bn: b[1], dx, dn, l2, hw };
        const gx0 = Math.floor((Math.min(a[0], b[0]) - hw - 4) / SB_GRID), gx1 = Math.floor((Math.max(a[0], b[0]) + hw + 4) / SB_GRID);
        const gn0 = Math.floor((Math.min(a[1], b[1]) - hw - 4) / SB_GRID), gn1 = Math.floor((Math.max(a[1], b[1]) + hw + 4) / SB_GRID);
        for (let ix = gx0; ix <= gx1; ix++) for (let in_ = gn0; in_ <= gn1; in_++) {
          const gk = ix + "," + in_;
          if (!this.wayGrid.has(gk)) this.wayGrid.set(gk, []);
          this.wayGrid.get(gk).push(seg);
        }
        if (w.cls <= 4 && !w.bridge && !w.tunnel) {
          const cx0 = Math.floor((Math.min(a[0], b[0]) - 8) / SB_CHUNK), cx1 = Math.floor((Math.max(a[0], b[0]) + 8) / SB_CHUNK);
          const cn0 = Math.floor((Math.min(a[1], b[1]) - 8) / SB_CHUNK), cn1 = Math.floor((Math.max(a[1], b[1]) + 8) / SB_CHUNK);
          for (let kx = cx0; kx <= cx1; kx++) for (let kn = cn0; kn <= cn1; kn++) {
            const ck = kx + "," + kn;
            let list = this.wayChunks.get(ck);
            if (!list) { list = []; this.wayChunks.set(ck, list); }
            if (list[list.length - 1] !== w && !list.includes(w)) {
              list.push(w);
              dirtyChunks.add(ck);
            }
          }
        }
      }
    }
    if (dirtyChunks.size && freeFn) {
      for (const ck of dirtyChunks) {
        if (this.built.has(ck)) {
          const m = this.built.get(ck);
          if (m) freeFn(m);
          this.built.delete(ck);
        }
      }
    }
  }

  _syncSources(freeFn) {
    this._syncTramGrid();
    if (typeof window === "undefined" || !window.SIM) return;
    if (!this._simWaysSynced && window.SIM.roadWays) {
      this._simWaysSynced = true;
      this.addWays(window.SIM.roadWays, freeFn);
    }
    const loaded = window.SIM.city?.()?.loaded;
    if (loaded) {
      for (const [f, L] of loaded) {
        if (this._citySyncedTiles.has(f)) continue;
        this._citySyncedTiles.add(f);
        if (L?.meshes?.ways) this.addWays(L.meshes.ways, freeFn);
      }
    }
  }

  buildChunk(keyOrItems, maybeItems) {
    this._syncTramGrid();
    const hasKey = typeof keyOrItems === "string";
    const chunkKey = hasKey ? keyOrItems : null;
    if (chunkKey) this._dropChunkColliders(chunkKey);
    const items = (hasKey ? maybeItems : keyOrItems) || [];
    let targetKx = null, targetKn = null;
    if (hasKey) {
      const sp = chunkKey.split(",").map(Number);
      targetKx = sp[0]; targetKn = sp[1];
    }

    const V = new FBuf(), C = new FBuf(), demAt = this.demAt;
    const push = (q, c) => { V.push(q[0], q[1], -q[2]); C.push(c[0], c[1], c[2]); };
    const quad = (a, b, c, d, col) => { push(a, col); push(b, col); push(c, col); push(a, col); push(c, col); push(d, col); };
    // which way is the road from (x, n): the angle (as box's) of the side
    // facing it, or null
    const roadward = (x, n) => {
      for (const r of [4, 7, 11]) for (let a = 0; a < 8; a++) {
        const t = a * Math.PI / 4;
        if (this.isRoad(x + Math.cos(t) * r, n + Math.sin(t) * r)) return t;
      }
      return null;
    };
    // the pavement's height beside a road sits on the road's ridge; away from
    // roads (inside parks, meadows, hills), furniture must sit flush on the ground
    const base = (x, n) => {
      const rw = roadward(x, n);
      if (rw == null) return demAt(x, n);
      return Math.max(demAt(x, n), demAt(x + 3, n), demAt(x - 3, n), demAt(x, n + 3), demAt(x, n - 3)) + 0.22;
    };
    const sidewalkGround = (rx, rn, px, pn, cls, onCarriageway) => {
      const r = Math.max(
        demAt(rx, rn), demAt(px, pn),
        demAt(rx + 4, rn), demAt(rx - 4, rn), demAt(rx, rn + 4), demAt(rx, rn - 4)
      );
      return r + (onCarriageway ? 0.34 - cls * 0.012 : 0.26 - cls * 0.012);
    };
    // an upright box round (x, n) turned by ang (radians, from east toward
    // north), half sizes hu (along) and hv (across), from y0 to y1 over g
    const box = (x, n, g, ang, hu, hv, y0, y1, col, top) => {
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (u, v, h) => [x + c * u - s * v, g + h, n + s * u + c * v];
      const k = [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]];
      for (let i = 0; i < 4; i++) {
        const [u0, v0] = k[i], [u1, v1] = k[(i + 1) % 4];
        quad(P(u0, v0, y0), P(u1, v1, y0), P(u1, v1, y1), P(u0, v0, y1), col);
      }
      quad(P(-hu, -hv, y1), P(hu, -hv, y1), P(hu, hv, y1), P(-hu, hv, y1), top || col);
    };
    const uniqueRing = (P) => {
      if (P.length >= 2 && Math.hypot(P[P.length - 1][0] - P[0][0], P[P.length - 1][1] - P[0][1]) < 1e-4)
        return P.slice(0, P.length - 1);
      return P;
    };

    const platSegs = [], platPolys = [];
    for (const it of items) {
      if (it.t === "p") continue;
      const P = it.pts;
      if (it.kind === 4) {
        const U = uniqueRing(P);
        if (U.length < 3 || this.railDist(U[0][0], U[0][1]) < 30 || this.underBridgeOrWater(U[0][0], U[0][1])) continue;
        let cx = 0, cn = 0;
        for (const q of U) { cx += q[0]; cn += q[1]; }
        cx /= U.length; cn /= U.length;
        const top = base(cx, cn) + 0.22;
        if (isFinite(top)) platPolys.push({ pts: U, cx, cn, top });
      } else if (it.kind === 3) {
        for (let i = 0; i + 1 < P.length; i++) {
          const a = P[i], b = P[i + 1];
          const dx = b[0] - a[0], dn = b[1] - a[1], L = Math.hypot(dx, dn);
          if (L < 0.2 || L > 400) continue;
          const mx = (a[0] + b[0]) / 2, mn = (a[1] + b[1]) / 2;
          if (this.railDist(mx, mn) < 30 || this.underBridgeOrWater(mx, mn)) continue;
          const ya = base(a[0], a[1]) + 0.22, yb = base(b[0], b[1]) + 0.22;
          if (isFinite(ya) && isFinite(yb)) platSegs.push({ ax: a[0], an: a[1], bx: b[0], bn: b[1], ya, yb, dx, dn, L2: L * L });
        }
      }
    }
    const pointInPoly = (x, n, pts) => {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i][0], ni = pts[i][1], xj = pts[j][0], nj = pts[j][1];
        if ((ni > n) !== (nj > n) && x < (xj - xi) * (n - ni) / (nj - ni + 1e-12) + xi) inside = !inside;
      }
      return inside;
    };
    const platformTopAt = (x, n) => {
      for (const pl of platPolys) {
        if (pointInPoly(x, n, pl.pts)) return pl.top;
        const U = pl.pts;
        for (let i = 0; i < U.length; i++) {
          const a = U[i], b = U[(i + 1) % U.length], dx = b[0] - a[0], dn = b[1] - a[1], l2 = dx * dx + dn * dn;
          if (l2 < 1e-4) continue;
          const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (n - a[1]) * dn) / l2));
          if (Math.hypot(x - (a[0] + t * dx), n - (a[1] + t * dn)) <= 0.65) return pl.top;
        }
      }
      for (const s of platSegs) {
        const t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (n - s.an) * s.dn) / s.L2));
        if (Math.hypot(x - (s.ax + t * s.dx), n - (s.an + t * s.dn)) <= 1.55) return s.ya + (s.yb - s.ya) * t;
      }
      return null;
    };

    const totemPts = [];
    const nearTotem = (tx, tn, minR) => {
      const r2 = minR * minR;
      for (let i = 0; i < totemPts.length; i += 2) {
        const dx = totemPts[i] - tx, dn = totemPts[i + 1] - tn;
        if (dx * dx + dn * dn < r2) return true;
      }
      return false;
    };
    const addFutarTotem = (tx, tn, tg, tang) => {
      if (!isFinite(tg) || this.isRoad(tx, tn) || this.underBridgeOrWater(tx, tn) ||
        this.nearTramTrack(tx, tn, 3.5) || this.railDist(tx, tn) < 3.5) return false;
      totemPts.push(tx, tn);
      // 0.28 m x 0.14 m x 2.60 m BKK FUTAR burgundy column with glowing amber LED display & white crown
      box(tx, tn, tg, tang, 0.15, 0.08, 0.0, 0.12, SB_STEEL);
      box(tx, tn, tg, tang, 0.14, 0.07, 0.12, 2.44, SB_TOTEM, SB_STEEL);
      box(tx, tn, tg, tang, 0.125, 0.076, 1.86, 2.40, SB_TOTEM_BEZEL);
      box(tx, tn, tg, tang, 0.11, 0.080, 1.92, 2.34, SB_TOTEM_DISP);
      box(tx, tn, tg, tang, 0.145, 0.075, 2.44, 2.60, SB_TOTEM_HEAD, SB_TOTEM);
      return true;
    };

    // Fast spatial deduplication grid over all placed props in the chunk (x, n, radius, tag)
    const propGrid = new Map();
    const nearProp = (x, n, radius, tagFilter = null) => {
      const cx = Math.floor(x / SB_PROP_CELL), cn = Math.floor(n / SB_PROP_CELL);
      const rCells = Math.ceil((radius + 4) / SB_PROP_CELL);
      for (let dx = -rCells; dx <= rCells; dx++) for (let dn = -rCells; dn <= rCells; dn++) {
        const cell = propGrid.get((cx + dx) + "," + (cn + dn));
        if (!cell) continue;
        for (const q of cell) {
          if (tagFilter !== null && q[3] !== tagFilter) continue;
          const req = Math.max(radius, q[2]);
          const ex = q[0] - x, en = q[1] - n;
          if (ex * ex + en * en < req * req) return true;
        }
      }
      return false;
    };
    const recordProp = (x, n, radius, tag = 0) => {
      const k = Math.floor(x / SB_PROP_CELL) + "," + Math.floor(n / SB_PROP_CELL);
      if (!propGrid.has(k)) propGrid.set(k, []);
      propGrid.get(k).push([x, n, radius, tag]);
    };
    const regCol = (x, n, y, ang, r, h, kind, hard = false) => {
      if (!chunkKey) return;
      const obj = { x, n, y, ang, r, h, kind, hard, knocked: false, chunk: chunkKey };
      const gk = Math.floor(x / 20) + "," + Math.floor(n / 20);
      if (!this.propColliders.has(gk)) this.propColliders.set(gk, []);
      this.propColliders.get(gk).push(obj);
      if (!this.propChunks.has(chunkKey)) this.propChunks.set(chunkKey, []);
      this.propChunks.get(chunkKey).push([gk, obj]);
    };

    const addLitterBin = (x, n, g, ang, orangeHood) => {
      const hood = orangeHood ? SB_BIN_ORANGE : SB_STEEL;
      const body = orangeHood ? SB_BIN_ORANGE : SB_BIN;
      box(x, n, g, ang, 0.035, 0.035, 0, 0.98, SB_STEEL);
      box(x, n, g, ang, 0.19, 0.19, 0.36, 0.88, body, hood);
      box(x, n, g, ang + Math.PI / 4, 0.19, 0.19, 0.36, 0.88, body, hood);
      box(x, n, g, ang, 0.21, 0.21, 0.88, 0.94, hood);
      box(x, n, g, ang + Math.PI / 4, 0.21, 0.21, 0.88, 0.94, hood);
    };

    for (const it of items) {
      if (it.t === "p") {
        const { kind, x, n } = it;
        if (kind <= 2 && this.isRoad(x, n)) continue;           // not in the carriageway
        if (this.underBridgeOrWater(x, n)) continue;            // never under river bridges or on water
        if (this.nearTramTrack(x, n, 3.5) || this.railDist(x, n) < 3.5) continue;
        // Deduplicate crowded props/shelters within 2.6 m so benches & bins never stack
        if (nearProp(x, n, 2.6)) continue;
        const pt = kind >= 3 ? platformTopAt(x, n) : null;
        const g = pt !== null ? pt : base(x, n);
        if (!isFinite(g)) continue;
        recordProp(x, n, kind >= 3 ? 3.8 : 2.6, kind === 0 ? 1 : 2);
        const h = sbHash(x, n);
        if (kind === 0) {                                       // Authentic Budapest cast-iron/green/orange cylindrical litter bin
          addLitterBin(x, n, g, h * Math.PI, h > 0.65);
          regCol(x, n, g, h * Math.PI, 0.35, 0.95, "bin", false);
        } else if (kind === 1) {                                // Budapest park/sidewalk bench with cast-iron frame & contoured slats
          const ang = it.ang >= 0 ? Math.PI / 2 - it.ang * Math.PI / 180 : h * Math.PI;
          regCol(x, n, g, ang, 0.72, 0.85, "bench", false);
          const c = Math.cos(ang), s = Math.sin(ang);
          for (const u of [-0.72, 0.72]) {
            box(x + c * u, n + s * u, g, ang, 0.04, 0.24, 0.0, 0.44, SB_STEEL);
            box(x + c * u - s * 0.20, n + s * u + c * 0.20, g, ang, 0.04, 0.04, 0.42, 0.86, SB_STEEL);
            box(x + c * u, n + s * u, g, ang, 0.045, 0.24, 0.58, 0.62, SB_STEEL);
          }
          box(x - s * 0.08, n + c * 0.08, g, ang, 0.88, 0.10, 0.42, 0.47, SB_WOOD);
          box(x + s * 0.08, n - c * 0.08, g, ang, 0.88, 0.10, 0.42, 0.47, SB_WOOD);
          box(x - s * 0.20, n + c * 0.20, g, ang, 0.88, 0.035, 0.54, 0.68, SB_WOOD);
          box(x - s * 0.22, n + c * 0.22, g, ang, 0.88, 0.035, 0.72, 0.85, SB_WOOD);
        } else if (kind === 2) {                                // three recycling bins
          const ang = h * Math.PI;
          for (let j = 0; j < 3; j++) {
            const bx = x + Math.cos(ang) * (j - 1) * 1.6, bn = n + Math.sin(ang) * (j - 1) * 1.6;
            if (this.isRoad(bx, bn) || this.underBridgeOrWater(bx, bn) || this.nearTramTrack(bx, bn, 3.5)) continue;
            box(bx, bn, g, ang, 0.7, 0.7, 0, 1.5, SB_RECYCLE[j]);
          }
        } else if (kind === 3 || kind === 4) {                  // a stop sign: pole, timetable & BKK FUTÁR totem
          box(x, n, g, 0, 0.04, 0.04, 0, 2.9, SB_STEEL);
          const t = roadward(x, n), ang = t == null ? 0 : t;
          box(x, n, g, ang, 0.30, 0.02, 2.2, 2.85, kind === 4 ? SB_TRAMSIGN : SB_BKK, SB_WHITE);
          box(x, n, g, ang, 0.065, 0.065, 1.15, 1.72, SB_TOTEM_HEAD, SB_STEEL);
          if ((kind === 3 || pt !== null) && !nearTotem(x, n, 8.0)) {
            const pAng = ang + Math.PI / 2, pc = Math.cos(pAng), ps = Math.sin(pAng);
            for (const sgn of [1, -1]) {
              const tx = x + pc * 0.85 * sgn, tn = n + ps * 0.85 * sgn;
              const tpt = platformTopAt(tx, tn);
              if (addFutarTotem(tx, tn, tpt !== null ? tpt : base(tx, tn), pAng)) break;
            }
          }
        } else if (kind === 5) {                                // BKK glass & steel passenger shelter
          const L = it.len > 1.5 ? Math.min(it.len, 14) : 4.2, W = it.wid > 0.8 ? Math.min(it.wid, 3) : 1.55;
          let ang, t = roadward(x, n);
          if (it.ang >= 0) {
            ang = Math.PI / 2 - it.ang * Math.PI / 180;
            if (t != null && Math.cos(t - (ang + Math.PI / 2)) < 0) ang += Math.PI;
          } else ang = t == null ? h * Math.PI : t - Math.PI / 2;
          regCol(x, n, g, ang, Math.min(2.4, Math.max(L, W) * 0.42), 2.5, "shelter", true);
          const c = Math.cos(ang), s = Math.sin(ang), hu = L / 2, hv = W / 2;
          const P = (u, v, y) => [x + c * u - s * v, g + y, n + s * u + c * v];
          quad(P(-hu, -hv, 0.12), P(hu, -hv, 0.12), P(hu, -hv, 2.32), P(-hu, -hv, 2.32), SB_GLASS);
          quad(P(-hu, -hv + 0.02, 0.92), P(hu, -hv + 0.02, 0.92), P(hu, -hv + 0.02, 1.04), P(-hu, -hv + 0.02, 1.04), SB_STEEL);
          for (const su of [-1, 1]) quad(P(su * hu, -hv, 0.12), P(su * hu, hv * 0.35, 0.12), P(su * hu, hv * 0.35, 2.32), P(su * hu, -hv, 2.32), SB_GLASS);
          const nBay = Math.max(2, Math.round(L / 1.35));
          for (let bi = 0; bi <= nBay; bi++) {
            const u = -hu + (2 * hu * bi) / nBay;
            box(x + c * u - s * (-hv), n + s * u + c * (-hv), g, ang, 0.032, 0.035, 0, 2.38, SB_STEEL);
          }
          for (const su of [-1, 1])
            box(x + c * su * hu - s * (hv * 0.35), n + s * su * hu + c * (hv * 0.35), g, ang, 0.035, 0.035, 0, 2.38, SB_STEEL);
          box(x, n, g, ang, hu + 0.22, hv + 0.26, 2.38, 2.48, SB_ROOF, SB_STEEL);
          box(x + s * (hv - 0.36), n - c * (hv - 0.36), g, ang, hu * 0.68, 0.20, 0.42, 0.47, SB_WOOD);
          box(x - c * (hu * 0.45) + s * (hv - 0.05), n - s * (hu * 0.45) - c * (hv - 0.05), g, ang, 0.36, 0.03, 1.08, 1.88, [0.92, 0.78, 0.20], SB_STEEL);
          box(x + c * (hu - 0.25) - s * hv * 0.65, n + s * (hu - 0.25) + c * hv * 0.65, g, ang, 0.03, 0.35, 2.48, 2.85, SB_BKK, SB_WHITE);
          if (!nearTotem(x, n, 7.0)) {
            for (const su of [1, -1]) {
              const uOff = su * (hu + 0.72), vOff = hv * 0.25;
              const tx = x + c * uOff - s * vOff, tn = n + s * uOff + c * vOff;
              const tpt = platformTopAt(tx, tn);
              if (addFutarTotem(tx, tn, tpt !== null ? tpt : base(tx, tn), ang)) break;
            }
          }
        }
        continue;
      }
      const P = it.pts;
      if (it.kind === 4) {                                      // raised stop platform polygon with light stone kerb & tactile edge
        const U = uniqueRing(P);
        if (U.length < 3 || this.railDist(U[0][0], U[0][1]) < 30 || this.underBridgeOrWater(U[0][0], U[0][1])) continue;
        let cx = 0, cn = 0, area2 = 0, minRad = Infinity;
        for (let i = 0; i < U.length; i++) {
          const a = U[i], b = U[(i + 1) % U.length];
          cx += a[0]; cn += a[1];
          area2 += a[0] * b[1] - b[0] * a[1];
        }
        cx /= U.length; cn /= U.length;
        if (this.underBridgeOrWater(cx, cn)) continue;
        for (const q of U) minRad = Math.min(minRad, Math.hypot(q[0] - cx, q[1] - cn));
        const top = base(cx, cn) + 0.22;
        if (!isFinite(top)) continue;
        const n = U.length, sgn = area2 >= 0 ? 1 : -1;
        const edgeIn = new Array(n);
        for (let i = 0; i < n; i++) {
          const a = U[i], b = U[(i + 1) % n], dx = b[0] - a[0], dn = b[1] - a[1], l = Math.hypot(dx, dn) || 1;
          edgeIn[i] = [-sgn * dn / l, sgn * dx / l];
        }
        const inset = (dist) => U.map((p, i) => {
          const e0 = edgeIn[(i + n - 1) % n], e1 = edgeIn[i];
          let bx = e0[0] + e1[0], bn = e0[1] + e1[1];
          const bl = Math.hypot(bx, bn);
          if (bl < 1e-4) { bx = e1[0]; bn = e1[1]; } else { bx /= bl; bn /= bl; }
          const sc = Math.min(1.8, 1 / Math.max(0.55, bx * e1[0] + bn * e1[1]));
          return [p[0] + bx * dist * sc, p[1] + bn * dist * sc];
        });
        const useTactile = minRad > 0.85;
        const K = inset(useTactile ? 0.18 : Math.min(0.14, minRad * 0.35));
        const T = useTactile ? inset(0.34) : K;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n, a = U[i], b = U[j];
          quad([a[0], demAt(a[0], a[1]) - 0.3, a[1]], [b[0], demAt(b[0], b[1]) - 0.3, b[1]], [b[0], top, b[1]], [a[0], top, a[1]], SB_KERB_LIGHT);
          quad([a[0], top, a[1]], [b[0], top, b[1]], [K[j][0], top, K[j][1]], [K[i][0], top, K[i][1]], SB_KERB_LIGHT);
          if (useTactile)
            quad([K[i][0], top, K[i][1]], [K[j][0], top, K[j][1]], [T[j][0], top, T[j][1]], [T[i][0], top, T[i][1]], SB_TACTILE);
          quad([cx, top, cn], [cx, top, cn], [T[i][0], top, T[i][1]], [T[j][0], top, T[j][1]], SB_PLAT);
        }
        continue;
      }
      for (let i = 0; i + 1 < P.length; i++) {
        const a = P[i], b = P[i + 1];
        const dx = b[0] - a[0], dn = b[1] - a[1], L = Math.hypot(dx, dn);
        if (L < 0.2 || L > 400) continue;
        const mx = (a[0] + b[0]) / 2, mn = (a[1] + b[1]) / 2;
        if (this.underBridgeOrWater(mx, mn) || this.underBridgeOrWater(a[0], a[1]) || this.underBridgeOrWater(b[0], b[1])) continue;
        const ga = demAt(a[0], a[1]), gb = demAt(b[0], b[1]);
        if (!isFinite(ga) || !isFinite(gb)) continue;
        if ((it.kind === 0 || it.kind === 1) && Math.abs(gb - ga) / L > 0.22) continue;
        const nx = -dn / L, nn = dx / L;
        const Q = (p, g, o, y) => [p[0] + nx * o, g + y, p[1] + nn * o];
        if (it.kind === 0) {                                    // street-side property fence: stone plinth + pillars + wrought-iron pickets & finials
          if (roadward(a[0], a[1]) == null && roadward(b[0], b[1]) == null) continue;
          const ux = dx / L, un = dn / L, ang = Math.atan2(un, ux);
          // Stone/stucco base plinth + limestone coping
          quad(Q(a, ga, -0.08, -0.3), Q(b, gb, -0.08, -0.3), Q(b, gb, -0.08, 0.34), Q(a, ga, -0.08, 0.34), SB_PLINTH);
          quad(Q(b, gb, 0.08, -0.3), Q(a, ga, 0.08, -0.3), Q(a, ga, 0.08, 0.34), Q(b, gb, 0.08, 0.34), SB_PLINTH);
          quad(Q(a, ga, -0.10, 0.34), Q(b, gb, -0.10, 0.34), Q(b, gb, 0.10, 0.34), Q(a, ga, 0.10, 0.34), SB_PLINTH_CAP);
          // Wrought-iron bottom & top horizontal rails (double-sided thin strips)
          for (const [y0, y1] of [[0.44, 0.49], [1.14, 1.19]]) {
            quad(Q(a, ga, -0.016, y0), Q(b, gb, -0.016, y0), Q(b, gb, -0.016, y1), Q(a, ga, -0.016, y1), SB_IRON);
            quad(Q(b, gb, 0.016, y0), Q(a, ga, 0.016, y0), Q(a, ga, 0.016, y1), Q(b, gb, 0.016, y1), SB_IRON);
          }
          // Spaced masonry pillars (plus occasional pedestrian gate piers)
          const hasGate = L >= 5.2 && sbHash(a[0], a[1]) > 0.72;
          const gateMid = L * 0.5;
          const nBay = Math.max(1, Math.min(30, Math.round(L / 3.4)));
          const pillarTs = [];
          for (let k = 0; k <= nBay; k++) {
            const t = (L * k) / nBay;
            if (k === 0 && i > 0) continue;
            if (hasGate && Math.abs(t - gateMid) < 0.85) continue;
            pillarTs.push(t);
          }
          if (hasGate) pillarTs.push(gateMid - 0.72, gateMid + 0.72);
          for (const t of pillarTs) {
            const f = t / L, px = a[0] + dx * f, pn = a[1] + dn * f, g = ga + (gb - ga) * f;
            const isGatePier = hasGate && Math.abs(Math.abs(t - gateMid) - 0.72) < 0.05;
            const ph = isGatePier ? 1.48 : 1.32;
            box(px, pn, g, ang, 0.13, 0.13, -0.25, ph, SB_PLINTH, SB_PLINTH_CAP);
            box(px, pn, g, ang, 0.16, 0.16, ph, ph + 0.08, SB_PLINTH_CAP);
          }
          // Wrought-iron vertical pickets + spearhead finials
          const picketStep = 0.32;
          for (let t = 0.24; t < L - 0.20; t += picketStep) {
            if (pillarTs.some(pt => Math.abs(pt - t) < 0.17)) continue;
            const f = t / L, px = a[0] + dx * f, pn = a[1] + dn * f, g = ga + (gb - ga) * f;
            const inGate = hasGate && Math.abs(t - gateMid) < 0.65;
            const topY = inGate ? 1.38 - Math.abs(t - gateMid) * 0.12 : 1.28;
            const tipY = topY + 0.10;
            const p0x = px - ux * 0.014, p0n = pn - un * 0.014;
            const p1x = px + ux * 0.014, p1n = pn + un * 0.014;
            const f0x = px - ux * 0.022, f0n = pn - un * 0.022;
            const f1x = px + ux * 0.022, f1n = pn + un * 0.022;
            for (const o of [-0.014, 0.014]) {
              const ox = nx * o, on = nn * o;
              const q0 = [p0x + ox, g + 0.34, p0n + on], q1 = [p1x + ox, g + 0.34, p1n + on];
              const q2 = [p1x + ox, g + topY, p1n + on], q3 = [p0x + ox, g + topY, p0n + on];
              if (o < 0) quad(q0, q1, q2, q3, SB_IRON); else quad(q1, q0, q3, q2, SB_IRON);
              const t0 = [f0x + ox, g + topY, f0n + on], t1 = [f1x + ox, g + topY, f1n + on], t2 = [px + ox, g + tipY, pn + on];
              if (o < 0) { push(t0, SB_IRON); push(t1, SB_IRON); push(t2, SB_IRON); }
              else { push(t1, SB_IRON); push(t0, SB_IRON); push(t2, SB_IRON); }
            }
          }
        } else if (it.kind === 1) {                             // double-sided hedge with outward normals
          const hTop = (roadward(a[0], a[1]) == null && roadward(b[0], b[1]) == null) ? 0.55 : 0.75;
          quad(Q(a, ga, -0.35, -0.3), Q(b, gb, -0.35, -0.3), Q(b, gb, -0.35, hTop), Q(a, ga, -0.35, hTop), SB_HEDGE);
          quad(Q(b, gb, 0.35, -0.3), Q(a, ga, 0.35, -0.3), Q(a, ga, 0.35, hTop), Q(b, gb, 0.35, hTop), SB_HEDGE);
          quad(Q(a, ga, -0.35, hTop), Q(b, gb, -0.35, hTop), Q(b, gb, 0.35, hTop), Q(a, ga, 0.35, hTop), SB_HEDGE_TOP);
        } else if (it.kind === 2) {                             // guard rail on short posts
          quad(Q(a, ga, 0, 0.45), Q(b, gb, 0, 0.45), Q(b, gb, 0, 0.75), Q(a, ga, 0, 0.75), SB_RAIL);
          for (let t = 0; t < L; t += 4) {
            const px = a[0] + dx / L * t, pn = a[1] + dn / L * t, g = ga + (gb - ga) * t / L;
            box(px, pn, g, 0, 0.06, 0.06, -0.2, 0.7, SB_STEEL);
          }
        } else if (it.kind === 3) {                             // raised stop platform strip (2.4 m wide) with stone kerbs & tactile edges
          if (this.railDist(mx, mn) < 30) continue;
          const ya = base(a[0], a[1]) + 0.22, yb = base(b[0], b[1]) + 0.22;
          quad(Q(a, ya, -1.20, 0), Q(b, yb, -1.20, 0), Q(b, yb, -1.04, 0), Q(a, ya, -1.04, 0), SB_KERB_LIGHT);
          quad(Q(a, ya, -1.04, 0), Q(b, yb, -1.04, 0), Q(b, yb, -0.88, 0), Q(a, ya, -0.88, 0), SB_TACTILE);
          quad(Q(a, ya, -0.88, 0), Q(b, yb, -0.88, 0), Q(b, yb, 0.88, 0), Q(a, ya, 0.88, 0), SB_PLAT);
          quad(Q(a, ya, 0.88, 0), Q(b, yb, 0.88, 0), Q(b, yb, 1.04, 0), Q(a, ya, 1.04, 0), SB_TACTILE);
          quad(Q(a, ya, 1.04, 0), Q(b, yb, 1.04, 0), Q(b, yb, 1.20, 0), Q(a, ya, 1.20, 0), SB_KERB_LIGHT);
          for (const o of [-1.20, 1.20]) quad(Q(a, ga - 0.3, o, 0), Q(b, gb - 0.3, o, 0), Q(b, yb, o, 0), Q(a, ya, o, 0), SB_KERB_LIGHT);
          if (i === 0) quad(Q(a, ga - 0.3, -1.20, 0), Q(a, ga - 0.3, 1.20, 0), Q(a, ya, 1.20, 0), Q(a, ya, -1.20, 0), SB_KERB_LIGHT);
          if (i + 2 === P.length) quad(Q(b, gb - 0.3, -1.20, 0), Q(b, gb - 0.3, 1.20, 0), Q(b, yb, 1.20, 0), Q(b, yb, -1.20, 0), SB_KERB_LIGHT);
        }
      }
    }

    // Procedural Budapest sidewalk furniture along urban streets (cls <= 4, !bridge, within Budapest)
    const solids = typeof window !== "undefined" ? window.SIM?.solids : null;
    const coverAtFn = typeof window !== "undefined" ? window.SIM?.coverAt : null;
    const otherRoadHit = (px, pn, selfWay, margin) => {
      const cx = Math.floor(px / SB_GRID), cn = Math.floor(pn / SB_GRID);
      for (let dx = -1; dx <= 1; dx++) for (let dn = -1; dn <= 1; dn++) {
        const list = this.wayGrid.get((cx + dx) + "," + (cn + dn));
        if (!list) continue;
        for (const s of list) {
          if (s.w === selfWay) continue;
          const lim = s.hw + margin;
          if (sbSegDistSq(px, pn, s.ax, s.an, s.bx, s.bn) < lim * lim) return true;
        }
      }
      return false;
    };

    const tryPlaceSidewalk = (w, hw, rx, rn, nx, nn, sgn, off, minDup, roadMargin, bulkyMedianCheck, onCarriageway = false) => {
      const px = rx + nx * sgn * off, pn = rn + nn * sgn * off;
      if (pn < this.budapestMinN || pn > this.budapestMaxN) return null;
      if (hasKey && (Math.floor(px / SB_CHUNK) !== targetKx || Math.floor(pn / SB_CHUNK) !== targetKn)) return null;
      if (this.underBridgeOrWater(px, pn) || platformTopAt(px, pn) !== null) return null;
      if (this.railDist(px, pn) <= 18 || this.nearTramTrack(px, pn, 4.2)) return null;
      // main.js onRoadCarriageway adds ~1.1 m padding outside hw; probe just beyond hw + 1.25 m for curb props
      const probeOff = Math.max(off, hw + 1.28);
      if (this.isRoad(rx + nx * sgn * probeOff, rn + nn * sgn * probeOff)) return null;
      if (otherRoadHit(px, pn, w, roadMargin)) return null;
      if (bulkyMedianCheck && otherRoadHit(rx + nx * sgn * (hw + 6.0), rn + nn * sgn * (hw + 6.0), w, 0.5)) return null;
      if (nearProp(px, pn, minDup)) return null;
      const g = sidewalkGround(rx, rn, px, pn, w.cls, onCarriageway);
      if (!isFinite(g) || Math.abs(demAt(rx, rn) - demAt(px, pn)) > 1.8) return null;
      if (solids && solids.at?.(px, g + 0.85, pn)) return null;
      return { px, pn, g };
    };

    const addBollard = (px, pn, g, ang) => {
      box(px, pn, g, ang, 0.04, 0.04, -0.04, 0.80, SB_BOLLARD, SB_BOLLARD_CAP);
      box(px, pn, g, ang, 0.055, 0.055, 0.65, 0.71, SB_BOLLARD_CAP);
      box(px, pn, g, ang, 0.030, 0.030, 0.80, 0.82, SB_BOLLARD_CAP);
    };

    const addParkedCar = (px, pn, g, ang, h) => {
      const col = SB_CAR_COLS[Math.floor(h * 97) % SB_CAR_COLS.length];
      const kind = Math.floor((h * 31) % 3); // 0: sedan, 1: hatchback, 2: compact van
      const hu = kind === 0 ? 2.17 : kind === 1 ? 1.92 : 2.32;
      const hv = kind === 2 ? 0.90 : 0.86;
      const cabStart = kind === 0 ? -1.12 : kind === 1 ? -1.62 : -2.05;
      const cabEnd = kind === 0 ? 0.72 : kind === 1 ? 0.62 : 0.78;
      const cabTop = kind === 2 ? 1.66 : 1.38;
      const belt = kind === 2 ? 0.78 : 0.72;
      const c = Math.cos(ang), s = Math.sin(ang);
      const wx = hu * 0.60, wy = hv - 0.10;
      for (const su of [-1, 1]) for (const sv of [-1, 1]) {
        const tx = px + c * su * wx - s * sv * wy, tn = pn + s * su * wx + c * sv * wy;
        box(tx, tn, g, ang, 0.28, 0.11, 0.0, 0.52, SB_CAR_TIRE);
        box(tx - s * sv * 0.02, tn + c * sv * 0.02, g, ang, 0.16, 0.105, 0.14, 0.38, SB_KERB_LIGHT);
      }
      // Bumpers, lower chassis, greenhouse & roof cap
      box(px, pn, g, ang, hu + 0.04, hv * 0.96, 0.16, 0.34, SB_CAR_TIRE);
      box(px + c * (hu + 0.03), pn + s * (hu + 0.03), g, ang, 0.03, hv * 0.78, 0.42, 0.54, SB_WHITE);
      box(px - c * (hu + 0.03), pn - s * (hu + 0.03), g, ang, 0.03, hv * 0.78, 0.44, 0.56, [0.58, 0.14, 0.12]);
      box(px, pn, g, ang, hu, hv, 0.22, belt, col);
      const cabMid = (cabStart + cabEnd) * 0.5, cabHu = (cabEnd - cabStart) * 0.5;
      const cx = px + c * cabMid, cn = pn + s * cabMid;
      box(cx, cn, g, ang, cabHu, hv * 0.84, belt, cabTop - 0.06, SB_CAR_GLASS);
      box(cx, cn, g, ang, cabHu * 0.92, hv * 0.85, cabTop - 0.06, cabTop, col);
      for (const su of [-0.90, 0.08, 0.88])
        box(cx + c * cabHu * su, cn + s * cabHu * su, g, ang, 0.05, hv * 0.85, belt, cabTop - 0.04, col);
    };

    const addBikeRack = (px, pn, g, ang, h) => {
      const c = Math.cos(ang), s = Math.sin(ang);
      for (const u of [-0.78, 0, 0.78]) {
        const rx = px + c * u, rn = pn + s * u;
        for (const v of [-0.28, 0.28])
          box(rx - s * v, rn + c * v, g, ang, 0.025, 0.025, 0, 0.76, SB_STEEL);
        box(rx, rn, g, ang, 0.025, 0.30, 0.72, 0.77, SB_STEEL);
      }
      for (let bi = 0; bi < 2; bi++) {
        const u = (bi === 0 ? -0.39 : 0.39);
        const bAng = ang + Math.PI / 2 + (bi === 0 ? 0.08 : -0.10);
        const bc = Math.cos(bAng), bs = Math.sin(bAng);
        const bx = px + c * u, bn = pn + s * u;
        const bCol = SB_BIKE_COLS[(Math.floor(h * 53) + bi) % SB_BIKE_COLS.length];
        for (const wOff of [-0.48, 0.48])
          box(bx + bc * wOff, bn + bs * wOff, g, bAng, 0.30, 0.03, 0.0, 0.60, SB_CAR_TIRE);
        box(bx, bn, g, bAng, 0.46, 0.025, 0.56, 0.64, bCol);
        box(bx - bc * 0.15, bn - bs * 0.15, g, bAng, 0.03, 0.03, 0.30, 0.86, bCol);
        box(bx - bc * 0.15, bn - bs * 0.15, g, bAng, 0.09, 0.045, 0.86, 0.91, SB_CAR_TIRE);
        box(bx + bc * 0.40, bn + bs * 0.40, g, bAng, 0.03, 0.03, 0.30, 0.92, bCol);
        box(bx + bc * 0.40, bn + bs * 0.40, g, bAng, 0.03, 0.22, 0.90, 0.95, SB_STEEL);
      }
    };

    const addCitylight = (px, pn, g, ang, h) => {
      const idx = Math.floor(h * 41) % SB_CITYLIGHT_BG.length;
      box(px, pn, g, ang, 0.32, 0.10, 0.0, 0.38, SB_BOLLARD);
      box(px, pn, g, ang, 0.64, 0.08, 0.38, 2.28, SB_BOLLARD, SB_BOLLARD_CAP);
      box(px, pn, g, ang, 0.58, 0.086, 0.42, 2.24, SB_CITYLIGHT_BG[idx]);
      box(px, pn, g, ang, 0.48, 0.090, 1.50, 1.88, SB_CITYLIGHT_ACC[idx]);
      box(px, pn, g, ang, 0.66, 0.09, 2.24, 2.34, SB_BOLLARD_CAP);
    };

    const addUtilityPole = (px, pn, g, ang, h) => {
      const col = h > 0.45 ? SB_POLE_CONC : SB_POLE_WOOD;
      box(px, pn, g, ang, 0.055, 0.055, -0.15, 7.40, col);
      box(px, pn, g, ang, 0.05, 0.55, 6.95, 7.06, SB_STEEL);
      for (const v of [-0.45, -0.15, 0.15, 0.45]) {
        const s = Math.sin(ang), c = Math.cos(ang);
        box(px - s * v, pn + c * v, g, ang, 0.025, 0.025, 7.06, 7.18, SB_WHITE);
      }
    };

    const addPedestrian = (px, pn, g, yaw, h) => {
      const coat = SB_COAT_COLS[Math.floor(h * 71) % SB_COAT_COLS.length];
      const trs = SB_TROUSER_COLS[Math.floor(h * 43) % SB_TROUSER_COLS.length];
      const skin = SB_SKIN_COLS[Math.floor(h * 19) % SB_SKIN_COLS.length];
      const hair = SB_HAIR_COLS[Math.floor(h * 37) % SB_HAIR_COLS.length];
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const stride = (h - 0.5) * 0.16;
      // Legs in stride
      box(px + c * stride - s * 0.09, pn + s * stride + c * 0.09, g, yaw, 0.06, 0.06, 0.0, 0.80, trs, SB_CAR_TIRE);
      box(px - c * stride + s * 0.09, pn - s * stride - c * 0.09, g, yaw, 0.06, 0.06, 0.0, 0.80, trs, SB_CAR_TIRE);
      box(px + c * stride - s * 0.09, pn + s * stride + c * 0.09, g, yaw, 0.08, 0.065, 0.0, 0.09, SB_CAR_TIRE);
      box(px - c * stride + s * 0.09, pn - s * stride - c * 0.09, g, yaw, 0.08, 0.065, 0.0, 0.09, SB_CAR_TIRE);
      // Torso (0.45 m shoulder span) & arms
      box(px, pn, g, yaw, 0.11, 0.18, 0.78, 1.44, coat);
      box(px - c * stride * 0.7 - s * 0.20, pn - s * stride * 0.7 + c * 0.20, g, yaw, 0.055, 0.045, 0.80, 1.40, coat, skin);
      box(px + c * stride * 0.7 + s * 0.20, pn + s * stride * 0.7 - c * 0.20, g, yaw, 0.055, 0.045, 0.80, 1.40, coat, skin);
      // Head (1.44..1.72 m)
      box(px, pn, g, yaw, 0.09, 0.09, 1.46, 1.65, skin);
      box(px, pn, g, yaw, 0.095, 0.095, 1.64, 1.72, hair);
    };

    const addCafeTerrace = (px, pn, g, ang, h) => {
      const c = Math.cos(ang), s = Math.sin(ang);
      const style = Math.floor(h * 17) % 4;
      const umbCol = SB_UMBRELLA_COLS[Math.floor(h * 67) % SB_UMBRELLA_COLS.length];
      const trimCol = umbCol[0] > 0.8 ? [0.54, 0.14, 0.18] : SB_WHITE;
      const chairCols = [SB_UMBRELLA_COLS[4], SB_UMBRELLA_COLS[2], SB_BIKE_COLS[2], [0.80, 0.62, 0.28]];

      // Style-specific patio deck plinth (timber vs stone-rimmed cukrászda vs dark wood)
      if (style === 1) {
        box(px, pn, g, ang, 1.98, 0.96, -0.02, 0.045, SB_KERB_LIGHT, [0.76, 0.72, 0.64]);
        box(px, pn, g, ang, 1.84, 0.84, 0.04, 0.06, [0.70, 0.66, 0.58], [0.78, 0.74, 0.66]);
      } else if (style === 2) {
        box(px, pn, g, ang, 1.96, 0.94, -0.02, 0.055, [0.30, 0.21, 0.14], [0.38, 0.27, 0.18]);
      } else {
        box(px, pn, g, ang, 1.92, 0.92, -0.02, 0.055, [0.46, 0.34, 0.22], [0.56, 0.42, 0.28]);
      }
      const gDeck = g + 0.058;

      const drawChair = (cx, cn, yaw, seatCol, backCol, isTall = false) => {
        const chC = Math.cos(yaw), chS = Math.sin(yaw);
        const hSeat = isTall ? 0.68 : 0.44;
        const hBack = isTall ? 0.96 : 0.84;
        for (const lx of [-0.14, 0.14]) for (const lv of [-0.14, 0.14]) {
          box(cx + chC * lx - chS * lv, cn + chS * lx + chC * lv, gDeck, yaw, 0.02, 0.02, 0.0, hSeat, SB_IRON);
        }
        box(cx, cn, gDeck, yaw, 0.17, 0.17, hSeat - 0.02, hSeat + 0.02, seatCol);
        box(cx - chC * 0.15, cn - chS * 0.15, gDeck, yaw, 0.024, 0.17, hSeat + 0.02, hBack, backCol);
      };

      const drawUmbrella = (ux, un, col, trim) => {
        box(ux, un, gDeck, ang, 0.09, 0.09, 0.0, 0.08, SB_IRON);
        box(ux, un, gDeck, ang, 0.032, 0.032, 0.05, 2.28, SB_IRON);
        box(ux, un, gDeck, ang, 0.96, 0.96, 2.02, 2.12, trim, col);
        box(ux, un, gDeck, ang, 0.72, 0.72, 2.12, 2.24, col);
        box(ux, un, gDeck, ang, 0.36, 0.36, 2.24, 2.32, col);
      };

      if (style === 0) {
        // Style 0: Classic Viennese Bistro (parasol + 2 warm-oak tables + ceramic cups + 4 dark chairs)
        drawUmbrella(px, pn, umbCol, trimCol);
        for (const uOff of [-1.05, 1.05]) {
          const tx = px + c * uOff, tn = pn + s * uOff;
          box(tx, tn, gDeck, ang, 0.16, 0.16, 0.0, 0.04, SB_IRON);
          box(tx, tn, gDeck, ang, 0.035, 0.035, 0.04, 0.71, SB_IRON);
          box(tx, tn, gDeck, ang, 0.34, 0.34, 0.71, 0.76, SB_TABLE_WOOD);
          box(tx + c * 0.10, tn + s * 0.10, gDeck, ang, 0.045, 0.045, 0.76, 0.83, SB_WHITE);
          box(tx - c * 0.10, tn - s * 0.10, gDeck, ang, 0.045, 0.045, 0.76, 0.83, SB_WHITE);
          for (const chU of [-0.52, 0.52]) {
            drawChair(tx + c * chU, tn + s * chU, ang + (chU > 0 ? Math.PI : 0), SB_TABLE_WOOD, SB_IRON);
          }
        }
      } else if (style === 1) {
        // Style 1: Marble Cukrászda / Andrássy Terrace (white-marble gold-rimmed tables + cushioned chairs + planters)
        const cCol = SB_UMBRELLA_COLS[Math.floor(h * 41) % 3]; // cream, burgundy, or forest
        drawUmbrella(px, pn, cCol, trimCol);
        for (const uOff of [-1.05, 1.05]) {
          const tx = px + c * uOff, tn = pn + s * uOff;
          box(tx, tn, gDeck, ang, 0.18, 0.18, 0.0, 0.05, [0.74, 0.60, 0.26]);
          box(tx, tn, gDeck, ang, 0.038, 0.038, 0.05, 0.71, SB_IRON);
          box(tx, tn, gDeck, ang, 0.36, 0.36, 0.71, 0.75, [0.74, 0.60, 0.26], SB_WHITE);
          box(tx, tn, gDeck, ang, 0.07, 0.07, 0.75, 0.82, [0.54, 0.14, 0.18]);
          for (const chU of [-0.54, 0.54]) {
            drawChair(tx + c * chU, tn + s * chU, ang + (chU > 0 ? Math.PI : 0), [0.54, 0.14, 0.18], [0.18, 0.16, 0.15]);
          }
        }
        for (const pOff of [-1.72, 1.72]) {
          const bx = px + c * pOff, bn = pn + s * pOff;
          box(bx, bn, gDeck, ang, 0.18, 0.68, 0.0, 0.38, SB_KERB, SB_BOLLARD);
          box(bx, bn, gDeck, ang, 0.14, 0.62, 0.38, 0.64, SB_HEDGE, SB_HEDGE_TOP);
        }
      } else if (style === 2) {
        // Style 2: Eclectic Ruin-Bar Communal Lounge (long desk + colorful mismatched wooden chairs)
        drawUmbrella(px, pn, umbCol, [0.95, 0.85, 0.45]);
        // Main communal bench table
        box(px - c * 0.25, pn - s * 0.25, gDeck, ang, 0.88, 0.42, 0.71, 0.77, SB_WOOD, SB_TABLE_WOOD);
        for (const lx of [-0.95, 0.45]) for (const lv of [-0.32, 0.32]) {
          box(px + c * lx - s * lv, pn + s * lx + c * lv, gDeck, ang, 0.04, 0.04, 0.0, 0.71, SB_WOOD);
        }
        // Companion side espresso table
        const sx = px + c * 1.15, sn = pn + s * 1.15;
        box(sx, sn, gDeck, ang, 0.04, 0.04, 0.0, 0.71, SB_IRON);
        box(sx, sn, gDeck, ang, 0.28, 0.28, 0.71, 0.76, SB_TABLE_WOOD);
        // 4 mismatched bright chairs around communal desk
        drawChair(px - c * 0.65 - s * 0.56, pn - s * 0.65 + c * 0.56, ang - Math.PI / 2, chairCols[0], chairCols[0]);
        drawChair(px + c * 0.15 - s * 0.56, pn + s * 0.15 + c * 0.56, ang - Math.PI / 2, chairCols[1], chairCols[1]);
        drawChair(px - c * 0.65 + s * 0.56, pn - s * 0.65 - c * 0.56, ang + Math.PI / 2, chairCols[2], chairCols[2]);
        drawChair(px + c * 0.15 + s * 0.56, pn + s * 0.15 - c * 0.56, ang + Math.PI / 2, chairCols[3], chairCols[3]);
      } else {
        // Style 3: Open-Sky Espresso High-Top Bar (tall standing desks, barstools & A-frame chalkboard menu)
        for (const uOff of [-0.95, 0.55]) {
          const tx = px + c * uOff, tn = pn + s * uOff;
          box(tx, tn, gDeck, ang, 0.18, 0.18, 0.0, 0.05, SB_IRON);
          box(tx, tn, gDeck, ang, 0.04, 0.04, 0.05, 1.00, SB_IRON);
          box(tx, tn, gDeck, ang, 0.34, 0.34, 1.00, 1.05, SB_TABLE_WOOD, SB_WHITE);
          box(tx + c * 0.08, tn + s * 0.08, gDeck, ang, 0.04, 0.04, 1.05, 1.12, SB_WHITE);
          for (const chU of [-0.48, 0.48]) {
            drawChair(tx + c * chU, tn + s * chU, ang + (chU > 0 ? Math.PI : 0), SB_TABLE_WOOD, SB_IRON, true);
          }
        }
        // A-frame chalkboard sign (megállítótábla) at terrace end
        const mx = px + c * 1.48, mn = pn + s * 1.48;
        box(mx, mn, gDeck, ang, 0.16, 0.28, 0.0, 0.92, SB_WOOD);
        box(mx, mn, gDeck, ang, 0.17, 0.23, 0.22, 0.84, [0.12, 0.13, 0.14]);
        box(mx, mn, gDeck, ang, 0.175, 0.16, 0.62, 0.72, SB_WHITE);
      }
      return style;
    };

    const addBubiStation = (px, pn, g, ang, h) => {
      const c = Math.cos(ang), s = Math.sin(ang);
      // Apple-green & charcoal MOL Bubi kiosk terminal at one end
      const kx = px - c * 1.95, kn = pn - s * 1.95;
      box(kx, kn, g, ang, 0.25, 0.14, 0.0, 2.12, SB_BUBI_GRN, SB_BOLLARD);
      box(kx, kn, g, ang, 0.20, 0.15, 1.05, 1.82, SB_WHITE);
      box(kx, kn, g, ang, 0.22, 0.145, 1.86, 2.08, SB_BOLLARD);
      // Low charcoal docking beam (3.6 m)
      box(px + c * 0.25, pn + s * 0.25, g, ang, 1.85, 0.11, 0.0, 0.14, SB_BOLLARD);
      // Four docked apple-green MOL Bubi bikes perpendicular to sidewalk
      const bAng = ang + Math.PI / 2;
      const bc = Math.cos(bAng), bs = Math.sin(bAng);
      for (const u of [-1.15, -0.35, 0.45, 1.25]) {
        const bx = px + c * u, bn = pn + s * u;
        for (const wOff of [-0.46, 0.46]) {
          box(bx + bc * wOff, bn + bs * wOff, g, bAng, 0.29, 0.03, 0.0, 0.58, SB_CAR_TIRE);
        }
        box(bx, bn, g, bAng, 0.45, 0.028, 0.50, 0.58, SB_BUBI_GRN);
        box(bx - bc * 0.16, bn - bs * 0.16, g, bAng, 0.03, 0.03, 0.30, 0.85, SB_BUBI_GRN);
        box(bx - bc * 0.16, bn - bs * 0.16, g, bAng, 0.09, 0.045, 0.85, 0.90, SB_CAR_TIRE);
        box(bx + bc * 0.38, bn + bs * 0.38, g, bAng, 0.03, 0.03, 0.30, 0.92, SB_BUBI_GRN);
        box(bx + bc * 0.48, bn + bs * 0.48, g, bAng, 0.11, 0.14, 0.64, 0.82, SB_BUBI_GRN);
        box(bx + bc * 0.38, bn + bs * 0.38, g, bAng, 0.03, 0.22, 0.90, 0.94, SB_STEEL);
      }
    };

    const addPostbox = (px, pn, g, ang) => {
      box(px, pn, g, ang, 0.08, 0.08, 0.0, 0.58, SB_BOLLARD);
      box(px, pn, g, ang, 0.19, 0.16, 0.58, 1.24, SB_POST_RED);
      box(px, pn, g, ang, 0.195, 0.165, 0.84, 0.94, SB_POST_YEL);
      box(px, pn, g, ang, 0.12, 0.17, 1.12, 1.17, SB_IRON);
      box(px, pn, g, ang, 0.21, 0.18, 1.24, 1.30, SB_POST_RED);
    };

    const addHydrant = (px, pn, g, ang, isFountain) => {
      const col = isFountain ? SB_HYDRANT_GRN : SB_HYDRANT_RED;
      box(px, pn, g, ang, 0.16, 0.16, 0.0, 0.10, col);
      box(px, pn, g, ang, 0.11, 0.11, 0.10, 0.78, col);
      box(px, pn, g, ang, 0.19, 0.055, 0.52, 0.64, isFountain ? SB_STEEL : col);
      box(px, pn, g, ang, 0.13, 0.13, 0.78, 0.88, col);
    };

    const addKiosk = (px, pn, g, ang, h) => {
      const acc = h > 0.5 ? SB_POST_YEL : SB_KIOSK_GRN;
      box(px, pn, g, ang, 1.24, 0.72, 0.0, 0.94, SB_KIOSK_GRN);
      box(px, pn, g, ang, 1.20, 0.68, 0.94, 2.04, SB_GLASS);
      box(px, pn, g, ang, 1.05, 0.70, 1.04, 1.68, [0.92, 0.88, 0.78]);
      box(px, pn, g, ang, 1.32, 0.84, 2.04, 2.22, acc, SB_WHITE);
      box(px, pn, g, ang, 1.28, 0.76, 2.22, 2.54, SB_ROOF);
    };

    let targetWays;
    if (hasKey) {
      targetWays = this.wayChunks.get(chunkKey) || [];
    } else if (this.wayChunks.size && items.length) {
      let ix0 = Infinity, ix1 = -Infinity, in0 = Infinity, in1 = -Infinity;
      for (const it of items) {
        if (it.t === "p") { ix0 = Math.min(ix0, it.x); ix1 = Math.max(ix1, it.x); in0 = Math.min(in0, it.n); in1 = Math.max(in1, it.n); }
        else if (it.pts?.length) for (const q of it.pts) { ix0 = Math.min(ix0, q[0]); ix1 = Math.max(ix1, q[0]); in0 = Math.min(in0, q[1]); in1 = Math.max(in1, q[1]); }
      }
      const seen = new Set();
      const kx0 = Math.floor(ix0 / SB_CHUNK), kx1 = Math.floor(ix1 / SB_CHUNK);
      const kn0 = Math.floor(in0 / SB_CHUNK), kn1 = Math.floor(in1 / SB_CHUNK);
      for (let kx = kx0; kx <= kx1; kx++) for (let kn = kn0; kn <= kn1; kn++) {
        for (const w of this.wayChunks.get(kx + "," + kn) || []) seen.add(w);
      }
      targetWays = [...seen];
    } else {
      targetWays = [];
    }
    const sampleAlong = (P, cumD, targetD) => {
      let lo = 0, hi = cumD.length - 2;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cumD[mid + 1] < targetD) lo = mid + 1; else hi = mid;
      }
      const a = P[lo], b = P[lo + 1], segL = cumD[lo + 1] - cumD[lo];
      const t = segL > 1e-4 ? (targetD - cumD[lo]) / segL : 0;
      const dx = b[0] - a[0], dn = b[1] - a[1], l = Math.hypot(dx, dn) || 1;
      const tx = dx / l, tn = dn / l;
      return { x: a[0] + dx * t, n: a[1] + dn * t, tx, tn, nx: -tn, nn: tx, ang: Math.atan2(tn, tx) };
    };

    const placeBollardRow = (w, hw, P, cumD, totalL, sgn, dStart, count) => {
      for (let i = 0; i < count; i++) {
        const d = dStart + i * 1.9;
        if (d < 5.5 || d > totalL - 5.5) break;
        const p = sampleAlong(P, cumD, d);
        const res = tryPlaceSidewalk(w, hw, p.x, p.n, p.nx, p.nn, sgn, hw + 0.42, 1.55, 1.2, false);
        if (!res) continue;
        recordProp(res.px, res.pn, 0.9, 3);
        addBollard(res.px, res.pn, res.g, p.ang);
        regCol(res.px, res.pn, res.g, p.ang, 0.25, 0.85, "bollard", false);
      }
    };

    for (const w of targetWays) {
      if (w.cls > 4 || w.bridge || w.tunnel) continue;
      const P = w.pts;
      if (!P || P.length < 2) continue;
      const cumD = new Array(P.length);
      cumD[0] = 0;
      for (let i = 1; i < P.length; i++)
        cumD[i] = cumD[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      const totalL = cumD[P.length - 1];
      if (totalL < 14) continue;

      const baseW = SB_ROAD_W[w.cls] ?? 5.5;
      const hw = (w.lanes ? Math.max(baseW, w.lanes * 3.25) : baseW) * 0.5;
      const wh = sbHash(P[0][0] + totalL, P[0][1] - w.cls);

      // a) Demszky-karók (cast-iron bollards near street ends & boulevard curbs, cls <= 3)
      if (w.cls <= 3 && totalL >= 20) {
        const nEnd = 4 + Math.floor(wh * 3);
        for (const sgn of [1, -1]) {
          placeBollardRow(w, hw, P, cumD, totalL, sgn, 6.2, nEnd);
          if (totalL >= 36) placeBollardRow(w, hw, P, cumD, totalL, sgn, totalL - 6.2 - (nEnd - 1) * 1.9, nEnd);
          if (w.cls <= 2 && totalL >= 68) {
            for (let d = 26 + wh * 12; d < totalL - 26; d += 48) {
              if (sbHash(d, wh * 99) > 0.35) placeBollardRow(w, hw, P, cumD, totalL, sgn, d, 5);
            }
          }
        }
      }

      // b) Parked cars along cls === 2..4 (16+ m from ends, 22-35 m apart)
      if (w.cls >= 2 && w.cls <= 4 && totalL >= 38 && !(w.cls === 4 && w.lanes === 1 && hw < 2.6)) {
        const onBay = !(w.cls === 2 && hw >= 6.4);
        const carOff = onBay ? hw + (w.cls === 4 ? 0.75 : 0.85) : hw - 0.15;
        for (const sgn of [1, -1]) {
          let d = 16.5 + sbHash(P[0][0] + sgn * 13, P[0][1]) * 11.0;
          while (d <= totalL - 16.5) {
            const h = sbHash(d * 0.37 + sgn, P[0][1] + totalL);
            if (h > 0.26) {
              const p = sampleAlong(P, cumD, d);
              const res = tryPlaceSidewalk(w, hw, p.x, p.n, p.nx, p.nn, sgn, carOff, 5.4, 2.0, true, !onBay);
              if (res) {
                recordProp(res.px, res.pn, 3.1, 4);
                const carAng = (sgn > 0 && !w.oneway) ? p.ang + Math.PI : p.ang;
                addParkedCar(res.px, res.pn, res.g, carAng, h);
                regCol(res.px, res.pn, res.g, carAng, 1.45, 1.5, "parked", true);
              }
            }
            d += 22.0 + sbHash(d + sgn * 7, totalL) * 13.0;
          }
        }
      }

      // c) Litter bins (~55 m along cls <= 3)
      if (w.cls <= 3 && totalL >= 24) {
        for (const sgn of [1, -1]) {
          for (let d = (sgn > 0 ? 14 : 41) + wh * 8; d < totalL - 10; d += 55) {
            const h = sbHash(d + sgn * 31, P[0][0]);
            const p = sampleAlong(P, cumD, d);
            const res = tryPlaceSidewalk(w, hw, p.x, p.n, p.nx, p.nn, sgn, hw + 0.65, 2.8, 1.5, false);
            if (!res || nearProp(res.px, res.pn, 8.0, 1)) continue;
            recordProp(res.px, res.pn, 1.8, 1);
            addLitterBin(res.px, res.pn, res.g, p.ang, h > 0.45);
            regCol(res.px, res.pn, res.g, p.ang, 0.35, 0.95, "bin", false);
          }
        }
      }

      // d) Bike racks + 2 parked bicycles (~95 m on wider cls <= 2 sidewalks)
      if (w.cls <= 2 && totalL >= 42) {
        for (const sgn of [1, -1]) {
          for (let d = (sgn > 0 ? 22 : 68) + wh * 14; d < totalL - 14; d += 95) {
            const h = sbHash(d * 1.1 + sgn, P[0][1]);
            const p = sampleAlong(P, cumD, d);
            const res = tryPlaceSidewalk(w, hw, p.x, p.n, p.nx, p.nn, sgn, hw + 1.45, 3.0, 2.0, true);
            if (!res) continue;
            recordProp(res.px, res.pn, 2.4, 5);
            addBikeRack(res.px, res.pn, res.g, p.ang, h);
            regCol(res.px, res.pn, res.g, p.ang, 0.80, 0.85, "rack", false);
          }
        }
      }

      // e1) Backlit Citylight ad totems (~85 m on cls <= 2 boulevards)
      if (w.cls <= 2 && totalL >= 40) {
        for (const sgn of [1, -1]) {
          for (let d = (sgn > 0 ? 31 : 73) + wh * 12; d < totalL - 14; d += 85) {
            const h = sbHash(d + sgn * 19, P[0][1]);
            const p = sampleAlong(P, cumD, d);
            const res = tryPlaceSidewalk(w, hw, p.x, p.n, p.nx, p.nn, sgn, hw + 1.65, 3.2, 2.2, true);
            if (!res) continue;
            recordProp(res.px, res.pn, 2.5, 6);
            addCitylight(res.px, res.pn, res.g, p.ang + sgn * 0.14, h);
            regCol(res.px, res.pn, res.g, p.ang, 0.60, 2.4, "totem", false);
          }
        }
      }

      // e2) Slim utility/telephone poles (~65 m on cls 3..4, especially outer districts n > 6500)
      if ((w.cls === 3 || w.cls === 4) && totalL >= 30) {
        const sgn = wh > 0.5 ? 1 : -1;
        const step = w.cls === 4 ? 65 : 70;
        for (let d = 15 + wh * 16; d < totalL - 10; d += step) {
          const p = sampleAlong(P, cumD, d);
          const isOuter = p.n > this.outerDistrictN;
          const h = sbHash(d * 0.71, P[0][0] + sgn * 5);
          if (!isOuter && !(w.cls === 4 && h > 0.65)) continue;
          const res = tryPlaceSidewalk(w, hw, p.x, p.n, p.nx, p.nn, sgn, hw + 1.40, 2.8, 1.8, true);
          if (!res) continue;
          recordProp(res.px, res.pn, 2.0, 7);
          addUtilityPole(res.px, res.pn, res.g, p.ang, h);
          regCol(res.px, res.pn, res.g, p.ang, 0.35, 7.0, "pole", true);
        }
      }

      // e3) Outdoor café terraces (tables, chairs & parasols along inner Budapest boulevards)
      if (w.cls <= 2 && totalL >= 36) {
        for (const sgn of [1, -1]) {
          for (let d = (sgn > 0 ? 18 : 44) + wh * 10; d < totalL - 16; d += 56) {
            const p = sampleAlong(P, cumD, d);
            if (p.n >= this.outerDistrictN) continue;
            const h = sbHash(d * 1.43 + sgn * 7, P[0][0]);
            if (h < 0.28) continue;
            const res = tryPlaceSidewalk(w, hw, p.x, p.n, p.nx, p.nn, sgn, hw + 1.95, 4.2, 2.4, true);
            if (!res || (coverAtFn && coverAtFn(res.px, res.pn) === 13)) continue;
            const cA = Math.cos(p.ang), sA = Math.sin(p.ang);
            recordProp(res.px, res.pn, 3.6, 9);
            const cafeStyle = addCafeTerrace(res.px, res.pn, res.g, p.ang, h);
            if (cafeStyle !== 3) regCol(res.px, res.pn, res.g, p.ang, 0.55, 2.35, "umbrella", false);
            for (const uOff of [-1.05, 1.05]) {
              regCol(res.px + cA * uOff, res.pn + sA * uOff, res.g, p.ang, 0.42, cafeStyle === 3 ? 1.05 : 0.78, "table", false);
            }
          }
        }
      }

      // e4) MOL Bubi bike-sharing stations on inner Budapest boulevards
      if (w.cls <= 2 && totalL >= 52) {
        for (const sgn of [1, -1]) {
          for (let d = (sgn > 0 ? 38 : 96) + wh * 18; d < totalL - 18; d += 155) {
            const p = sampleAlong(P, cumD, d);
            if (p.n >= this.outerDistrictN) continue;
            const h = sbHash(d * 0.87 + sgn * 23, P[0][1]);
            const res = tryPlaceSidewalk(w, hw, p.x, p.n, p.nx, p.nn, sgn, hw + 1.55, 5.0, 2.0, true);
            if (!res || (coverAtFn && coverAtFn(res.px, res.pn) === 13)) continue;
            const cA = Math.cos(p.ang), sA = Math.sin(p.ang);
            recordProp(res.px, res.pn, 4.4, 10);
            addBubiStation(res.px, res.pn, res.g, p.ang, h);
            regCol(res.px - cA * 1.95, res.pn - sA * 1.95, res.g, p.ang, 0.48, 2.15, "totem", false);
            regCol(res.px + cA * 0.35, res.pn + sA * 0.35, res.g, p.ang, 0.90, 0.88, "rack", false);
          }
        }
      }

      // e5) Classic red Magyar Posta pillar boxes & Budapest hydrants / drinking fountains
      if (w.cls <= 3 && totalL >= 24) {
        for (const sgn of [1, -1]) {
          for (let d = (sgn > 0 ? 19 : 57) + wh * 11; d < totalL - 12; d += 115) {
            const p = sampleAlong(P, cumD, d);
            const res = tryPlaceSidewalk(w, hw, p.x, p.n, p.nx, p.nn, sgn, hw + 0.72, 2.0, 1.4, false);
            if (!res) continue;
            recordProp(res.px, res.pn, 1.8, 11);
            addPostbox(res.px, res.pn, res.g, p.ang);
            regCol(res.px, res.pn, res.g, p.ang, 0.32, 1.30, "postbox", false);
          }
          for (let d = (sgn > 0 ? 27 : 63) + wh * 9; d < totalL - 10; d += 85) {
            const p = sampleAlong(P, cumD, d);
            const h = sbHash(d * 2.13 + sgn * 17, P[0][0]);
            const res = tryPlaceSidewalk(w, hw, p.x, p.n, p.nx, p.nn, sgn, hw + 0.55, 1.8, 1.3, false);
            if (!res) continue;
            recordProp(res.px, res.pn, 1.5, 12);
            addHydrant(res.px, res.pn, res.g, p.ang, p.n < this.outerDistrictN || h > 0.45);
            regCol(res.px, res.pn, res.g, p.ang, 0.28, 0.88, "hydrant", false);
          }
        }
      }

      // e6) Traditional green Budapest newsstand / flower kiosks (bódé)
      if (w.cls <= 2 && totalL >= 60) {
        for (const sgn of [1, -1]) {
          for (let d = (sgn > 0 ? 48 : 112) + wh * 22; d < totalL - 20; d += 185) {
            const p = sampleAlong(P, cumD, d);
            if (p.n >= this.outerDistrictN) continue;
            const h = sbHash(d * 1.19 + sgn * 37, P[0][1]);
            const res = tryPlaceSidewalk(w, hw, p.x, p.n, p.nx, p.nn, sgn, hw + 2.05, 3.8, 2.2, true);
            if (!res) continue;
            recordProp(res.px, res.pn, 3.2, 13);
            addKiosk(res.px, res.pn, res.g, p.ang, h);
            regCol(res.px, res.pn, res.g, p.ang, 1.15, 2.55, "kiosk", true);
          }
        }
      }

      // f) Walking / standing sidewalk pedestrians (~34 m on boulevards, ~45 m on side streets)
      if (w.cls <= 3 && totalL >= 20) {
        const pedStep = w.cls <= 2 ? 34 : 45;
        for (const sgn of [1, -1]) {
          for (let d = (sgn > 0 ? 11 : 33) + wh * 9; d < totalL - 9; d += pedStep) {
            const h = sbHash(d * 1.9 + sgn * 11, P[0][1]);
            if (h < 0.20) continue;
            const p = sampleAlong(P, cumD, d);
            const pedOff = hw + 0.90 + (h * 0.60);
            const res = tryPlaceSidewalk(w, hw, p.x, p.n, p.nx, p.nn, sgn, pedOff, 1.9, 1.5, false);
            if (!res) continue;
            recordProp(res.px, res.pn, 1.4, 8);
            const yaw = h > 0.6 ? p.ang : p.ang + Math.PI;
            addPedestrian(res.px, res.pn, res.g, yaw, h);
            if (h > 0.74) {
              const cx = res.px + p.tx * 0.62 - p.nx * sgn * 0.35;
              const cn = res.pn + p.tn * 0.62 - p.nn * sgn * 0.35;
              addPedestrian(cx, cn, res.g, yaw + 0.12, (h * 1.37) % 1);
            }
          }
        }
      }
    }

    return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
  }

  update(cx, cn, R, make, free) {
    this._syncSources(free);
    const want = [];
    const k0x = Math.floor(cx / SB_CHUNK), k0y = Math.floor(cn / SB_CHUNK), r = Math.ceil(R / SB_CHUNK);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const k = (k0x + i) + "," + (k0y + j);
      if ((!this.chunks.has(k) && !this.wayChunks.has(k)) || this.built.has(k)) continue;
      const d = Math.hypot((k0x + i + 0.5) * SB_CHUNK - cx, (k0y + j + 0.5) * SB_CHUNK - cn);
      if (d < R) want.push([d, k]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, k] of want.slice(0, 2)) {
      const m = this.buildChunk(k, this.chunks.get(k) || []);
      this.built.set(k, m.count ? make(m) : null);
    }
    for (const [k, m] of this.built) {
      const [i, j] = k.split(",").map(Number);
      if (Math.hypot((i + 0.5) * SB_CHUNK - cx, (j + 0.5) * SB_CHUNK - cn) > R + 700) {
        if (m) free(m);
        this.built.delete(k);
        this._dropChunkColliders(k);
      }
    }
  }
  _dropChunkColliders(ck) {
    const arr = this.propChunks.get(ck);
    if (!arr) return;
    for (const [gk, obj] of arr) {
      const cell = this.propColliders.get(gk);
      if (cell) {
        const idx = cell.indexOf(obj);
        if (idx >= 0) cell.splice(idx, 1);
      }
    }
    this.propChunks.delete(ck);
  }
  queryProps(x, n, R = 6) {
    const out = [];
    const c0 = Math.floor((x - R) / 20), c1 = Math.floor((x + R) / 20);
    const n0 = Math.floor((n - R) / 20), n1 = Math.floor((n + R) / 20);
    for (let i = c0; i <= c1; i++) for (let j = n0; j <= n1; j++) {
      const cell = this.propColliders.get(i + "," + j);
      if (!cell) continue;
      for (const p of cell) if (!p.knocked && Math.hypot(p.x - x, p.n - n) <= R + p.r) out.push(p);
    }
    return out;
  }
  each(fn) { for (const m of this.built.values()) if (m) fn(m); }

  eachNear(x, n, r, fn) {
    const lim = r + SB_CHUNK;
    for (const [k, m] of this.built) {
      if (!m) continue;
      const sep = k.indexOf(",");
      const cx = (parseInt(k.slice(0, sep), 10) + 0.5) * SB_CHUNK;
      const cn = (parseInt(k.slice(sep + 1), 10) + 0.5) * SB_CHUNK;
      if (Math.abs(cx - x) <= lim && Math.abs(cn - n) <= lim) fn(m);
    }
  }
}
