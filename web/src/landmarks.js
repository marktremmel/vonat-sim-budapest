import { FBuf } from "./engine.js";
// -------------------------------------------------------------- landmarks
//
// Hand-modelled buildings, anchored to their own OSM footprint.
//
// Placement is the hard part of this, not the modelling. A landmark typed in
// as a latitude and longitude has three ways to go wrong — the projection
// origin drifts, the rotation picks up a sign error, or the building ends up
// on the wrong side of the line — and all three are silent. So nothing here
// carries a coordinate. The bake finds each building in OSM by name, takes
// the centre, principal axis and extent of its real footprint in exactly the
// frame everything else is baked in, and hands that over as an anchor. The
// geometry below is built in a local frame: u along the building's own long
// axis, v across it, w up from the ground under its centre.
//
// The consequence is that a landmark cannot be misplaced relative to the rest
// of the world, because it is placed by the same data as the rest of the
// world. If OSM moves the building, the model moves with it.

const LM_GLASS = [0.30, 0.42, 0.46];
const LM_GLASSL = [0.52, 0.64, 0.68];
const LM_IRON = [0.32, 0.30, 0.29];
const LM_STONE = [0.78, 0.74, 0.65];
const LM_STONE2 = [0.66, 0.62, 0.55];
const LM_SLATE = [0.29, 0.30, 0.32];
const LM_BRICK = [0.48, 0.28, 0.21];
const LM_BRICK2 = [0.40, 0.23, 0.18];
const LM_CONC = [0.62, 0.62, 0.60];
const LM_RUST = [0.40, 0.27, 0.19];
const LM_ZINC = [0.55, 0.58, 0.60];

// Deck top of each bridge model, in its own frame. A bridge is placed so its
// deck sits just under the road layer's deck (water + 8.5 m, geom.js), so the
// road — which the cars drive on — stays on top and the model supplies the
// piers, towers, chains and arches. Placed on the DEM instead, the model's
// deck floated a couple of metres off the real one: two bridges.
const BRIDGE_TOP = {
  lanchid: 12.0, megyeri: 14.8, erzsebet: 11.2, margithid: 11.2,
  eszakivasut: 11.2, maria_valeria: 10.0
};

let landmarkIsWater = null;
/** (x, north) → true over water (main.js hands in the cover raster) */
export function setLandmarkWater(fn) { landmarkIsWater = fn; }

const LM_DESTRUCTIBLE = new Set([
  "gellert", "budavar", "halaszbastya", "clark_siklo", "westend", "keleti",
  "hosok", "vajdahunyad", "zenehaza", "neprajzi", "diadaliv", "roundhouse"
]);

export function buildLandmarks(anchors, demAt, waterAt, railNear) {
  const V = new FBuf(), C = new FBuf(), I = new FBuf();
  const trees = [];
  const addLeafTree = (x, elev, y, h = 8.0, w = 5.4, spList = [1, 2, 9, 3]) => {
    if (!isFinite(elev)) return;
    const sp = spList[Math.abs(Math.floor(x * 11 + y * 7)) % spList.length];
    trees.push([x, elev, y, sp, h, w]);
  };
  let lmDestruct = 0;
  const push = (p, col) => {
    V.push(p[0], p[1], -p[2]);
    C.push(col[0], col[1], col[2]);
    if (lmDestruct > 0) {
      const dg = demAt(p[0], p[2]);
      I.push(isFinite(dg) ? dg : p[1], -2.0, 0, lmDestruct);
    } else {
      I.push(0, 0, 0, 0);
    }
  };
  const tri = (a, b, c, col) => { push(a, col); push(b, col); push(c, col); };
  const quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };

  let builtBlaha = false;
  const buildBlaha = (ba) => {
    // Anchor directly to true OSM axis frame centered on Corvin Palace (22250, 4380, ang=0)
    // so u = E - 22250, v = N - 4380 match CityTiles world coordinates 1:1.
    const bx0 = 22250.0, by0 = 4380.0;
    const gB = demAt(bx0, by0);
    if (!isFinite(gB)) return;
    const PB = (u, v, w) => [bx0 + u, gB + w, by0 + v];
    const bdg = (u, v) => {
      const h = demAt(bx0 + u, by0 + v);
      return isFinite(h) ? h - gB : 0;
    };
    const bBox = (u0, u1, v0, v1, w0, w1, side, top) => {
      quad(PB(u0, v0, w0), PB(u1, v0, w0), PB(u1, v0, w1), PB(u0, v0, w1), side);
      quad(PB(u1, v1, w0), PB(u0, v1, w0), PB(u0, v1, w1), PB(u1, v1, w1), side);
      quad(PB(u0, v1, w0), PB(u0, v0, w0), PB(u0, v0, w1), PB(u0, v1, w1), side);
      quad(PB(u1, v0, w0), PB(u1, v1, w0), PB(u1, v1, w1), PB(u1, v0, w1), side);
      quad(PB(u0, v0, w1), PB(u1, v0, w1), PB(u1, v1, w1), PB(u0, v1, w1), top || side);
    };
    const bStrip = (u0, v0, u1, v1, hw, w0, w1, side, top) => {
      const dx = u1 - u0, dy = v1 - v0, L = Math.hypot(dx, dy) || 1;
      const nx = (-dy / L) * hw, ny = (dx / L) * hw;
      const gA = bdg(u0, v0), gB2 = bdg(u1, v1);
      const a0 = PB(u0 - nx, v0 - ny, gA + w0), b0 = PB(u1 - nx, v1 - ny, gB2 + w0);
      const c0 = PB(u1 + nx, v1 + ny, gB2 + w0), d0 = PB(u0 + nx, v0 + ny, gA + w0);
      const a1 = PB(u0 - nx, v0 - ny, gA + w1), b1 = PB(u1 - nx, v1 - ny, gB2 + w1);
      const c1 = PB(u1 + nx, v1 + ny, gB2 + w1), d1 = PB(u0 + nx, v0 + ny, gA + w1);
      quad(a0, b0, b1, a1, side); quad(b0, c0, c1, b1, side);
      quad(c0, d0, d1, c1, side); quad(d0, a0, a1, d1, side);
      quad(a1, b1, c1, d1, top || side);
    };
    const bPlaceBox = (u0, u1, v0, v1, h0, h1, side, top, step = 10) => {
      const a0 = Math.min(u0, u1), a1 = Math.max(u0, u1);
      const c0 = Math.min(v0, v1), c1 = Math.max(v0, v1);
      const nu = Math.max(1, Math.ceil((a1 - a0) / step));
      const nv = Math.max(1, Math.ceil((c1 - c0) / step));
      for (let i = 0; i < nu; i++) {
        const ua = a0 + (a1 - a0) * (i / nu), ub = a0 + (a1 - a0) * ((i + 1) / nu);
        for (let j = 0; j < nv; j++) {
          const va = c0 + (c1 - c0) * (j / nv), vb = c0 + (c1 - c0) * ((j + 1) / nv);
          const d00 = bdg(ua, va), d10 = bdg(ub, va), d11 = bdg(ub, vb), d01 = bdg(ua, vb);
          quad(PB(ua, va, d00 + h1), PB(ub, va, d10 + h1), PB(ub, vb, d11 + h1), PB(ua, vb, d01 + h1), top || side);
          if (j === 0) quad(PB(ua, va, d00 + h0), PB(ub, va, d10 + h0), PB(ub, va, d10 + h1), PB(ua, va, d00 + h1), side);
          if (j === nv - 1) quad(PB(ub, vb, d11 + h0), PB(ua, vb, d01 + h0), PB(ua, vb, d01 + h1), PB(ub, vb, d11 + h1), side);
          if (i === 0) quad(PB(ua, vb, d01 + h0), PB(ua, va, d00 + h0), PB(ua, va, d00 + h1), PB(ua, vb, d01 + h1), side);
          if (i === nu - 1) quad(PB(ub, va, d10 + h0), PB(ub, vb, d11 + h0), PB(ub, vb, d11 + h1), PB(ub, va, d10 + h1), side);
        }
      }
    };
    const bPoly = (pts, h0, h1, side, top) => {
      let area = 0, cu = 0, cv = 0;
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        area += ax * by - bx * ay; cu += ax; cv += ay;
      }
      const ring = area < 0 ? [...pts].reverse() : pts;
      cu /= ring.length; cv /= ring.length;
      const pc = PB(cu, cv, bdg(cu, cv) + h1);
      for (let i = 0; i < ring.length; i++) {
        const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
        const da = bdg(ax, ay), db = bdg(bx, by);
        tri(pc, PB(ax, ay, da + h1), PB(bx, by, db + h1), top || side);
        quad(PB(ax, ay, da + h0), PB(bx, by, db + h0), PB(bx, by, db + h1), PB(ax, ay, da + h1), side);
      }
    };

    const BL_PAVE = [0.60, 0.58, 0.54], BL_BAND = [0.46, 0.44, 0.41], BL_WHITE = [0.89, 0.87, 0.82];
    const BL_CREAM = [0.89, 0.86, 0.78], BL_STONE = [0.82, 0.78, 0.69], BL_STN_D = [0.68, 0.64, 0.56];
    const BL_GLASS = [0.22, 0.34, 0.40], BL_DARK = [0.22, 0.24, 0.27];
    const BL_SHEEN = [0.54, 0.68, 0.76], BL_WOOD = [0.54, 0.36, 0.20], BL_WALNUT = [0.30, 0.20, 0.13];
    const BL_LEAF1 = [0.22, 0.45, 0.20], BL_LEAF2 = [0.29, 0.54, 0.24], BL_WATER = [0.20, 0.50, 0.62];
    const BL_TURF = [0.24, 0.49, 0.21];

    lmDestruct = 0;
    // 1) Nagykörút 4/6 tram stop island in the József körút median (u ∈ [112.5, 114.2], v ∈ [62, 86])
    bPlaceBox(112.4, 114.2, 62.0, 86.0, -0.10, 0.44, BL_BAND, BL_PAVE, 8);
    bPlaceBox(112.35, 112.62, 62.0, 86.0, 0.42, 0.47, [0.92, 0.76, 0.14], [0.92, 0.76, 0.14], 8);
    {
      const tg = bdg(113.3, 74.0);
      bBox(113.85, 113.95, 69.5, 78.5, tg + 0.55, tg + 2.75, BL_GLASS, BL_GLASS);
      bBox(112.55, 114.05, 69.2, 78.8, tg + 2.75, tg + 2.86, BL_DARK, [0.52, 0.66, 0.72]);
      bBox(113.1, 113.3, 83.5, 83.9, tg + 0.44, tg + 3.25, [0.56, 0.12, 0.26], BL_DARK);
      bBox(113.08, 113.32, 83.48, 83.92, tg + 2.15, tg + 2.68, [0.96, 0.80, 0.22], [0.96, 0.80, 0.22]);
    }

    // 2) Renovated Blaha Lujza tér Pedestrian Plaza strictly North of Corvin/Europeum (y >= 4420 -> v >= 40)
    bPoly([[-22.0, 41.0], [103.0, 39.0], [97.0, 74.0], [89.0, 108.0], [58.0, 96.0], [-12.0, 68.0]],
      -0.15, 0.34, BL_BAND, BL_PAVE);
    for (const gu of [-10, 6, 22, 38, 54, 70, 86]) {
      bPlaceBox(gu - 0.18, gu + 0.18, 42.0, 88.0, 0.33, 0.355, BL_BAND, BL_BAND, 10);
    }
    for (const gv of [48, 58, 68, 78]) {
      bPlaceBox(-10.0, 88.0, gv - 0.18, gv + 0.18, 0.33, 0.355, BL_BAND, BL_BAND, 10);
    }

    // 3) Interactive Splash Fountain & Nemzeti Memorial Column in Plaza Center
    {
      const fu = 42.0, fv = 70.0, fg = bdg(fu, fv);
      const octF = (rx, ry) => Array.from({ length: 10 }, (_, k) => {
        const th = (k + 0.5) * Math.PI / 5;
        return [fu + Math.cos(th) * rx, fv + Math.sin(th) * ry];
      });
      bPoly(octF(6.2, 5.2), 0.34, 0.64, BL_WHITE, BL_STONE);
      bPoly(octF(5.5, 4.5), 0.34, 0.54, BL_WATER, BL_WATER);
      bBox(fu - 0.85, fu + 0.85, fv - 0.85, fv + 0.85, fg + 0.54, fg + 0.96, BL_STN_D, BL_STONE);
      for (const [ju, jv] of [[0, 0], [-2.2, 0], [2.2, 0], [0, -1.8], [0, 1.8]]) {
        bBox(fu + ju - 0.14, fu + ju + 0.14, fv + jv - 0.14, fv + jv + 0.14, fg + 0.54, fg + 1.85, [0.76, 0.90, 0.96]);
      }
      const mg = bdg(10.0, 66.0);
      bBox(8.8, 11.2, 64.8, 67.2, mg + 0.34, mg + 1.00, BL_STN_D, BL_STONE);
      bBox(9.55, 10.45, 65.55, 66.45, mg + 1.00, mg + 6.45, BL_STONE, BL_STN_D);
      bBox(9.45, 10.55, 65.45, 66.55, mg + 2.25, mg + 3.25, [0.22, 0.34, 0.28], [0.22, 0.34, 0.28]);
      // M2 Metro steel-glass entrance canopy at NE corner
      const ug = bdg(75.0, 100.0);
      bBox(71.2, 78.8, 97.2, 102.8, ug + 0.34, ug + 0.88, BL_BAND, BL_PAVE);
      for (const pu of [71.4, 75.0, 78.6]) {
        for (const pv of [97.4, 102.6]) {
          bBox(pu - 0.10, pu + 0.10, pv - 0.10, pv + 0.10, ug + 0.34, ug + 3.50, BL_DARK, BL_DARK);
        }
      }
      bBox(71.0, 79.0, 97.0, 103.0, ug + 3.50, ug + 3.66, BL_DARK, BL_SHEEN);
      bBox(78.4, 79.2, 97.2, 98.0, ug + 0.34, ug + 4.45, BL_DARK, [0.18, 0.48, 0.78]);
    }

    // 4) 6 White-Limestone-Kerbed Oval Green Planters & 22 Mature Canopy Trees inside Blaha Plaza
    const drawPlazaTree = (tx, ty, th) => {
      const tg = bdg(tx, ty);
      const wp = PB(tx, ty, tg + 0.65);
      addLeafTree(wp[0], wp[1], wp[2], Math.max(7.2, th * 1.08), Math.max(4.8, th * 0.66));
    };
    const ovalPlanters = [
      { u: -4, v: 53, rx: 6.2, ry: 3.4, trees: [[-3.2, -0.5, 7.6], [0.2, 0.4, 8.2], [3.4, -0.3, 7.4]] },
      { u: 24, v: 54, rx: 6.6, ry: 3.6, trees: [[-3.6, -0.4, 7.8], [0.0, 0.5, 8.4], [3.6, -0.4, 7.6], [0.0, -1.2, 7.0]] },
      { u: 56, v: 53, rx: 6.6, ry: 3.6, trees: [[-3.6, 0.3, 8.0], [0.0, -0.4, 8.6], [3.6, 0.3, 7.8], [0.0, 1.2, 7.2]] },
      { u: 84, v: 52, rx: 5.4, ry: 3.2, trees: [[-2.6, -0.3, 7.6], [0.4, 0.5, 8.2], [2.8, -0.2, 7.4]] },
      { u: 36, v: 76, rx: 6.2, ry: 3.5, trees: [[-3.4, 0.2, 8.2], [0.0, -0.4, 8.8], [3.4, 0.3, 7.8], [-1.0, 1.2, 7.2]] },
      { u: 72, v: 86, rx: 6.0, ry: 3.4, trees: [[-3.2, -0.3, 7.8], [0.2, 0.4, 8.4], [3.2, -0.2, 7.6], [0.4, -1.2, 7.1]] }
    ];
    for (const op of ovalPlanters) {
      const ringO = Array.from({ length: 12 }, (_, k) => {
        const th = (k / 12) * Math.PI * 2;
        return [op.u + Math.cos(th) * op.rx, op.v + Math.sin(th) * op.ry];
      });
      const ringI = Array.from({ length: 12 }, (_, k) => {
        const th = (k / 12) * Math.PI * 2;
        return [op.u + Math.cos(th) * (op.rx - 0.55), op.v + Math.sin(th) * (op.ry - 0.48)];
      });
      bPoly(ringO, 0.34, 0.72, BL_WHITE, BL_STONE);
      bPoly(ringI, 0.68, 0.78, BL_TURF, BL_TURF);
      const pg = bdg(op.u, op.v);
      bBox(op.u - op.rx * 0.55, op.u + op.rx * 0.55, op.v - op.ry - 0.52, op.v - op.ry - 0.08, pg + 0.34, pg + 0.74, BL_DARK, BL_WOOD);
      for (const [ox, oy, th] of op.trees) drawPlazaTree(op.u + ox, op.v + oy, th);
    }

    // 5) Neoclassical Cream Corvin Palace (Corvin Áruház, 1926) on its EXACT West OSM footprint
    lmDestruct = 0.37;
    {
      const corvinPts = [[-29.2, 35.9], [-27.7, 18.9], [-5.5, -48.9], [34.0, -36.7], [31.8, 38.2]];
      bPoly(corvinPts, -0.35, 22.8, BL_CREAM, BL_STN_D);
      for (let i = 0; i < corvinPts.length; i++) {
        const p0 = corvinPts[i], p1 = corvinPts[(i + 1) % corvinPts.length];
        bStrip(p0[0], p0[1], p1[0], p1[1], 0.35, -0.3, 0.85, BL_STN_D, BL_STONE);
        bStrip(p0[0], p0[1], p1[0], p1[1], 0.40, 4.95, 5.45, BL_CREAM, BL_STONE);
        bStrip(p0[0], p0[1], p1[0], p1[1], 0.58, 22.2, 23.3, BL_CREAM, BL_STONE);
        bStrip(p0[0], p0[1], p1[0], p1[1], 0.26, 23.3, 24.4, BL_STONE, BL_CREAM);
      }
      const corvinFacade = (pA, pB, nBays) => {
        const dx = pB[0] - pA[0], dy = pB[1] - pA[1], len = Math.hypot(dx, dy) || 1;
        let nx = dy / len, ny = -dx / len;
        if (nx * ((pA[0] + pB[0]) * 0.5 - 2) + ny * ((pA[1] + pB[1]) * 0.5 + 4) < 0) {
          nx = -nx; ny = -ny;
        }
        for (let b = 0; b <= nBays; b++) {
          const f = b / nBays;
          const pu = pA[0] + dx * f, pv = pA[1] + dy * f;
          const pg = bdg(pu, pv);
          bBox(pu + nx * 0.25 - 0.42, pu + nx * 0.25 + 0.42, pv + ny * 0.25 - 0.42, pv + ny * 0.25 + 0.42,
            pg + 0.1, pg + 5.1, BL_STONE, BL_CREAM);
          bBox(pu + nx * 0.28 - 0.30, pu + nx * 0.28 + 0.30, pv + ny * 0.28 - 0.30, pv + ny * 0.28 + 0.30,
            pg + 5.3, pg + 22.4, BL_CREAM, BL_STONE);
          if (b < nBays) {
            const f0 = (b + 0.14) / nBays, f1 = (b + 0.86) / nBays;
            const u0 = pA[0] + dx * f0 + nx * 0.14, v0 = pA[1] + dy * f0 + ny * 0.14;
            const u1 = pA[0] + dx * f1 + nx * 0.14, v1 = pA[1] + dy * f1 + ny * 0.14;
            bStrip(u0, v0, u1, v1, 0.12, 0.85, 4.35, BL_GLASS, BL_CREAM);
            bStrip(u0, v0, u1, v1, 0.16, 0.65, 0.90, BL_WALNUT, BL_STONE);
            bStrip(u0, v0, u1, v1, 0.16, 3.55, 3.74, BL_WALNUT, BL_CREAM);
            for (const [fL, fR] of [[0.18, 0.43], [0.57, 0.82]]) {
              const fa = (b + fL) / nBays, fb = (b + fR) / nBays;
              const wu0 = pA[0] + dx * fa + nx * 0.13, wv0 = pA[1] + dy * fa + ny * 0.13;
              const wu1 = pA[0] + dx * fb + nx * 0.13, wv1 = pA[1] + dy * fb + ny * 0.13;
              for (const [wBot, wTop] of [[6.2, 8.6], [10.0, 12.4], [13.8, 16.2], [17.5, 19.6]]) {
                bStrip(wu0, wv0, wu1, wv1, 0.12, wBot, wTop, BL_GLASS, BL_STONE);
              }
            }
            for (const spW of [9.0, 12.8, 16.6, 20.1]) {
              bStrip(u0, v0, u1, v1, 0.18, spW, spW + 0.42, BL_STONE, BL_CREAM);
            }
          }
        }
      };
      corvinFacade([-29.2, 35.9], [31.8, 38.2], 11);
      corvinFacade([31.8, 38.2], [34.0, -36.7], 12);
      corvinFacade([-5.5, -48.9], [-27.7, 18.9], 8);
      bBox(-14.0, 18.0, -20.0, 20.0, 22.8, 24.4, BL_CREAM, BL_STN_D);
      bBox(-10.5, 14.5, -14.0, 14.0, 24.4, 26.2, BL_CREAM, BL_SHEEN);
      bBox(-7.5, 11.5, -9.5, 9.5, 26.2, 27.6, BL_DARK, BL_SHEEN);
    }

    // 6) Europeum Rooftop Courtyard Turf & Skylight Parapet East of Somogyi Béla u.
    {
      const eu = 74.3, ev = 4.0, eg = bdg(eu, ev);
      bBox(46.0, 104.0, -8.5, 30.5, eg + 22.5, eg + 22.95, BL_STONE, BL_TURF);
      bBox(56.0, 94.0, 0.5, 21.5, eg + 22.95, eg + 23.6, BL_CREAM, BL_SHEEN);
    }
    lmDestruct = 0;
    builtBlaha = true;
  };

  for (let ai = 0; ai < (anchors || []).length; ai++) {
    const a = anchors[ai];
    if (a.key === "blaha") { buildBlaha(a); continue; }
    lmDestruct = LM_DESTRUCTIBLE.has(a.key) ? ((ai * 0.173) % 1) + 0.11 : 0;
    const ca = Math.cos(a.ang), sa = Math.sin(a.ang);
    let g = demAt(a.x, a.y);
    if (waterAt && BRIDGE_TOP[a.key] !== undefined)
      g = waterAt(a.y) + 8.5 - BRIDGE_TOP[a.key] - 0.08;
    // a railway bridge the player's line runs over carries the rails: its
    // deck goes at rail level, just under the ballast
    const rY = a.key === "eszakivasut" && railNear ? railNear(a.x, a.y) : null;
    if (rY !== null && isFinite(rY)) g = rY - BRIDGE_TOP[a.key] - 0.35;
    if (!isFinite(g)) continue;
    // u along the building's long axis, v across it, w up
    let P = (u, v, w) => [a.x + u * ca - v * sa, g + w, a.y + u * sa + v * ca];
    // a rectangular box in the local frame
    const box = (u0, u1, v0, v1, w0, w1, side, top) => {
      quad(P(u0, v0, w0), P(u1, v0, w0), P(u1, v0, w1), P(u0, v0, w1), side);
      quad(P(u1, v1, w0), P(u0, v1, w0), P(u0, v1, w1), P(u1, v1, w1), side);
      quad(P(u0, v1, w0), P(u0, v0, w0), P(u0, v0, w1), P(u0, v1, w1), side);
      quad(P(u1, v0, w0), P(u1, v1, w0), P(u1, v1, w1), P(u1, v0, w1), side);
      quad(P(u0, v0, w1), P(u1, v0, w1), P(u1, v1, w1), P(u0, v1, w1), top || side);
    };
    // local DEM offset relative to anchor elevation g so large plazas hug slopes
    const dg = (u, v) => {
      const h = demAt(a.x + u * ca - v * sa, a.y + u * sa + v * ca);
      return isFinite(h) ? h - g : 0;
    };
    const placeBox = (u0, u1, v0, v1, h0, h1, side, top, step = 10) => {
      const a0 = Math.min(u0, u1), a1 = Math.max(u0, u1);
      const b0 = Math.min(v0, v1), b1 = Math.max(v0, v1);
      const nu = Math.max(1, Math.ceil((a1 - a0) / step));
      const nv = Math.max(1, Math.ceil((b1 - b0) / step));
      for (let i = 0; i < nu; i++) {
        const ua = a0 + (a1 - a0) * (i / nu), ub = a0 + (a1 - a0) * ((i + 1) / nu);
        for (let j = 0; j < nv; j++) {
          const va = b0 + (b1 - b0) * (j / nv), vb = b0 + (b1 - b0) * ((j + 1) / nv);
          const d00 = dg(ua, va), d10 = dg(ub, va), d11 = dg(ub, vb), d01 = dg(ua, vb);
          quad(P(ua, va, d00 + h1), P(ub, va, d10 + h1), P(ub, vb, d11 + h1), P(ua, vb, d01 + h1), top || side);
          if (j === 0) quad(P(ua, va, d00 + h0), P(ub, va, d10 + h0), P(ub, va, d10 + h1), P(ua, va, d00 + h1), side);
          if (j === nv - 1) quad(P(ub, vb, d11 + h0), P(ua, vb, d01 + h0), P(ua, vb, d01 + h1), P(ub, vb, d11 + h1), side);
          if (i === 0) quad(P(ua, vb, d01 + h0), P(ua, va, d00 + h0), P(ua, va, d00 + h1), P(ua, vb, d01 + h1), side);
          if (i === nu - 1) quad(P(ub, va, d10 + h0), P(ub, vb, d11 + h0), P(ub, vb, d11 + h1), P(ub, va, d10 + h1), side);
        }
      }
    };
    const placeStrip = (uA, vA, uB, vB, halfW, h0, h1, side, top, step = 10) => {
      const du = uB - uA, dv = vB - vA, len = Math.hypot(du, dv);
      if (len < 0.05) return;
      const nx = (-dv / len) * halfW, ny = (du / len) * halfW;
      const n = Math.max(1, Math.ceil(len / step));
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n;
        const ua = uA + du * t0, va = vA + dv * t0, ub = uA + du * t1, vb = vA + dv * t1;
        const x0 = ua - nx, y0 = va - ny, x1 = ub - nx, y1 = vb - ny;
        const x2 = ub + nx, y2 = vb + ny, x3 = ua + nx, y3 = va + ny;
        const d0 = dg(x0, y0), d1 = dg(x1, y1), d2 = dg(x2, y2), d3 = dg(x3, y3);
        quad(P(x0, y0, d0 + h1), P(x1, y1, d1 + h1), P(x2, y2, d2 + h1), P(x3, y3, d3 + h1), top || side);
        quad(P(x0, y0, d0 + h0), P(x1, y1, d1 + h0), P(x1, y1, d1 + h1), P(x0, y0, d0 + h1), side);
        quad(P(x2, y2, d2 + h0), P(x3, y3, d3 + h0), P(x3, y3, d3 + h1), P(x2, y2, d2 + h1), side);
        if (i === 0) quad(P(x3, y3, d3 + h0), P(x0, y0, d0 + h0), P(x0, y0, d0 + h1), P(x3, y3, d3 + h1), side);
        if (i === n - 1) quad(P(x1, y1, d1 + h0), P(x2, y2, d2 + h0), P(x2, y2, d2 + h1), P(x1, y1, d1 + h1), side);
      }
    };
    const placePolySlab = (pts, h0, h1, side, top, step = 10) => {
      let area = 0, cu = 0, cv = 0;
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        area += ax * by - bx * ay;
        cu += ax; cv += ay;
      }
      const ring = area < 0 ? [...pts].reverse() : pts;
      cu /= ring.length; cv /= ring.length;
      const dc = dg(cu, cv), pc = P(cu, cv, dc + h1);
      for (let i = 0; i < ring.length; i++) {
        const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
        const seg = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
        for (let s = 0; s < seg; s++) {
          const ua = ax + (bx - ax) * (s / seg), va = ay + (by - ay) * (s / seg);
          const ub = ax + (bx - ax) * ((s + 1) / seg), vb = ay + (by - ay) * ((s + 1) / seg);
          const da = dg(ua, va), db = dg(ub, vb);
          tri(pc, P(ua, va, da + h1), P(ub, vb, db + h1), top || side);
          quad(P(ua, va, da + h0), P(ub, vb, db + h0), P(ub, vb, db + h1), P(ua, va, da + h1), side);
        }
      }
    };
    const zebraStripes = (uA, vA, uB, vB, crossW, hBase, count = 6, col = [0.92, 0.92, 0.90]) => {
      const du = uB - uA, dv = vB - vA, len = Math.hypot(du, dv) || 1;
      const nx = (-dv / len) * (crossW * 0.5), ny = (du / len) * (crossW * 0.5);
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        const cu = uA + du * t, cv = vA + dv * t;
        placeStrip(cu - nx, cv - ny, cu + nx, cv + ny, 0.28, hBase - 0.01, hBase + 0.025, col, col, 6);
      }
    };



    if (a.id && a.id.startsWith("pilis_")) {
      const type = a.type;
      if (type === "tunnel") {
        box(-20, 20, -7.5, 7.5, 0, 10, LM_STONE2, LM_STONE2);
      } else if (type === "bridge") {
        box(-50, 50, -6, 6, -5, 0, LM_BRICK, LM_BRICK);
      } else if (type === "historic") {
        box(-2.5, 2.5, -2.5, 2.5, 0, 8, LM_STONE, LM_STONE);
      }
      continue;
    }

    if (a.key === "nyugati") {
      // The Eiffel trainshed: a single iron and glass vault over the platforms,
      // 42 m of span and 25 m to the crown, with the famous glazed gable at the
      // buffer-stop end and the head building across the far one.
      const HL = Math.min(a.hu, 78);          // half length along the platforms
      const SP = 21.5, RISE = 25.0;           // half span, crown height
      const SEG = 14;
      const arc = (t) => {
        const th = Math.PI * t;
        return [-Math.cos(th) * SP, Math.sin(th) * RISE];
      };
      // the vault, alternating iron ribs and glazing so it reads as a shed
      for (let i = 0; i < SEG; i++) {
        const [v0, w0] = arc(i / SEG), [v1, w1] = arc((i + 1) / SEG);
        const bays = 11;
        for (let b = 0; b < bays; b++) {
          const u0 = -HL + (2 * HL) * b / bays, u1 = -HL + (2 * HL) * (b + 1) / bays;
          const rib = (b % 2) === 0;
          quad(P(u0, v0, w0), P(u1, v0, w0), P(u1, v1, w1), P(u0, v1, w1),
            rib ? LM_IRON : LM_GLASS);
        }
      }
      // the glazed gable over the tracks, with its arched ironwork
      for (let i = 0; i < SEG; i++) {
        const [v0, w0] = arc(i / SEG), [v1, w1] = arc((i + 1) / SEG);
        quad(P(-HL, v0, 0), P(-HL, v1, 0), P(-HL, v1, w1), P(-HL, v0, w0), LM_GLASSL);
        // radiating ribs
        quad(P(-HL - 0.6, v0 * 0.99, w0 * 0.99), P(-HL - 0.6, v1 * 0.99, w1 * 0.99),
          P(-HL - 0.6, v1 * 0.92, w1 * 0.92), P(-HL - 0.6, v0 * 0.92, w0 * 0.92), LM_IRON);
      }
      // side walls under the springing of the arch
      for (const s of [-1, 1])
        quad(P(-HL, s * SP, 0), P(HL, s * SP, 0), P(HL, s * SP, 5.5), P(-HL, s * SP, 5.5), LM_STONE2);
      // the head building across the far end, facing the Nagykörút
      box(HL, HL + 26, -SP - 12, SP + 12, 0, 19, LM_STONE, LM_SLATE);
      // its cornice and the two pavilion towers
      box(HL - 1, HL + 27, -SP - 13, SP + 13, 19, 21, LM_STONE2, LM_SLATE);
      for (const s of [-1, 1]) {
        box(HL + 2, HL + 22, s * (SP + 2), s * (SP + 12), 21, 30, LM_STONE, LM_SLATE);
        // a mansard cap, drawn as a short taper
        quad(P(HL + 2, s * (SP + 2), 30), P(HL + 22, s * (SP + 2), 30),
          P(HL + 18, s * (SP + 6), 37), P(HL + 6, s * (SP + 6), 37), LM_SLATE);
        quad(P(HL + 22, s * (SP + 2), 30), P(HL + 22, s * (SP + 12), 30),
          P(HL + 18, s * (SP + 8), 37), P(HL + 18, s * (SP + 6), 37), LM_SLATE);
        quad(P(HL + 2, s * (SP + 12), 30), P(HL + 2, s * (SP + 2), 30),
          P(HL + 6, s * (SP + 6), 37), P(HL + 6, s * (SP + 8), 37), LM_SLATE);
        // the clock face
        quad(P(HL + 8, s * (SP + 12.2), 24), P(HL + 16, s * (SP + 12.2), 24),
          P(HL + 16, s * (SP + 12.2), 28), P(HL + 8, s * (SP + 12.2), 28), [0.88, 0.86, 0.78]);
      }
      // ticket wings flanking the shed
      for (const s of [-1, 1])
        box(-HL * 0.5, HL, s * (SP + 1), s * (SP + 11), 0, 9.5, LM_STONE2, LM_SLATE);

    } else if (a.key === "westend") {
      // WestEnd City Center: Nyugati approach tracks stay 100% OPEN TO THE SKY
      // on dark ballast (v ∈ [-92, -37]); the 3-ha Millennium Tetőkert sits on
      // top of the WestEnd mall roof itself (u ∈ [-175, +56], v ∈ [-34.5, +28.0])
      // alongside the NE rooftop Parkoló + helix ramp (u ∈ [+58, +154]) and
      // Ferdinánd híd overpass (u ∈ [+162, +178]).
      const W_STONE = [0.54, 0.52, 0.49], W_BAND = [0.43, 0.41, 0.39];
      const W_CONC = [0.58, 0.58, 0.56], W_ASPH = [0.24, 0.25, 0.27];
      const W_WOOD = [0.58, 0.40, 0.25], W_STEEL = [0.85, 0.86, 0.88];
      const W_DARK = [0.24, 0.26, 0.29], W_WHITE = [0.92, 0.92, 0.90];
      const W_BALL = [0.27, 0.24, 0.21];
      const MALL_TOP = 12.92; // flush with real 12.8 m OSM WestEnd mall eave

      // Váci út / Nyugati tér NW forecourt apron (strictly North of tracks)
      placeBox(-254, -185, -35, 16, -0.15, 0.26, W_BAND, W_STONE, 10);
      placeBox(-188, 156, -37.2, -35.2, -0.15, 0.26, W_BAND, W_STONE, 10);
      // Dark railway ballast bed & concrete island platforms open to the sky over Nyugati throat (v ∈ [-162, -72])
      placeBox(-215, 162, -162, -72, -0.18, 0.04, W_BALL, W_BALL, 12);
      for (const pv of [-136.0, -118.0, -100.0]) {
        placeBox(-190, 96, pv - 2.0, pv + 2.0, 0.04, 0.38, W_BAND, W_STONE, 10);
      }

      // Stepped west prow entrance canopy & glazed curtain-wall storefront along SE arcade
      for (let s = 0; s < 3; s++) {
        placeBox(-240 + s * 1.4, -226, -34 + s * 1.5, -22 - s * 1.5, 0.26, 0.45 + s * 0.16, W_BAND, W_STONE, 8);
      }
      quad(P(-226, -46.9, dg(-226, -46.9) + 0.5), P(-233.2, -23.2, dg(-233.2, -23.2) + 0.5),
        P(-233.2, -23.2, dg(-233.2, -23.2) + 9.2), P(-226, -46.9, dg(-226, -46.9) + 9.2), LM_GLASSL);
      quad(P(-186, -36.2, dg(-186, -36.2) + 0.6), P(154, -36.2, dg(154, -36.2) + 0.6),
        P(154, -36.2, dg(154, -36.2) + 5.8), P(-186, -36.2, dg(-186, -36.2) + 5.8), LM_GLASS);
      box(-188, 155, -39.5, -35.8, 5.4, 5.9, W_STEEL, LM_ZINC);
      for (let u = -182; u <= 150; u += 18) {
        box(u - 0.18, u + 0.18, -39.2, -38.8, 0.25, 5.4, [0.36, 0.38, 0.42]);
      }

      // Glazed barrel-vault skylight atrium arcade along spine (flush with MALL_TOP)
      const atrU0 = -170, atrU1 = 54, atrVc = -2.0, atrSP = 7.2, atrWall = MALL_TOP + 1.1;
      box(atrU0, atrU1, atrVc - atrSP - 0.5, atrVc + atrSP + 0.5, 11.4, atrWall, W_STEEL, [0.46, 0.48, 0.52]);
      const SEG = 10, RISE = 5.0;
      for (let i = 0; i < SEG; i++) {
        const t0 = i / SEG, t1 = (i + 1) / SEG;
        const v0 = atrVc - Math.cos(Math.PI * t0) * atrSP;
        const v1 = atrVc - Math.cos(Math.PI * t1) * atrSP;
        const w0 = atrWall + Math.sin(Math.PI * t0) * RISE;
        const w1 = atrWall + Math.sin(Math.PI * t1) * RISE;
        quad(P(atrU0, v0, w0), P(atrU1, v0, w0), P(atrU1, v1, w1), P(atrU0, v1, w1),
          i % 2 ? LM_GLASSL : [0.64, 0.74, 0.80]);
      }
      for (let ribU = atrU0; ribU <= atrU1; ribU += 14) {
        box(ribU - 0.25, ribU + 0.25, atrVc - atrSP - 0.4, atrVc + atrSP + 0.4, atrWall - 0.1, atrWall + RISE + 0.25, W_STEEL, W_STEEL);
      }
      // Twin glazed atrium lantern rotundas at west & east concourse hubs
      for (const hubU of [-130, 12]) {
        box(hubU - 8, hubU + 8, atrVc - 9, atrVc + 9, atrWall, atrWall + 5.2, LM_GLASSL, W_STEEL);
        box(hubU - 5.5, hubU + 5.5, atrVc - 6, atrVc + 6, atrWall + 5.2, atrWall + 7.0, LM_GLASS, LM_ZINC);
      }

      // 1) WestEnd 3-ha Millennium Tetőkert atop the WestEnd Mall roof (u ∈ [-175, +56], v ∈ [-34.5, +28.0])
      const GD_W = MALL_TOP + 0.12;
      box(-175, 56, -34.5, 28.0, MALL_TOP - 0.2, GD_W, W_CONC, W_STONE);
      box(-175, 56, -34.8, -34.0, GD_W, GD_W + 1.15, W_CONC, W_STEEL);
      box(-175, 56, 27.2, 28.0, GD_W, GD_W + 1.15, W_CONC, W_STEEL);
      // Stepped lower sun-deck terrace (v ∈ [-34.5, -24.5], w = 10.6..GD_W) along south mall flank
      box(-168, 52, -34.2, -24.8, 10.6, GD_W, W_BAND, W_WOOD);
      // Longitudinal rooftop stone promenade bands
      box(-170, 52, -24.0, -17.5, GD_W, GD_W + 0.12, W_BAND, [0.58, 0.56, 0.52]);
      box(-170, 52, 8.5, 14.5, GD_W, GD_W + 0.12, W_BAND, [0.58, 0.56, 0.52]);

      // Lush green rooftop lawn beds + 28 rooftop trees sitting cleanly on the mall roof
      const addRoofTree = (tx, tv, h) => {
        const wp = P(tx, tv, GD_W + 0.55);
        addLeafTree(wp[0], wp[1], wp[2], Math.max(5.5, h * 1.25), Math.max(3.8, h * 0.72), [2, 9, 15, 12]);
      };
      for (const [u0, u1, v0, v1] of [
        [-168, -116, -16.0, -10.0], [-108, -56, -16.0, -10.0], [-48, 4, -16.0, -10.0], [12, 52, -16.0, -10.0],
        [-168, -116, 15.5, 25.5], [-108, -56, 15.5, 25.5], [-48, 4, 15.5, 25.5], [12, 52, 15.5, 25.5]
      ]) {
        box(u0, u1, v0, v1, GD_W, GD_W + 0.48, W_BAND, [0.26, 0.48, 0.24]);
        box(u0 + 0.6, u1 - 0.6, v0 + 0.6, v1 - 0.6, GD_W + 0.48, GD_W + 0.78, [0.22, 0.42, 0.21], [0.31, 0.54, 0.27]);
        const tv = (v0 + v1) * 0.5;
        for (let tx = u0 + 8; tx <= u1 - 8; tx += 15) {
          addRoofTree(tx, tv, 4.8);
        }
      }

      // Timber-and-steel rooftop pergolas & benches along the Tetőkert promenade
      for (let pu = -148; pu <= 32; pu += 36) {
        const pU0 = pu, pU1 = pu + 18, pV0 = -23.5, pV1 = -18.0;
        for (const cu of [pU0, pU0 + 9, pU1]) {
          for (const cv of [pV0, pV1]) {
            box(cu - 0.14, cu + 0.14, cv - 0.14, cv + 0.14, GD_W + 0.10, GD_W + 3.15, W_DARK);
          }
        }
        box(pU0 - 0.3, pU1 + 0.3, pV0 - 0.18, pV0 + 0.18, GD_W + 3.05, GD_W + 3.30, W_STEEL);
        box(pU0 - 0.3, pU1 + 0.3, pV1 - 0.18, pV1 + 0.18, GD_W + 3.05, GD_W + 3.30, W_STEEL);
        for (let sl = pU0; sl <= pU1; sl += 1.8) {
          box(sl - 0.11, sl + 0.11, pV0 - 0.35, pV1 + 0.35, GD_W + 3.30, GD_W + 3.50, W_WOOD, W_WOOD);
        }
        for (const bu of [pU0 + 4.5, pU0 + 13.5]) {
          box(bu - 1.1, bu + 1.1, pV1 + 0.2, pV1 + 0.8, GD_W + 0.12, GD_W + 0.58, W_DARK, W_WOOD);
        }
      }

      // 2) NE Mall Wing Rooftop Parking Deck (Parkoló) + Helix Ramp (u ∈ [+58, +154], v ∈ [-34.5, +28.0])
      const PK_TOP = GD_W + 0.15;
      box(58, 154, -34.5, 28.0, MALL_TOP - 0.2, PK_TOP, W_CONC, W_ASPH);
      box(58, 154, -34.7, -33.9, PK_TOP, PK_TOP + 1.05, W_CONC, W_BAND);
      box(58, 154, 27.2, 28.0, PK_TOP, PK_TOP + 1.05, W_CONC, W_BAND);
      box(153.2, 154.0, -34.5, 28.0, PK_TOP, PK_TOP + 1.05, W_CONC, W_BAND);
      for (const [y0, y1] of [[-31.5, -26.0], [-18.0, -12.5], [-8.5, -3.0], [5.0, 10.5]]) {
        box(64, 128, y0 - 0.08, y0 + 0.08, PK_TOP, PK_TOP + 0.03, W_WHITE, W_WHITE);
        box(64, 128, y1 - 0.08, y1 + 0.08, PK_TOP, PK_TOP + 0.03, W_WHITE, W_WHITE);
        for (let bu = 64; bu <= 128; bu += 3.2) {
          box(bu - 0.07, bu + 0.07, y0, y1, PK_TOP, PK_TOP + 0.03, W_WHITE, W_WHITE);
        }
      }
      // Circular access helix ramp tower at NE end beside Ferdinánd híd (hxU = 144, hxV = -8)
      const hxU = 144.0, hxV = -8.0, hxR = 11.5, hxSeg = 12;
      const hxG = dg(hxU, hxV);
      for (let i = 0; i < hxSeg; i++) {
        const a0 = (i / hxSeg) * Math.PI * 2, a1 = ((i + 1) / hxSeg) * Math.PI * 2;
        const p0o = [hxU + Math.cos(a0) * hxR, hxV + Math.sin(a0) * hxR];
        const p1o = [hxU + Math.cos(a1) * hxR, hxV + Math.sin(a1) * hxR];
        const p0i = [hxU + Math.cos(a0) * (hxR - 4.2), hxV + Math.sin(a0) * (hxR - 4.2)];
        const p1i = [hxU + Math.cos(a1) * (hxR - 4.2), hxV + Math.sin(a1) * (hxR - 4.2)];
        quad(P(p0o[0], p0o[1], hxG + 0.2), P(p1o[0], p1o[1], hxG + 0.2),
          P(p1o[0], p1o[1], PK_TOP + 1.05), P(p0o[0], p0o[1], PK_TOP + 1.05), W_CONC);
        const hRamp0 = hxG + 0.4 + (i / hxSeg) * (PK_TOP - hxG - 0.4);
        const hRamp1 = hxG + 0.4 + ((i + 1) / hxSeg) * (PK_TOP - hxG - 0.4);
        quad(P(p0i[0], p0i[1], hRamp0), P(p0o[0], p0o[1], hRamp0),
          P(p1o[0], p1o[1], hRamp1), P(p1i[0], p1i[1], hRamp1), W_ASPH);
      }
      box(hxU - 4.8, hxU + 4.8, hxV - 4.8, hxV + 4.8, hxG + 0.1, PK_TOP + 1.4, W_BAND, W_CONC);
      // 18 colourful low-poly parked cars sitting cleanly in the rooftop parking bays
      const carCols = [
        [0.78, 0.80, 0.82], [0.16, 0.26, 0.46], [0.88, 0.88, 0.86], [0.58, 0.16, 0.18],
        [0.26, 0.28, 0.31], [0.34, 0.48, 0.62], [0.76, 0.70, 0.56], [0.72, 0.18, 0.16],
        [0.44, 0.46, 0.49], [0.18, 0.36, 0.30], [0.84, 0.82, 0.78], [0.22, 0.22, 0.25],
      ];
      const carSlots = [
        [66, -28.8], [72.4, -28.8], [82, -28.8], [94.8, -28.8], [107.6, -28.8],
        [69.2, -15.2], [78.8, -15.2], [91.6, -15.2], [110.8, -15.2],
        [66, -5.8], [75.6, -5.8], [88.4, -5.8], [101.2, -5.8], [117.2, -5.8],
        [69.2, 7.8], [85.2, 7.8], [98, 7.8], [114, 7.8],
      ];
      carSlots.forEach(([cu, cv], idx) => {
        const col = carCols[idx % carCols.length];
        box(cu - 0.92, cu + 0.92, cv - 2.15, cv + 2.15, PK_TOP + 0.16, PK_TOP + 0.86, col, col);
        box(cu - 0.80, cu + 0.80, cv - 1.15, cv + 0.95, PK_TOP + 0.86, PK_TOP + 1.46, [0.18, 0.22, 0.26], col);
        for (const wy of [-1.45, 1.45]) {
          box(cu - 0.96, cu + 0.96, cv + wy - 0.32, cv + wy + 0.32, PK_TOP + 0.02, PK_TOP + 0.50, [0.12, 0.12, 0.14]);
        }
      });

      // 3) Ferdinánd híd concrete overpass bridge spanning cleanly across all NE throat tracks (u ∈ [162, 178], v ∈ [-168, 32])
      const FH_LO = 8.4, FH_HI = 9.6;
      box(162, 178, -168, 32, FH_LO, FH_HI, W_CONC, W_ASPH);
      box(162, 162.8, -168, 32, FH_HI, FH_HI + 1.05, W_CONC, W_STEEL);
      box(177.2, 178, -168, 32, FH_HI, FH_HI + 1.05, W_CONC, W_STEEL);
      for (const pv of [-164, -124, -84, -62, 22.0]) {
        const pG = dg(170, pv);
        box(168.8, 171.2, pv - 0.9, pv + 0.9, pG - 0.3, FH_LO, W_CONC, W_CONC);
      }

      // 4) Eiffel Tér Park strictly SE of the Nyugati railway tracks (v ∈ [-214, -168], clear of track_down at v = -148)
      placeBox(-185, -45, -214, -168, -0.15, 0.28, W_BAND, W_STONE, 12);
      placeBox(-175, -120, -206, -174, 0.26, 0.54, W_BAND, [0.24, 0.48, 0.22], 10);
      placeBox(-108, -52, -206, -174, 0.26, 0.54, W_BAND, [0.24, 0.48, 0.22], 10);
      for (const [eu, ev] of [
        [-164, -198], [-146, -186], [-130, -198], [-98, -190], [-78, -180], [-60, -196],
        [-154, -178], [-88, -200], [-66, -178]
      ]) {
        const eg = dg(eu, ev);
        const wp = P(eu, ev, eg + 0.48);
        addLeafTree(wp[0], wp[1], wp[2], 8.6, 5.8);
      }

    } else if (a.key === "roundhouse") {
      // A running shed is a segment of an annulus around the turntable, with
      // one road per stall. The pit sits at the centre of that arc, which is
      // why the two are built together and never drift apart.
      const RI = 17, RO = 54, N = 16;
      const A0 = -Math.PI * 0.52, A1 = Math.PI * 0.52;
      for (let i = 0; i < N; i++) {
        const t0 = A0 + (A1 - A0) * i / N, t1 = A0 + (A1 - A0) * (i + 1) / N;
        const c0 = Math.cos(t0), s0 = Math.sin(t0);
        const c1 = Math.cos(t1), s1 = Math.sin(t1);
        const H = 11.5;
        // outer wall, inner wall with the stall opening, and the roof
        quad(P(c0 * RO, s0 * RO, 0), P(c1 * RO, s1 * RO, 0),
          P(c1 * RO, s1 * RO, H), P(c0 * RO, s0 * RO, H), LM_BRICK);
        quad(P(c1 * RI, s1 * RI, 0), P(c0 * RI, s0 * RI, 0),
          P(c0 * RI, s0 * RI, H), P(c1 * RI, s1 * RI, H),
          (i % 2) ? LM_BRICK2 : [0.16, 0.15, 0.14]);          // alternate doorways
        quad(P(c0 * RI, s0 * RI, H), P(c0 * RO, s0 * RO, H),
          P(c1 * RO, s1 * RO, H), P(c1 * RI, s1 * RI, H), LM_SLATE);
        // a smoke vent ridge along the roof
        quad(P(c0 * (RI + RO) * 0.5, s0 * (RI + RO) * 0.5, H), P(c1 * (RI + RO) * 0.5, s1 * (RI + RO) * 0.5, H),
          P(c1 * (RI + RO) * 0.5, s1 * (RI + RO) * 0.5, H + 1.6),
          P(c0 * (RI + RO) * 0.5, s0 * (RI + RO) * 0.5, H + 1.6), LM_IRON);
      }
      // end walls
      for (const [t, col] of [[A0, LM_BRICK2], [A1, LM_BRICK2]]) {
        const c = Math.cos(t), s = Math.sin(t);
        quad(P(c * RI, s * RI, 0), P(c * RO, s * RO, 0), P(c * RO, s * RO, 11.5), P(c * RI, s * RI, 11.5), col);
      }
      // the turntable: a pit and a girder bridge across it
      const RP = 12.5, PN = 24;
      for (let i = 0; i < PN; i++) {
        const t0 = i / PN * 6.28318, t1 = (i + 1) / PN * 6.28318;
        const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        quad(P(c0 * RP, s0 * RP, 0), P(c1 * RP, s1 * RP, 0),
          P(c1 * RP, s1 * RP, -2.2), P(c0 * RP, s0 * RP, -2.2), LM_CONC);
        tri(P(0, 0, -2.2), P(c1 * RP, s1 * RP, -2.2), P(c0 * RP, s0 * RP, -2.2), [0.22, 0.21, 0.20]);
      }
      box(-RP, RP, -1.5, 1.5, -0.6, 0.9, LM_RUST, [0.30, 0.28, 0.26]);
      for (const s of [-1, 1])
        quad(P(-RP, s * 1.6, 0.9), P(RP, s * 1.6, 0.9), P(RP, s * 1.6, 2.6), P(-RP, s * 1.6, 2.6), LM_IRON);

    } else if (a.key === "viztorony" || a.key === "istvantelek") {
      // An octagonal brick water tower: shaft, a wider tank, a conical cap.
      const R = Math.max(4.5, Math.min(a.hu, a.hv) * 0.78);
      const N = 8, SH = 24, TK = 9;
      const pt = (i, r, w) => {
        const t = (i / N) * 6.28318 + 0.3927;
        return P(Math.cos(t) * r, Math.sin(t) * r, w);
      };
      for (let i = 0; i < N; i++) {
        quad(pt(i, R, 0), pt(i + 1, R, 0), pt(i + 1, R, SH), pt(i, R, SH),
          (i % 2) ? LM_BRICK : LM_BRICK2);
        quad(pt(i, R * 1.45, SH), pt(i + 1, R * 1.45, SH),
          pt(i + 1, R * 1.45, SH + TK), pt(i, R * 1.45, SH + TK), LM_BRICK);
        // the corbel under the tank
        quad(pt(i, R, SH - 1.2), pt(i + 1, R, SH - 1.2),
          pt(i + 1, R * 1.45, SH), pt(i, R * 1.45, SH), LM_STONE2);
        // conical roof
        tri(pt(i, R * 1.45, SH + TK), pt(i + 1, R * 1.45, SH + TK),
          P(0, 0, SH + TK + 6), LM_SLATE);
        // a window band on the tank
        quad(pt(i, R * 1.47, SH + 2.5), pt(i + 1, R * 1.47, SH + 2.5),
          pt(i + 1, R * 1.47, SH + 5.0), pt(i, R * 1.47, SH + 5.0), [0.15, 0.16, 0.18]);
      }

    } else if (a.key === "maria_valeria") {
      // Mária Valéria híd, Esztergom – Párkány (1895, rebuilt 2001): five
      // steel through-truss spans whose top chords arch over each span, on
      // stone piers. Length from its OSM way; the deck is the road layer's.
      const TR = [0.30, 0.40, 0.36], PIER = [0.72, 0.70, 0.64];
      const N = 5, SPAN = 2 * a.hu / N, DECK = 10.0;
      for (let i = 0; i < N; i++) {
        const x0 = -a.hu + i * SPAN, x1 = x0 + SPAN;
        if (i > 0) box(x0 - 3.5, x0 + 3.5, -7, 7, 0, DECK, PIER, PIER);
        const rise = i === 2 ? 17 : 13;                  // the middle span is the tallest
        const K = 10;
        for (const sg of [-1, 1]) {
          const v = sg * 6.2;
          for (let k = 0; k < K; k++) {
            const u0 = x0 + SPAN * k / K, u1 = x0 + SPAN * (k + 1) / K;
            const top = (u) => DECK + 3 + rise * Math.sin(Math.PI * (u - x0) / SPAN);
            quad(P(u0, v - 0.3, top(u0)), P(u1, v - 0.3, top(u1)),
              P(u1, v + 0.3, top(u1)), P(u0, v + 0.3, top(u0)), TR);          // top chord
            quad(P(u0, v - 0.3, DECK), P(u1, v - 0.3, DECK),
              P(u1, v + 0.3, DECK + 0.6), P(u0, v + 0.3, DECK + 0.6), TR);     // bottom chord
            // diagonals, alternating
            const [ua, ub] = k % 2 ? [u0, u1] : [u1, u0];
            quad(P(ua - 0.25, v, DECK), P(ua + 0.25, v, DECK),
              P(ub + 0.25, v, top(ub)), P(ub - 0.25, v, top(ub)), TR);
          }
        }
        // cross bracing over the roadway
        for (let k = 1; k < 5; k++) {
          const u = x0 + SPAN * k / 5;
          const tp = DECK + 3 + rise * Math.sin(Math.PI * k / 5);
          quad(P(u - 0.25, -6.2, tp), P(u + 0.25, -6.2, tp), P(u + 0.25, 6.2, tp), P(u - 0.25, 6.2, tp), TR);
        }
      }

    } else if (a.key === "esztergom") {
      // Esztergom Basilica, on the Castle Hill above the Danube: the largest
      // church in Hungary. Position, direction and size from its OSM outline
      // (the anchor); the shape from the building — a long nave, a front
      // portico of eight columns between two bell towers, and over the
      // crossing a tall drum ringed with columns under a green copper dome,
      // about 100 m to the cross. Real proportions, drawn simply.
      const L = Math.max(50, a.hu), Wd = Math.max(20, Math.min(a.hv, 26));
      const STONE = [0.84, 0.80, 0.70], STONE_D = [0.70, 0.66, 0.58];
      const COPPER = [0.36, 0.56, 0.48], COPPER_D = [0.28, 0.44, 0.38];
      // nave and aisles
      box(-L, L * 0.62, -Wd, Wd, 0, 32, STONE, LM_SLATE);
      // the front: portico of eight columns and a pediment, at the -u end
      const fu = -L;
      box(fu - 7, fu, -Wd * 0.62, Wd * 0.62, 0, 3.5, STONE_D, STONE_D);        // steps
      for (let i = 0; i < 8; i++) {
        const v = -Wd * 0.55 + (Wd * 1.1) * i / 7;
        box(fu - 6.2, fu - 4.4, v - 0.9, v + 0.9, 3.5, 25, STONE, STONE);
      }
      box(fu - 7, fu, -Wd * 0.62, Wd * 0.62, 25, 29, STONE, STONE);           // entablature
      tri(P(fu - 7, -Wd * 0.62, 29), P(fu - 7, Wd * 0.62, 29), P(fu - 7, 0, 36), STONE_D);
      quad(P(fu - 7, -Wd * 0.62, 29), P(fu, -Wd * 0.62, 29), P(fu, 0, 36), P(fu - 7, 0, 36), LM_SLATE);
      quad(P(fu, Wd * 0.62, 29), P(fu - 7, Wd * 0.62, 29), P(fu - 7, 0, 36), P(fu, 0, 36), LM_SLATE);
      // two bell towers at the front corners, with small copper domes
      for (const sg of [-1, 1]) {
        const v0 = sg * Wd * 0.62, v1 = sg * (Wd + 2);
        box(fu, fu + 12, Math.min(v0, v1), Math.max(v0, v1), 0, 52, STONE, STONE);
        const cu = fu + 6, cv = (v0 + v1) / 2;
        for (let i = 0; i < 8; i++) {
          const t0 = i / 8 * 6.2832, t1 = (i + 1) / 8 * 6.2832;
          tri(P(cu + Math.cos(t0) * 5, cv + Math.sin(t0) * 5, 52),
            P(cu + Math.cos(t1) * 5, cv + Math.sin(t1) * 5, 52), P(cu, cv, 60), COPPER);
        }
      }
      // the drum and dome over the crossing, towards the apse end
      const du = L * 0.18, R0 = 17.5, N = 24;
      const ring = (i, r, w) => { const t = i / N * 6.2832; return P(du + Math.cos(t) * r, Math.sin(t) * r, w); };
      for (let i = 0; i < N; i++) {
        // drum, with a ring of columns as alternating light and shadow
        quad(ring(i, R0, 32), ring(i + 1, R0, 32), ring(i + 1, R0, 58), ring(i, R0, 58),
          (i % 2) ? STONE : STONE_D);
        quad(ring(i, R0 + 1.2, 58), ring(i + 1, R0 + 1.2, 58), ring(i + 1, R0 + 1.2, 61), ring(i, R0 + 1.2, 61), STONE);
        // the dome itself: five rings on a circular profile
        let prevR = R0, prevW = 61;
        for (let k = 1; k <= 5; k++) {
          const th = k / 5 * Math.PI * 0.5;
          const r = R0 * Math.cos(th), w = 61 + Math.sin(th) * 24;
          quad(ring(i, prevR, prevW), ring(i + 1, prevR, prevW), ring(i + 1, r, w), ring(i, r, w),
            (i % 3 === 0) ? COPPER_D : COPPER);
          prevR = r; prevW = w;
        }
        // lantern
        quad(ring(i, 3.2, 85), ring(i + 1, 3.2, 85), ring(i + 1, 3.2, 93), ring(i, 3.2, 93), STONE);
        tri(ring(i, 3.6, 93), ring(i + 1, 3.6, 93), P(du, 0, 98), COPPER);
      }
      // the cross
      box(du - 0.25, du + 0.25, -0.25, 0.25, 98, 103, [0.85, 0.72, 0.30]);
      box(du - 0.25, du + 0.25, -1.4, 1.4, 101, 101.6, [0.85, 0.72, 0.30]);
      // the apse
      for (let i = 0; i < 12; i++) {
        const t0 = -Math.PI / 2 + i / 12 * Math.PI, t1 = -Math.PI / 2 + (i + 1) / 12 * Math.PI;
        const ea = L * 0.62;
        quad(P(ea + Math.cos(t0) * Wd * 0.8, Math.sin(t0) * Wd * 0.8, 0),
          P(ea + Math.cos(t1) * Wd * 0.8, Math.sin(t1) * Wd * 0.8, 0),
          P(ea + Math.cos(t1) * Wd * 0.8, Math.sin(t1) * Wd * 0.8, 28),
          P(ea + Math.cos(t0) * Wd * 0.8, Math.sin(t0) * Wd * 0.8, 28), STONE);
        tri(P(ea + Math.cos(t0) * Wd * 0.8, Math.sin(t0) * Wd * 0.8, 28),
          P(ea + Math.cos(t1) * Wd * 0.8, Math.sin(t1) * Wd * 0.8, 28), P(ea, 0, 34), LM_SLATE);
      }

    } else if (a.key === "cementworks") {
      // The Váci cementgyár — Duna Dráva Cement, 356 m off the line at km 37,
      // and the most conspicuous thing on that side of the river.
      //
      // Anchored to its named `landuse=industrial` relation: centre, axis and
      // extent all come from the site polygon, so nothing here is a typed
      // coordinate. The PLANT is invented — OSM has the halls but nothing
      // about what stands on them, and a cement works without its preheater
      // tower is a shed. Mark's licence, and taken deliberately: the shapes
      // are what a dry-process works looks like from a train, at the sizes
      // the real one has, in the place the data puts it.
      //
      // The site is 1.7 km across because it takes in the quarry and the
      // stockyard; the plant proper is a couple of hundred metres, so it is
      // built to its own scale about the site's centre rather than stretched
      // to fill it.
      const CONC = [0.70, 0.68, 0.63], CONC2 = [0.60, 0.58, 0.54];
      const RUST2 = [0.44, 0.33, 0.25];
      // the preheater tower: 98 m, square, stepped in twice
      box(-16, 16, -14, 14, 0, 62, CONC, CONC2);
      box(-13, 13, -11, 11, 62, 84, CONC, CONC2);
      box(-9, 9, -8, 8, 84, 98, CONC2, [0.52, 0.50, 0.47]);
      // the stack beside it, banded
      for (let i = 0; i < 8; i++) {
        const w0 = i * 11, w1 = w0 + 11;
        box(30, 36, -3, 3, w0, w1, (i % 2) ? [0.78, 0.76, 0.71] : [0.58, 0.24, 0.19],
          CONC2);
      }
      // two rotary kilns, running away from the tower and tilted a little,
      // which is how a kiln is: it turns and the meal walks down it
      for (const off of [-22, 22]) {
        const SEG = 9;
        for (let i = 0; i < SEG; i++) {
          const u0 = 26 + i * 10, u1 = u0 + 10;
          const w0 = 26 - i * 1.1, w1 = w0 - 1.1;
          box(u0, u1, off - 3.2, off + 3.2, w0 - 3.2, w1 + 3.2,
            (i % 3 === 0) ? RUST2 : CONC2, CONC2);
        }
      }
      // clinker silos: four fat cylinders, drawn as octagons
      for (let k = 0; k < 4; k++) {
        const cu = -70 - (k % 2) * 34, cv = -30 + ((k / 2) | 0) * 60;
        const R = 15;
        for (let i = 0; i < 8; i++) {
          const t0 = i / 8 * Math.PI * 2, t1 = (i + 1) / 8 * Math.PI * 2;
          const p0 = [cu + Math.cos(t0) * R, cv + Math.sin(t0) * R];
          const p1 = [cu + Math.cos(t1) * R, cv + Math.sin(t1) * R];
          quad(P(p0[0], p0[1], 0), P(p1[0], p1[1], 0),
            P(p1[0], p1[1], 44), P(p0[0], p0[1], 44), i % 2 ? CONC : CONC2);
          tri(P(p0[0], p0[1], 44), P(p1[0], p1[1], 44), P(cu, cv, 47), CONC2);
        }
      }
      // the covered limestone store: a long barrel hall
      const HL = 96, HR = 26;
      for (let i = 0; i < 7; i++) {
        const t0 = Math.PI * i / 7, t1 = Math.PI * (i + 1) / 7;
        const v0 = 70 - Math.cos(t0) * HR, v1 = 70 - Math.cos(t1) * HR;
        const w0 = Math.sin(t0) * 20, w1 = Math.sin(t1) * 20;
        quad(P(-HL, v0, w0), P(HL, v0, w0), P(HL, v1, w1), P(-HL, v1, w1),
          (i % 2) ? [0.55, 0.55, 0.53] : [0.47, 0.47, 0.46]);
      }

    } else if (a.key === "futohaz") {
      // a plain running shed: a long hall with a shallow roof and end doors
      const HL = Math.max(18, a.hu), HW = Math.max(10, a.hv);
      box(-HL, HL, -HW, HW, 0, 9, LM_BRICK, LM_SLATE);
      quad(P(-HL - 0.3, -HW * 0.7, 0), P(-HL - 0.3, HW * 0.7, 0),
        P(-HL - 0.3, HW * 0.7, 6.5), P(-HL - 0.3, -HW * 0.7, 6.5), [0.16, 0.15, 0.14]);

    } else if (a.key === "carriageworks") {
      // Dunakeszi Járműjavító (Rolling stock manufacturing & repair plant):
      // Multiple parallel assembly workshop halls with sawtooth northlight roofs,
      // central traverser table pit, and passenger carriages parked outside.
      const CLAD = [0.62, 0.64, 0.68], ROOF_RIDGE = [0.42, 0.44, 0.48];
      const BRICK = [0.58, 0.38, 0.28], MAV_BLUE = [0.08, 0.24, 0.46];

      // 4 Main Assembly Workshop Halls with Sawtooth Gables
      for (let h = 0; h < 4; h++) {
        const v0 = -90 + h * 48, v1 = v0 + 38;
        box(-180, 180, v0, v1, 0, 13.5, (h % 2) ? CLAD : BRICK, ROOF_RIDGE);
        // Sawtooth roof ridge monitors along the length
        for (let r = -160; r <= 160; r += 24) {
          box(r - 8, r + 8, v0 + 4, v1 - 4, 13.5, 16.2, [0.72, 0.76, 0.80], [0.38, 0.42, 0.46]);
        }
      }
      // Central Traverser Pit (Tolópad)
      box(-16, 16, -110, 110, -0.4, 0.2, [0.32, 0.31, 0.30], [0.28, 0.27, 0.26]);
      // Traverser carriage bridge
      box(-14, 14, -12, 12, 0.1, 1.2, [0.82, 0.64, 0.18], [0.36, 0.36, 0.36]);

      // MÁV IC+ and Kiss passenger coaches on test tracks outside
      for (let c = 0; c < 5; c++) {
        const cx = 80 + (c % 3) * 32, cz = 115 + Math.floor(c / 3) * 22;
        box(cx - 12, cx + 12, cz - 1.4, cz + 1.4, 0.8, 4.2, MAV_BLUE, [0.78, 0.80, 0.82]);
        // White & yellow accent stripe
        box(cx - 11.5, cx + 11.5, cz - 1.45, cz + 1.45, 2.0, 2.6, [0.92, 0.88, 0.22], MAV_BLUE);
      }

    } else if (a.key === "samsung") {
      // Samsung SDI Göd Electric Vehicle Battery Gigafactory:
      // High-tech white & silver composite cleanroom halls, dark blue glass curtain
      // wall offices, automated high-bay warehouse towers, cooling towers, and tank farms.
      const CLEANROOM = [0.88, 0.90, 0.94], SILVER = [0.72, 0.74, 0.78];
      const BLUE_GLASS = [0.14, 0.28, 0.52], DARK_GREY = [0.32, 0.33, 0.35];

      // Main Cleanroom Battery Cell Production Mega-Hall (Block 1 & 2)
      box(-240, 240, -110, 90, 0, 24.0, CLEANROOM, SILVER);
      // Blue Glass Curtain-Wall Ribbon along administrative front
      box(-230, 230, -112, -108, 3.0, 22.0, BLUE_GLASS, CLEANROOM);

      // Automated High-Bay Warehouse (AS/RS Tower)
      box(-220, -100, 90, 180, 0, 38.0, SILVER, DARK_GREY);
      // Secondary Electrode & Module Assembly Hall
      box(-80, 230, 90, 170, 0, 20.0, CLEANROOM, SILVER);

      // Rooftop HVAC, scrubbers, and industrial air handling units
      for (let rx = -200; rx <= 200; rx += 50) {
        for (let rz = -70; rz <= 50; rz += 45) {
          box(rx - 8, rx + 8, rz - 6, rz + 6, 24.0, 27.5, DARK_GREY, [0.55, 0.56, 0.58]);
        }
      }

      // Nitrogen and chemical utility tanks
      for (let t = 0; t < 6; t++) {
        const tx = 160 + (t % 3) * 22, tz = -145 - Math.floor(t / 3) * 20;
        box(tx - 6, tx + 6, tz - 6, tz + 6, 0, 16.0, [0.82, 0.85, 0.88], [0.70, 0.72, 0.75]);
      }

    } else if (a.key === "hosok") {
      // Millenniumi emlékmű at Hősök tere + Szépművészeti Múzeum (NW) + Műcsarnok (SE):
      const GOLD = [0.88, 0.76, 0.32], BRONZE = [0.32, 0.28, 0.24];
      const STONE = [0.82, 0.79, 0.72], STONE_D = [0.68, 0.65, 0.58];
      const PAVEMENT = [0.68, 0.67, 0.64];
      const OCHRE = [0.80, 0.66, 0.48], TERRACOTTA = [0.62, 0.34, 0.26];

      // Wide Paved Stone Plaza (Hősök tere square, grounded skirt to -0.5)
      box(-58, 58, -52, 52, -0.5, 0.38, PAVEMENT, STONE_D);

      // Hősök köve (Memorial Stone / Tomb of Unknown Soldier in front)
      box(-3.2, 3.2, 8.0, 13.0, 0.38, 1.35, STONE, STONE_D);

      // Stepped terrace base
      box(-16, 16, -12, 12, 0.38, 1.4, STONE, STONE);
      box(-12, 12, -8, 8, 1.4, 2.4, STONE_D, STONE);

      // Central Column Pedestal
      box(-3.5, 3.5, -3.5, 3.5, 2.4, 6.8, STONE, STONE_D);
      for (let k = 0; k < 6; k++) {
        const ang = k / 6 * Math.PI * 2;
        const cx = Math.cos(ang) * 4.8, cy = Math.sin(ang) * 4.8;
        box(cx - 0.7, cx + 0.7, cy - 0.7, cy + 0.7, 2.4, 5.0, BRONZE, BRONZE);
      }

      // The Corinthian Column
      const N_COL = 8;
      for (let i = 0; i < N_COL; i++) {
        const t0 = i / N_COL * Math.PI * 2, t1 = (i + 1) / N_COL * Math.PI * 2;
        const r0 = 1.4, r1 = 1.05;
        const p0 = [Math.cos(t0) * r0, Math.sin(t0) * r0];
        const p1 = [Math.cos(t1) * r0, Math.sin(t1) * r0];
        const q0 = [Math.cos(t0) * r1, Math.sin(t0) * r1];
        const q1 = [Math.cos(t1) * r1, Math.sin(t1) * r1];
        quad(P(p0[0], p0[1], 6.8), P(p1[0], p1[1], 6.8),
          P(q1[0], q1[1], 36.5), P(q0[0], q0[1], 36.5),
          i % 2 ? STONE : STONE_D);
      }
      box(-1.8, 1.8, -1.8, 1.8, 36.5, 38.6, STONE, GOLD);
      box(-0.6, 0.6, -0.6, 0.6, 38.6, 42.0, GOLD, GOLD);
      quad(P(-2.6, 0, 39.8), P(2.6, 0, 39.8),
        P(2.6, 0, 43.2), P(-2.6, 0, 43.2), GOLD);

      // The two semicircular colonnades behind the column
      for (const side of [-1, 1]) {
        const R_COL = 28.0, NUM_SEGS = 7;
        const TH_FROM = Math.PI * 0.12, TH_TO = Math.PI * 0.46;
        for (let s = 0; s < NUM_SEGS; s++) {
          const t0 = TH_FROM + (TH_TO - TH_FROM) * (s / NUM_SEGS);
          const t1 = TH_FROM + (TH_TO - TH_FROM) * ((s + 1) / NUM_SEGS);
          const u0 = -Math.cos(t0) * R_COL, v0 = side * Math.sin(t0) * R_COL;
          const u1 = -Math.cos(t1) * R_COL, v1 = side * Math.sin(t1) * R_COL;
          box(Math.min(u0, u1) - 1.2, Math.max(u0, u1) + 1.2,
            Math.min(v0, v1) - 1.2, Math.max(v0, v1) + 1.2,
            0.38, 2.0, STONE_D, STONE);
          for (const radOff of [-1.1, 1.1]) {
            const cu = (u0 + u1) * 0.5 + radOff * Math.cos(t0);
            const cv = (v0 + v1) * 0.5 + side * radOff * Math.sin(t0);
            box(cu - 0.35, cu + 0.35, cv - 0.35, cv + 0.35, 2.0, 12.8, STONE, STONE_D);
          }
          box(Math.min(u0, u1) - 1.6, Math.max(u0, u1) + 1.6,
            Math.min(v0, v1) - 1.6, Math.max(v0, v1) + 1.6,
            12.8, 15.3, STONE, STONE_D);
          const mu = (u0 + u1) * 0.5, mv = (v0 + v1) * 0.5;
          box(mu - 0.4, mu + 0.4, mv - 0.4, mv + 0.4, 2.2, 5.4, BRONZE, BRONZE);
        }
      }

      // Helper for triangular classical gable pediment facing along +/- v
      const vPediment = (u0, u1, vFront, vBack, wBase, wPeak, colFace, colRoof) => {
        const um = (u0 + u1) * 0.5;
        tri(P(u0, vFront, wBase), P(u1, vFront, wBase), P(um, vFront, wPeak), colFace);
        tri(P(u1, vBack, wBase), P(u0, vBack, wBase), P(um, vBack, wPeak), colFace);
        quad(P(u0, vFront, wBase), P(u0, vBack, wBase), P(um, vBack, wPeak), P(um, vFront, wPeak), colRoof);
        quad(P(u1, vBack, wBase), P(u1, vFront, wBase), P(um, vFront, wPeak), P(um, vBack, wPeak), colRoof);
      };

      // Szépművészeti Múzeum (NW flank: u in [-58, 70], v in [-226, -115], portico faces +v)
      {
        const uc = 6, su0 = uc - 56, su1 = uc + 56;
        // Main neoclassical body + corner pavilions + glazed atrium skylights
        box(su0, su1, -218, -142, -1.0, 16.5, STONE, LM_SLATE);
        box(su0 - 4, su0 + 18, -148, -124, -1.0, 17.5, STONE, LM_SLATE);
        box(su1 - 18, su1 + 4, -148, -124, -1.0, 17.5, STONE, LM_SLATE);
        box(uc - 38, uc + 38, -206, -154, 16.5, 19.8, STONE_D, LM_GLASSL);
        // Projecting Corinthian portico + wide stepped stairs facing square (+v)
        for (let st = 0; st < 4; st++) {
          const zStep = -0.4 + st * 0.65;
          box(uc - 22 - (3 - st), uc + 22 + (3 - st), -138, -116 + (3 - st) * 1.4,
            zStep, zStep + 0.65, STONE_D, STONE);
        }
        // Recessed deep portico facade wall
        box(uc - 20, uc + 20, -142, -135, 2.2, 16.2, STONE_D, STONE);
        // 8 tall Corinthian columns across portico front
        for (let ci = 0; ci < 8; ci++) {
          const cu = uc - 18 + ci * (36 / 7);
          box(cu - 0.65, cu + 0.65, -121.5, -120.2, 2.2, 14.8, STONE, STONE_D);
        }
        // Entablature & classical triangular pediment
        box(uc - 21.5, uc + 21.5, -138, -119.5, 14.8, 17.2, STONE, STONE_D);
        vPediment(uc - 21.8, uc + 21.8, -119.4, -138.0, 17.2, 22.8, STONE, LM_SLATE);
      }

      // Műcsarnok / Kunsthalle (SE flank: u in [-36, 26], v in [84, 188], portico faces -v)
      {
        const mc = -5;
        // Grand polychrome temple portico & stairs facing square (-v)
        for (let st = 0; st < 4; st++) {
          const zStep = -0.4 + st * 0.62;
          box(mc - 19 - (3 - st), mc + 19 + (3 - st), 85 - (3 - st) * 1.3, 108,
            zStep, zStep + 0.62, STONE_D, STONE);
        }
        // Main basilica hall stretching back into park (v = 104..186)
        box(mc - 24, mc + 24, 104, 186, -1.0, 14.5, OCHRE, TERRACOTTA);
        box(mc - 12, mc + 12, 114, 178, 14.5, 17.8, STONE, LM_GLASSL);
        // Polychrome inner portico loggia & 6 columns
        box(mc - 17, mc + 17, 100, 105, 2.1, 14.2, TERRACOTTA, STONE);
        for (let ci = 0; ci < 6; ci++) {
          const cu = mc - 15 + ci * 6.0;
          box(cu - 0.6, cu + 0.6, 89.2, 90.4, 2.1, 13.6, STONE, STONE_D);
        }
        box(mc - 18.5, mc + 18.5, 88.6, 105, 13.6, 15.6, STONE, TERRACOTTA);
        vPediment(mc - 18.8, mc + 18.8, 105, 88.5, 15.6, 20.5, [0.76, 0.56, 0.34], TERRACOTTA);
      }

    } else if (a.key === "neprajzi") {
      // Néprajzi Múzeum (Museum of Ethnography, Városliget / Ötvenhatosok tere):
      // Iconic sweeping dual-wing curved crescent with walkable landscaped green
      // roof garden dipping to ground level around the 1956 Memorial Plaza.
      const TURF = [0.34, 0.49, 0.25], TURF2 = [0.38, 0.53, 0.28];
      const WALK = [0.83, 0.81, 0.76], GRID_L = [0.73, 0.70, 0.64], GRID_D = [0.54, 0.52, 0.49];
      const RAIL_G = [0.56, 0.68, 0.72], RUST = [0.46, 0.24, 0.16], STEEL = [0.76, 0.78, 0.80];

      // Central circular/rectangular stone Memorial Plaza floor
      box(-32, 32, -30, 30, -0.5, 0.22, WALK, WALK);

      // 1956 Memorial Sculpture wedge (wedge of dense vertical columns on +v / SW-facing plaza edge)
      for (let row = 0; row < 5; row++) {
        for (let colI = -3 + Math.floor(row * 0.4); colI <= 3 - Math.floor(row * 0.4); colI++) {
          const mu = colI * 1.45, mv = 6 + row * 1.6;
          const hCol = 2.6 + row * 1.1;
          const cCol = row < 2 ? RUST : row < 4 ? [0.58, 0.48, 0.42] : STEEL;
          box(mu - 0.22, mu + 0.22, mv - 0.22, mv + 0.22, 0.22, hCol, cCol, cCol);
        }
      }

      // Two symmetrical sweeping curved wings (u in [-140, -18] and [18, 140], v in [-27, 27])
      const HW = 27.0, U0 = 18.0, U1 = 140.0, SEGS = 18;
      const topH = (f) => 0.22 + 21.8 * Math.pow(f, 1.82);
      const botH = (f) => f > 0.78 ? (f - 0.78) / 0.22 * 8.5 : -1.2;

      for (const sgn of [-1, 1]) {
        for (let i = 0; i < SEGS; i++) {
          const f0 = i / SEGS, f1 = (i + 1) / SEGS;
          const u0 = sgn * (U0 + (U1 - U0) * f0);
          const u1 = sgn * (U0 + (U1 - U0) * f1);
          const uA = sgn > 0 ? u0 : u1, uB = sgn > 0 ? u1 : u0;
          const wTA = sgn > 0 ? topH(f0) : topH(f1), wTB = sgn > 0 ? topH(f1) : topH(f0);
          const wBA = sgn > 0 ? botH(f0) : botH(f1), wBB = sgn > 0 ? botH(f1) : botH(f0);

          // Top walkable roof strips across v: outer limestone promenades, lush grass slopes, central steps
          const strips = [
            [-HW, -18.5, WALK],
            [-18.5, -4.2, (i % 2) ? TURF : TURF2],
            [-4.2, 4.2, WALK],
            [4.2, 18.5, (i % 2) ? TURF2 : TURF],
            [18.5, HW, WALK],
          ];
          for (const [v0, v1, col] of strips) {
            quad(P(uA, v0, wTA), P(uB, v0, wTB), P(uB, v1, wTB), P(uA, v1, wTA), col);
          }
          // Underside cantilever soffit
          quad(P(uB, -HW, wBB), P(uA, -HW, wBA), P(uA, HW, wBA), P(uB, HW, wBB), GRID_D);

          // Curtain glass facades + pixelated brise-soleil metal grid fins along both long sides
          for (const vs of [-HW, HW]) {
            const p00 = P(uA, vs, wBA), p10 = P(uB, vs, wBB), p11 = P(uB, vs, wTB), p01 = P(uA, vs, wTA);
            if (vs < 0) quad(p00, p10, p11, p01, LM_GLASS);
            else quad(p10, p00, p01, p11, LM_GLASS);

            // Alternating pixelated metal lattice bands along the upper facade zone
            const midH = 0.55 * (wTA + wTB) - 0.55 * (wBA + wBB);
            if (midH > 2.0) {
              const vo = vs + (vs < 0 ? -0.35 : 0.35);
              const rows = Math.max(1, Math.min(4, Math.floor(midH / 2.6)));
              for (let rr = 0; rr < rows; rr++) {
                if (((i + rr) & 1) === 0) continue;
                const tLo = rr / rows, tHi = (rr + 0.85) / rows;
                const y0A = wBA + (wTA - wBA) * tLo, y1A = wBA + (wTA - wBA) * tHi;
                const y0B = wBB + (wTB - wBB) * tLo, y1B = wBB + (wTB - wBB) * tHi;
                const gcol = ((i * 3 + rr) % 3 === 0) ? GRID_D : GRID_L;
                if (vs < 0) quad(P(uA, vo, y0A), P(uB, vo, y0B), P(uB, vo, y1B), P(uA, vo, y1A), gcol);
                else quad(P(uB, vo, y0B), P(uA, vo, y0A), P(uA, vo, y1A), P(uB, vo, y1B), gcol);
              }
            }
            // Glass roof-edge safety parapet
            const vp = vs * 0.985;
            if (vs < 0) quad(P(uA, vp, wTA), P(uB, vp, wTB), P(uB, vp, wTB + 1.05), P(uA, vp, wTA + 1.05), RAIL_G);
            else quad(P(uB, vp, wTB), P(uA, vp, wTA), P(uA, vp, wTA + 1.05), P(uB, vp, wTB + 1.05), RAIL_G);
          }

          // Low manicured planter shrub cubes along the roof garden slopes every few bays
          if (i >= 3 && i <= 14 && (i % 3 === 0)) {
            const um = 0.5 * (uA + uB), wm = 0.5 * (wTA + wTB);
            for (const pv of [-11.5, 11.5]) {
              box(um - 1.8, um + 1.8, pv - 2.2, pv + 2.2, wm - 0.1, wm + 0.95, [0.22, 0.36, 0.18], [0.26, 0.42, 0.20]);
            }
          }
        }
        // High cantilevered gable end wall closing each tip
        const uTip = sgn * U1, bTip = botH(1), tTip = topH(1);
        if (sgn > 0) quad(P(uTip, -HW, bTip), P(uTip, HW, bTip), P(uTip, HW, tTip), P(uTip, -HW, tTip), GRID_L);
        else quad(P(uTip, HW, bTip), P(uTip, -HW, bTip), P(uTip, -HW, tTip), P(uTip, HW, tTip), GRID_L);
      }

    } else if (a.key === "zenehaza") {
      // Magyar Zene Háza (House of Hungarian Music, Sou Fujimoto):
      // Iconic undulating perforated white mushroom roof canopy over glass walls among the trees.
      const OFF_U = 8.7, OFF_V = -2.0;
      const CANOPY_W = [0.94, 0.93, 0.90], CANOPY_SIDE = [0.85, 0.84, 0.81];
      const SOFFIT = [0.78, 0.60, 0.34], STEEL_W = [0.88, 0.88, 0.86];
      const PLAZA = [0.76, 0.74, 0.69], GLASS_Z = [0.42, 0.56, 0.60];

      // Subtle circular terraced limestone plaza
      const NS = 24;
      for (let i = 0; i < NS; i++) {
        const t0 = i / NS * Math.PI * 2, t1 = (i + 1) / NS * Math.PI * 2;
        const rEdge = 36 + 2.8 * Math.sin(3 * t0 + 0.4);
        const rEdge1 = 36 + 2.8 * Math.sin(3 * t1 + 0.4);
        const rGlass0 = 24.5 + 1.5 * Math.sin(3 * t0 + 0.4);
        const rGlass1 = 24.5 + 1.5 * Math.sin(3 * t1 + 0.4);
        const cx0 = OFF_U + Math.cos(t0) * rEdge, cy0 = OFF_V + Math.sin(t0) * rEdge;
        const cx1 = OFF_U + Math.cos(t1) * rEdge1, cy1 = OFF_V + Math.sin(t1) * rEdge1;
        const gx0 = OFF_U + Math.cos(t0) * rGlass0, gy0 = OFF_V + Math.sin(t0) * rGlass0;
        const gx1 = OFF_U + Math.cos(t1) * rGlass1, gy1 = OFF_V + Math.sin(t1) * rGlass1;

        // Ground plinth disc
        tri(P(OFF_U, OFF_V, 0.25), P(cx0, cy0, 0.25), P(cx1, cy1, 0.25), PLAZA);
        // Full-height glass curtain wall cylinder
        const wBot = 0.25, wRoof0 = 8.8 + 1.1 * Math.sin(4 * t0), wRoof1 = 8.8 + 1.1 * Math.sin(4 * t1);
        quad(P(gx0, gy0, wBot), P(gx1, gy1, wBot), P(gx1, gy1, wRoof1), P(gx0, gy0, wRoof0), GLASS_Z);
        if (i % 2 === 0) {
          // Delicate white steel tree columns supporting outer eaves
          const sx = OFF_U + Math.cos(t0) * (rEdge - 4.2), sy = OFF_V + Math.sin(t0) * (rEdge - 4.2);
          box(sx - 0.22, sx + 0.22, sy - 0.22, sy + 0.22, 0.25, wRoof0 + 0.2, STEEL_W, STEEL_W);
        }
        // Floating organic white roof canopy (top, underside soffit, and undulating fascia)
        const wTop0 = wRoof0 + 2.4 + 0.5 * Math.cos(3 * t0), wTop1 = wRoof1 + 2.4 + 0.5 * Math.cos(3 * t1);
        tri(P(OFF_U, OFF_V, 11.4), P(cx0, cy0, wTop0), P(cx1, cy1, wTop1), CANOPY_W);
        tri(P(OFF_U, OFF_V, 9.2), P(cx1, cy1, wRoof1), P(cx0, cy0, wRoof0), SOFFIT);
        quad(P(cx0, cy0, wRoof0), P(cx1, cy1, wRoof1), P(cx1, cy1, wTop1), P(cx0, cy0, wTop0), CANOPY_SIDE);
      }
      // Sculptural oval light-well craters piercing the canopy top
      for (const [lu, lv, lr] of [[-12, -10, 4.0], [10, 12, 4.5], [16, -8, 3.2], [-6, 15, 3.4]]) {
        for (let k = 0; k < 10; k++) {
          const t0 = k / 10 * Math.PI * 2, t1 = (k + 1) / 10 * Math.PI * 2;
          const x0 = OFF_U + lu + Math.cos(t0) * lr, y0 = OFF_V + lv + Math.sin(t0) * lr;
          const x1 = OFF_U + lu + Math.cos(t1) * lr, y1 = OFF_V + lv + Math.sin(t1) * lr;
          quad(P(x0, y0, 10.6), P(x1, y1, 10.6), P(x1, y1, 12.2), P(x0, y0, 12.2), CANOPY_W);
          tri(P(OFF_U + lu, OFF_V + lv, 11.8), P(x0, y0, 11.8), P(x1, y1, 11.8), GLASS_Z);
        }
      }

    } else if (a.key === "vajdahunyad") {
      // Vajdahunyad vára (Vajdahunyad Castle on Széchenyi-sziget, anchored at 23255, 6535, ang=0):
      // True-to-OSM ensemble spanning Transylvanian Gothic, Romanesque (Jáki kápolna),
      // and Baroque (Mezőgazdasági Múzeum Palace + Katalin/Német corner bastions).
      const STONE_C = [0.80, 0.75, 0.65], STONE_D = [0.64, 0.60, 0.52], COURTYARD = [0.70, 0.67, 0.60];
      const BRICK_C = [0.58, 0.29, 0.22], BAROQUE = [0.88, 0.75, 0.45], WOOD = [0.46, 0.32, 0.21];
      const ROOF_T = [0.65, 0.31, 0.20], SPIRE = [0.28, 0.30, 0.34], COPPER = [0.34, 0.56, 0.46];
      const WIN_DARK = [0.22, 0.26, 0.32];

      const spire4 = (cu, cv, hu, hv, wBase, wPeak, col) => {
        tri(P(cu - hu, cv - hv, wBase), P(cu + hu, cv - hv, wBase), P(cu, cv, wPeak), col);
        tri(P(cu + hu, cv - hv, wBase), P(cu + hu, cv + hv, wBase), P(cu, cv, wPeak), col);
        tri(P(cu + hu, cv + hv, wBase), P(cu - hu, cv + hv, wBase), P(cu, cv, wPeak), col);
        tri(P(cu - hu, cv + hv, wBase), P(cu - hu, cv - hv, wBase), P(cu, cv, wPeak), col);
      };
      const rotBox = (cu, cv, hu, hv, rot, w0, w1, side, top) => {
        const cr = Math.cos(rot), sr = Math.sin(rot);
        const Q = (lu, lv, w) => P(cu + lu * cr - lv * sr, cv + lu * sr + lv * cr, w);
        quad(Q(-hu, -hv, w0), Q(hu, -hv, w0), Q(hu, -hv, w1), Q(-hu, -hv, w1), side);
        quad(Q(hu, hv, w0), Q(-hu, hv, w0), Q(-hu, hv, w1), Q(hu, hv, w1), side);
        quad(Q(-hu, hv, w0), Q(-hu, -hv, w0), Q(-hu, -hv, w1), Q(-hu, hv, w1), side);
        quad(Q(hu, -hv, w0), Q(hu, hv, w0), Q(hu, hv, w1), Q(hu, -hv, w1), side);
        quad(Q(-hu, -hv, w1), Q(hu, -hv, w1), Q(hu, hv, w1), Q(-hu, hv, w1), top || side);
      };

      // Inner courtyard paving hugging the real castle island outline (no slab in the lake)
      box(-32, 34, -44, 58, -2.5, 0.35, STONE_D, COURTYARD);
      // Stone moat bridge on the western Gate Tower approach (Kaputorony)
      box(-74, -34, 56, 67, -3.0, 0.9, STONE_D, COURTYARD);
      for (const bv of [56.2, 66.8]) {
        box(-72, -34, bv - 0.35, bv + 0.35, 0.9, 1.9, STONE_C, STONE_C);
      }

      // Kaputorony (Gatehouse tower at u=-31.6, v=+61.6)
      box(-38, -25, 55, 68, -2.0, 17.5, STONE_C, SPIRE);
      box(-39, -24, 58.5, 64.5, 0.5, 6.2, [0.22, 0.21, 0.20], STONE_D); // gate portal shadow
      spire4(-31.5, 61.5, 6.8, 6.8, 17.5, 27.5, SPIRE);

      // Nyebojsza-torony (Tall red-brick Transylvanian keep at u=-56.5, v=+17.8)
      box(-63, -50, 11, 25, -2.5, 22.0, BRICK_C, SPIRE);
      box(-64.2, -48.8, 9.8, 26.2, 22.0, 25.0, WOOD, WOOD); // timber war hoarding gallery
      spire4(-56.5, 18.0, 7.6, 7.6, 25.0, 36.5, SPIRE);

      // Gothic Knight's Hall wing (u=-11.2, v=+67.4)
      box(-26, 8, 56, 77, -2.0, 14.2, STONE_C, ROOF_T);
      spire4(-9, 66.5, 17.5, 11.0, 14.2, 21.0, ROOF_T);
      for (let wu = -22; wu <= 4; wu += 6) {
        box(wu - 1.1, wu + 1.1, 55.7, 77.3, 4.0, 11.0, WIN_DARK, STONE_C);
      }

      // Romanesque Cloister & Hungarian Renaissance corridor (u=-22, v=-35)
      box(-34, -8, -48, -18, -2.0, 10.5, STONE_C, ROOF_T);
      spire4(-21, -33, 13.5, 15.5, 10.5, 15.0, ROOF_T);

      // Apostolok tornya (Tall Gothic main tower at u=-12.6, v=+6.3)
      box(-20, -5, -1, 14, -2.0, 29.0, BRICK_C, SPIRE);
      spire4(-12.5, 6.5, 7.8, 7.8, 29.0, 44.0, SPIRE);
      for (const [tu, tv] of [[-19, 0], [-6, 0], [-19, 13], [-6, 13]]) {
        box(tu - 1.2, tu + 1.2, tv - 1.2, tv + 1.2, 26.0, 32.0, STONE_C, SPIRE);
        spire4(tu, tv, 1.35, 1.35, 32.0, 36.2, SPIRE);
      }

      // Jáki kápolna (Romanesque Abbey Chapel at u=+15.5, v=+45.4)
      box(4, 29, 38, 53, -2.0, 12.2, STONE_C, ROOF_T);
      spire4(16.5, 45.5, 13.0, 8.0, 12.2, 17.8, ROOF_T);
      for (const tv of [41.5, 49.5]) {
        box(1, 7, tv - 2.6, tv + 2.6, -2.0, 21.0, STONE_C, SPIRE);
        spire4(4, tv, 2.8, 2.8, 21.0, 28.0, SPIRE);
      }

      // Baroque Palace U-Wing (Mezőgazdasági Múzeum around u=+40, v=-28)
      rotBox(40, -28, 30, 14, -0.78, -2.0, 16.0, BAROQUE, ROOF_T);
      rotBox(40, -28, 12, 12, -0.78, 16.0, 20.5, BAROQUE, COPPER);
      spire4(40, -28, 8.5, 8.5, 20.5, 27.5, COPPER);
      rotBox(14, -12, 22, 11, -0.78, -2.0, 14.5, BAROQUE, ROOF_T);
      rotBox(50, -48, 16, 11, 0.78, -2.0, 14.5, BAROQUE, ROOF_T);

      // Német-torony (u=+30.6, v=-63.5) & Katalin-bástyatorony (u=+63.5, v=-65.3)
      box(24, 37, -70, -57, -2.0, 19.0, STONE_C, ROOF_T);
      spire4(30.5, -63.5, 6.8, 6.8, 19.0, 26.5, ROOF_T);
      box(57, 70, -72, -59, -2.0, 20.0, BAROQUE, COPPER);
      spire4(63.5, -65.5, 6.8, 6.8, 20.0, 28.5, COPPER);

    } else if (a.key === "mujegpalya") {
      // Városligeti Műjégpálya korcsolyacsarnok (Neo-Baroque lakeside skating palace):
      const CREAM = [0.89, 0.81, 0.58], STONE_B = [0.73, 0.70, 0.64], ROOF_M = [0.56, 0.30, 0.22];
      const COPPER = [0.34, 0.56, 0.46], GLASS = [0.34, 0.46, 0.54], TERRACE = [0.76, 0.74, 0.70];
      const spire4 = (cu, cv, hu, hv, wBase, wPeak, col) => {
        tri(P(cu - hu, cv - hv, wBase), P(cu + hu, cv - hv, wBase), P(cu, cv, wPeak), col);
        tri(P(cu + hu, cv - hv, wBase), P(cu + hu, cv + hv, wBase), P(cu, cv, wPeak), col);
        tri(P(cu + hu, cv + hv, wBase), P(cu - hu, cv + hv, wBase), P(cu, cv, wPeak), col);
        tri(P(cu - hu, cv + hv, wBase), P(cu - hu, cv - hv, wBase), P(cu, cv, wPeak), col);
      };
      // Lakeside stone promenade deck overlooking the ice rink (+v side)
      box(-58, 58, -11, 16, -1.8, 1.1, STONE_B, TERRACE);
      // Long symmetrical Baroque skating hall
      box(-54, 54, -9, 9, 1.1, 10.5, CREAM, ROOF_M);
      box(-52, 52, -7.5, 7.5, 10.5, 14.5, ROOF_M, STONE_B);
      // Central domed pavilion & arched skating portico
      box(-14, 14, -10.5, 11.5, 1.1, 14.0, CREAM, COPPER);
      box(-10, 10, -8, 8, 14.0, 19.5, CREAM, COPPER);
      spire4(0, 0, 8.5, 8.5, 19.5, 25.0, COPPER);
      // End pavilions with mansard roofs
      for (const sgn of [-1, 1]) {
        const u0 = sgn < 0 ? -55 : 41, u1 = sgn < 0 ? -41 : 55;
        box(u0, u1, -10.5, 11.0, 1.1, 13.0, CREAM, ROOF_M);
        spire4((u0 + u1) * 0.5, 0.25, 7.2, 10.8, 13.0, 17.5, COPPER);
      }
      // Rhythmic arched rink windows on lakeside facade
      for (let wu = -48; wu <= 48; wu += 6.5) {
        if (Math.abs(wu) < 12) continue;
        box(wu - 1.4, wu + 1.4, -9.2, 9.2, 3.2, 8.4, GLASS, STONE_B);
      }

    } else if (a.key === "olofpalme") {
      // Millennium Háza / Olof Palme Ház (Neo-Renaissance Zsolnay pavilion & Rózsakert):
      const BRICK = [0.76, 0.50, 0.34], STONE_L = [0.87, 0.83, 0.74], PLINTH = [0.70, 0.66, 0.58];
      const ROOF_O = [0.58, 0.30, 0.22], GLASS_S = [0.55, 0.68, 0.74];
      const ZSOLNAY_TQ = [0.22, 0.64, 0.62], ZSOLNAY_GD = [0.88, 0.74, 0.30];
      const GARDEN_G = [0.36, 0.54, 0.28], ROSE = [0.86, 0.26, 0.36], WATER_F = [0.42, 0.66, 0.76];
      const ridge = (u0, u1, v0, v1, wBase, wPeak, col) => {
        const vm = (v0 + v1) * 0.5;
        quad(P(u0, v0, wBase), P(u1, v0, wBase), P(u1, vm, wPeak), P(u0, vm, wPeak), col);
        quad(P(u1, v1, wBase), P(u0, v1, wBase), P(u0, vm, wPeak), P(u1, vm, wPeak), col);
        tri(P(u0, v0, wBase), P(u0, v1, wBase), P(u0, vm, wPeak), col);
        tri(P(u1, v1, wBase), P(u1, v0, wBase), P(u1, vm, wPeak), col);
      };
      // Level limestone plinth & terraced forecourt
      box(-31, 31, -13, 14, -1.6, 0.7, PLINTH, STONE_L);
      // Main Neo-Renaissance hall + projecting end pavilions
      box(-28, 28, -9.5, 9.5, 0.7, 8.8, BRICK, STONE_L);
      for (const sgn of [-1, 1]) {
        const u0 = sgn < 0 ? -29.5 : 18.5, u1 = sgn < 0 ? -18.5 : 29.5;
        box(u0, u1, -11.5, 11.5, 0.7, 9.8, STONE_L, ROOF_O);
        ridge(u0 - 0.5, u1 + 0.5, -12.0, 12.0, 9.8, 13.8, ROOF_O);
      }
      ridge(-20, 20, -10.2, 10.2, 8.8, 12.4, ROOF_O);
      // Signature turquoise & gold Zsolnay pyrogranite ceramic cornice friezes
      box(-29.7, 29.7, -11.7, 11.7, 7.6, 8.3, ZSOLNAY_TQ, ZSOLNAY_TQ);
      box(-29.7, 29.7, -11.7, 11.7, 8.3, 8.75, ZSOLNAY_GD, ZSOLNAY_GD);
      // Central glass conservatory skylight & 3-arch ceremonial entrance portico (+v towards Rózsakert)
      box(-10, 10, -4.5, 4.5, 11.6, 13.4, GLASS_S, GLASS_S);
      box(-11, 11, 8.5, 13.5, 0.7, 9.6, STONE_L, ROOF_O);
      box(-9, 9, 10.2, 13.8, 1.2, 6.8, [0.26, 0.24, 0.24], STONE_L);
      for (const cu of [-8, -2.7, 2.7, 8]) {
        box(cu - 0.65, cu + 0.65, 12.2, 13.9, 0.7, 8.5, STONE_L, ZSOLNAY_GD);
      }
      // Rózsakert (Rose Garden beds & Zsolnay fountain on NW terrace +v)
      box(-22, 22, 15, 29, -0.4, 0.15, GARDEN_G, GARDEN_G);
      for (const fu of [-12, 12]) box(fu - 5, fu + 5, 18, 26, 0.15, 0.75, GARDEN_G, ROSE);
      box(-3.2, 3.2, 19, 25.4, 0.15, 1.1, STONE_L, WATER_F);
      box(-0.7, 0.7, 21.5, 22.9, 1.1, 2.8, ZSOLNAY_TQ, WATER_F);

    } else if (a.key === "jatszoter") {
      // Városligeti Nagyjátszótér (Szinyei Hot-Air Balloon Climbing Tower & Play Park):
      const SAND = [0.91, 0.85, 0.66], RUBBER_T = [0.34, 0.68, 0.64], RUBBER_O = [0.90, 0.56, 0.34];
      const WOOD = [0.64, 0.44, 0.24], STEEL = [0.58, 0.62, 0.66], RED = [0.86, 0.22, 0.20];
      const YELLOW = [0.94, 0.80, 0.24], BLUE = [0.22, 0.48, 0.82], GREEN = [0.30, 0.68, 0.34];
      const disc = (cu, cv, r, w0, w1, col, segs = 16) => {
        for (let i = 0; i < segs; i++) {
          const t0 = i / segs * Math.PI * 2, t1 = (i + 1) / segs * Math.PI * 2;
          const p0 = [cu + Math.cos(t0) * r, cv + Math.sin(t0) * r];
          const p1 = [cu + Math.cos(t1) * r, cv + Math.sin(t1) * r];
          tri(P(cu, cv, w1), P(p0[0], p0[1], w1), P(p1[0], p1[1], w1), col);
          quad(P(p0[0], p0[1], w0), P(p1[0], p1[1], w0), P(p1[0], p1[1], w1), P(p0[0], p0[1], w1), col);
        }
      };
      // Central playground safety surfacing & adjacent sandpit
      disc(0, 0, 26, -0.5, 0.14, SAND, 20);
      disc(0, 0, 12.5, 0.14, 0.22, RUBBER_T, 16);
      disc(-16, 12, 8.5, 0.14, 0.22, RUBBER_O, 14);
      // Iconic Szinyei Merse Pál 3-storey Hot-Air Balloon Climbing Tower (centerpiece at u=0, v=0)
      disc(0, 0, 2.8, 0.22, 3.0, WOOD, 12); // wicker basket house
      for (let i = 0; i < 6; i++) {
        const ang = i * Math.PI / 3;
        const pu = Math.cos(ang) * 2.1, pv = Math.sin(ang) * 2.1;
        box(pu - 0.16, pu + 0.16, pv - 0.16, pv + 0.16, 3.0, 8.0, STEEL, STEEL);
      }
      // Multi-coloured striped climbing balloon sphere (center at w=10.6 m, R=3.9 m)
      const STRIPES = [RED, YELLOW, BLUE, GREEN];
      const BCZ = 10.6, BR = 3.9, NLAT = 7, NLON = 12;
      for (let i = 0; i < NLON; i++) {
        const th0 = i / NLON * Math.PI * 2, th1 = (i + 1) / NLON * Math.PI * 2;
        const col = STRIPES[i % STRIPES.length];
        for (let j = 0; j < NLAT; j++) {
          const ph0 = -Math.PI * 0.45 + (j / NLAT) * Math.PI * 0.90;
          const ph1 = -Math.PI * 0.45 + ((j + 1) / NLAT) * Math.PI * 0.90;
          const q00 = P(Math.cos(ph0) * Math.cos(th0) * BR, Math.cos(ph0) * Math.sin(th0) * BR, BCZ + Math.sin(ph0) * BR);
          const q10 = P(Math.cos(ph0) * Math.cos(th1) * BR, Math.cos(ph0) * Math.sin(th1) * BR, BCZ + Math.sin(ph0) * BR);
          const q11 = P(Math.cos(ph1) * Math.cos(th1) * BR, Math.cos(ph1) * Math.sin(th1) * BR, BCZ + Math.sin(ph1) * BR);
          const q01 = P(Math.cos(ph1) * Math.cos(th0) * BR, Math.cos(ph1) * Math.sin(th0) * BR, BCZ + Math.sin(ph1) * BR);
          quad(q00, q10, q11, q01, col);
        }
      }
      // Twin curved tube slides coming down from the balloon basket
      for (const sg of [-1, 1]) {
        quad(P(sg * 2.5, -0.7, 3.0), P(sg * 8.0, -3.5, 0.35), P(sg * 8.0, -2.5, 0.35), P(sg * 2.5, 0.3, 3.0), STEEL);
        quad(P(sg * 2.5, 0.3, 3.0), P(sg * 8.0, -2.5, 0.35), P(sg * 8.0, -3.5, 0.35), P(sg * 2.5, -0.7, 3.0), STEEL);
      }
      // Wooden fortress climbing structure + colour play mounds
      box(-19, -13, 9, 15, 0.22, 3.8, WOOD, RED);
      box(-18, -14, 10, 14, 3.8, 5.6, YELLOW, RED);
      disc(15, -13, 5.5, 0.14, 1.4, GREEN, 12);
      disc(17, 13, 4.5, 0.14, 1.1, BLUE, 12);
      // Timber perimeter picnic benches
      for (const th of [0.4, 1.6, 2.8, 4.1, 5.3]) {
        const bu = Math.cos(th) * 23, bv = Math.sin(th) * 23;
        box(bu - 1.1, bu + 1.1, bv - 0.4, bv + 0.4, 0.14, 0.65, WOOD, WOOD);
      }

    } else if (a.key === "ballon") {
      // Városligeti Ballonkilátó (Tethered red-and-white sightseeing balloon over Mimóza-domb):
      const RED = [0.85, 0.16, 0.16], CREAM = [0.95, 0.93, 0.88], GOLD = [0.88, 0.72, 0.28];
      const DECK = [0.52, 0.39, 0.26], BASKET = [0.28, 0.26, 0.25], CABLE = [0.22, 0.23, 0.25];

      // Timber boarding deck at Mimóza-domb base
      const NS = 16;
      for (let i = 0; i < NS; i++) {
        const t0 = i / NS * Math.PI * 2, t1 = (i + 1) / NS * Math.PI * 2;
        tri(P(0, 0, 0.55), P(Math.cos(t0) * 10.5, Math.sin(t0) * 10.5, 0.55), P(Math.cos(t1) * 10.5, Math.sin(t1) * 10.5, 0.55), DECK);
        quad(P(Math.cos(t0) * 10.5, Math.sin(t0) * 10.5, -1.0), P(Math.cos(t1) * 10.5, Math.sin(t1) * 10.5, -1.0),
          P(Math.cos(t1) * 10.5, Math.sin(t1) * 10.5, 0.55), P(Math.cos(t0) * 10.5, Math.sin(t0) * 10.5, 0.55), DECK);
      }
      box(-2.2, 2.2, -2.2, 2.2, 0.55, 1.8, BASKET, CABLE);

      // Taut vertical tether cable up to gondola + gondola observation ring at w = 64 m
      box(-0.14, 0.14, -0.14, 0.14, 1.8, 64.0, CABLE, CABLE);
      for (let i = 0; i < NS; i++) {
        const t0 = i / NS * Math.PI * 2, t1 = (i + 1) / NS * Math.PI * 2;
        const p0 = [Math.cos(t0) * 3.4, Math.sin(t0) * 3.4], p1 = [Math.cos(t1) * 3.4, Math.sin(t1) * 3.4];
        quad(P(p0[0], p0[1], 64.0), P(p1[0], p1[1], 64.0), P(p1[0], p1[1], 65.8), P(p0[0], p0[1], 65.8), BASKET);
        if (i % 4 === 0) quad(P(p0[0], p0[1], 65.8), P(p0[0] + 0.15, p0[1] + 0.15, 65.8), P(Math.cos(t0) * 7, Math.sin(t0) * 7, 73.5), P(Math.cos(t0) * 7 + 0.15, Math.sin(t0) * 7 + 0.15, 73.5), CABLE);
      }

      // Striped Spherical Balloon Envelope (centered at w = 82 m, R = 11.4 m)
      const CZ = 82.0, R_ENV = 11.4, NLAT = 10, NLON = 16;
      for (let i = 0; i < NLON; i++) {
        const th0 = i / NLON * Math.PI * 2, th1 = (i + 1) / NLON * Math.PI * 2;
        for (let j = 0; j < NLAT; j++) {
          const ph0 = -Math.PI * 0.48 + (j / NLAT) * Math.PI * 0.96;
          const ph1 = -Math.PI * 0.48 + ((j + 1) / NLAT) * Math.PI * 0.96;
          const col = (j === 4 || j === 5) ? (i % 2 ? CREAM : GOLD) : (i % 2 ? RED : CREAM);
          const q00 = P(Math.cos(ph0) * Math.cos(th0) * R_ENV, Math.cos(ph0) * Math.sin(th0) * R_ENV, CZ + Math.sin(ph0) * R_ENV);
          const q10 = P(Math.cos(ph0) * Math.cos(th1) * R_ENV, Math.cos(ph0) * Math.sin(th1) * R_ENV, CZ + Math.sin(ph0) * R_ENV);
          const q11 = P(Math.cos(ph1) * Math.cos(th1) * R_ENV, Math.cos(ph1) * Math.sin(th1) * R_ENV, CZ + Math.sin(ph1) * R_ENV);
          const q01 = P(Math.cos(ph1) * Math.cos(th0) * R_ENV, Math.cos(ph1) * Math.sin(th0) * R_ENV, CZ + Math.sin(ph1) * R_ENV);
          quad(q00, q10, q11, q01, col);
        }
      }

    } else if (a.key === "kiralydomb") {
      // Királydomb (King's Hill spiral path hugging sculpted DEM terrain + summit lookout terrace):
      const PATH = [0.76, 0.72, 0.64], TIMBER = [0.46, 0.34, 0.22];
      const worldPt = (r, th, wOff) => {
        const wx = a.x + Math.cos(th) * r, wy = a.y + Math.sin(th) * r;
        const gy = demAt(wx, wy);
        return [wx, (isFinite(gy) ? gy : g) + wOff, wy];
      };
      // Spiral path climbing 1.5 turns from R = 58 m up to summit R = 10 m
      const STEPS = 32, W_HALF = 1.65;
      for (let i = 0; i < STEPS; i++) {
        const t0 = i / STEPS, t1 = (i + 1) / STEPS;
        const th0 = t0 * Math.PI * 3.0, th1 = t1 * Math.PI * 3.0;
        const r0 = 58.0 * (1 - t0) + 10.5 * t0;
        const r1 = 58.0 * (1 - t1) + 10.5 * t1;
        quad(worldPt(r0 - W_HALF, th0, 0.14), worldPt(r1 - W_HALF, th1, 0.14),
          worldPt(r1 + W_HALF, th1, 0.14), worldPt(r0 + W_HALF, th0, 0.14), PATH);
      }
      // Summit paved circular lookout terrace + timber benches facing West toward Néprajzi Múzeum
      const NS_TOP = 16;
      for (let i = 0; i < NS_TOP; i++) {
        const th0 = i / NS_TOP * Math.PI * 2, th1 = (i + 1) / NS_TOP * Math.PI * 2;
        tri(worldPt(0, 0, 0.20), worldPt(11.0, th0, 0.18), worldPt(11.0, th1, 0.18), PATH);
      }
      for (let bi = 0; bi < 4; bi++) {
        const th = bi * Math.PI * 0.5 + 0.4;
        const bu = Math.cos(th) * 8.5, bv = Math.sin(th) * 8.5;
        const gy = demAt(a.x + bu * ca - bv * sa, a.y + bu * sa + bv * ca);
        const hLoc = (isFinite(gy) ? gy - g : 0) + 0.18;
        box(bu - 0.9, bu + 0.9, bv - 0.35, bv + 0.35, hLoc, hLoc + 0.55, TIMBER, TIMBER);
      }
    } else if (a.key === "fellegvar") {
      // Visegrádi Fellegvár (High Castle Citadel perched on the mountain peak, km 43.0):
      // Medieval stone curtain walls, triangular keep, gate tower, and inner palace courtyard.
      const CASTLE = [0.72, 0.68, 0.62], CASTLE_D = [0.58, 0.54, 0.48];
      const ROOF = [0.56, 0.26, 0.18], WOOD = [0.42, 0.32, 0.22];

      // Stepped rocky foundation platform
      box(-55, 55, -35, 35, 0, 2.5, CASTLE_D, CASTLE_D);

      // Outer fortified curtain walls with crenellated battlements
      for (const side of [-1, 1]) {
        box(-50, 50, side * 30 - 2.2, side * 30 + 2.2, 2.0, 11.5, CASTLE, CASTLE_D);
        // Wall walk & battlements
        for (let bx = -46; bx <= 46; bx += 8) {
          box(bx - 2.0, bx + 2.0, side * 30 - 2.4, side * 30 + 2.4, 11.5, 13.0, CASTLE, CASTLE_D);
        }
      }
      box(-52, -48, -30, 30, 2.0, 12.0, CASTLE, CASTLE_D);
      box(48, 52, -30, 30, 2.0, 12.0, CASTLE, CASTLE_D);

      // Gate Tower with arched entrance
      box(-48, -34, -18, -4, 2.0, 19.5, CASTLE, ROOF);
      box(-49, -33, -15, -7, 2.0, 8.5, [0.18, 0.16, 0.15], CASTLE_D);

      // Triangular Upper Keep (Öregtorony)
      box(12, 46, -22, 22, 2.0, 24.0, CASTLE, ROOF);
      box(14, 44, -20, 20, 24.0, 29.5, ROOF, ROOF);

      // Palace Wing & Gothic residential halls
      box(-20, 15, -24, 8, 2.0, 16.5, CASTLE, ROOF);

      // Round bastion watchtowers at corners
      for (const [cx, cy] of [[-48, -28], [-48, 28], [48, -28], [48, 28]]) {
        const R = 5.5;
        for (let i = 0; i < 8; i++) {
          const t0 = i / 8 * Math.PI * 2, t1 = (i + 1) / 8 * Math.PI * 2;
          const p0 = [cx + Math.cos(t0) * R, cy + Math.sin(t0) * R];
          const p1 = [cx + Math.cos(t1) * R, cy + Math.sin(t1) * R];
          quad(P(p0[0], p0[1], 2.0), P(p1[0], p1[1], 2.0),
            P(p1[0], p1[1], 15.5), P(p0[0], p0[1], 15.5), (i % 2) ? CASTLE : CASTLE_D);
          tri(P(p0[0], p0[1], 15.5), P(p1[0], p1[1], 15.5), P(cx, cy, 20.0), ROOF);
        }
      }

    } else if (a.key === "salamon") {
      // Salamon-torony (Solomon's Keep on the Danube bank, km 42.8):
      // The iconic 6-storey hexagonal Romanesque residential keep tower with battlements.
      const STONE = [0.74, 0.70, 0.64], STONE_D = [0.60, 0.56, 0.50];
      const WOOD = [0.46, 0.35, 0.24], ROOF = [0.55, 0.24, 0.16];

      // Hexagonal 31m Keep Tower
      const R = 11.5;
      for (let i = 0; i < 6; i++) {
        const t0 = i / 6 * Math.PI * 2, t1 = (i + 1) / 6 * Math.PI * 2;
        const p0 = [Math.cos(t0) * R, Math.sin(t0) * R];
        const p1 = [Math.cos(t1) * R, Math.sin(t1) * R];
        quad(P(p0[0], p0[1], 0), P(p1[0], p1[1], 0),
          P(p1[0], p1[1], 31.0), P(p0[0], p0[1], 31.0), (i % 2) ? STONE : STONE_D);

        // Romanesque paired arched windows on upper levels
        for (let fl = 12; fl <= 24; fl += 6) {
          const midX = (p0[0] + p1[0]) * 0.5, midY = (p0[1] + p1[1]) * 0.5;
          const winR = 1.1;
          quad(P(midX - winR, midY - winR, fl), P(midX + winR, midY + winR, fl),
            P(midX + winR, midY + winR, fl + 2.8), P(midX - winR, midY - winR, fl + 2.8),
            [0.15, 0.14, 0.14]);
        }
      }

      // Wooden defensive hoarding gallery & crenellated top
      for (let i = 0; i < 6; i++) {
        const t0 = i / 6 * Math.PI * 2, t1 = (i + 1) / 6 * Math.PI * 2;
        const p0 = [Math.cos(t0) * (R + 1.2), Math.sin(t0) * (R + 1.2)];
        const p1 = [Math.cos(t1) * (R + 1.2), Math.sin(t1) * (R + 1.2)];
        quad(P(p0[0], p0[1], 28.5), P(p1[0], p1[1], 28.5),
          P(p1[0], p1[1], 33.5), P(p0[0], p0[1], 33.5), WOOD);
      }

      // Lower curtain wall and gatehouse
      box(-22, 22, -22, -18, 0, 8.5, STONE_D, STONE);
      box(-22, 22, 18, 22, 0, 8.5, STONE_D, STONE);
      box(-22, -18, -20, 20, 0, 8.5, STONE_D, STONE);

    } else if (a.key === "hulladek") {
      // Fővárosi Hulladékhasznosító Mű (Rákospalota Waste-to-Energy Incinerator, km 6.5):
      // The iconic 118m blue-and-yellow banded chimney stack and massive incineration boiler complex.
      const BLUE = [0.10, 0.48, 0.86], YELLOW = [0.96, 0.84, 0.12];
      const CONCRETE = [0.72, 0.74, 0.76], DARK_ROOF = [0.38, 0.40, 0.44];

      // Main Waste-to-Energy Boiler & Furnace Hall
      box(-38, 38, -28, 28, 0, 36.0, CONCRETE, DARK_ROOF);
      // Turbine & generator hall
      box(-35, 35, 28, 48, 0, 22.0, [0.60, 0.62, 0.65], DARK_ROOF);
      // Waste bunker & delivery truck ramp
      box(-65, -38, -25, 25, 0, 18.0, [0.52, 0.54, 0.56], DARK_ROOF);

      // Flue gas scrubber reactors (4 vertical towers)
      for (const [sx, sy] of [[-18, -38], [-6, -38], [6, -38], [18, -38]]) {
        box(sx - 3.2, sx + 3.2, sy - 3.2, sy + 3.2, 0, 28.0, [0.80, 0.82, 0.85], DARK_ROOF);
      }

      // The 118m Blue & Yellow Striped Chimney Stack
      const CHIM_X = 24.0, CHIM_Y = -12.0;
      const NUM_BANDS = 12;
      for (let b = 0; b < NUM_BANDS; b++) {
        const y0 = b * 9.8, y1 = (b + 1) * 9.8;
        const r0 = 5.4 - (b / NUM_BANDS) * 2.4;
        const r1 = 5.4 - ((b + 1) / NUM_BANDS) * 2.4;
        const bandCol = (b % 2 === 0) ? BLUE : YELLOW;
        for (let i = 0; i < 8; i++) {
          const t0 = i / 8 * Math.PI * 2, t1 = (i + 1) / 8 * Math.PI * 2;
          const p0 = [CHIM_X + Math.cos(t0) * r0, CHIM_Y + Math.sin(t0) * r0];
          const p1 = [CHIM_X + Math.cos(t1) * r0, CHIM_Y + Math.sin(t1) * r0];
          const q0 = [CHIM_X + Math.cos(t0) * r1, CHIM_Y + Math.sin(t0) * r1];
          const q1 = [CHIM_X + Math.cos(t1) * r1, CHIM_Y + Math.sin(t1) * r1];
          quad(P(p0[0], p0[1], y0), P(p1[0], p1[1], y0),
            P(q1[0], q1[1], y1), P(q0[0], q0[1], y1), bandCol);
        }
      }

    } else if (a.key === "ujpesteromu") {
      // Újpesti Erőmű (Thermal Cogeneration Power Plant, km 4.5):
      // Dual hyperbolic cooling towers, brick boiler house, turbine hall, and transformer yard.
      const COOL_COL = [0.68, 0.69, 0.71], BRICK = [0.62, 0.28, 0.22];

      // Dual Hyperbolic Cooling Towers
      for (const cx of [-35, 35]) {
        const cy = -15;
        const T_SEGS = 6;
        for (let s = 0; s < T_SEGS; s++) {
          const y0 = s * 8.0, y1 = (s + 1) * 8.0;
          const f0 = s / T_SEGS, f1 = (s + 1) / T_SEGS;
          const r0 = 14.0 - Math.sin(f0 * Math.PI * 0.8) * 4.5;
          const r1 = 14.0 - Math.sin(f1 * Math.PI * 0.8) * 4.5;
          for (let i = 0; i < 10; i++) {
            const t0 = i / 10 * Math.PI * 2, t1 = (i + 1) / 10 * Math.PI * 2;
            const p0 = [cx + Math.cos(t0) * r0, cy + Math.sin(t0) * r0];
            const p1 = [cx + Math.cos(t1) * r0, cy + Math.sin(t1) * r0];
            const q0 = [cx + Math.cos(t0) * r1, cy + Math.sin(t0) * r1];
            const q1 = [cx + Math.cos(t1) * r1, cy + Math.sin(t1) * r1];
            quad(P(p0[0], p0[1], y0), P(p1[0], p1[1], y0),
              P(q1[0], q1[1], y1), P(q0[0], q0[1], y1), (i % 2) ? COOL_COL : [0.62, 0.63, 0.65]);
          }
        }
      }

      // Brick Boiler & Furnace Complex
      box(-42, 42, 12, 40, 0, 32.0, BRICK, [0.35, 0.36, 0.38]);
      // Dual brick smokestacks on roof
      for (const sx of [-18, 18]) {
        box(sx - 1.8, sx + 1.8, 24, 28, 32.0, 58.0, [0.55, 0.24, 0.18], [0.25, 0.25, 0.25]);
      }
      // High-voltage electrical substation switchyard
      box(-45, 45, 44, 62, 0, 0.6, [0.55, 0.56, 0.58], [0.55, 0.56, 0.58]);

    } else if (a.key === "szennyviz") {
      // Észak-Pesti Szennyvíztisztító Telep (North Pest Wastewater Treatment Plant, km 8.2):
      // 6 large circular clarifier water basins, egg-shaped digester domes, and control buildings.
      const RIM = [0.70, 0.72, 0.74], WATER_SURF = [0.15, 0.36, 0.42];
      const DIGESTER = [0.82, 0.84, 0.88];

      // 6 Circular Clarifier / Aeration Basins
      const BASINS = [[-42, -30], [0, -30], [42, -30], [-42, 18], [0, 18], [42, 18]];
      for (const [bx, by] of BASINS) {
        const R = 15.5;
        // Basin circular water plane & concrete rim
        for (let i = 0; i < 10; i++) {
          const t0 = i / 10 * Math.PI * 2, t1 = (i + 1) / 10 * Math.PI * 2;
          const p0 = [bx + Math.cos(t0) * R, by + Math.sin(t0) * R];
          const p1 = [bx + Math.cos(t1) * R, by + Math.sin(t1) * R];
          // Concrete retaining wall
          quad(P(p0[0], p0[1], 0), P(p1[0], p1[1], 0),
            P(p1[0], p1[1], 3.2), P(p0[0], p0[1], 3.2), RIM);
          // Water surface
          tri(P(bx, by, 2.6), P(p0[0], p0[1], 2.6), P(p1[0], p1[1], 2.6), WATER_SURF);
        }
        // Rotating scraper bridge arm across the basin
        quad(P(bx - R, by - 0.4, 3.4), P(bx + R, by - 0.4, 3.4),
          P(bx + R, by + 0.4, 3.4), P(bx - R, by + 0.4, 3.4), [0.88, 0.85, 0.20]);
      }

      // 2 Egg-shaped Anaerobic Digester Domes
      for (const dx of [-25, 25]) {
        const dy = 55;
        const D_RAD = 11.0;
        for (let i = 0; i < 8; i++) {
          const t0 = i / 8 * Math.PI * 2, t1 = (i + 1) / 8 * Math.PI * 2;
          const p0 = [dx + Math.cos(t0) * D_RAD, dy + Math.sin(t0) * D_RAD];
          const p1 = [dx + Math.cos(t1) * D_RAD, dy + Math.sin(t1) * D_RAD];
          quad(P(p0[0], p0[1], 0), P(p1[0], p1[1], 0),
            P(p1[0], p1[1], 18.0), P(p0[0], p0[1], 18.0), DIGESTER);
          tri(P(dx, dy, 24.0), P(p0[0], p0[1], 18.0), P(p1[0], p1[1], 18.0), DIGESTER);
        }
      }

    } else if (a.key === "megyeri") {
      // Megyeri híd: the deck and its piers are the road layer's, from the
      // OSM ways (geom.js). The model adds what the data does not carry: the
      // two 99 m pylons and their fans of stays, over the main (Pest-side)
      // channel. Where that channel is comes from the ground under the axis:
      // the longest run of river along it; the pylons stand 150 m either side
      // of its middle, which is the 300 m main span.
      const PYLON = [0.94, 0.95, 0.97], CABLE = [0.88, 0.90, 0.94], FOOT = [0.70, 0.71, 0.73];
      const wy = waterAt ? waterAt(a.y) : g;
      let best = [0, 0], run0 = null;
      for (let u = -a.hu; u <= a.hu + 10; u += 10) {
        const q = P(u, 0, 0);
        // water from the land cover where the game has it: the DEM over the
        // wide main channel is not reliably below the water plane, so the
        // narrower Szentendre branch "won" and the pylons stood over it
        const wet = u <= a.hu && (landmarkIsWater ? landmarkIsWater(q[0], q[2]) : demAt(q[0], q[2]) < wy + 0.6);
        if (wet && run0 === null) run0 = u;
        if (!wet && run0 !== null) { if (u - run0 > best[1] - best[0]) best = [run0, u]; run0 = null; }
      }
      // (the bake knows the middle of the cable-stayed part from OSM: mu, mv)
      const mid = a.mu != null ? a.mu : (best[0] + best[1]) / 2;
      const DECK = 14.8;
      const P0 = P, mv = a.mv || 0;
      P = (u, v, w) => P0(u, v + mv, w);
      for (const px of [mid - 150, mid + 150]) {
        box(px - 9, px + 9, -18, 18, 0, 8.0, FOOT, FOOT);
        const topH = 99.0;
        for (const sgn of [-1, 1]) {
          const legB = sgn * 15.0;
          quad(P(px - 3.0, legB - 2.2, 8.0), P(px + 3.0, legB - 2.2, 8.0),
            P(px + 2.0, 0, topH), P(px - 2.0, 0, topH), PYLON);
          quad(P(px - 3.0, legB + 2.2, 8.0), P(px + 3.0, legB + 2.2, 8.0),
            P(px + 2.0, 0, topH), P(px - 2.0, 0, topH), PYLON);
          quad(P(px - 3.0, legB - 2.2, 8.0), P(px - 3.0, legB + 2.2, 8.0),
            P(px - 2.0, 0, topH), P(px - 2.0, 0, topH), PYLON);
          quad(P(px + 3.0, legB + 2.2, 8.0), P(px + 3.0, legB - 2.2, 8.0),
            P(px + 2.0, 0, topH), P(px + 2.0, 0, topH), PYLON);
        }
        box(px - 3.0, px + 3.0, -16, 16, DECK - 3.2, DECK - 0.4, PYLON, PYLON);
        // the stays, a fan each way on both sides, anchored at the deck edge
        for (let k = 1; k <= 11; k++) {
          const reach = k * 13.0;
          const h = topH - 2 - (11 - k) * 3.2;
          for (const sgn of [-1, 1]) {
            const sideV = sgn * 15.5;
            for (const dir of [-1, 1]) {
              quad(P(px, 0, h), P(px, 0, h + 0.45),
                P(px + dir * reach, sideV, DECK), P(px + dir * reach, sideV, DECK - 0.45), CABLE);
            }
          }
        }
      }

    } else if (a.key === "eszakivasut") {
      // Újpesti vasúti híd (Északi összekötő vasúti híd, km 7.2):
      // Continuous 1,080m green steel through-truss railway bridge extending firmly onto the Óbuda riverbank.
      const TRUSS = [0.18, 0.44, 0.28], PIER = [0.70, 0.68, 0.64], TRACK_BED = [0.38, 0.39, 0.40];
      // spans fitted to the OSM length of the bridge (the anchor's hu)
      const NUM_SPANS = Math.max(4, Math.round(2 * a.hu / 60));
      const SPAN_W = 2 * a.hu / NUM_SPANS;
      for (let s = 0; s < NUM_SPANS; s++) {
        const x0 = -a.hu + s * SPAN_W, x1 = x0 + SPAN_W;
        // Concrete River Pier at each span junction
        box(x0 - 5.0, x0 + 5.0, -7.5, 7.5, 0, 10.5, PIER, PIER);
        // Railway track deck
        box(x0, x1, -4.5, 4.5, 10.0, 11.2, TRACK_BED, TRACK_BED);

        // Steel Warren Through-Truss structure (top chords, bottom chords, diagonals)
        const trussH = 9.5;
        for (const sgn of [-1, 1]) {
          const tv = sgn * 4.4;
          // Bottom chord & top chord
          quad(P(x0, tv - 0.3, 10.5), P(x1, tv - 0.3, 10.5),
            P(x1, tv + 0.3, 10.5), P(x0, tv + 0.3, 10.5), TRUSS);
          quad(P(x0 + 6.0, tv - 0.3, 10.5 + trussH), P(x1 - 6.0, tv - 0.3, 10.5 + trussH),
            P(x1 - 6.0, tv + 0.3, 10.5 + trussH), P(x0 + 6.0, tv + 0.3, 10.5 + trussH), TRUSS);
          // Diagonal lattice cross-braces (Warren truss triangles)
          // a Warren truss: one diagonal per bay, alternating / \ / \ (both
          // in every bay drew big X's), bays about as long as the truss is high
          const N_BAYS = Math.max(4, Math.round(SPAN_W / 11));
          for (let b = 0; b < N_BAYS; b++) {
            const bx0 = x0 + b * (SPAN_W / N_BAYS), bx1 = x0 + (b + 1) * (SPAN_W / N_BAYS);
            if (b % 2 === 0)
              quad(P(bx0, tv, 10.5), P(bx0 + 0.6, tv, 10.5),
                P(bx1, tv, 10.5 + trussH), P(bx1 - 0.6, tv, 10.5 + trussH), TRUSS);
            else
              quad(P(bx1, tv, 10.5), P(bx1 - 0.6, tv, 10.5),
                P(bx0, tv, 10.5 + trussH), P(bx0 + 0.6, tv, 10.5 + trussH), TRUSS);
          }
        }
        // Overhead wind bracing portal frames
        for (let bx = x0 + 10.0; bx <= x1 - 10.0; bx += 15.0) {
          quad(P(bx - 0.3, -4.4, 10.5 + trussH), P(bx + 0.3, -4.4, 10.5 + trussH),
            P(bx + 0.3, 4.4, 10.5 + trussH), P(bx - 0.3, 4.4, 10.5 + trussH), TRUSS);
        }
      }
      box(a.hu - 5, a.hu + 5, -7.5, 7.5, 0, 10.5, PIER, PIER);

    } else if (a.key === "erzsebet") {
      // Erzsébet híd (1964): one 290 m span hung from two white main cables;
      // at each bank a pylon of two slim legs with a crossbeam over the road,
      // the cables running on to anchorages behind them. The deck is the road
      // layer's. Pylons stand where the river ends along the axis.
      const WH = [0.93, 0.94, 0.95], WH2 = [0.80, 0.81, 0.83];
      let u0 = null, u1 = null;
      for (let u = -a.hu; u <= a.hu; u += 4) {
        const q = P(u, 0, 0);
        const wet = landmarkIsWater ? landmarkIsWater(q[0], q[2]) : false;
        if (wet) { if (u0 === null) u0 = u; u1 = u; }
      }
      if (u0 === null) { u0 = -145; u1 = 145; }
      const D = BRIDGE_TOP.erzsebet, TOP = D + 26, VW = 13.2;
      const pyl = [u0 - 4, u1 + 4];
      for (const px of pyl) {
        for (const sv of [-VW - 1.2, VW + 1.2]) {
          box(px - 1.6, px + 1.6, sv - 1.1, sv + 1.1, 0, TOP, WH, WH);
        }
        box(px - 1.4, px + 1.4, -VW - 1.2, VW + 1.2, TOP - 2.4, TOP, WH, WH);      // the crossbeam
        box(px - 3.5, px + 3.5, -VW - 3, VW + 3, 0, D - 0.6, WH2, WH2);           // the pier under the road
      }
      // the main cables: anchorage behind each pylon, up to its top, and the
      // sag over the river down to near the deck at mid-span
      const L = pyl[1] - pyl[0], mid = (pyl[0] + pyl[1]) / 2;
      const cableAt = (u) => {
        if (u < pyl[0]) return D + (TOP - D) * (u - (pyl[0] - 45)) / 45;
        if (u > pyl[1]) return D + (TOP - D) * ((pyl[1] + 45) - u) / 45;
        const t = (u - mid) / (L / 2);
        return D + 2.2 + (TOP - 1 - D - 2.2) * t * t;
      };
      for (const sv of [-VW, VW]) {
        for (let u = pyl[0] - 45; u < pyl[1] + 45; u += 5) {
          const y0 = cableAt(u), y1 = cableAt(u + 5);
          quad(P(u, sv - 0.35, y0), P(u + 5, sv - 0.35, y1), P(u + 5, sv + 0.35, y1), P(u, sv + 0.35, y0), WH);
          quad(P(u, sv, y0 - 0.35), P(u + 5, sv, y1 - 0.35), P(u + 5, sv, y1 + 0.35), P(u, sv, y0 + 0.35), WH);
        }
        // hangers every 10 m over the span
        for (let u = pyl[0] + 10; u < pyl[1] - 5; u += 10)
          quad(P(u - 0.08, sv, D), P(u + 0.08, sv, D), P(u + 0.08, sv, cableAt(u)), P(u - 0.08, sv, cableAt(u)), WH2);
        // anchor blocks where the cables go into the ground
        for (const ue of [pyl[0] - 45, pyl[1] + 45]) box(ue - 5, ue + 5, sv - 3, sv + 3, 0, D + 1, WH2, WH2);
      }

    } else if (a.key === "arpadhid") {
      // Deck and piers for Árpád híd are drawn by the road layer from OSM ways.

    } else if (a.key === "margithid") {
      // Margit híd: two deck arms bending 30° at the southern tip of Margitsziget.
      // geom.js builds the unified road+tram deck at water + 8.5 m (here w = 11.2).
      // We add the 6 characteristic yellow-ochre steel arch spans, stone cutwater
      // piers, island abutment prow, and historic French Neo-Renaissance outer
      // cast-iron balustrade & tall swan-neck candelabra lamp posts along tOff = ±13.4 m
      // (strictly on/above deck w >= DECK_W; zero lamps or benches below the deck).
      const PIER = [0.78, 0.75, 0.68], PIER_D = [0.62, 0.59, 0.54];
      const ARCH = [0.84, 0.69, 0.34], ARCH_D = [0.66, 0.52, 0.24], LAMP = [0.98, 0.92, 0.74];
      const BAL_IRON = [0.23, 0.26, 0.25], BAL_GILT = [0.78, 0.66, 0.32];
      const B0 = [-305.3, 1.8], PM = [-0.9, 83.8], B1 = [298.8, 6.7];
      const DECK_W = 11.2, HW = 11.2, RAIL_T = 13.4;
      const drawArm = (pA, pB, nSpans) => {
        const dx = pB[0] - pA[0], dv = pB[1] - pA[1], L = Math.hypot(dx, dv) || 1;
        const fx = dx / L, fv = dv / L, nx = -fv, nv = fx;
        const Q = (s, t, w) => P(pA[0] + fx * s + nx * t, pA[1] + fv * s + nv * t, w);
        const drawCandelabra = (s, tOff) => {
          const sg = tOff < 0 ? -1 : 1;
          // Stone/iron pedestal plinth sitting flush on deck edge
          quad(Q(s - 0.45, tOff - 0.35, DECK_W), Q(s + 0.45, tOff - 0.35, DECK_W),
            Q(s + 0.45, tOff - 0.35, DECK_W + 1.35), Q(s - 0.45, tOff - 0.35, DECK_W + 1.35), PIER_D);
          quad(Q(s + 0.45, tOff + 0.35, DECK_W), Q(s - 0.45, tOff + 0.35, DECK_W),
            Q(s - 0.45, tOff + 0.35, DECK_W + 1.35), Q(s + 0.45, tOff + 0.35, DECK_W + 1.35), PIER_D);
          quad(Q(s - 0.45, tOff + 0.35, DECK_W), Q(s - 0.45, tOff - 0.35, DECK_W),
            Q(s - 0.45, tOff - 0.35, DECK_W + 1.35), Q(s - 0.45, tOff + 0.35, DECK_W + 1.35), PIER);
          quad(Q(s + 0.45, tOff - 0.35, DECK_W), Q(s + 0.45, tOff + 0.35, DECK_W),
            Q(s + 0.45, tOff + 0.35, DECK_W + 1.35), Q(s + 0.45, tOff - 0.35, DECK_W + 1.35), PIER);
          // Ornate dark-iron column shaft + gilt collar rings
          quad(Q(s - 0.16, tOff - 0.14, DECK_W + 1.35), Q(s + 0.16, tOff - 0.14, DECK_W + 1.35),
            Q(s + 0.11, tOff - 0.11, DECK_W + 5.35), Q(s - 0.11, tOff - 0.11, DECK_W + 5.35), BAL_IRON);
          quad(Q(s + 0.16, tOff + 0.14, DECK_W + 1.35), Q(s - 0.16, tOff + 0.14, DECK_W + 1.35),
            Q(s - 0.11, tOff + 0.11, DECK_W + 5.35), Q(s + 0.11, tOff + 0.11, DECK_W + 5.35), BAL_IRON);
          quad(Q(s - 0.18, tOff - 0.18, DECK_W + 3.20), Q(s + 0.18, tOff - 0.18, DECK_W + 3.20),
            Q(s + 0.18, tOff - 0.18, DECK_W + 3.45), Q(s - 0.18, tOff - 0.18, DECK_W + 3.45), BAL_GILT);
          // Curved swan-neck side arms (inward/outward across bridge cross-section & along span)
          for (const armSgn of [-1, 1]) {
            const tArm = tOff - sg * armSgn * 0.85;
            quad(Q(s - 0.08, tOff, DECK_W + 4.35), Q(s + 0.08, tOff, DECK_W + 4.35),
              Q(s + 0.08, tArm, DECK_W + 4.95), Q(s - 0.08, tArm, DECK_W + 4.95), BAL_IRON);
            quad(Q(s - 0.08, tArm, DECK_W + 4.75), Q(s + 0.08, tArm, DECK_W + 4.75),
              Q(s + 0.08, tArm, DECK_W + 4.95), Q(s - 0.08, tArm, DECK_W + 4.95), BAL_GILT);
            // Warm glowing side globe lantern
            quad(Q(s - 0.24, tArm - 0.24, DECK_W + 4.95), Q(s + 0.24, tArm - 0.24, DECK_W + 4.95),
              Q(s + 0.24, tArm - 0.24, DECK_W + 5.45), Q(s - 0.24, tArm - 0.24, DECK_W + 5.45), LAMP);
            quad(Q(s + 0.24, tArm + 0.24, DECK_W + 4.95), Q(s - 0.24, tArm + 0.24, DECK_W + 4.95),
              Q(s - 0.24, tArm + 0.24, DECK_W + 5.45), Q(s + 0.24, tArm + 0.24, DECK_W + 5.45), LAMP);
          }
          // Central crown globe lantern
          quad(Q(s - 0.28, tOff - 0.28, DECK_W + 5.35), Q(s + 0.28, tOff - 0.28, DECK_W + 5.35),
            Q(s + 0.28, tOff - 0.28, DECK_W + 5.95), Q(s - 0.28, tOff - 0.28, DECK_W + 5.95), LAMP);
          quad(Q(s + 0.28, tOff + 0.28, DECK_W + 5.35), Q(s - 0.28, tOff + 0.28, DECK_W + 5.35),
            Q(s - 0.28, tOff + 0.28, DECK_W + 5.95), Q(s + 0.28, tOff + 0.28, DECK_W + 5.95), LAMP);
        };

        for (let sp = 0; sp <= nSpans; sp++) {
          const s = (L * sp) / nSpans;
          if (sp > 0 && sp < nSpans) {
            // Stone river pier with upstream/downstream cutwaters (strictly below deck)
            const pw = 3.2, pl = HW + 2.8;
            const c0 = Q(s - pw, -pl, -1.5), c1 = Q(s + pw, -pl, -1.5);
            const c2 = Q(s + pw, pl, -1.5), c3 = Q(s - pw, pl, -1.5);
            const t0 = Q(s - pw, -pl, DECK_W - 0.5), t1 = Q(s + pw, -pl, DECK_W - 0.5);
            const t2 = Q(s + pw, pl, DECK_W - 0.5), t3 = Q(s - pw, pl, DECK_W - 0.5);
            quad(c0, c1, t1, t0, PIER); quad(c1, c2, t2, t1, PIER_D);
            quad(c2, c3, t3, t2, PIER); quad(c3, c0, t0, t3, PIER_D);
            for (const sgn of [-1, 1]) {
              const tip = Q(s, sgn * (pl + 3.2), DECK_W - 0.5), bTip = Q(s, sgn * (pl + 3.2), -1.5);
              quad(Q(s - pw, sgn * pl, -1.5), bTip, tip, Q(s - pw, sgn * pl, DECK_W - 0.5), PIER);
              quad(bTip, Q(s + pw, sgn * pl, -1.5), Q(s + pw, sgn * pl, DECK_W - 0.5), tip, PIER_D);
            }
          }
          // Ornate swan-neck candelabra at every pier (above deck only)
          if (s > 4 && s < L - 4) {
            drawCandelabra(s, -RAIL_T);
            drawCandelabra(s, RAIL_T);
          }
          if (sp === nSpans) break;
          // Mid-span ornate swan-neck candelabra on both outer edges
          const sMid = L * (sp + 0.5) / nSpans;
          drawCandelabra(sMid, -RAIL_T);
          drawCandelabra(sMid, RAIL_T);

          // Ornate French Neo-Renaissance cast-iron balustrade along tOff = ±13.4 m
          const b0 = Math.max(4.0, (L * sp) / nSpans), b1 = Math.min(L - 4.0, (L * (sp + 1)) / nSpans);
          for (const tOff of [-RAIL_T, RAIL_T]) {
            // Stone edge cornice sill beneath outer balustrade
            quad(Q(b0, tOff - 0.24, DECK_W + 0.16), Q(b1, tOff - 0.24, DECK_W + 0.16),
              Q(b1, tOff + 0.24, DECK_W + 0.16), Q(b0, tOff + 0.24, DECK_W + 0.16), PIER);
            quad(Q(b0, tOff - 0.24, DECK_W - 0.35), Q(b1, tOff - 0.24, DECK_W - 0.35),
              Q(b1, tOff - 0.24, DECK_W + 0.16), Q(b0, tOff - 0.24, DECK_W + 0.16), PIER_D);
            quad(Q(b1, tOff + 0.24, DECK_W - 0.35), Q(b0, tOff + 0.24, DECK_W - 0.35),
              Q(b0, tOff + 0.24, DECK_W + 0.16), Q(b1, tOff + 0.24, DECK_W + 0.16), PIER_D);
            // Bottom rail plinth, mid filigree bar, and top moulded handrail
            for (const [h0, h1, col] of [
              [DECK_W + 0.16, DECK_W + 0.30, BAL_IRON],
              [DECK_W + 0.62, DECK_W + 0.70, BAL_GILT],
              [DECK_W + 1.06, DECK_W + 1.18, BAL_IRON],
            ]) {
              quad(Q(b0, tOff - 0.06, h0), Q(b1, tOff - 0.06, h0), Q(b1, tOff - 0.06, h1), Q(b0, tOff - 0.06, h1), col);
              quad(Q(b1, tOff + 0.06, h0), Q(b0, tOff + 0.06, h0), Q(b0, tOff + 0.06, h1), Q(b1, tOff + 0.06, h1), col);
              quad(Q(b0, tOff - 0.06, h1), Q(b1, tOff - 0.06, h1), Q(b1, tOff + 0.06, h1), Q(b0, tOff + 0.06, h1), col);
            }
            const nBal = Math.max(4, Math.round((b1 - b0) / 2.4));
            for (let k = 0; k <= nBal; k++) {
              const bs = b0 + (b1 - b0) * (k / nBal);
              quad(Q(bs - 0.07, tOff - 0.06, DECK_W + 0.16), Q(bs + 0.07, tOff - 0.06, DECK_W + 0.16),
                Q(bs + 0.07, tOff - 0.06, DECK_W + 1.14), Q(bs - 0.07, tOff - 0.06, DECK_W + 1.14), BAL_IRON);
              quad(Q(bs + 0.07, tOff + 0.06, DECK_W + 0.16), Q(bs - 0.07, tOff + 0.06, DECK_W + 0.16),
                Q(bs - 0.07, tOff + 0.06, DECK_W + 1.14), Q(bs + 0.07, tOff + 0.06, DECK_W + 1.14), BAL_IRON);
              if (k < nBal) {
                const bn = b0 + (b1 - b0) * ((k + 1) / nBal);
                const bm = (bs + bn) * 0.5;
                quad(Q(bm - 0.04, tOff, DECK_W + 0.30), Q(bm + 0.04, tOff, DECK_W + 0.30),
                  Q(bm + 0.04, tOff, DECK_W + 1.06), Q(bm - 0.04, tOff, DECK_W + 1.06), BAL_IRON);
              }
            }
          }

          const s0 = (L * sp) / nSpans + 3.0, s1 = (L * (sp + 1)) / nSpans - 3.0;
          const NSEGS = 12;
          for (const tOff of [-HW + 0.6, 0, HW - 0.6]) {
            for (let k = 0; k < NSEGS; k++) {
              const u0 = s0 + (s1 - s0) * k / NSEGS, u1 = s0 + (s1 - s0) * (k + 1) / NSEGS;
              const f0 = 1 - Math.pow((k / NSEGS) * 2 - 1, 2), f1 = 1 - Math.pow(((k + 1) / NSEGS) * 2 - 1, 2);
              const w0 = 3.2 + f0 * (DECK_W - 3.9), w1 = 3.2 + f1 * (DECK_W - 3.9);
              quad(Q(u0, tOff - 0.45, w0 - 1.1), Q(u1, tOff - 0.45, w1 - 1.1), Q(u1, tOff - 0.45, w1), Q(u0, tOff - 0.45, w0), ARCH);
              quad(Q(u1, tOff + 0.45, w1 - 1.1), Q(u0, tOff + 0.45, w0 - 1.1), Q(u0, tOff + 0.45, w0), Q(u1, tOff + 0.45, w1), ARCH);
              quad(Q(u0, tOff - 0.45, w0), Q(u1, tOff - 0.45, w1), Q(u1, tOff + 0.45, w1), Q(u0, tOff + 0.45, w0), ARCH_D);
              // Vertical spandrel struts between arch rib and road soffit
              if (k % 2 === 0 && k > 0 && k < NSEGS - 1)
                quad(Q(u0 - 0.25, tOff, w0), Q(u0 + 0.25, tOff, w0), Q(u0 + 0.25, tOff, DECK_W - 0.3), Q(u0 - 0.25, tOff, DECK_W - 0.3), ARCH_D);
            }
          }
        }
      };
      drawArm(B0, PM, 3);
      drawArm(PM, B1, 3);
      // Central Margitsziget triangular pier & French neoclassical prow plaza (strictly below DECK_W)
      for (const sgn of [-1, 1]) {
        quad(P(PM[0] - 8, PM[1] - 12, -1.5), P(PM[0] + 8, PM[1] - 12, -1.5),
          P(PM[0] + sgn * 14, PM[1] + 24, -1.5), P(PM[0], PM[1] + 30, -1.5), PIER);
        quad(P(PM[0] - 8, PM[1] - 12, -1.5), P(PM[0] + 8, PM[1] - 12, -1.5),
          P(PM[0] + 8, PM[1] - 12, DECK_W - 0.2), P(PM[0] - 8, PM[1] - 12, DECK_W - 0.2), PIER_D);
      }
      box(PM[0] - 7, PM[0] + 7, PM[1] - 6, PM[1] + 26, -1.5, DECK_W - 0.15, PIER, PIER);

    } else if (a.key === "lanchid") {
      // Széchenyi Lánchíd (1849). The towers stand on the two pylons OSM maps
      // (bridge:support=pylon), 202 m apart, and the side spans are 89 m, so
      // the chains come down to abutments 380 m apart. The road on it is the
      // road layer's deck; this is the stone and the iron.
      const STONE = [0.80, 0.77, 0.70], STONE_D = [0.64, 0.61, 0.56], IRON = [0.24, 0.25, 0.27];
      const T = a.tw || 101, E = T + 89;
      box(-E, E, -8.5, 8.5, 10.4, 12.0, [0.45, 0.46, 0.48], [0.32, 0.33, 0.35]);
      for (const tx of [-T, T]) {
        // pier in the river, the two legs of the arch, the arch head and the
        // cornice with its crest
        box(tx - 13, tx + 13, -14, 14, 0, 11.0, STONE_D, STONE_D);
        box(tx - 7.5, tx + 7.5, -12.5, -4.8, 11.0, 42.0, STONE, STONE_D);
        box(tx - 7.5, tx + 7.5, 4.8, 12.5, 11.0, 42.0, STONE, STONE_D);
        box(tx - 7.5, tx + 7.5, -4.8, 4.8, 30.0, 42.0, STONE, STONE_D);
        // the round head of the archway
        for (let k = 0; k < 6; k++) {
          const a0 = k / 6 * Math.PI, a1 = (k + 1) / 6 * Math.PI;
          const v0 = -Math.cos(a0) * 4.8, v1 = -Math.cos(a1) * 4.8;
          const w0 = 26 + Math.sin(a0) * 4.0, w1 = 26 + Math.sin(a1) * 4.0;
          for (const e of [tx - 7.5, tx + 7.5])
            quad(P(e, v0, w0), P(e, v1, w1), P(e, v1, 30), P(e, v0, 30), STONE);
        }
        box(tx - 8.2, tx + 8.2, -13.2, 13.2, 42.0, 44.0, STONE_D, STONE_D);
        box(tx - 6.5, tx + 6.5, -10, 10, 44.0, 47.5, STONE, STONE);
      }
      // the chains: sag between the towers, straight down to the abutments
      for (const sgn of [-1, 1]) {
        const cv = sgn * 8.8;
        const N_SEGS = 40;
        const f = x => Math.abs(x) <= T ? 13.0 + Math.pow(x / T, 2) * 30.0
          : 43.0 - (Math.abs(x) - T) / 89 * 31.0;
        for (let i = 0; i < N_SEGS; i++) {
          const x0 = -E + (2 * E * i) / N_SEGS, x1 = -E + (2 * E * (i + 1)) / N_SEGS;
          const f0 = f(x0), f1 = f(x1);
          quad(P(x0, cv - 0.25, f0), P(x1, cv - 0.25, f1), P(x1, cv + 0.25, f1), P(x0, cv + 0.25, f0), IRON);
          quad(P(x0, cv, f0 - 0.9), P(x1, cv, f1 - 0.9), P(x1, cv, f1), P(x0, cv, f0), IRON);
          if (i % 2 === 0 && f0 > 13.2)
            quad(P(x0 - 0.1, cv, 12.0), P(x0 + 0.1, cv, 12.0), P(x0 + 0.1, cv, f0), P(x0 - 0.1, cv, f0), IRON);
        }
      }
      // the lions on their pedestals at both bridgeheads
      for (const bx of [-E + 4, E - 4]) {
        for (const by of [-10.5, 10.5]) {
          box(bx - 3.5, bx + 3.5, by - 1.8, by + 1.8, 12.0, 15.5, STONE_D, STONE);
          // Reclining stone lion silhouette (crouching haunches + broad chest + head)
          const dir = bx < 0 ? -1 : 1;
          box(bx - 2.4, bx + 2.4, by - 0.95, by + 0.95, 15.5, 16.9, STONE, STONE);
          box(bx + dir * 0.4 - 1.1, bx + dir * 0.4 + 1.1, by - 0.85, by + 0.85, 16.9, 17.8, STONE, STONE);
          box(bx + dir * 1.4 - 0.65, bx + dir * 1.4 + 0.65, by - 0.72, by + 0.72, 17.5, 18.6, STONE, STONE);
        }
      }

    } else if (a.key === "portal") {
      // a road tunnel mouth (the Alagút under Castle Hill): a stone face
      // across the road with a dark arched opening; u runs into the tunnel
      const ST = [0.76, 0.72, 0.64], DARK = [0.06, 0.06, 0.07];
      const hw = a.hv;
      box(-1.5, 0.0, -hw - 3, -hw, 0, 11, ST, ST);
      box(-1.5, 0.0, hw, hw + 3, 0, 11, ST, ST);
      box(-1.5, 0.0, -hw - 3, hw + 3, 7.5, 11.5, ST, ST);
      quad(P(-0.2, -hw, 0), P(-0.2, hw, 0), P(-0.2, hw, 7.5), P(-0.2, -hw, 7.5), DARK);
      box(0, 30, -hw - 3, hw + 3, 7.5, 16, ST, [0.34, 0.40, 0.26]);   // the hill over it

    } else if (a.key === "bigwheel") {
      const isLine70 = (anchors || []).some(k => k.key === "parlament" && Math.abs(k.x - 20512) < 500);
      if (isLine70 && Math.hypot(a.x - 20963, a.y - 4635) < 400) continue;
      // The Budapest Eye on Erzsébet tér, 65 m (OSM height): a white rim on
      // an A-frame, gondolas round the outside. The wheel stands in the long
      // axis of its OSM footprint.
      const STEEL = [0.90, 0.91, 0.92], GOND = [0.86, 0.30, 0.26], BASE = [0.46, 0.47, 0.49];
      const H = a.h || 65, R = (H - 6) / 2, hub = 6 + R;
      box(-10, 10, -6, 6, 0, 2.2, BASE, BASE);
      const NS = 48;
      for (const vv of [-1.4, 1.4]) {
        for (let k = 0; k < NS; k++) {
          const t0 = k / NS * Math.PI * 2, t1 = (k + 1) / NS * Math.PI * 2;
          const u0 = Math.cos(t0) * R, w0 = hub + Math.sin(t0) * R;
          const u1 = Math.cos(t1) * R, w1 = hub + Math.sin(t1) * R;
          quad(P(u0, vv, w0), P(u1, vv, w1), P(u1 * 0.97, vv, hub + (w1 - hub) * 0.97), P(u0 * 0.97, vv, hub + (w0 - hub) * 0.97), STEEL);
          if (k % 2 === 0)                                  // the spokes
            quad(P(0, vv, hub - 0.2), P(0, vv, hub + 0.2), P(u0, vv, w0 + 0.15), P(u0, vv, w0 - 0.15), STEEL);
        }
      }
      for (let k = 0; k < 42; k++) {                         // gondolas, hanging
        const t = k / 42 * Math.PI * 2;
        const u = Math.cos(t) * (R + 1.2), w = hub + Math.sin(t) * (R + 1.2) - 2.4;
        box(u - 1.1, u + 1.1, -1.2, 1.2, w, w + 2.2, GOND, STEEL);
      }
      for (const vv of [-7, 7])                              // the A-frame
        for (const uu of [-13, 13])
          quad(P(uu - 0.7, vv, 2), P(uu + 0.7, vv, 2), P(0.5, vv * 0.25, hub), P(-0.5, vv * 0.25, hub), STEEL);
      box(-1.2, 1.2, -2.5, 2.5, hub - 1.2, hub + 1.2, STEEL, STEEL);

    } else if (a.key === "budavar") {
      // The dome of the royal palace over the Danube wing + Savoyai Terrace
      // balustrade & equestrian statue of Prince Eugene of Savoy.
      const DRUM = [0.78, 0.74, 0.64], DOMEC = [0.36, 0.50, 0.45], GOLD = [0.80, 0.66, 0.30];
      const BRONZE = [0.22, 0.34, 0.28];
      let gg = g;
      for (let dx = -60; dx <= 60; dx += 20) for (let dy = -60; dy <= 60; dy += 20) {
        const d = demAt(a.x + dx, a.y + dy); if (isFinite(d)) gg = Math.min(gg, d);
      }
      const base = gg - g + 23.0;
      const N = 16, R1 = 13.5;
      box(-15, 15, -15, 15, 0, base + 3, DRUM, DRUM);
      for (let k = 0; k < N; k++) {
        const t0 = k / N * Math.PI * 2, t1 = (k + 1) / N * Math.PI * 2;
        const c0 = [Math.cos(t0) * R1, Math.sin(t0) * R1], c1 = [Math.cos(t1) * R1, Math.sin(t1) * R1];
        quad(P(c0[0], c0[1], base + 3), P(c1[0], c1[1], base + 3), P(c1[0], c1[1], base + 16), P(c0[0], c0[1], base + 16), DRUM);
        box(c0[0] * 1.08 - 0.6, c0[0] * 1.08 + 0.6, c0[1] * 1.08 - 0.6, c0[1] * 1.08 + 0.6, base + 3, base + 15, [0.86, 0.83, 0.74]);
        const RINGS = 7;
        for (let r = 0; r < RINGS; r++) {
          const s0 = r / RINGS, s1 = (r + 1) / RINGS;
          const k0 = Math.cos(s0 * Math.PI * 0.5), k1 = Math.cos(s1 * Math.PI * 0.5);
          const h0 = base + 16 + Math.sin(s0 * Math.PI * 0.5) * 17, h1 = base + 16 + Math.sin(s1 * Math.PI * 0.5) * 17;
          const col = k % 2 ? DOMEC : [DOMEC[0] * 0.86, DOMEC[1] * 0.86, DOMEC[2] * 0.86];
          quad(P(c0[0] * k0, c0[1] * k0, h0), P(c1[0] * k0, c1[1] * k0, h0),
            P(c1[0] * k1, c1[1] * k1, h1), P(c0[0] * k1, c0[1] * k1, h1), col);
        }
      }
      box(-2.4, 2.4, -2.4, 2.4, base + 32, base + 38, DRUM, DOMEC);
      box(-1.4, 1.4, -1.4, 1.4, base + 38, base + 40.5, GOLD, GOLD);
      box(-0.25, 0.25, -0.25, 0.25, base + 40.5, base + 44, GOLD, GOLD);
      box(-1.2, 1.2, -0.25, 0.25, base + 42.4, base + 43, GOLD, GOLD);

      // Savoyai Terrace limestone retaining balcony & Eugene of Savoy equestrian statue
      const savW = P(6, 38, 0), savG = demAt(savW[0], savW[2]);
      const sg = isFinite(savG) ? savG - g : 0;
      box(-42, 42, 34, 48, sg - 6.0, sg + 0.6, DRUM, [0.76, 0.74, 0.69]);
      box(4, 9.2, 39, 44.2, sg + 0.6, sg + 5.6, [0.80, 0.77, 0.70], DRUM);
      box(5.2, 8.0, 40.4, 42.8, sg + 5.6, sg + 8.0, BRONZE, BRONZE);
      box(5.8, 7.4, 40.9, 42.1, sg + 8.0, sg + 10.2, BRONZE, BRONZE);

    } else if (a.key === "halaszbastya") {
      // Halászbástya (Fisherman's Bastion): white limestone neo-Romanesque
      // arcaded wall and the 7 conical-roofed towers on the eastern Castle cliff.
      const LIME = [0.89, 0.87, 0.82], LIME_D = [0.76, 0.74, 0.69], CAP = [0.34, 0.35, 0.38];
      const BRONZE = [0.22, 0.34, 0.28];
      const dAt = (u, v) => {
        const w = P(u, v, 0), d = demAt(w[0], w[2]);
        return isFinite(d) ? d - g : 0;
      };
      // Bastion retaining curtain wall following terrain along u ∈ [-56, +58]
      for (let u = -56; u < 56; u += 8) {
        const u2 = Math.min(58, u + 8);
        const g0 = dAt(u, 0), g1 = dAt(u2, 0), gTop = Math.max(g0, g1) + 7.2, gBot = Math.min(g0, g1) - 4.5;
        box(u, u2, -2.6, 2.6, gBot, gTop, LIME, LIME_D);
        // Parapet crenellations & Romanesque balustrade arcade openings
        box(u + 0.5, u2 - 0.5, -2.8, 2.8, gTop, gTop + 1.3, LIME_D, LIME);
        quad(P(u + 1.5, 2.7, gTop - 2.2), P(u2 - 1.5, 2.7, gTop - 2.2),
          P(u2 - 1.5, 2.7, gTop - 0.3), P(u + 1.5, 2.7, gTop - 0.3), [0.32, 0.33, 0.34]);
      }
      // 7 conical-roofed towers (central taller Northern Tower + 6 chieftain turrets)
      const towers = [[-52, 4.0, 3.6, 13.5], [-33, 5.0, 3.8, 14.5], [-13, 4.5, 3.6, 13.8],
      [8, 5.5, 4.2, 16.5], [27, 4.8, 3.8, 14.5], [44, 6.0, 5.4, 21.5], [56, 3.0, 3.4, 13.0]];
      const N_SIDES = 10;
      for (const [tu, tv, tr, th] of towers) {
        const tg = dAt(tu, tv);
        const base = tg - 4.5, wallTop = tg + th * 0.62, tip = tg + th;
        for (let k = 0; k < N_SIDES; k++) {
          const t0 = k / N_SIDES * Math.PI * 2, t1 = (k + 1) / N_SIDES * Math.PI * 2;
          const x0 = tu + Math.cos(t0) * tr, y0 = tv + Math.sin(t0) * tr;
          const x1 = tu + Math.cos(t1) * tr, y1 = tv + Math.sin(t1) * tr;
          quad(P(x0, y0, base), P(x1, y1, base), P(x1, y1, wallTop), P(x0, y0, wallTop), k % 2 ? LIME : LIME_D);
          tri(P(tu, tv, tip), P(x0 * 1.12 - tu * 0.12, y0 * 1.12 - tv * 0.12, wallTop),
            P(x1 * 1.12 - tu * 0.12, y1 * 1.12 - tv * 0.12, wallTop), k % 2 ? CAP : [0.28, 0.29, 0.32]);
        }
      }
      // Bronze Equestrian Statue of King St. Stephen on ornate limestone pedestal
      const stG = dAt(-6, -15);
      box(-8.4, -3.6, -17.4, -12.6, stG - 0.5, stG + 4.4, LIME, LIME_D);
      box(-7.0, -5.0, -16.2, -13.8, stG + 4.4, stG + 6.8, BRONZE, BRONZE);
      box(-6.6, -5.4, -15.6, -14.4, stG + 6.8, stG + 8.9, BRONZE, BRONZE);

    } else if (a.key === "clark_siklo") {
      // Clark Ádám tér roundabout flowerbed, "0" kilométerkő sculpture, and
      // the Budavári Sikló (Castle Hill Funicular) climbing from the Danube wing
      // up to Szent György tér.
      const LIME = [0.84, 0.81, 0.74], LIME_D = [0.68, 0.65, 0.58];
      const SLATE = [0.28, 0.34, 0.33], TEAK = [0.46, 0.28, 0.16], CREAM = [0.88, 0.84, 0.74];
      const TRACK = [0.34, 0.35, 0.37], FLOWER = [0.76, 0.24, 0.28], TURF = [0.34, 0.54, 0.28];
      // Circular terraced roundabout flowerbed at Clark Ádám tér (a = origin)
      const g0 = demAt(a.x, a.y), off0 = isFinite(g0) ? 0.36 : 0;
      const NR = 18;
      for (let k = 0; k < NR; k++) {
        const t0 = k / NR * Math.PI * 2, t1 = (k + 1) / NR * Math.PI * 2;
        const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        quad(P(c0 * 13.5, s0 * 13.5, off0), P(c1 * 13.5, s1 * 13.5, off0),
          P(c1 * 13.5, s1 * 13.5, off0 + 0.55), P(c0 * 13.5, s0 * 13.5, off0 + 0.55), LIME);
        tri(P(0, 0, off0 + 0.65), P(c0 * 12.6, s0 * 12.6, off0 + 0.45), P(c1 * 12.6, s1 * 12.6, off0 + 0.45),
          k % 3 === 0 ? FLOWER : TURF);
      }
      // "0" kilométerkő limestone sculpture beside the eastern tunnel square
      const kmPos = P(-17, 33.7, 0), kmG = demAt(kmPos[0], kmPos[2]), kmD = isFinite(kmG) ? kmG - g : 0;
      box(-19, -15, 31.7, 35.7, kmD, kmD + 0.8, LIME_D, LIME);
      box(-17.8, -16.2, 32.8, 34.6, kmD + 0.8, kmD + 3.8, LIME, LIME);
      // Budavári Sikló alignment (lower station u = -66.3 -> upper u = -173.4, v = +18.7)
      const sPt = (u, v) => {
        const w = P(u, v, 0), gd = demAt(w[0], w[2]);
        return isFinite(gd) ? gd - g : 0;
      };
      const U_LO = -66.3, U_HI = -173.4, SV = 18.7;
      const gLo = sPt(U_LO, SV) + 0.6, gHi = sPt(U_HI, SV) + 1.2;
      const N_STEPS = 20;
      for (let i = 0; i < N_STEPS; i++) {
        const f0 = i / N_STEPS, f1 = (i + 1) / N_STEPS;
        const u0 = U_LO + (U_HI - U_LO) * f0, u1 = U_LO + (U_HI - U_LO) * f1;
        const h0 = gLo + (gHi - gLo) * f0, h1 = gLo + (gHi - gLo) * f1;
        const bMin = Math.min(sPt(u0, SV), sPt(u1, SV)) - 3.0;
        // Stone stepped retaining viaduct & twin funicular trackways
        quad(P(u0, SV - 3.8, bMin), P(u1, SV - 3.8, bMin), P(u1, SV - 3.8, h1), P(u0, SV - 3.8, h0), LIME_D);
        quad(P(u1, SV + 3.8, bMin), P(u0, SV + 3.8, bMin), P(u0, SV + 3.8, h0), P(u1, SV + 3.8, h1), LIME_D);
        quad(P(u0, SV - 3.8, h0), P(u1, SV - 3.8, h1), P(u1, SV + 3.8, h1), P(u0, SV + 3.8, h0), LIME);
        for (const tv of [-1.7, 1.7]) {
          quad(P(u0, SV + tv - 0.6, h0 + 0.15), P(u1, SV + tv - 0.6, h1 + 0.15),
            P(u1, SV + tv + 0.6, h1 + 0.15), P(u0, SV + tv + 0.6, h0 + 0.15), TRACK);
        }
      }
      // Two stepped wooden funicular cars ("Margit" and "Gellért") passing mid-slope
      for (const [fCar, tv] of [[0.36, -1.7], [0.64, 1.7]]) {
        const uc = U_LO + (U_HI - U_LO) * fCar, hc = gLo + (gHi - gLo) * fCar + 0.25;
        box(uc - 4.2, uc + 4.2, SV + tv - 1.15, SV + tv + 1.15, hc, hc + 2.5, TEAK, CREAM);
        box(uc - 3.8, uc + 3.8, SV + tv - 1.2, SV + tv + 1.2, hc + 1.2, hc + 2.2, [0.85, 0.88, 0.88], CREAM);
      }
      // Lower & Upper Sikló Beaux-Arts Station Buildings
      box(U_LO - 5, U_LO + 7, SV - 5.2, SV + 5.2, gLo - 2.0, gLo + 7.5, LIME, SLATE);
      box(U_HI - 7, U_HI + 5, SV - 5.5, SV + 5.5, gHi - 4.0, gHi + 6.5, LIME, SLATE);

    } else if (a.key === "keleti") {
      // Keleti Pályaudvar (Budapest Eastern Railway Terminal, 1884):
      // Hollow arched iron-and-glass main trainshed (181m x 46.4m, crown 31.2m),
      // continuous ballast & 6 track pairs through shed and eastern throat (0 grass),
      // ornate wrought-iron & glass west portal rose/fanlight + projecting marquee,
      // vast sunken M2/M4 underground concourse with wave glass canopy, open BKK
      // bus shelters, and towering Baross Gábor + Iron Founder monument.
      const IRON = [0.22, 0.23, 0.25], GLAZE = [0.44, 0.56, 0.60], ROOF = [0.62, 0.63, 0.65];
      const STONE = [0.79, 0.75, 0.66], STONE_D = [0.64, 0.60, 0.52], CLOCK = [0.95, 0.92, 0.78];
      const PLAT = [0.66, 0.65, 0.62], EDGE = [0.90, 0.80, 0.22], BRONZE = [0.22, 0.34, 0.28];
      const HL = 89.5, SP = 23.1, WALL_H = 14.5, RISE = 16.5;
      const gFloor = -0.35;
      // Arched trainshed cross-section along u ∈ [-HL + 4, HL]
      const SEG = 14, BAYS = 15, uStart = -HL + 4.0, uEnd = HL;
      const arcPt = (t) => {
        const th = Math.PI * t;
        return [-Math.cos(th) * SP, WALL_H + Math.sin(th) * RISE];
      };
      for (let b = 0; b < BAYS; b++) {
        const u0 = uStart + (uEnd - uStart) * b / BAYS, u1 = uStart + (uEnd - uStart) * (b + 1) / BAYS;
        for (let i = 0; i < SEG; i++) {
          const [v0, w0] = arcPt(i / SEG), [v1, w1] = arcPt((i + 1) / SEG);
          const isSkylight = i >= 4 && i <= 9;
          const col = (b % 3 === 0) ? IRON : (isSkylight ? GLAZE : ROOF);
          quad(P(u0, v0, w0), P(u1, v0, w0), P(u1, v1, w1), P(u0, v1, w1), col);
        }
        // Dark iron lattice interior arch ribs at every bay seam
        for (let i = 0; i < SEG; i++) {
          const [v0, w0] = arcPt(i / SEG), [v1, w1] = arcPt((i + 1) / SEG);
          quad(P(u0 - 0.35, v0, w0 - 0.7), P(u0 + 0.35, v0, w0 - 0.7),
            P(u0 + 0.35, v1, w1 - 0.7), P(u0 - 0.35, v1, w1 - 0.7), IRON);
        }
        // Central longitudinal skylight lantern along the crown
        const cw = 3.8, ch = WALL_H + RISE + 2.0;
        quad(P(u0, -cw, WALL_H + RISE - 0.2), P(u1, -cw, WALL_H + RISE - 0.2), P(u1, -cw, ch), P(u0, -cw, ch), GLAZE);
        quad(P(u1, cw, WALL_H + RISE - 0.2), P(u0, cw, WALL_H + RISE - 0.2), P(u0, cw, ch), P(u1, cw, ch), GLAZE);
        quad(P(u0, -cw, ch), P(u1, -cw, ch), P(u1, 0, ch + 1.4), P(u0, 0, ch + 1.4), IRON);
        quad(P(u1, cw, ch), P(u0, cw, ch), P(u0, 0, ch + 1.4), P(u1, 0, ch + 1.4), IRON);
      }
      // Stone side arcade walls under trainshed springings
      for (const sgn of [-1, 1]) {
        box(uStart, uEnd, sgn * (SP - 0.9), sgn * (SP + 0.9), gFloor - 1.0, WALL_H, STONE, STONE_D);
      }

      // Continuous dark crushed-stone ballast & trackbed floor (ZERO green grass in shed & eastern throat)
      placeBox(uStart, uEnd + 15, -SP - 1.5, SP + 1.5, -0.30, 0.24, [0.34, 0.32, 0.30], [0.36, 0.34, 0.31], 10);
      const tU0 = uEnd + 15, tU1 = 420, tSlices = 6;
      for (let i = 0; i < tSlices; i++) {
        const f0 = i / tSlices, f1 = (i + 1) / tSlices;
        const ua = tU0 + (tU1 - tU0) * f0, ub = tU0 + (tU1 - tU0) * f1;
        const vLoA = -26 - 20 * f0, vHiA = 26 + 26 * f0;
        const vLoB = -26 - 20 * f1, vHiB = 26 + 26 * f1;
        placePolySlab([[ua, vLoA], [ub, vLoB], [ub, vHiB], [ua, vHiA]], -0.25, 0.22, [0.34, 0.32, 0.30], [0.35, 0.33, 0.30], 12);
      }
      // 6 interior/throat railway track pairs (sleeper beds + twin steel rails)
      for (const tv of [-18.5, -9.4, -1.6, 1.6, 9.4, 18.5]) {
        placeStrip(uStart + 6, tv, 360, tv, 1.25, 0.22, 0.265, [0.24, 0.22, 0.20], [0.27, 0.24, 0.22], 10);
        for (const rOff of [-0.72, 0.72]) {
          placeStrip(uStart + 6, tv + rOff, 360, tv + rOff, 0.08, 0.265, 0.325, [0.48, 0.50, 0.53], [0.64, 0.66, 0.70], 10);
        }
        // Buffer stops at west head of interior tracks
        const bu = uStart + 5.5, bG = dg(bu, tv);
        box(bu - 0.5, bu + 0.5, tv - 1.15, tv + 1.15, bG + 0.20, bG + 1.25, [0.26, 0.24, 0.22], [0.36, 0.34, 0.32]);
        box(bu + 0.45, bu + 0.65, tv - 1.15, tv + 1.15, bG + 0.85, bG + 1.25, [0.84, 0.22, 0.18]);
      }

      // Baross tér Neo-Renaissance Triumphal Arch Head Facade (West portal, u = -HL)
      const fx0 = -HL - 3.5, fx1 = uStart;
      // Monumental travertine entrance podium & descending steps out onto Baross tér
      const BT_PAVE = [0.54, 0.52, 0.49];
      const BT_BAND = [0.43, 0.41, 0.39];
      const BT_KERB = [0.46, 0.44, 0.41];
      const BT_WALK = [0.56, 0.54, 0.51];
      const BT_ASPH = [0.30, 0.31, 0.33];
      const BT_HEDGE_S = [0.27, 0.44, 0.25];
      const BT_HEDGE_T = [0.32, 0.51, 0.29];
      const BT_GLASS = [0.58, 0.68, 0.74];
      const BT_STEEL = [0.38, 0.41, 0.46];
      const BT_WHITE = [0.92, 0.92, 0.90];
      const BT_DARK = [0.22, 0.24, 0.27];
      const BT_WOOD = [0.58, 0.40, 0.25];

      // 1) Keleti entrance portico terrace (fx0 - 4 to fx0) + 4 broad descending steps
      placeBox(fx0 - 4.0, fx0, -38.0, 38.0, -0.35, 0.56, STONE_D, BT_PAVE, 8);
      for (let s = 0; s < 4; s++) {
        const su0 = fx0 - 4.0 - (s + 1) * 0.88, su1 = fx0 - 4.0 - s * 0.88;
        placeBox(su0, su1, -27.0, 27.0, -0.30, 0.49 - s * 0.07, STONE_D, BT_PAVE, 8);
      }
      placeBox(fx0 - 7.5, fx0 - 4.0, -38.0, -27.0, -0.25, 0.30, BT_KERB, BT_WALK, 8);
      placeBox(fx0 - 7.5, fx0 - 4.0, 27.0, 38.0, -0.25, 0.30, BT_KERB, BT_WALK, 8);

      // 2) Roadways & ground aprons across Baross tér (0.19..0.20 m above dg so
      //    green terrain/parks are covered while leaving the sunken M2/M4 pit open!)
      //    Sunken pit cutout spans u ∈ [-178, -120], v ∈ [-30, pitTopV(u)] where
      //    pitTopV(u) follows the NW Thököly diagonal (-178,-14) -> (-148,+11) -> (-120,+11).
      const pitTopV = (u) => (u < -148 ? -14.0 + (u + 178.0) * (25.0 / 30.0) : 11.0);
      placeBox(-248, -178.0, -34.0, 50.0, -0.35, 0.19, BT_ASPH, [0.28, 0.29, 0.31], 10);
      placeBox(-178.0, -120.0, -34.0, -30.0, -0.35, 0.19, BT_ASPH, [0.28, 0.29, 0.31], 10);
      placeBox(-178.0, -120.0, 11.0, 50.0, -0.35, 0.19, BT_ASPH, [0.28, 0.29, 0.31], 10);
      placePolySlab([[-178, -14], [-148, 11], [-178, 11]], -0.35, 0.19, BT_ASPH, [0.28, 0.29, 0.31], 10);
      placeBox(-120.0, -105.0, -34.0, 50.0, -0.35, 0.19, BT_ASPH, [0.28, 0.29, 0.31], 10);
      placeBox(-248, -80.0, -48.0, -34.0, -0.35, 0.20, BT_ASPH, BT_ASPH, 10);
      placeBox(-248, -78.0, -96.0, -48.0, -0.35, 0.19, BT_ASPH, [0.28, 0.29, 0.31], 10);
      placeBox(-138, -82.0, 34.0, 48.0, -0.35, 0.20, BT_ASPH, BT_ASPH, 10);
      placeBox(-105.0, -100.5, -55.0, 48.0, -0.35, 0.20, BT_ASPH, BT_ASPH, 10);
      // Outer raised stone sidewalks & Keleti flank terraces
      placeBox(-100.5, -78.0, -55.0, -38.0, -0.25, 0.29, BT_KERB, BT_WALK, 10);
      placeBox(-100.5, -78.0, 38.0, 48.0, -0.25, 0.29, BT_KERB, BT_WALK, 10);
      placeBox(-96.0, -78.0, 48.0, 53.5, -0.25, 0.30, BT_KERB, BT_WALK, 10);
      placeBox(-170.0, -82.0, -98.2, -94.2, -0.25, 0.30, BT_KERB, BT_WALK, 10);

      // 3) Main stone-paved central Baross tér plaza (clipped SE of Thököly diagonal & around pit well)
      const btDiagV = (u) => Math.min(34.0, -34.0 + (u + 203.0) * (68.0 / 79.0));
      const btWalkSeg = (ua, ub, vLo, vHi) => {
        if (ub <= ua + 0.05 || vHi <= vLo + 0.05) return;
        placePolySlab([[ua, vLo], [ub, vLo], [ub, vHi], [ua, vHi]], -0.15, 0.28, BT_KERB, BT_PAVE, 10);
      };
      // West plaza tip (-203..-178)
      for (let i = 0; i < 3; i++) {
        const ua = -203 + 25 * (i / 3), ub = -203 + 25 * ((i + 1) / 3);
        placePolySlab([[ua, -34.0], [ub, -34.0], [ub, btDiagV(ub)], [ua, btDiagV(ua)]], -0.15, 0.28, BT_KERB, BT_PAVE, 10);
      }
      // Mid plaza margins around sunken concourse pit (-178..-120)
      btWalkSeg(-178.0, -120.0, -34.0, -30.0);
      for (let i = 0; i < 5; i++) {
        const ua = -178 + 58 * (i / 5), ub = -178 + 58 * ((i + 1) / 5);
        const pa = pitTopV(ua), pb = pitTopV(ub), da = btDiagV(ua), db = btDiagV(ub);
        if (da > pa + 0.2 && db > pb + 0.2) {
          placePolySlab([[ua, pa], [ub, pb], [ub, db], [ua, da]], -0.15, 0.28, BT_KERB, BT_PAVE, 10);
        }
      }
      // East plaza forecourt (-120..-105)
      btWalkSeg(-120.0, -105.0, -34.0, 34.0);
      // Subtle stepped stone kerb framing plaza perimeter & darker stone grid bands
      placeBox(-203.0, -105.0, -34.4, -33.7, 0.20, 0.305, BT_KERB, BT_KERB, 10);
      placeBox(-124.0, -105.0, 33.7, 34.4, 0.20, 0.305, BT_KERB, BT_KERB, 10);
      placeBox(-105.7, -105.0, -34.0, 34.0, 0.20, 0.305, BT_KERB, BT_KERB, 10);
      placeStrip(-203.0, -34.0, -124.0, 34.0, 0.45, 0.20, 0.305, BT_KERB, BT_KERB, 10);
      for (const bu of [-195, -185, -115]) {
        const vTop = btDiagV(bu);
        if (vTop > -32) placeBox(bu - 0.28, bu + 0.28, -33.8, vTop - 0.3, 0.27, 0.292, BT_BAND, BT_BAND, 10);
      }
      for (const bv of [-24, -12, 12, 24]) {
        placeBox(-119.5, -105.7, bv - 0.28, bv + 0.28, 0.27, 0.292, BT_BAND, BT_BAND, 10);
      }

      // Southern Baross tér transit & concourse plaza (replaces large south lawn)
      placePolySlab([[-180, -49], [-105.0, -49], [-105.0, -77], [-164, -77]], -0.15, 0.27, BT_KERB, BT_PAVE, 10);
      placeBox(-180, -105.0, -51.5, -48.5, 0.20, 0.30, BT_KERB, BT_WALK, 10);
      for (const bu of [-172, -160, -148, -136, -124, -112]) {
        const vMin = bu < -164 ? Math.max(-76.5, -49 - (180 + bu) * (28 / 16)) : -76.5;
        if (vMin < -49.5) placeBox(bu - 0.26, bu + 0.26, vMin, -49.2, 0.26, 0.286, BT_BAND, BT_BAND, 10);
      }
      for (const bv of [-72, -64, -56]) {
        const uMin = -180 + ((-49 - bv) / 28) * 16;
        placeBox(uMin + 0.4, -105.8, bv - 0.26, bv + 0.26, 0.26, 0.286, BT_BAND, BT_BAND, 10);
      }
      // Open-sided BKK transit shelters along south bus bay edge (4 slim posts, glass back, cantilevered roof, bench)
      for (const su of [-160, -134]) {
        const sg = dg(su, -50.2);
        for (const pu of [su - 4.0, su - 1.35, su + 1.35, su + 4.0]) {
          box(pu - 0.05, pu + 0.05, -49.45, -49.35, sg + 0.28, sg + 2.74, BT_DARK);
        }
        box(su - 4.0, su + 4.0, -49.38, -49.32, sg + 0.38, sg + 2.66, BT_GLASS, BT_GLASS);
        box(su - 4.05, su - 3.98, -50.45, -49.35, sg + 0.38, sg + 2.66, BT_GLASS, BT_GLASS);
        box(su + 3.98, su + 4.05, -50.45, -49.35, sg + 0.38, sg + 2.66, BT_GLASS, BT_GLASS);
        box(su - 4.35, su + 4.35, -51.15, -49.15, sg + 2.68, sg + 2.80, BT_DARK, BT_STEEL);
        // Slatted wooden bench inside open shelter
        box(su - 2.3, su + 2.3, -50.05, -49.55, sg + 0.72, sg + 0.80, BT_DARK, BT_WOOD);
        box(su - 2.0, su - 1.9, -49.95, -49.65, sg + 0.28, sg + 0.72, BT_DARK);
        box(su + 1.9, su + 2.0, -49.95, -49.65, sg + 0.28, sg + 0.72, BT_DARK);
        // BKK FUTÁR burgundy totem beside shelter
        box(su + 4.6, su + 4.86, -50.35, -50.05, sg + 0.28, sg + 3.45, [0.54, 0.12, 0.25], [0.54, 0.12, 0.25]);
        box(su + 4.58, su + 4.88, -50.37, -50.03, sg + 2.25, sg + 2.75, [0.14, 0.16, 0.19], [0.95, 0.78, 0.22]);
      }

      // 4) Zebra crosswalks across station forecourt & perimeter carriageways
      zebraStripes(-102.75, -5.5, -102.75, 5.5, 4.2, 0.20, 6, BT_WHITE);
      zebraStripes(-102.75, -31.0, -102.75, -22.0, 4.2, 0.20, 5, BT_WHITE);
      zebraStripes(-102.75, 22.0, -102.75, 31.0, 4.2, 0.20, 5, BT_WHITE);
      zebraStripes(-138.0, -41.0, -132.0, -41.0, 10.8, 0.20, 6, BT_WHITE);
      zebraStripes(-191.0, -41.0, -185.0, -41.0, 10.8, 0.20, 6, BT_WHITE);
      zebraStripes(-100.0, 41.0, -95.0, 41.0, 9.6, 0.20, 6, BT_WHITE);

      // 5) Narrow trimmed green hedges along road dividers & plaza edges (no lawns)
      const addHedge = (u0, v0, u1, v1) => {
        placeStrip(u0, v0, u1, v1, 0.44, 0.20, 0.34, BT_KERB, BT_KERB, 8);
        placeStrip(u0, v0, u1, v1, 0.325, 0.34, 0.92, BT_HEDGE_S, BT_HEDGE_T, 8);
      };
      addHedge(-182, -33.5, -141, -33.5);
      addHedge(-129, -33.5, -107, -33.5);
      addHedge(-122, 33.5, -107, 33.5);
      addHedge(-198, -32.0, -166, -4.5);
      addHedge(-154, 6.0, -128, 28.5);
      addHedge(-212, -23.0, -186, -2.5);
      addHedge(-178, 4.0, -146, 29.5);
      addHedge(-176, -48.6, -141, -48.6);
      addHedge(-129, -48.6, -107, -48.6);
      addHedge(-162, -76.5, -107, -76.5);

      // 6) Deep Sunken M2/M4 Underground Concourse (aluljáró szint, u ∈ [-178..-120], v ∈ [-30..+11] SE of Thököly)
      //    Floor at w = -3.50 m below street deck g0 (uses P(u,v,w) directly so 25 m DEM pit cutout never warps it),
      //    full-height stone/concrete retaining walls (-3.50..+0.30 m), stepped parapet rim + glass balustrades,
      //    illuminated underground shopfront alcoves, double-flight descending stairs + escalator banks,
      //    and overhead steel-glass skylight pergola + M4 curved wave glass canopy!
      const mU0 = -178, mU1 = -120, mV0 = -30, mV1 = 11, pitW = -3.50;
      const pitPoly = (pts, w0, w1, side, top) => {
        // Flat-elevation polygon slab in P(u,v,w) frame (independent of pit DEM depression)
        let area = 0, cu = 0, cv = 0;
        for (let i = 0; i < pts.length; i++) {
          const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
          area += ax * by - bx * ay;
          cu += ax; cv += ay;
        }
        const ring = area < 0 ? [...pts].reverse() : pts;
        cu /= ring.length; cv /= ring.length;
        const pc = P(cu, cv, w1);
        for (let i = 0; i < ring.length; i++) {
          const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
          tri(pc, P(ax, ay, w1), P(bx, by, w1), top || side);
          quad(P(ax, ay, w0), P(bx, by, w0), P(bx, by, w1), P(ax, ay, w1), side);
        }
      };
      // Deep dark-charcoal granite concourse floor (-3.50 m below g0) + geometric light-stone compass/grid
      pitPoly([[mU0 + 1.2, mV0 + 1.2], [mU1 - 1.2, mV0 + 1.2], [mU1 - 1.2, mV1 - 1.2], [-148.5, mV1 - 1.2], [mU0 + 1.2, -14.2]],
        pitW - 0.35, pitW, [0.16, 0.17, 0.19], [0.20, 0.21, 0.24]);
      for (const gu of [-166, -152, -138]) {
        box(gu - 0.35, gu + 0.35, mV0 + 1.6, pitTopV(gu) - 1.6, pitW, pitW + 0.03, [0.54, 0.52, 0.48], [0.58, 0.56, 0.52]);
      }
      for (const gv of [-22, -12, -2]) {
        const uMin = gv > -14 ? Math.max(mU0 + 1.8, -178 + (gv + 14.5) * (30.0 / 25.0) + 1.8) : mU0 + 1.8;
        if (uMin < -129) box(uMin, -129.0, gv - 0.35, gv + 0.35, pitW, pitW + 0.03, [0.54, 0.52, 0.48], [0.58, 0.56, 0.52]);
      }
      pitPoly([[-148, -16], [-141, -11], [-148, -6], [-155, -11]], pitW, pitW + 0.04, [0.58, 0.56, 0.52], [0.68, 0.65, 0.60]);

      // Full-height stone/concrete retaining walls lining the sunken pit (-3.50..+0.30 m)
      const wallCol = [0.46, 0.44, 0.41], wallTrim = [0.62, 0.60, 0.56];
      box(mU0 - 0.5, mU1 + 0.5, mV0 - 0.5, mV0 + 1.3, pitW - 0.2, 0.30, wallCol, wallTrim); // South retaining wall
      box(-149.0, mU1 + 0.5, mV1 - 1.3, mV1 + 0.5, pitW - 0.2, 0.30, wallCol, wallTrim);    // North retaining wall
      box(mU0 - 0.5, mU0 + 1.3, mV0 - 0.5, -14.0, pitW - 0.2, 0.30, wallCol, wallTrim);     // West retaining wall
      box(mU1 - 1.3, mU1 + 0.5, mV0 - 0.5, mV1 + 0.5, pitW - 0.2, 0.30, wallCol, wallTrim); // East retaining wall
      // NW diagonal retaining wall along Thököly út edge (-178,-14) -> (-148,+11)
      {
        const dx = -148.5 - (-178.0), dy = 10.6 - (-14.2), len = Math.hypot(dx, dy);
        const nx = (-dy / len) * 0.85, ny = (dx / len) * 0.85;
        pitPoly([[-178.0 - nx, -14.2 - ny], [-148.5 - nx, 10.6 - ny], [-148.5 + nx, 10.6 + ny], [-178.0 + nx, -14.2 + ny]],
          pitW - 0.2, 0.30, wallCol, wallTrim);
      }

      // Stepped stone concourse parapet rim around the pit (+0.26..+0.95 m)
      box(mU0 - 2.2, mU1 + 0.5, mV0 - 1.6, mV0 + 1.4, 0.26, 0.95, BT_KERB, BT_PAVE);
      box(-149.0, mU1 + 0.5, mV1 - 1.4, mV1 + 1.5, 0.26, 0.95, BT_KERB, BT_PAVE);
      placeStrip(-178.5, -14.5, -148.5, 11.0, 1.4, 0.26, 0.95, BT_KERB, BT_PAVE, 8);
      box(mU0 - 2.2, mU0 + 1.4, mV0 - 1.6, -14.0, 0.26, 0.95, BT_KERB, BT_PAVE);
      box(mU1 - 1.4, mU1 + 0.8, mV0 - 1.6, mV0 + 12.0, 0.26, 0.95, BT_KERB, BT_PAVE);
      box(mU1 - 1.4, mU1 + 0.8, 6.2, mV1 + 1.5, 0.26, 0.95, BT_KERB, BT_PAVE);

      // Glass balustrades along parapet rim (w = +0.95..+1.90 m)
      const addBalustrade = (u0, v0, u1, v1) => {
        placeStrip(u0, v0, u1, v1, 0.06, 0.95, 1.82, BT_GLASS, BT_GLASS, 8);
        placeStrip(u0, v0, u1, v1, 0.08, 1.82, 1.90, BT_STEEL, BT_STEEL, 8);
        const nP = Math.max(2, Math.round(Math.hypot(u1 - u0, v1 - v0) / 3.4));
        for (let k = 0; k <= nP; k++) {
          const pu = u0 + (u1 - u0) * (k / nP), pv = v0 + (v1 - v0) * (k / nP);
          box(pu - 0.08, pu + 0.08, pv - 0.08, pv + 0.08, 0.95, 1.90, BT_DARK, BT_STEEL);
        }
      };
      addBalustrade(mU0 - 0.5, mV0 + 0.8, mU1 - 0.5, mV0 + 0.8);
      addBalustrade(-148.5, mV1 - 0.6, mU1 - 0.5, mV1 - 0.6);
      addBalustrade(-178.0, -14.2, -148.5, 10.4);
      addBalustrade(mU0 - 0.5, mV0 + 0.8, mU0 - 0.5, -14.2);

      // Illuminated underground shopfront alcoves & M2/M4 metro concourse portals along pit retaining walls (-3.50..-0.55 m)
      for (const su of [-170, -160, -150, -140, -131]) {
        box(su - 3.6, su + 3.6, mV0 + 0.55, mV0 + 1.55, pitW, -0.55, [0.13, 0.14, 0.17], BT_STEEL);
        box(su - 3.0, su + 3.0, mV0 + 0.65, mV0 + 0.72, pitW + 0.25, -1.10, [0.88, 0.76, 0.48], [0.88, 0.76, 0.48]);
        box(su - 2.4, su + 2.4, mV0 + 0.85, mV0 + 1.25, pitW + 0.25, pitW + 1.05, [0.36, 0.22, 0.14], [0.76, 0.72, 0.65]);
        for (const mu of [su - 1.0, su + 1.0]) {
          box(mu - 0.04, mu + 0.04, mV0 + 1.44, mV0 + 1.52, pitW + 0.28, -1.12, BT_DARK);
        }
        quad(P(su - 2.8, mV0 + 1.48, -1.75), P(su - 2.6, mV0 + 1.48, -1.75),
          P(su - 1.9, mV0 + 1.48, -1.20), P(su - 2.1, mV0 + 1.48, -1.20), [0.64, 0.78, 0.84]);
        box(su - 3.3, su + 3.3, mV0 + 1.35, mV0 + 1.54, -1.05, -0.62, [0.18, 0.48, 0.78], [0.18, 0.48, 0.78]);
      }
      for (const su of [-144, -134]) {
        box(su - 3.6, su + 3.6, mV1 - 1.55, mV1 - 0.55, pitW, -0.55, [0.13, 0.14, 0.17], BT_STEEL);
        box(su - 3.0, su + 3.0, mV1 - 0.72, mV1 - 0.65, pitW + 0.25, -1.10, [0.88, 0.76, 0.48], [0.88, 0.76, 0.48]);
        box(su - 2.4, su + 2.4, mV1 - 1.25, mV1 - 0.85, pitW + 0.25, pitW + 1.05, [0.36, 0.22, 0.14], [0.76, 0.72, 0.65]);
        for (const mu of [su - 1.0, su + 1.0]) {
          box(mu - 0.04, mu + 0.04, mV1 - 1.52, mV1 - 1.44, pitW + 0.28, -1.12, BT_DARK);
        }
        quad(P(su - 2.8, mV1 - 1.48, -1.75), P(su - 2.6, mV1 - 1.48, -1.75),
          P(su - 1.9, mV1 - 1.48, -1.20), P(su - 2.1, mV1 - 1.48, -1.20), [0.64, 0.78, 0.84]);
        box(su - 3.3, su + 3.3, mV1 - 1.54, mV1 - 1.35, -1.05, -0.62, [0.20, 0.54, 0.34], [0.20, 0.54, 0.34]);
      }
      // Illuminated M2/M4 metro sign totem on concourse rim
      box(-120.8, -119.6, 8.2, 9.4, 0.90, 4.95, BT_DARK, [0.18, 0.48, 0.78]);

      // Double-flight Grand Entrance Stairway (v ∈ [-12, +2]) descending from street deck (+0.28 m) to pitW (-3.50 m)
      // Upper flight: u = -120..-125.5 (+0.28 -> -1.61 m), Mid-landing: -125.5..-128.0 (-1.61 m), Lower flight: -128.0..-133.5 (-1.61 -> -3.50 m)
      for (let s = 0; s < 8; s++) {
        const u0s = -125.5 + (s / 8) * 5.5, u1s = -125.5 + ((s + 1) / 8) * 5.5;
        const hStep = -1.61 + ((s + 1) / 8) * (0.28 - (-1.61));
        box(u0s, u1s, -12.0, 2.0, pitW, hStep, BT_KERB, s % 2 ? BT_PAVE : [0.72, 0.70, 0.66]);
      }
      box(-128.0, -125.5, -12.0, 2.0, pitW, -1.61, BT_KERB, BT_PAVE);
      for (let s = 0; s < 8; s++) {
        const u0s = -133.5 + (s / 8) * 5.5, u1s = -133.5 + ((s + 1) / 8) * 5.5;
        const hStep = pitW + ((s + 1) / 8) * (-1.61 - pitW);
        box(u0s, u1s, -12.0, 2.0, pitW, hStep, BT_KERB, s % 2 ? BT_PAVE : [0.72, 0.70, 0.66]);
      }
      // Twin Sloped Silver Escalator Banks (v = -14.2 and +4.2) descending all the way from +0.28 m to -3.50 m
      for (const ev of [-14.2, 4.2]) {
        for (let k = 0; k < 10; k++) {
          const u0e = -133.5 + (k / 10) * 13.5, u1e = -133.5 + ((k + 1) / 10) * 13.5;
          const h0e = pitW + (k / 10) * (0.28 - pitW), h1e = pitW + ((k + 1) / 10) * (0.28 - pitW);
          quad(P(u0e, ev - 1.15, h0e), P(u1e, ev - 1.15, h1e), P(u1e, ev + 1.15, h1e), P(u0e, ev + 1.15, h0e), [0.24, 0.26, 0.28]);
          for (const sg of [-1, 1]) {
            const bV = ev + sg * 1.25;
            quad(P(u0e, bV, h0e), P(u1e, bV, h1e), P(u1e, bV, h1e + 0.92), P(u0e, bV, h0e + 0.92), [0.74, 0.76, 0.79]);
            quad(P(u0e, bV - 0.08, h0e + 0.92), P(u1e, bV - 0.08, h1e + 0.92),
              P(u1e, bV + 0.08, h1e + 1.00), P(u0e, bV + 0.08, h0e + 1.00), [0.14, 0.14, 0.16]);
          }
        }
      }

      // Overhead Steel-Glass Skylight Pergola & M4 Curved Barrel-Vault Wave Canopy (u ∈ [-172, -134], v ∈ [-27, -12.5])
      const cU0 = -172, cU1 = -148, cV0 = -27.0, cV1 = -12.5;
      const cVc = (cV0 + cV1) * 0.5, cHW = (cV1 - cV0) * 0.5, cNSEGS = 10, cBAYS = 6;
      // Diagonal white-steel V-struts grounded cleanly on south rim (+0.95 m) and deep concourse floor (pitW = -3.50 m)
      for (const su of [cU0 + 2, (cU0 + cU1) * 0.5, cU1 - 2]) {
        for (const [sv, baseW] of [[cV0 + 0.8, 0.95], [cV1 - 0.8, pitW]]) {
          for (const tilt of [-1.8, 1.8]) {
            quad(P(su - 0.14, sv - 0.14, baseW), P(su + 0.14, sv + 0.14, baseW),
              P(su + tilt + 0.14, sv + 0.14, 2.65), P(su + tilt - 0.14, sv - 0.14, 2.65), [0.90, 0.91, 0.93]);
          }
        }
      }
      const waveH = (u, t) => {
        const arch = Math.sin(Math.PI * t);
        const wave = 0.45 * Math.sin(((u - cU0) / (cU1 - cU0)) * Math.PI * 2.0);
        return 2.35 + arch * (2.15 + wave);
      };
      for (let b = 0; b < cBAYS; b++) {
        const ua = cU0 + (cU1 - cU0) * (b / cBAYS), ub = cU0 + (cU1 - cU0) * ((b + 1) / cBAYS);
        for (let i = 0; i < cNSEGS; i++) {
          const t0 = i / cNSEGS, t1 = (i + 1) / cNSEGS;
          const va = cVc - cHW + (t0 * 2 * cHW), vb = cVc - cHW + (t1 * 2 * cHW);
          const ha0 = waveH(ua, t0), ha1 = waveH(ua, t1);
          const hb0 = waveH(ub, t0), hb1 = waveH(ub, t1);
          quad(P(ua, va, ha0), P(ub, va, hb0), P(ub, vb, hb1), P(ua, vb, ha1), i % 2 ? BT_GLASS : [0.64, 0.76, 0.82]);
          quad(P(ua - 0.10, va, ha0 + 0.05), P(ua + 0.10, va, ha0 + 0.05),
            P(ua + 0.10, vb, ha1 + 0.05), P(ua - 0.10, vb, ha1 + 0.05), [0.90, 0.91, 0.93]);
        }
      }
      // Overhead steel-glass skylight pergola canopy over the grand stairway & escalators (u ∈ [-134, -120], v ∈ [-15.5, +5.5])
      for (const pu of [-133.5, -129.0, -124.5, -120.2]) {
        for (const pv of [-15.5, 5.5]) {
          box(pu - 0.12, pu + 0.12, pv - 0.12, pv + 0.12, 0.28, 3.65, BT_STEEL, BT_DARK);
        }
        box(pu - 0.10, pu + 0.10, -15.8, 5.8, 3.60, 3.82, BT_STEEL, BT_STEEL);
      }
      for (let i = 0; i < 4; i++) {
        const va = -15.5 + i * 5.25, vb = va + 5.25;
        quad(P(-133.8, va, 3.82), P(-120.0, va, 3.82), P(-120.0, vb, 3.82), P(-133.8, vb, 3.82), BT_GLASS);
      }

      // 7) Baross Gábor Monument (u = -109.5, v = 0.0): Octagonal granite base terrace + fence,
      //    tall Neo-Renaissance pedestal with bronze wreaths, allegorical Iron Founder ("Vasöntő"),
      //    and larger-scale oxidized green-bronze statue of Baross Gábor holding the railway charter.
      const stU = -109.5, stV = 0.0, stG = dg(stU, stV);
      const octPts = (r) => Array.from({ length: 8 }, (_, k) => {
        const th = (k + 0.5) * Math.PI / 4;
        return [stU + Math.cos(th) * r, stV + Math.sin(th) * r];
      });
      placePolySlab(octPts(4.2), 0.26, 0.48, BT_KERB, [0.46, 0.45, 0.43], 4);
      placePolySlab(octPts(3.5), 0.48, 0.65, BT_KERB, BT_PAVE, 4);
      // Low dark-iron ornamental fence ring around the octagonal base terrace
      const fPts = octPts(4.05);
      for (let k = 0; k < 8; k++) {
        const [p0u, p0v] = fPts[k], [p1u, p1v] = fPts[(k + 1) % 8];
        box(p0u - 0.07, p0u + 0.07, p0v - 0.07, p0v + 0.07, stG + 0.48, stG + 1.24, BT_DARK);
        placeStrip(p0u, p0v, p1u, p1v, 0.04, 1.12, 1.20, BT_DARK, BT_DARK, 4);
        placeStrip(p0u, p0v, p1u, p1v, 0.03, 0.68, 0.74, BT_DARK, BT_DARK, 4);
      }
      // Tall stepped warm-limestone Neo-Renaissance pedestal (w = 0.65..4.85 m)
      box(stU - 1.60, stU + 1.60, stV - 1.60, stV + 1.60, stG + 0.65, stG + 1.45, STONE_D, STONE);
      box(stU - 1.28, stU + 1.28, stV - 1.28, stV + 1.28, stG + 1.45, stG + 2.85, STONE, STONE_D);
      box(stU - 1.02, stU + 1.02, stV - 1.02, stV + 1.02, stG + 2.85, stG + 4.25, STONE, STONE);
      box(stU - 1.24, stU + 1.24, stV - 1.24, stV + 1.24, stG + 4.25, stG + 4.85, [0.76, 0.73, 0.67], [0.80, 0.77, 0.70]);
      // Bronze wreath plaques on pedestal faces
      const ST_BRONZE = [0.22, 0.35, 0.29], ST_BRONZE_D = [0.17, 0.27, 0.22];
      box(stU - 1.06, stU + 1.06, stV - 0.55, stV + 0.55, stG + 3.05, stG + 3.85, ST_BRONZE_D, ST_BRONZE);
      box(stU - 0.55, stU + 0.55, stV - 1.06, stV + 1.06, stG + 3.05, stG + 3.85, ST_BRONZE_D, ST_BRONZE);
      // Allegorical bronze figure of the Iron Founder ("Vasöntő") on front (-u) lower step (u = -111.4, w = 1.4..3.2 m)
      const vfU = -111.4;
      box(vfU - 0.65, stU - 1.25, stV - 0.80, stV + 0.80, stG + 0.65, stG + 1.42, STONE_D, STONE);
      box(vfU - 0.32, vfU + 0.32, stV - 0.36, stV + 0.36, stG + 1.42, stG + 2.12, ST_BRONZE_D, ST_BRONZE); // legs/apron
      box(vfU - 0.35, vfU + 0.35, stV - 0.42, stV + 0.42, stG + 2.12, stG + 2.88, ST_BRONZE, ST_BRONZE);   // torso
      box(vfU - 0.18, vfU + 0.18, stV - 0.18, stV + 0.18, stG + 2.88, stG + 3.22, ST_BRONZE, ST_BRONZE);   // head
      box(vfU - 0.62, vfU - 0.22, stV - 0.60, stV - 0.20, stG + 1.42, stG + 2.38, ST_BRONZE_D, ST_BRONZE); // anvil/gear wheel
      box(vfU - 0.68, vfU - 0.18, stV + 0.28, stV + 0.48, stG + 2.35, stG + 3.05, ST_BRONZE, ST_BRONZE);   // hammer arm
      // Crowning larger-scale oxidized green-bronze statue of Baross Gábor (w = 4.85..8.45 m)
      box(stU - 0.88, stU + 0.88, stV - 0.88, stV + 0.88, stG + 4.85, stG + 5.25, ST_BRONZE_D, ST_BRONZE); // plinth
      box(stU - 0.44, stU + 0.44, stV - 0.52, stV + 0.52, stG + 5.25, stG + 6.55, ST_BRONZE_D, ST_BRONZE); // legs & frock coat tails
      box(stU - 0.52, stU + 0.52, stV - 0.60, stV + 0.60, stG + 6.55, stG + 7.75, ST_BRONZE, ST_BRONZE);   // broad coat torso
      box(stU - 0.45, stU + 0.10, stV - 0.72, stV - 0.42, stG + 6.55, stG + 7.55, ST_BRONZE, ST_BRONZE);   // left arm
      box(stU - 1.05, stU - 0.35, stV + 0.22, stV + 0.68, stG + 7.35, stG + 8.05, ST_BRONZE, ST_BRONZE);   // raised right arm
      box(stU - 1.18, stU - 0.92, stV + 0.30, stV + 0.62, stG + 7.65, stG + 8.35, [0.36, 0.50, 0.38]);     // railway charter/scroll
      box(stU - 0.28, stU + 0.28, stV - 0.28, stV + 0.28, stG + 7.75, stG + 8.45, ST_BRONZE, ST_BRONZE);   // sculpted head

      // Plaza granite seating benches flanking Baross Gábor axis (strictly inside diagonal plaza)
      for (const [bu, bv] of [[-118, -18], [-118, -9], [-118, 9], [-118, 18], [-185, -26], [-185, -18]]) {
        const bd = dg(bu, bv);
        box(bu - 0.38, bu + 0.38, bv - 1.6, bv + 1.6, bd + 0.26, bd + 0.68, BT_KERB, BT_WOOD);
      }

      // Flanking triumphal rusticated piers & corner turrets
      for (const sgn of [-1, 1]) {
        box(fx0, fx1, sgn * 14.5, sgn * (SP + 1.5), gFloor - 1.0, 29.0, STONE, STONE_D);
        // Twin corner attic turrets above main cornice
        const tv0 = sgn * 16.5, tv1 = sgn * (SP + 1.5);
        box(fx0 - 0.3, fx1 + 0.3, Math.min(tv0, tv1), Math.max(tv0, tv1), 29.0, 34.5, STONE, [0.28, 0.30, 0.32]);
        box(fx0 + 0.4, fx1 - 0.4, Math.min(sgn * 18.0, sgn * 22.8), Math.max(sgn * 18.0, sgn * 22.8), 34.5, 37.0, STONE_D, [0.26, 0.28, 0.30]);
      }
      // Sculpted semicircular stone archivolt framing the central glass arch (R = 14.5..18.5 m)
      for (let i = 0; i < SEG; i++) {
        const t0 = i / SEG * Math.PI, t1 = (i + 1) / SEG * Math.PI;
        const v0i = -Math.cos(t0) * 14.5, w0i = 13.0 + Math.sin(t0) * 14.5;
        const v1i = -Math.cos(t1) * 14.5, w1i = 13.0 + Math.sin(t1) * 14.5;
        const v0o = -Math.cos(t0) * 18.2, w0o = 13.0 + Math.sin(t0) * 18.2;
        const v1o = -Math.cos(t1) * 18.2, w1o = 13.0 + Math.sin(t1) * 18.2;
        quad(P(fx0 - 0.35, v0i, w0i), P(fx0 - 0.35, v1i, w1i), P(fx0 - 0.35, v1o, w1o), P(fx0 - 0.35, v0o, w0o), STONE);
        quad(P(fx1 + 0.35, v1i, w1i), P(fx1 + 0.35, v0i, w0i), P(fx1 + 0.35, v0o, w0o), P(fx1 + 0.35, v1o, w1o), STONE_D);
        quad(P(fx0 - 0.35, v0o, w0o), P(fx0 - 0.35, v1o, w1o), P(fx1 + 0.35, v1o, w1o), P(fx1 + 0.35, v0o, w0o), STONE_D);
        // Glazed thermal window infill inside arch
        tri(P(fx0 + 0.2, 0, 13.0), P(fx0 + 0.2, v0i, w0i), P(fx0 + 0.2, v1i, w1i), GLAZE);
      }
      // Lower portal glazing (v ∈ [-14.2..14.2], w ∈ [4.8..13.0]) + Iconic Ornate Wrought-Iron Rose/Fanlight Lattice
      quad(P(fx0 + 0.18, -14.4, 4.8), P(fx0 + 0.18, 14.4, 4.8), P(fx0 + 0.18, 14.4, 13.0), P(fx0 + 0.18, -14.4, 13.0), GLAZE);
      // 4 concentric semicircular dark-iron rings at R = 3.8, 7.4, 11.0, 14.3 m + inner hub rosette R = 1.6 m
      for (const [r, thk] of [[1.6, 0.18], [3.8, 0.22], [7.4, 0.24], [11.0, 0.26], [14.3, 0.30]]) {
        const rSeg = 24;
        for (let i = 0; i < rSeg; i++) {
          const a0 = (i / rSeg) * Math.PI, a1 = ((i + 1) / rSeg) * Math.PI;
          const v0i = -Math.cos(a0) * (r - thk), w0i = 13.0 + Math.sin(a0) * (r - thk);
          const v1i = -Math.cos(a1) * (r - thk), w1i = 13.0 + Math.sin(a1) * (r - thk);
          const v0o = -Math.cos(a0) * (r + thk), w0o = 13.0 + Math.sin(a0) * (r + thk);
          const v1o = -Math.cos(a1) * (r + thk), w1o = 13.0 + Math.sin(a1) * (r + thk);
          quad(P(fx0 - 0.10, v0i, w0i), P(fx0 - 0.10, v1i, w1i), P(fx0 - 0.10, v1o, w1o), P(fx0 - 0.10, v0o, w0o), IRON);
          quad(P(fx0 + 0.08, v0o, w0o), P(fx0 + 0.08, v1o, w1o), P(fx0 - 0.10, v1o, w1o), P(fx0 - 0.10, v0o, w0o), IRON);
        }
      }
      // 13 radial wrought-iron ribs fanning from (0, 13.0) out to R = 14.4 m
      for (let k = 0; k <= 12; k++) {
        const ang = (k / 12) * Math.PI;
        const caK = -Math.cos(ang), saK = Math.sin(ang);
        const nv = -saK * 0.12, nw = caK * 0.12;
        const rMax = 14.4;
        quad(P(fx0 - 0.12, nv, 13.0 + nw), P(fx0 - 0.12, caK * rMax + nv, 13.0 + saK * rMax + nw),
          P(fx0 - 0.12, caK * rMax - nv, 13.0 + saK * rMax - nw), P(fx0 - 0.12, -nv, 13.0 - nw), IRON);
      }
      // Vertical wrought-iron mullions & horizontal transoms across lower portal glazing (v ∈ [-14.2..14.2], w ∈ [4.8..13.0])
      for (let mv = -13.0; mv <= 13.05; mv += 2.6) {
        box(fx0 - 0.14, fx0 + 0.12, mv - 0.12, mv + 0.12, 4.8, 13.0, IRON, IRON);
      }
      for (const mw of [4.95, 7.6, 10.3, 12.95]) {
        box(fx0 - 0.14, fx0 + 0.12, -14.3, 14.3, mw - 0.12, mw + 0.12, IRON, IRON);
      }
      // Projecting Ornate Wrought-Iron & Glass Entrance Canopy Marquee (előtető: u ∈ [fx0-4.5..fx0], v ∈ [-13.5..13.5], w = 4.5..5.1 m)
      const mqG = dg(fx0 - 2.0, 0);
      quad(P(fx0 - 4.5, -13.5, 4.55), P(fx0, -13.5, 5.10), P(fx0, 13.5, 5.10), P(fx0 - 4.5, 13.5, 4.55), GLAZE);
      box(fx0 - 4.58, fx0 - 4.38, -13.6, 13.6, 4.25, 4.68, IRON, IRON); // ornate front iron valance fascia
      for (let qv = -13.2; qv <= 13.25; qv += 3.3) {
        // Transverse wrought-iron canopy ribs, front decorative drop finials, and scrollwork cantilever brackets
        quad(P(fx0 - 4.55, qv - 0.10, 4.55), P(fx0, qv - 0.10, 5.10), P(fx0, qv + 0.10, 5.10), P(fx0 - 4.55, qv + 0.10, 4.55), IRON);
        box(fx0 - 4.62, fx0 - 4.46, qv - 0.12, qv + 0.12, 4.02, 4.65, IRON, IRON);
        quad(P(fx0, qv - 0.07, 3.25), P(fx0 - 3.6, qv - 0.07, 4.60), P(fx0 - 3.6, qv + 0.07, 4.60), P(fx0, qv + 0.07, 3.25), IRON);
      }
      for (const pv of [-12.8, -6.4, 6.4, 12.8]) {
        box(fx0 - 4.35, fx0 - 4.15, pv - 0.11, pv + 0.11, mqG + 0.56, 4.55, IRON, IRON);
      }
      // 5 Dark Oak & Glass Entrance Portal Doorways below the marquee (w = 0.56..4.4 m)
      box(fx0 - 0.25, fx0 + 0.25, -14.5, 14.5, mqG + 0.50, 4.85, STONE_D, STONE);
      for (const dv of [-10.4, -5.2, 0.0, 5.2, 10.4]) {
        const dG = dg(fx0, dv);
        box(fx0 - 0.34, fx0 + 0.65, dv - 1.75, dv + 1.75, dG + 0.56, 4.45, [0.24, 0.16, 0.11], [0.24, 0.16, 0.11]);
        box(fx0 + 0.45, fx0 + 0.55, dv - 1.35, dv + 1.35, dG + 0.72, 3.55, [0.84, 0.72, 0.46], [0.84, 0.72, 0.46]);
        box(fx0 - 0.36, fx0 + 0.48, dv - 1.35, dv + 1.35, 3.45, 3.55, [0.84, 0.72, 0.46], [0.84, 0.72, 0.46]);
        box(fx0 - 0.41, fx0 - 0.28, dv - 0.05, dv + 0.05, dG + 0.72, 3.55, [0.24, 0.16, 0.11]);
        box(fx0 - 0.41, fx0 - 0.28, dv - 1.40, dv + 1.40, 3.55, 3.70, [0.76, 0.62, 0.28]);
        quad(P(fx0 - 0.34, dv - 1.25, 2.85), P(fx0 - 0.34, dv - 1.05, 2.85),
          P(fx0 - 0.34, dv - 0.45, 3.45), P(fx0 - 0.34, dv - 0.65, 3.45), [0.64, 0.78, 0.84]);
        box(fx0 - 0.38, fx0 - 0.26, dv - 1.35, dv + 1.35, 3.70, 4.28, GLAZE, GLAZE);
      }
      // Flanking Keleti West-Facade Glazed Arcade Storefronts (v ∈ [-23..-16] and [16..23])
      for (const sgn of [-1, 1]) {
        for (const sv of [sgn * 17.5, sgn * 21.2]) {
          const sG = dg(fx0, sv);
          // True 3D recessed storefront alcove (-0.85 m deep behind fx0 - 0.30)
          box(fx0 - 0.32, fx0 + 0.62, sv - 1.45, sv + 1.45, sG + 0.45, 4.20, [0.18, 0.20, 0.22], STONE);
          box(fx0 + 0.48, fx0 + 0.56, sv - 1.25, sv + 1.25, sG + 0.80, 3.50, [0.86, 0.74, 0.48], [0.86, 0.74, 0.48]);
          box(fx0 - 0.32, fx0 + 0.52, sv - 1.25, sv + 1.25, 3.42, 3.52, [0.86, 0.74, 0.48], [0.86, 0.74, 0.48]);
          box(fx0 + 0.02, fx0 + 0.34, sv - 0.95, sv + 0.95, sG + 0.80, sG + 1.52, [0.36, 0.22, 0.14], STONE);
          box(fx0 + 0.08, fx0 + 0.26, sv - 0.14, sv + 0.14, 2.75, 2.98, [0.96, 0.86, 0.54], [0.20, 0.22, 0.25]);
          box(fx0 - 0.38, fx0 - 0.28, sv - 1.25, sv + 1.25, sG + 0.45, sG + 0.82, STONE_D, STONE);
          box(fx0 - 0.38, fx0 - 0.28, sv - 0.04, sv + 0.04, sG + 0.80, 3.52, [0.20, 0.22, 0.25]);
          quad(P(fx0 - 0.34, sv - 1.15, 2.80), P(fx0 - 0.34, sv - 0.95, 2.80),
            P(fx0 - 0.34, sv - 0.35, 3.40), P(fx0 - 0.34, sv - 0.55, 3.40), [0.64, 0.78, 0.84]);
          box(fx0 - 1.10, fx0 - 0.30, sv - 1.45, sv + 1.45, 3.65, 3.92, [0.58, 0.24, 0.18], [0.54, 0.22, 0.16]);
        }
      }

      // Central attic keystone crest & sculptural crowning group
      box(fx0 - 0.6, fx1 + 0.2, -9.5, 9.5, 29.0, 32.8, STONE_D, STONE);
      box(fx0 - 0.5, fx1, -4.5, 4.5, 32.8, 36.2, STONE, BRONZE);
      quad(P(fx0 - 0.8, -1.8, 25.0), P(fx0 - 0.8, 1.8, 25.0), P(fx0 - 0.8, 1.8, 28.6), P(fx0 - 0.8, -1.8, 28.6), CLOCK);
      for (const sv of [-18.5, 18.5]) {
        box(fx0 - 0.6, fx0 + 0.4, sv - 1.8, sv + 1.8, 3.0, 6.0, STONE_D, STONE);
        box(fx0 - 0.6, fx0 + 0.4, sv - 0.8, sv + 0.8, 6.0, 9.2, BRONZE, BRONZE);
      }
      // East glazed gable opening out to the railway throat (u = uEnd)
      for (let i = 0; i < SEG; i++) {
        const [v0, w0] = arcPt(i / SEG), [v1, w1] = arcPt((i + 1) / SEG);
        quad(P(uEnd, v0, WALL_H - 1), P(uEnd, v1, WALL_H - 1), P(uEnd, v1, w1), P(uEnd, v0, w0), GLAZE);
      }
      // 4 Interior Concrete Passenger Platforms + yellow safety edge lines (following dg above ballast)
      for (const pv of [-14.0, -4.8, 4.8, 14.0]) {
        const pw = 1.65;
        placeBox(uStart + 4, uEnd + 8, pv - pw, pv + pw, 0.16, 0.74, [0.54, 0.53, 0.50], PLAT, 8);
        placeBox(uStart + 4, uEnd + 8, pv - pw, pv - pw + 0.18, 0.73, 0.76, EDGE, EDGE, 8);
        placeBox(uStart + 4, uEnd + 8, pv + pw - 0.18, pv + pw, 0.73, 0.76, EDGE, EDGE, 8);
      }
      // 2 Parked MÁV / Railjet express trainsets sitting visibly at interior platforms (grounded on rails via dg)
      for (const [tv, bodyC, roofC] of [[-9.4, [0.16, 0.42, 0.72], [0.76, 0.78, 0.80]], [9.4, [0.68, 0.14, 0.18], [0.58, 0.59, 0.62]]]) {
        for (let c = 0; c < 4; c++) {
          const cu0 = uStart + 10 + c * 36.5, cu1 = cu0 + 35.2;
          const cg = dg((cu0 + cu1) * 0.5, tv);
          box(cu0, cu1, tv - 1.38, tv + 1.38, cg + 0.34, cg + 3.95, bodyC, roofC);
          box(cu0 + 0.4, cu1 - 0.4, tv - 1.40, tv + 1.40, cg + 1.95, cg + 2.95, [0.16, 0.20, 0.24], bodyC);
        }
        const fg = dg(uStart + 10, tv);
        quad(P(uStart + 9.8, tv - 1.2, fg + 1.6), P(uStart + 9.8, tv + 1.2, fg + 1.6),
          P(uStart + 9.8, tv + 1.2, fg + 2.9), P(uStart + 9.8, tv - 1.2, fg + 2.9), [0.12, 0.15, 0.18]);
      }

    } else if (a.key === "oktogon") {
      // Oktogon (Nagykörút x Andrássy út octagonal plaza, Budapest):
      // Dynamic offset locks directly to true intersection center (21816.6, 5422.5)
      // while 4 intact OSM 19 m eclectic corner blocks stay clear of z-fighting.
      const nearOkt = Math.hypot(a.x - 21816.6, a.y - 5422.5) < 200;
      const uc = nearOkt ? (21816.6 - a.x) * ca + (5422.5 - a.y) * sa : 0;
      const vc = nearOkt ? -(21816.6 - a.x) * sa + (5422.5 - a.y) * ca : 0;
      const Odg = (u, v) => dg(u + uc, v + vc);
      const oStrip = (uA, vA, uB, vB, hw, h0, h1, s, t, st = 8) => placeStrip(uA + uc, vA + vc, uB + uc, vB + vc, hw, h0, h1, s, t, st);
      const oPoly = (pts, h0, h1, s, t, st = 8) => placePolySlab(pts.map(([u, v]) => [u + uc, v + vc]), h0, h1, s, t, st);
      const oBox = (u0, u1, v0, v1, h0, h1, s, t, st = 8) => placeBox(u0 + uc, u1 + uc, v0 + vc, v1 + vc, h0, h1, s, t, st);
      const OP = (u, v, w) => P(u + uc, v + vc, Odg(u, v) + w);

      const OK_PAVE = [0.54, 0.52, 0.49], OK_BAND = [0.43, 0.41, 0.39];
      const OK_ASPH = [0.29, 0.30, 0.32], OK_STONE = [0.76, 0.72, 0.65];
      const OK_MANS = [0.35, 0.37, 0.41], OK_COPP = [0.34, 0.54, 0.45];
      const OK_GOLD = [0.82, 0.70, 0.32], OK_TRAM_Y = [0.92, 0.76, 0.14];

      // 1) Central octagonal asphalt sub-base (0.18 m < cls=2 road 0.32 m; wipes green cover=0 center)
      oPoly([[-54, -18], [-18, -54], [18, -54], [54, -18], [54, 18], [18, 54], [-18, 54], [-54, 18]],
        -0.30, 0.18, OK_ASPH, OK_ASPH, 10);

      // 2) Four octagonal stone-paved corner pedestrian plazas with smooth beveled kerbs
      //    (convex-safe fan from outer block corner so zero sawtooth notches ever form,
      //     and h1 = 0.35 m sits cleanly above 0.32 m asphalt & any ground-level white quad)
      const oCornerFan = (outerPt, kerbPts, h0, h1, sideCol, topCol) => {
        const [ou, ov] = outerPt;
        const RINGS = 4;
        for (let i = 0; i < kerbPts.length - 1; i++) {
          const [u0, v0] = kerbPts[i], [u1, v1] = kerbPts[i + 1];
          const cross = (u0 - ou) * (v1 - ov) - (v0 - ov) * (u1 - ou);
          for (let r = 0; r < RINGS; r++) {
            const f0 = r / RINGS, f1 = (r + 1) / RINGS;
            const a0 = [ou + (u0 - ou) * f0, ov + (v0 - ov) * f0];
            const b0 = [ou + (u1 - ou) * f0, ov + (v1 - ov) * f0];
            const a1 = [ou + (u0 - ou) * f1, ov + (v0 - ov) * f1];
            const b1 = [ou + (u1 - ou) * f1, ov + (v1 - ov) * f1];
            if (r === 0) {
              if (cross >= 0) tri(OP(ou, ov, h1), OP(a1[0], a1[1], h1), OP(b1[0], b1[1], h1), topCol);
              else tri(OP(ou, ov, h1), OP(b1[0], b1[1], h1), OP(a1[0], a1[1], h1), topCol);
            } else {
              if (cross >= 0) quad(OP(a0[0], a0[1], h1), OP(a1[0], a1[1], h1), OP(b1[0], b1[1], h1), OP(b0[0], b0[1], h1), topCol);
              else quad(OP(b0[0], b0[1], h1), OP(b1[0], b1[1], h1), OP(a1[0], a1[1], h1), OP(a0[0], a0[1], h1), topCol);
            }
          }
          quad(OP(u0, v0, h0), OP(u1, v1, h0), OP(u1, v1, h1), OP(u0, v0, h1), sideCol);
        }
        // Clean granite kerbstone rim along the smooth inner kerb
        for (let i = 0; i < kerbPts.length - 1; i++) {
          oStrip(kerbPts[i][0], kerbPts[i][1], kerbPts[i + 1][0], kerbPts[i + 1][1],
            0.22, h1 - 0.02, h1 + 0.015, sideCol, sideCol, 6);
        }
      };
      const smoothCornerFans = [
        // NE
        { outer: [52.0, 48.0], kerb: [[16.2, 58.0], [12.4, 58.0], [12.0, 42.0], [14.0, 38.0], [20.5, 32.5], [29.0, 26.0], [36.5, 19.5], [41.5, 12.5], [44.8, 7.2], [62.0, 7.2], [62.0, 22.2]] },
        // SE
        { outer: [54.0, -48.0], kerb: [[66.0, -20.0], [66.0, -6.4], [45.5, -6.4], [41.8, -10.5], [37.5, -17.5], [30.0, -25.0], [21.5, -32.0], [14.2, -37.5], [12.0, -42.5], [12.2, -62.0], [21.0, -62.0]] },
        // SW
        { outer: [-48.0, -48.0], kerb: [[-20.8, -58.0], [-14.0, -58.0], [-12.0, -42.5], [-14.5, -37.2], [-22.0, -30.0], [-30.5, -22.0], [-37.0, -15.0], [-40.5, -9.8], [-44.0, -7.8], [-60.0, -7.8], [-60.0, -18.0]] },
        // NW
        { outer: [-48.0, 44.0], kerb: [[-60.0, 16.3], [-60.0, 6.2], [-43.5, 6.2], [-39.8, 8.2], [-37.0, 13.0], [-30.0, 20.5], [-21.5, 29.0], [-14.2, 36.2], [-12.0, 40.5], [-12.0, 52.0], [-20.6, 52.0]] },
      ];
      for (const cf of smoothCornerFans) {
        oCornerFan(cf.outer, cf.kerb, -0.15, 0.34, OK_BAND, OK_PAVE);
      }
      // Subtle Budapest granite paver grid bands on the 4 corner plazas
      for (const gLine of [
        [15.6, 44.0, 12.2, 37.8], [25.2, 36.8, 20.4, 32.0], [34.8, 29.5, 29.0, 26.6],
        [22.2, -43.4, 12.2, -37.8], [31.5, -35.6, 20.6, -31.8], [40.8, -27.8, 29.0, -26.2],
        [-19.6, -44.6, -12.2, -38.4], [-28.4, -35.8, -20.2, -30.0], [-37.2, -26.8, -28.6, -21.8],
        [-20.4, 43.8, -12.2, 37.0], [-29.0, 34.6, -20.4, 28.4], [-37.6, 25.4, -29.0, 19.8],
        [48.0, 7.6, 48.0, 21.8], [56.0, 7.6, 56.0, 21.8],
        [48.0, -19.8, 48.0, -6.8], [56.0, -19.8, 56.0, -6.8],
        [-49.0, -17.6, -49.0, -8.2], [-56.0, -17.6, -56.0, -8.2],
        [-49.0, 6.6, -49.0, 16.0], [-56.0, 6.6, -56.0, 16.0],
        [-20.4, 48.0, -12.4, 48.0], [12.4, 48.0, 15.9, 48.0],
        [-20.2, -48.0, -13.4, -48.0], [12.2, -48.0, 21.4, -48.0],
      ]) {
        oStrip(gLine[0], gLine[1], gLine[2], gLine[3], 0.20, 0.345, 0.362, OK_BAND, OK_BAND, 8);
      }
      // 2b) Four Raised White-Kerbed Corner Green Lawn Islands, Flowerbeds, Candelabra Lamps & 16 Street Trees
      const OK_TURF = [0.23, 0.47, 0.21], OK_LEAF1 = [0.21, 0.43, 0.19], OK_LEAF2 = [0.29, 0.54, 0.25];
      const OK_FLOWER = [0.76, 0.34, 0.36], OK_WHITE = [0.92, 0.92, 0.90], OK_GLOW = [0.96, 0.86, 0.56];
      const OK_WAL = [0.28, 0.19, 0.12];
      const oParkTree = (tu, tv, th = 7.8) => {
        const wp = OP(tu, tv, 0.56);
        addLeafTree(wp[0], wp[1], wp[2], Math.max(7.4, th * 1.08), Math.max(4.8, th * 0.64));
      };
      const oLamp = (lu, lv) => {
        const lg = Odg(lu, lv);
        box(lu + uc - 0.18, lu + uc + 0.18, lv + vc - 0.18, lv + vc + 0.18, lg + 0.58, lg + 1.25, OK_WHITE);
        box(lu + uc - 0.08, lu + uc + 0.08, lv + vc - 0.08, lv + vc + 0.08, lg + 1.25, lg + 4.35, OK_WHITE);
        box(lu + uc - 0.65, lu + uc + 0.65, lv + vc - 0.06, lv + vc + 0.06, lg + 4.25, lg + 4.38, OK_WHITE);
        for (const du of [-0.58, 0.0, 0.58]) {
          const gh = du === 0 ? 4.65 : 4.42;
          box(lu + du + uc - 0.18, lu + du + uc + 0.18, lv + vc - 0.18, lv + vc + 0.18, lg + gh, lg + gh + 0.38, OK_GLOW, OK_WHITE);
        }
      };
      for (const isl of [
        { cx: 28.0, cy: 29.0, pts: [[18.0, 34.5], [22.5, 37.0], [39.0, 24.5], [36.5, 19.5]], trees: [[14.5, 40.5], [21.0, 29.5], [34.5, 19.0], [42.5, 11.5]] },
        { cx: 33.5, cy: -28.0, pts: [[23.0, -35.0], [28.0, -37.5], [44.5, -23.0], [41.5, -18.5]], trees: [[17.5, -39.5], [27.0, -29.5], [39.5, -19.0], [47.5, -11.5]] },
        { cx: -29.5, cy: -28.0, pts: [[-19.5, -35.5], [-24.5, -38.0], [-40.5, -22.5], [-37.5, -18.0]], trees: [[-15.5, -40.0], [-23.5, -30.0], [-34.5, -19.5], [-42.5, -11.5]] },
        { cx: -29.5, cy: 27.5, pts: [[-19.5, 34.5], [-24.5, 37.0], [-40.5, 22.0], [-37.5, 17.5]], trees: [[-15.5, 39.0], [-23.5, 29.0], [-34.5, 18.5], [-42.5, 10.5]] }
      ]) {
        oPoly(isl.pts, 0.34, 0.56, OK_STONE, OK_TURF, 4);
        const fPts = isl.pts.map(([px, py]) => [isl.cx + (px - isl.cx) * 0.42, isl.cy + (py - isl.cy) * 0.42]);
        oPoly(fPts, 0.55, 0.68, OK_FLOWER, OK_FLOWER, 4);
        oLamp(isl.cx, isl.cy);
        for (const [tx, ty] of isl.trees) oParkTree(tx, ty, 7.6);
      }

      // 3) Nagykörút 4/6 staggered yellow-kerbed center-right tram stop islands with open glass BKK shelters
      const OK_DARK = [0.22, 0.24, 0.27], OK_WOOD = [0.54, 0.36, 0.20];
      const OK_GLS = [0.52, 0.66, 0.72], OK_BURG = [0.56, 0.12, 0.26], OK_AMB = [0.96, 0.80, 0.22];
      const addTramStop = (u0, u1, v0, v1, kerbU0, kerbU1) => {
        oBox(u0, u1, v0, v1, -0.10, 0.45, OK_BAND, OK_PAVE, 8);
        oBox(kerbU0, kerbU1, v0, v1, 0.43, 0.48, OK_TRAM_Y, OK_TRAM_Y, 8);
        const su = (u0 + u1) * 0.5, sv = (v0 + v1) * 0.5;
        const backU = u1 - 0.10; // open boarding front stays completely unobstructed along yellow kerb
        // 4 slim anthracite steel support posts along the back edge
        for (const dv of [-4.8, -1.6, 1.6, 4.8]) {
          const pv = sv + dv, pG = Odg(backU, pv);
          box(backU + uc - 0.045, backU + uc + 0.045, pv + vc - 0.045, pv + vc + 0.045,
            pG + 0.45, pG + 2.84, OK_DARK, OK_DARK);
        }
        const gd = Odg(su, sv);
        // Thin translucent back glass wall + top/bottom slim anthracite glazing bars
        box(backU + uc - 0.025, backU + uc + 0.025, sv + vc - 4.75, sv + vc + 4.75,
          gd + 0.62, gd + 2.74, OK_GLS, OK_GLS);
        box(backU + uc - 0.04, backU + uc + 0.04, sv + vc - 4.85, sv + vc + 4.85, gd + 0.56, gd + 0.62, OK_DARK);
        box(backU + uc - 0.04, backU + uc + 0.04, sv + vc - 4.85, sv + vc + 4.85, gd + 2.74, gd + 2.82, OK_DARK);
        // Slim half-depth end windscreens
        for (const sgn of [-1, 1]) {
          const ev = sv + vc + sgn * 4.82;
          box(backU + uc - 0.56, backU + uc, ev - 0.02, ev + 0.02, gd + 0.62, gd + 2.74, OK_GLS);
          box(backU + uc - 0.58, backU + uc + 0.02, ev - 0.04, ev + 0.04, gd + 2.74, gd + 2.82, OK_DARK);
        }
        // Thin cantilevered steel-and-glass shelter canopy overhanging the island
        box(u0 + uc + 0.04, u1 + uc + 0.08, sv + vc - 5.15, sv + vc + 5.15, gd + 2.82, gd + 2.91, OK_DARK, OK_GLS);
        // Open-access timber slatted bench along the back wall
        box(backU + uc - 0.42, backU + uc - 0.08, sv + vc - 2.9, sv + vc + 2.9, gd + 0.88, gd + 0.94, OK_WOOD, OK_WOOD);
        for (const lv of [-2.4, 0, 2.4]) {
          box(backU + uc - 0.36, backU + uc - 0.14, sv + vc + lv - 0.05, sv + vc + lv + 0.05, gd + 0.45, gd + 0.88, OK_DARK);
        }
        // Iconic BKK FUTÁR burgundy transit totem with amber departure display
        const tv = sv > 0 ? v1 - 1.35 : v0 + 1.35;
        const tG = Odg(su, tv);
        box(su + uc - 0.09, su + uc + 0.09, tv + vc - 0.22, tv + vc + 0.22, tG + 0.45, tG + 3.25, OK_BURG, OK_DARK);
        box(su + uc - 0.11, su + uc + 0.11, tv + vc - 0.18, tv + vc + 0.18, tG + 2.15, tG + 2.68, OK_AMB, OK_AMB);
        box(su + uc - 0.10, su + uc + 0.10, tv + vc - 0.20, tv + vc + 0.20, tG + 2.82, tG + 3.18, [0.16, 0.34, 0.66], OK_TRAM_Y);
      };
      addTramStop(4.00, 5.15, 40.0, 60.0, 3.97, 4.20);
      addTramStop(2.05, 3.20, -60.0, -40.0, 2.02, 2.25);

      // 4) Zebra crosswalks across Nagykörút & Andrássy út ring legs (proud of 0.32 m cls=2 asphalt)
      zebraStripes(-9.5 + uc, 36.8 + vc, 9.5 + uc, 36.8 + vc, 3.6, 0.335, 8, [0.82, 0.82, 0.79]);
      zebraStripes(-9.5 + uc, -37.2 + vc, 9.5 + uc, -37.2 + vc, 3.6, 0.335, 8, [0.82, 0.82, 0.79]);
      zebraStripes(40.5 + uc, -6.5 + vc, 40.5 + uc, 6.5 + vc, 3.6, 0.335, 6, [0.82, 0.82, 0.79]);
      zebraStripes(-38.5 + uc, -6.5 + vc, -38.5 + uc, 6.5 + vc, 3.6, 0.335, 6, [0.82, 0.82, 0.79]);

      // 5) 4 Historic Eclectic Corner Cupolas atop the underlying pKit corner buildings
      //    (Grey pier/balcony/mansard overlay removed so real pKit facade vitrines & ornament stay sharp)
      const corners = [
        { nx: -0.61, ny: -0.79, cU: 30.0, cV: 33.5 },
        { nx: -0.64, ny: 0.77, cU: 35.5, cV: -32.5 },
        { nx: 0.72, ny: 0.69, cU: -32.0, cV: -31.5 },
        { nx: 0.73, ny: -0.68, cU: -32.5, cV: 30.5 },
      ];
      const OK_STN_D = [0.70, 0.66, 0.58], OK_WIN = [0.22, 0.30, 0.36], OK_ZINC = [0.54, 0.57, 0.60];
      for (const c of corners) {
        // Refined Neo-Renaissance octagonal corner turret cupola inset onto corner roof with bottom-capped plinth,
        // glazed drum, ribbed copper dome & tall gilded spire (0 mid-air overhang)
        const tU = c.cU - c.nx * 4.5, tV = c.cV - c.ny * 4.5;
        const octRing = (r) => {
          const pts = [];
          for (let i = 0; i < 8; i++) {
            const th = (i + 0.5) * Math.PI / 4;
            pts.push([tU + Math.cos(th) * r, tV + Math.sin(th) * r]);
          }
          return pts;
        };
        const octFrustum = (r0, r1, w0, w1, col, topCol, botCol = null) => {
          const bPts = octRing(r0), tPts = octRing(r1);
          for (let i = 0; i < 8; i++) {
            const j = (i + 1) % 8;
            quad(OP(bPts[i][0], bPts[i][1], w0), OP(bPts[j][0], bPts[j][1], w0),
              OP(tPts[j][0], tPts[j][1], w1), OP(tPts[i][0], tPts[i][1], w1), col);
            if (topCol) tri(OP(tU, tV, w1), OP(tPts[i][0], tPts[i][1], w1), OP(tPts[j][0], tPts[j][1], w1), topCol);
            if (botCol) tri(OP(tU, tV, w0), OP(bPts[j][0], bPts[j][1], w0), OP(bPts[i][0], bPts[i][1], w0), botCol);
          }
        };
        const cG = Odg(tU, tV);
        octFrustum(5.4, 5.3, 17.8, 21.2, OK_STONE, OK_STN_D, OK_STN_D); // stone plinth seated into building corner
        octFrustum(4.9, 4.9, 21.2, 25.0, OK_STONE, null);               // octagonal drum
        // Glazed arched drum windows + stone corner colonnettes around the 8 drum faces
        const dPts = octRing(4.92), dCols = octRing(5.08);
        for (let i = 0; i < 8; i++) {
          const j = (i + 1) % 8;
          const mu0 = dPts[i][0] * 0.72 + dPts[j][0] * 0.28, mv0 = dPts[i][1] * 0.72 + dPts[j][1] * 0.28;
          const mu1 = dPts[i][0] * 0.28 + dPts[j][0] * 0.72, mv1 = dPts[i][1] * 0.28 + dPts[j][1] * 0.72;
          quad(OP(mu0, mv0, 21.85), OP(mu1, mv1, 21.85), OP(mu1, mv1, 24.35), OP(mu0, mv0, 24.35), OK_WIN);
          box(dCols[i][0] + uc - 0.22, dCols[i][0] + uc + 0.22, dCols[i][1] + vc - 0.22, dCols[i][1] + vc + 0.22,
            cG + 21.1, cG + 25.2, OK_STONE);
        }
        octFrustum(5.4, 5.5, 24.85, 25.45, OK_STONE, OK_COPP, OK_STN_D); // projecting dentil ring cornice
        // Smooth curved 5-tier ribbed copper cupola dome + zinc standing-seam ribs
        const domeProf = [[5.05, 25.45], [4.85, 26.65], [4.30, 27.95], [3.25, 29.25], [1.70, 30.25], [1.20, 30.55]];
        for (let s = 0; s < domeProf.length - 1; s++) {
          octFrustum(domeProf[s][0], domeProf[s + 1][0], domeProf[s][1], domeProf[s + 1][1],
            OK_COPP, s === domeProf.length - 2 ? OK_COPP : null);
        }
        const ribB = octRing(5.12), ribM = octRing(4.38), ribT = octRing(1.76);
        for (let i = 0; i < 8; i++) {
          quad(OP(ribB[i][0] - 0.08, ribB[i][1], 25.45), OP(ribB[i][0] + 0.08, ribB[i][1], 25.45),
            OP(ribM[i][0] + 0.08, ribM[i][1], 27.95), OP(ribM[i][0] - 0.08, ribM[i][1], 27.95), OK_ZINC);
          quad(OP(ribM[i][0] - 0.07, ribM[i][1], 27.95), OP(ribM[i][0] + 0.07, ribM[i][1], 27.95),
            OP(ribT[i][0] + 0.06, ribT[i][1], 30.25), OP(ribT[i][0] - 0.06, ribT[i][1], 30.25), OK_ZINC);
        }
        // Glazed octagonal cupola lantern & tall gilded finial spire
        octFrustum(1.30, 1.30, 30.55, 32.85, OK_WIN, null);
        octFrustum(1.48, 0.38, 32.85, 34.45, OK_COPP, OK_COPP);
        octFrustum(0.42, 0.42, 34.45, 35.05, OK_GOLD, OK_GOLD);
        octFrustum(0.24, 0.04, 35.05, 37.85, OK_GOLD, OK_GOLD);
      }

    } else if (a.key === "diadaliv") {
      // Váci Diadalív (Stone Triumphal Arch of Vác, 1764, km 34.0):
      // Hungary's only Baroque stone triumphal arch.
      const ARCH = [0.82, 0.80, 0.74], ARCH_D = [0.65, 0.63, 0.58], GOLD = [0.86, 0.72, 0.20];
      // Stepped plinth base
      box(-6.5, 6.5, -4.2, 4.2, 0, 1.2, ARCH_D, ARCH_D);
      // Left and right stone arch piers
      box(-6.0, -2.4, -3.8, 3.8, 1.2, 11.5, ARCH, ARCH_D);
      box(2.4, 6.0, -3.8, 3.8, 1.2, 11.5, ARCH, ARCH_D);
      // Classical decorative pilasters
      for (const px of [-5.2, -3.2, 3.2, 5.2]) {
        for (const py of [-4.0, 4.0]) {
          box(px - 0.4, px + 0.4, py - 0.3, py + 0.3, 1.2, 11.8, ARCH, GOLD);
        }
      }
      // Arch vault header & entablature
      box(-6.2, 6.2, -4.0, 4.0, 11.5, 14.5, ARCH, ARCH_D);
      // Top attic pedestal with gilded inscription
      box(-4.5, 4.5, -2.8, 2.8, 14.5, 17.5, ARCH, GOLD);

    } else if (a.key === "parlament" || a.key === "bazilika") {
      // Rendered directly by parts.js from OSM 3D building:parts (112 parts for
      // Országház, 16 parts for Szent István-bazilika) — no duplicate box model.

    } else if (a.key === "gellert") {
      // Gellért-hegy Citadella Fortress & Szabadság-szobor (1854 / 1947):
      // Follows the real DDM25 mountain ridge via demAt (zero artificial rock box!).
      // Western & Eastern Rondellas, cream-limestone curtain walls, panorama bastion,
      // and the towering limestone pedestal + 14 m patinated-bronze Liberty Statue.
      const WALL = [0.85, 0.81, 0.72], WALL_D = [0.70, 0.66, 0.58], COURTYARD = [0.72, 0.70, 0.64];
      const BASE = [0.86, 0.83, 0.77], BRONZE = [0.22, 0.42, 0.34], PALM = [0.34, 0.54, 0.42];
      const R_ANG = -0.35;
      const rCa = Math.cos(R_ANG), rSa = Math.sin(R_ANG);
      const R = (u, v, dw) => {
        const x = a.x + u * rCa - v * rSa, y = a.y + u * rSa + v * rCa;
        return [x, g + dw, y];
      };
      const dgAt = (u, v) => {
        const w = R(u, v, 0), gd = demAt(w[0], w[2]);
        return isFinite(gd) ? gd - g : 0;
      };
      // Ground-hugging fortress wall helper along ridge coordinates (u, v)
      const wallSeg = (u0, v0, u1, v1, thick, hAbove) => {
        const dx = u1 - u0, dy = v1 - v0, L = Math.hypot(dx, dy) || 1;
        const nu = (-dy / L) * thick * 0.5, nv = (dx / L) * thick * 0.5;
        const gA = dgAt(u0, v0), gB = dgAt(u1, v1);
        const bot = Math.min(gA, gB) - 3.5, top = Math.max(gA, gB) + hAbove;
        const a0 = R(u0 - nu, v0 - nv, bot), b0 = R(u1 - nu, v1 - nv, bot);
        const c0 = R(u1 + nu, v1 + nv, bot), d0 = R(u0 + nu, v0 + nv, bot);
        const a1 = R(u0 - nu, v0 - nv, top), b1 = R(u1 - nu, v1 - nv, top);
        const c1 = R(u1 + nu, v1 + nv, top), d1 = R(u0 + nu, v0 + nv, top);
        quad(a0, b0, b1, a1, WALL); quad(b0, c0, c1, b1, WALL_D);
        quad(c0, d0, d1, c1, WALL); quad(d0, a0, a1, d1, WALL_D);
        quad(a1, b1, c1, d1, WALL_D);
      };
      // Northern & Southern fortress curtain walls along Gellért-hegy ridge (u = -275..-34)
      for (let u = -275; u < -34; u += 30) {
        const u2 = Math.min(-34, u + 30);
        wallSeg(u, 24, u2, 24, 5.5, 10.5);
        wallSeg(u, -24, u2, -24, 5.5, 10.5);
        // Inner courtyard terrace paving
        const cy = dgAt((u + u2) * 0.5, 0) + 0.35;
        quad(R(u, -21, cy), R(u2, -21, cy), R(u2, 21, cy), R(u, 21, cy), COURTYARD);
      }
      // Circular Western Cannon Rondella (u = -275) & Eastern Rondella Bastion (u = -34)
      for (const [cu, rad, hR, N] of [[-275, 27.0, 11.8, 14], [-34, 24.5, 10.8, 12]]) {
        const cg = dgAt(cu, 0);
        for (let k = 0; k < N; k++) {
          const t0 = k / N * Math.PI * 2, t1 = (k + 1) / N * Math.PI * 2;
          wallSeg(cu + Math.cos(t0) * rad, Math.sin(t0) * rad,
            cu + Math.cos(t1) * rad, Math.sin(t1) * rad, 4.8, hR);
          tri(R(cu, 0, cg + 1.2),
            R(cu + Math.cos(t0) * rad, Math.sin(t0) * rad, cg + 1.2),
            R(cu + Math.cos(t1) * rad, Math.sin(t1) * rad, cg + 1.2), COURTYARD);
        }
      }
      // Panorama bastion terrace + Szabadság-szobor (Liberty Statue) on true summit (0, 0)
      const sg = dgAt(0, 0);
      box(-16, 20, -18, 18, sg - 3.5, sg + 2.5, WALL, COURTYARD);
      // Multi-tiered travertine pedestal (26 m above bastion)
      box(-6.2, 6.2, -7.2, 7.2, sg + 2.5, sg + 5.8, WALL_D, BASE);
      box(-3.0, 3.0, -3.2, 3.2, sg + 5.8, sg + 18.0, BASE, BASE);
      box(-2.2, 2.2, -2.3, 2.3, sg + 18.0, sg + 27.0, BASE, BASE);
      // Flanking allegorical bronze side figures (Torchbearer & Dragon Slayer)
      for (const fv of [-4.8, 4.8]) {
        box(-1.6, 1.6, fv - 1.2, fv + 1.2, sg + 5.8, sg + 7.0, WALL_D, BASE);
        box(-0.7, 0.7, fv - 0.7, fv + 0.7, sg + 7.0, sg + 11.2, BRONZE, BRONZE);
      }
      // 14 m Green-Bronze Goddess Statue holding aloft the arched tapered Palm Leaf
      box(-0.9, 0.9, -1.0, 1.0, sg + 27.0, sg + 35.2, BRONZE, BRONZE);   // Flowing robe & torso
      box(-0.55, 0.55, -0.55, 0.55, sg + 35.2, sg + 38.2, BRONZE, BRONZE); // Head & upraised shoulders
      for (const sv of [-1, 1]) {
        quad(P(-0.2, sv * 0.5, sg + 36.2), P(0.2, sv * 0.5, sg + 36.2),
          P(0.2, sv * 1.15, sg + 39.2), P(-0.2, sv * 1.15, sg + 39.2), BRONZE);
      }
      // Graceful arched & tapered palm frond sweeping overhead
      for (let k = 0; k < 6; k++) {
        const f0 = k / 6, f1 = (k + 1) / 6;
        const v0 = -3.4 + f0 * 6.8, v1 = -3.4 + f1 * 6.8;
        const a0 = Math.sin(f0 * Math.PI) * 3.8, a1 = Math.sin(f1 * Math.PI) * 3.8;
        const w0 = 0.25 + Math.sin(f0 * Math.PI) * 0.65, w1 = 0.25 + Math.sin(f1 * Math.PI) * 0.65;
        quad(P(-0.18, v0, sg + 38.6 + a0 - w0), P(0.18, v1, sg + 38.6 + a1 - w1),
          P(0.18, v1, sg + 38.6 + a1 + w1), P(-0.18, v0, sg + 38.6 + a0 + w0), PALM);
      }
    }
  }
  if (!builtBlaha && (anchors || []).some(a => a.key === "parlament" && Math.abs(a.x - 20512) < 500)) {
    buildBlaha({ key: "blaha", x: 22250.5, y: 4375.5, ang: -0.06 });
  }
  return { verts: V.arr(), cols: C.arr(), info: I.arr(), count: V.length / 3, trees };
}

// ------------------------------------------------------------ trainsheds
//
// Nyugati Pályaudvar Eiffel Hall:
// Hollow interior with arched wrought-iron lattice trusses, glass gables,
// raised passenger platforms (peronok), buffer stops with red lanterns,
// and waiting passenger silhouettes.

const SHED_IRON = [0.28, 0.27, 0.26];
const SHED_GLAZE = [0.42, 0.52, 0.55];
const SHED_GABLE = [0.50, 0.60, 0.63];
const SHED_STONE = [0.62, 0.58, 0.52];
const ROOF_METAL = [0.60, 0.62, 0.64];
const PERON_COL = [0.68, 0.66, 0.64];
const PERON_EDGE = [0.88, 0.80, 0.22];
const PERSON_COL = [0.14, 0.15, 0.17];

export function buildTrainsheds(sheds) {
  const V = new FBuf(), C = new FBuf();
  const push = (p, col) => { V.push(p[0], p[1], -p[2]); C.push(col[0], col[1], col[2]); };
  const quad = (a, b, c, d, col) => {
    push(a, col); push(b, col); push(c, col);
    push(a, col); push(c, col); push(d, col);
  };

  for (const s of sheds || []) {
    const P = (u, v, w) => [s.c[0] + s.fx * u + s.nx * v, s.railY + w,
    s.c[1] + s.fy * u + s.ny * v];

    const vc = (s.vLo + s.vHi) / 2;
    const half = Math.max(16, Math.min(23, (s.vHi - s.vLo) / 2 + 4));
    const SPRING = Math.max(7.5, s.eave - s.railY);
    const RISE = Math.max(11, Math.min(17, half * 0.80));
    const u0 = s.u0 + 26, u1 = s.u1;
    if (!(u1 - u0 > 30)) continue;

    // Nyugati's hall is PITCHED, not a barrel: two iron-and-glass slopes to a
    // ridge that carries a raised lantern. The street front is the famous
    // part — a wall of glass in an iron grid under the gable, between two
    // stone towers with slate caps and a clock each, with stone wings running
    // off along the Nagykörút.
    const BAYS = Math.max(8, Math.round((u1 - u0) / 9.5));
    const CROWN = SPRING + RISE;
    const LANT = 2.6, LW = half * 0.16;      // lantern height and half width
    // cross-section, left edge to right: [v, w]
    const prof = [[vc - half, SPRING], [vc - LW, CROWN - RISE * LW / half],
    [vc - LW, CROWN - RISE * LW / half + LANT], [vc + LW, CROWN - RISE * LW / half + LANT],
    [vc + LW, CROWN - RISE * LW / half], [vc + half, SPRING]];
    for (let i = 0; i < prof.length - 1; i++) {
      const [v0, w0] = prof[i], [v1, w1] = prof[i + 1];
      const vertical = Math.abs(v1 - v0) < 0.01;
      // The real roof is pale grey sheet metal with the glazing in a band
      // up by the ridge, not dark stripes all over (see the aerial photos).
      for (let b = 0; b < BAYS; b++) {
        const f0 = u0 + (u1 - u0) * b / BAYS, f1 = u0 + (u1 - u0) * (b + 1) / BAYS;
        if (vertical) {
          quad(P(f0, v0, w0), P(f0, v1, w1), P(f1, v1, w1), P(f1, v0, w0), SHED_GLAZE);
          continue;
        }
        // split the slope: metal below, glass band above (towards the ridge)
        const hi = Math.abs(v0 - vc) < Math.abs(v1 - vc) ? 0 : 1;   // which end is the ridge
        const vm = v0 + (v1 - v0) * (hi ? 0.62 : 0.38), wm = w0 + (w1 - w0) * (hi ? 0.62 : 0.38);
        const [la, lb] = hi ? [[v0, w0], [vm, wm]] : [[vm, wm], [v1, w1]];   // metal part
        const [ga, gb] = hi ? [[vm, wm], [v1, w1]] : [[v0, w0], [vm, wm]];   // glass part
        quad(P(f0, la[0], la[1]), P(f0, lb[0], lb[1]), P(f1, lb[0], lb[1]), P(f1, la[0], la[1]), ROOF_METAL);
        quad(P(f0, ga[0], ga[1]), P(f0, gb[0], gb[1]), P(f1, gb[0], gb[1]), P(f1, ga[0], ga[1]),
          (b % 3) ? SHED_GLAZE : SHED_IRON);
      }
    }
    // the gable ends: glass in an iron grid. Mullions every 2.6 m, transoms
    // every 3 m, drawn as thin iron strips just proud of the glass.
    for (const [ue, out] of [[u0, -1], [u1, 1]]) {
      const topAt = (v) => {
        for (let i = 0; i < prof.length - 1; i++) {
          const [v0, w0] = prof[i], [v1, w1] = prof[i + 1];
          if (v >= Math.min(v0, v1) && v <= Math.max(v0, v1) && Math.abs(v1 - v0) > 0.01)
            return w0 + (w1 - w0) * (v - v0) / (v1 - v0);
        }
        return SPRING;
      };
      const N = 24;
      for (let k = 0; k < N; k++) {
        const va = vc - half + 2 * half * k / N, vb = vc - half + 2 * half * (k + 1) / N;
        quad(P(ue, va, 0), P(ue, vb, 0), P(ue, vb, topAt(vb)), P(ue, va, topAt(va)), SHED_GABLE);
      }
      const e = ue + out * 0.12;
      for (let v = vc - half; v <= vc + half + 0.01; v += 2.6)
        quad(P(e, v - 0.14, 0), P(e, v + 0.14, 0), P(e, v + 0.14, topAt(v)), P(e, v - 0.14, topAt(v)), SHED_IRON);
      for (let w = 3; w < CROWN; w += 3) {
        let vl = vc - half, vr = vc + half;
        if (w > SPRING) { const d = half * (w - SPRING) / RISE; vl = vc - half + d; vr = vc + half - d; }
        if (vr - vl < 1) break;
        quad(P(e, vl, w - 0.12), P(e, vr, w - 0.12), P(e, vr, w + 0.12), P(e, vl, w + 0.12), SHED_IRON);
      }
      // the stone frame round the gable
      quad(P(e, vc - half - 0.6, SPRING - 0.4), P(e, vc, CROWN + LANT - 0.4),
        P(e, vc, CROWN + LANT + 1.0), P(e, vc - half - 0.6, SPRING + 1.0), SHED_STONE);
      quad(P(e, vc, CROWN + LANT - 0.4), P(e, vc + half + 0.6, SPRING - 0.4),
        P(e, vc + half + 0.6, SPRING + 1.0), P(e, vc, CROWN + LANT + 1.0), SHED_STONE);
    }

    // the two towers at the street front and the wings along the körút
    const box = (ua, ub, va, vb, wa, wb, side, top) => {
      quad(P(ua, va, wa), P(ub, va, wa), P(ub, va, wb), P(ua, va, wb), side);
      quad(P(ub, vb, wa), P(ua, vb, wa), P(ua, vb, wb), P(ub, vb, wb), side);
      quad(P(ua, vb, wa), P(ua, va, wa), P(ua, va, wb), P(ua, vb, wb), side);
      quad(P(ub, va, wa), P(ub, vb, wa), P(ub, vb, wb), P(ub, va, wb), side);
      quad(P(ua, va, wb), P(ub, va, wb), P(ub, vb, wb), P(ua, vb, wb), top || side);
    };
    const SLATE = [0.24, 0.26, 0.29], CLOCK = [0.92, 0.90, 0.82];
    // The two pavilions stand right against the corners of the hall front,
    // about eaves-high in stone, under dark mansard domes with a small
    // cupola on top — not tall detached towers.
    const TW = 7.0, TH = SPRING + RISE * 0.45;
    for (const sg of [-1, 1]) {
      const vIn = vc + sg * (half - 0.5), vOut = vc + sg * (half - 0.5 + 2 * TW);
      const va = Math.min(vIn, vOut), vb = Math.max(vIn, vOut), vm = (va + vb) / 2;
      box(u0 - 3, u0 + 12, va, vb, 0, TH, SHED_STONE, SHED_STONE);
      box(u0 - 3.4, u0 + 12.4, va - 0.4, vb + 0.4, TH - 1.2, TH, [0.70, 0.66, 0.58]);   // cornice
      // mansard dome: steep lower slope, flatter upper, then a cupola
      const cu = u0 + 4.5, r0 = TW + 0.2, rl = 7.9;
      const cap = [[cu - rl, vm - r0], [cu + rl, vm - r0], [cu + rl, vm + r0], [cu - rl, vm + r0]];
      for (let k = 0; k < 4; k++) {
        const [pa, pb] = [cap[k], cap[(k + 1) % 4]];
        const mid = (q, f) => [cu + (q[0] - cu) * f, vm + (q[1] - vm) * f];
        const ma = mid(pa, 0.72), mb = mid(pb, 0.72), na = mid(pa, 0.3), nb = mid(pb, 0.3);
        quad(P(pa[0], pa[1], TH), P(pb[0], pb[1], TH), P(mb[0], mb[1], TH + 6), P(ma[0], ma[1], TH + 6), SLATE);
        quad(P(ma[0], ma[1], TH + 6), P(mb[0], mb[1], TH + 6), P(nb[0], nb[1], TH + 8.5), P(na[0], na[1], TH + 8.5), SLATE);
      }
      box(cu - 1.6, cu + 1.6, vm - 1.6, vm + 1.6, TH + 8.5, TH + 11.5, SHED_STONE, SLATE);   // cupola
      box(cu - 0.2, cu + 0.2, vm - 0.2, vm + 0.2, TH + 11.5, TH + 14, SLATE);            // spire
      // clock on the street face
      quad(P(u0 - 3.1, vm - 1.5, TH - 5.6), P(u0 - 3.1, vm + 1.5, TH - 5.6),
        P(u0 - 3.1, vm + 1.5, TH - 2.6), P(u0 - 3.1, vm - 1.5, TH - 2.6), CLOCK);
      // the wing, three storeys with a slate roof
      const wIn = sg > 0 ? vb : va, wOut = wIn + sg * 34;
      box(u0, u0 + 14, Math.min(wIn, wOut), Math.max(wIn, wOut), 0, 15, SHED_STONE, SLATE);
      for (let fl = 0; fl < 3; fl++)
        for (let v = Math.min(wIn, wOut) + 2; v < Math.max(wIn, wOut) - 1.5; v += 3.4)
          quad(P(u0 - 0.08, v, 3 + fl * 4), P(u0 - 0.08, v + 1.4, 3 + fl * 4),
            P(u0 - 0.08, v + 1.4, 5.4 + fl * 4), P(u0 - 0.08, v, 5.4 + fl * 4), [0.20, 0.24, 0.28]);
    }

    // stone side ranges the length of the hall, where the footprint's own
    // walls used to be: booking halls on one side, offices on the other
    for (const sg of [-1, 1]) {
      const va = vc + sg * (half + 0.8), vb = va + sg * 13;
      box(u0 + 14, u1, Math.min(va, vb), Math.max(va, vb), 0, 13, SHED_STONE, SLATE);
      const face = Math.max(Math.abs(va - vc), Math.abs(vb - vc)) * sg + vc + sg * 0.08;
      for (let fl = 0; fl < 2; fl++)
        for (let u = u0 + 16; u < u1 - 2; u += 3.6)
          quad(P(u, face, 3 + fl * 4.5), P(u + 1.5, face, 3 + fl * 4.5),
            P(u + 1.5, face, 5.8 + fl * 4.5), P(u, face, 5.8 + fl * 4.5), [0.20, 0.24, 0.28]);
    }

    // iron columns along both sides of the hall
    for (const v of [vc - half, vc + half]) {
      for (let b = 0; b <= BAYS; b += 2) {
        const f = u0 + (u1 - u0) * b / BAYS;
        quad(P(f - 0.45, v - 0.55, 0), P(f + 0.45, v - 0.55, 0),
          P(f + 0.45, v + 0.55, SPRING), P(f - 0.45, v + 0.55, SPRING), SHED_IRON);
      }
    }

    // Concrete Platforms (Peronok) inside the Grand Hall
    // Tracks are spaced at 5.25m intervals; platforms sit midway between them.
    const PLATFORM_OFFS = [-7.875, -2.625, 2.625, 7.875];
    const pw = 1.10;
    for (const poff of PLATFORM_OFFS) {
      const pv = vc + poff;
      const pu0 = u0 + 4.5, pu1 = u1 - 6.0;
      // Raised platform top surface (0.55m standard European low-floor boarding)
      quad(P(pu0, pv - pw, 0.55), P(pu1, pv - pw, 0.55),
        P(pu1, pv + pw, 0.55), P(pu0, pv + pw, 0.55), PERON_COL);
      // Platform vertical side walls
      quad(P(pu0, pv - pw, 0), P(pu1, pv - pw, 0),
        P(pu1, pv - pw, 0.55), P(pu0, pv - pw, 0.55), [0.55, 0.54, 0.52]);
      quad(P(pu1, pv + pw, 0), P(pu0, pv + pw, 0),
        P(pu0, pv + pw, 0.55), P(pu1, pv + pw, 0.55), [0.55, 0.54, 0.52]);
      // Tactile yellow platform safety border lines
      quad(P(pu0, pv - pw, 0.56), P(pu1, pv - pw, 0.56),
        P(pu1, pv - pw + 0.16, 0.56), P(pu0, pv - pw + 0.16, 0.56), PERON_EDGE);
      quad(P(pu0, pv + pw - 0.16, 0.56), P(pu1, pv + pw - 0.16, 0.56),
        P(pu1, pv + pw, 0.56), P(pu0, pv + pw, 0.56), PERON_EDGE);

      // Departure Timetable Information Totems
      for (const tu of [pu0 + 14.0, pu0 + 52.0, pu0 + 90.0]) {
        // Dark steel totem pillar
        quad(P(tu - 0.25, pv - 0.35, 0.55), P(tu + 0.25, pv - 0.35, 0.55),
          P(tu + 0.25, pv + 0.35, 0.55), P(tu - 0.25, pv + 0.35, 0.55), [0.15, 0.16, 0.18]);
        quad(P(tu - 0.25, pv - 0.35, 0.55), P(tu + 0.25, pv - 0.35, 0.55),
          P(tu + 0.25, pv - 0.35, 3.2), P(tu - 0.25, pv - 0.35, 3.2), [0.15, 0.16, 0.18]);
        // Amber LED Departure Screen
        quad(P(tu - 0.28, pv - 0.32, 2.3), P(tu + 0.28, pv - 0.32, 2.3),
          P(tu + 0.28, pv - 0.32, 3.0), P(tu - 0.28, pv - 0.32, 3.0), [0.96, 0.82, 0.18]);
      }

      // Waiting Passenger Silhouettes & Platform Benches (GoldenEye 007 detailed sprites)
      for (let k = 0; k < 18; k++) {
        const uPos = pu0 + 6.0 + k * 6.5 + ((k * 13) % 4.5);
        const vPos = pv + ((k % 2 === 0) ? -0.42 : 0.42);
        const pose = k % 4;

        if (pose === 0) {
          // Commuter with briefcase, coat collar and hat
          const pH = 1.78;
          // Legs (trousers)
          quad(P(uPos - 0.14, vPos - 0.08, 0.55), P(uPos + 0.14, vPos - 0.08, 0.55),
            P(uPos + 0.14, vPos - 0.08, 1.25), P(uPos - 0.14, vPos - 0.08, 1.25), [0.12, 0.13, 0.15]);
          quad(P(uPos - 0.14, vPos + 0.08, 0.55), P(uPos + 0.14, vPos + 0.08, 0.55),
            P(uPos + 0.14, vPos + 0.08, 1.25), P(uPos - 0.14, vPos + 0.08, 1.25), [0.12, 0.13, 0.15]);
          // Torso & Overcoat
          quad(P(uPos - 0.22, vPos, 1.25), P(uPos + 0.22, vPos, 1.25),
            P(uPos + 0.22, vPos, 1.95), P(uPos - 0.22, vPos, 1.95), [0.16, 0.17, 0.19]);
          quad(P(uPos, vPos - 0.18, 1.25), P(uPos, vPos + 0.18, 1.25),
            P(uPos, vPos + 0.18, 1.95), P(uPos, vPos - 0.18, 1.95), [0.16, 0.17, 0.19]);
          // Head & Hat
          quad(P(uPos - 0.11, vPos, 1.95), P(uPos + 0.11, vPos, 1.95),
            P(uPos + 0.11, vPos, 2.25), P(uPos - 0.11, vPos, 2.25), [0.14, 0.15, 0.17]);
          quad(P(uPos - 0.16, vPos, 2.22), P(uPos + 0.16, vPos, 2.22),
            P(uPos + 0.16, vPos, 2.32), P(uPos - 0.16, vPos, 2.32), [0.10, 0.10, 0.12]);
          // Leather Briefcase
          quad(P(uPos + 0.26, vPos + 0.08, 0.65), P(uPos + 0.46, vPos + 0.08, 0.65),
            P(uPos + 0.46, vPos + 0.08, 1.05), P(uPos + 0.26, vPos + 0.08, 1.05), [0.36, 0.22, 0.14]);

        } else if (pose === 1) {
          // Traveler checking glowing smartphone with rolling suitcase
          const pH = 1.72;
          // Legs
          quad(P(uPos - 0.12, vPos, 0.55), P(uPos + 0.12, vPos, 0.55),
            P(uPos + 0.12, vPos, 1.20), P(uPos - 0.12, vPos, 1.20), [0.14, 0.15, 0.18]);
          // Jacket & Arms held forward
          quad(P(uPos - 0.20, vPos, 1.20), P(uPos + 0.20, vPos, 1.20),
            P(uPos + 0.20, vPos, 1.88), P(uPos - 0.20, vPos, 1.88), [0.20, 0.22, 0.25]);
          // Head
          quad(P(uPos - 0.10, vPos, 1.88), P(uPos + 0.10, vPos, 1.88),
            P(uPos + 0.10, vPos, 2.18), P(uPos - 0.10, vPos, 2.18), [0.14, 0.15, 0.17]);
          // Glowing Smartphone screen dot
          quad(P(uPos + 0.12, vPos, 1.55), P(uPos + 0.18, vPos, 1.55),
            P(uPos + 0.18, vPos, 1.62), P(uPos + 0.12, vPos, 1.62), [0.25, 0.85, 0.95]);
          // Red Rolling Suitcase with telescopic handle
          quad(P(uPos - 0.48, vPos - 0.10, 0.55), P(uPos - 0.24, vPos - 0.10, 0.55),
            P(uPos - 0.24, vPos + 0.10, 0.55), P(uPos - 0.48, vPos + 0.10, 0.55), [0.68, 0.18, 0.15]);
          quad(P(uPos - 0.48, vPos - 0.10, 0.55), P(uPos - 0.24, vPos - 0.10, 0.55),
            P(uPos - 0.24, vPos - 0.10, 1.25), P(uPos - 0.48, vPos - 0.10, 1.25), [0.68, 0.18, 0.15]);
          quad(P(uPos - 0.38, vPos - 0.10, 1.25), P(uPos - 0.34, vPos - 0.10, 1.25),
            P(uPos - 0.34, vPos - 0.10, 1.60), P(uPos - 0.38, vPos - 0.10, 1.60), [0.45, 0.46, 0.48]);

        } else if (pose === 2) {
          // Platform bench with wooden slats and seated passenger
          quad(P(uPos - 0.75, pv - 0.30, 0.92), P(uPos + 0.75, pv - 0.30, 0.92),
            P(uPos + 0.75, pv + 0.30, 0.92), P(uPos - 0.75, pv + 0.30, 0.92), [0.46, 0.32, 0.20]);
          quad(P(uPos - 0.75, pv, 0.92), P(uPos + 0.75, pv, 0.92),
            P(uPos + 0.75, pv, 1.38), P(uPos - 0.75, pv, 1.38), [0.46, 0.32, 0.20]);
          // Seated figure (thighs + torso + head)
          quad(P(uPos - 0.18, pv - 0.15, 0.92), P(uPos + 0.18, pv - 0.15, 0.92),
            P(uPos + 0.18, pv + 0.15, 0.92), P(uPos - 0.18, pv + 0.15, 0.92), [0.15, 0.16, 0.18]);
          quad(P(uPos - 0.16, pv, 0.92), P(uPos + 0.16, pv, 0.92),
            P(uPos + 0.16, pv, 1.65), P(uPos - 0.16, pv, 1.65), [0.18, 0.19, 0.22]);
          quad(P(uPos - 0.10, pv, 1.65), P(uPos + 0.10, pv, 1.65),
            P(uPos + 0.10, pv, 1.95), P(uPos - 0.10, pv, 1.95), [0.14, 0.15, 0.17]);

        } else {
          // Waiting pair in conversation (two distinct figures)
          for (const [offU, col] of [[-0.22, [0.22, 0.24, 0.28]], [0.22, [0.16, 0.17, 0.20]]]) {
            quad(P(uPos + offU - 0.12, vPos, 0.55), P(uPos + offU + 0.12, vPos, 0.55),
              P(uPos + offU + 0.12, vPos, 1.25), P(uPos + offU - 0.12, vPos, 1.25), [0.12, 0.13, 0.15]);
            quad(P(uPos + offU - 0.18, vPos, 1.25), P(uPos + offU + 0.18, vPos, 1.25),
              P(uPos + offU + 0.18, vPos, 1.92), P(uPos + offU - 0.18, vPos, 1.92), col);
            quad(P(uPos + offU - 0.10, vPos, 1.92), P(uPos + offU + 0.10, vPos, 1.92),
              P(uPos + offU + 0.10, vPos, 2.22), P(uPos + offU - 0.10, vPos, 2.22), [0.14, 0.15, 0.17]);
          }
        }
      }
    }

    // Buffer Stops (Ütközőbakok) at the track buffer heads
    const TRACK_OFFS = [-17.5, -10.5, -3.5, 3.5, 10.5, 17.5];
    for (const toff of TRACK_OFFS) {
      const tv = vc + toff;
      const bu = u0 + 4.0;
      // Steel buffer stop body
      quad(P(bu - 0.6, tv - 1.25, 0), P(bu + 0.6, tv - 1.25, 0),
        P(bu + 0.6, tv + 1.25, 0), P(bu - 0.6, tv + 1.25, 0), [0.24, 0.22, 0.20]);
      quad(P(bu + 0.6, tv - 1.25, 0), P(bu + 0.6, tv - 1.25, 1.35),
        P(bu + 0.6, tv + 1.25, 1.35), P(bu + 0.6, tv + 1.25, 0), [0.35, 0.32, 0.30]);
      // Buffer stop beam
      quad(P(bu + 0.7, tv - 1.2, 0.75), P(bu + 0.7, tv - 1.2, 1.25),
        P(bu + 0.7, tv + 1.2, 1.25), P(bu + 0.7, tv + 1.2, 0.75), [0.82, 0.22, 0.18]);
      // Red Stop Lantern
      quad(P(bu + 0.75, tv - 0.16, 1.35), P(bu + 0.75, tv + 0.16, 1.35),
        P(bu + 0.75, tv + 0.16, 1.65), P(bu + 0.75, tv - 0.16, 1.65), [0.92, 0.12, 0.10]);
    }
  }
  return { verts: V.arr(), cols: C.arr(), count: V.length / 3 };
}
