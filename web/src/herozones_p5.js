import { FBuf } from "./engine.js";

// ------------------------------------------------------------ herozones_p5
// Phase 6 Run 8 — South Danube Architectural Corridor (Line 70 Budapest):
//   1. Fővám tér: Nagyvásárcsarnok (Zsolnay ceramic diamond roof) & Corvinus Main Building
//   2. BME K épület (Műegyetem rakpart Neo-Renaissance campus wing & copper dome)
//   3. Bálna Budapest (twin brick warehouses + faceted glass Whale shell) & Nehru part
//   4. Nemzeti Színház (ship prow, reflecting basin, spiral Ziggurat) & Müpa Budapest
//   5. BudaPart Waterfront & MOL Campus (143 m twisted skyscraper skyline anchor)
//
// All top-level symbols are prefixed with HZ5_ for flat-bundle safety.

const HZ5_STONE     = [0.81, 0.77, 0.68];
const HZ5_STONE_D   = [0.64, 0.60, 0.53];
const HZ5_CREAM     = [0.87, 0.82, 0.71];
const HZ5_TERR      = [0.68, 0.34, 0.24];
const HZ5_KLINK     = [0.54, 0.26, 0.19];
const HZ5_KLINK_D   = [0.41, 0.20, 0.15];
const HZ5_SLATE     = [0.25, 0.27, 0.30];
const HZ5_COPPER    = [0.30, 0.56, 0.45];
const HZ5_GOLD      = [0.87, 0.71, 0.25];
const HZ5_IRON      = [0.19, 0.21, 0.23];
const HZ5_STEEL     = [0.76, 0.79, 0.83];
const HZ5_GLASS     = [0.24, 0.39, 0.48];
const HZ5_GLASS_L   = [0.46, 0.64, 0.72];
const HZ5_GLASS_MOL = [0.22, 0.42, 0.56];
const HZ5_GLOW      = [0.92, 0.75, 0.44];
const HZ5_PAVE      = [0.56, 0.54, 0.50];
const HZ5_PAVE_D    = [0.42, 0.41, 0.38];
const HZ5_WOOD      = [0.52, 0.35, 0.20];
const HZ5_WATER     = [0.16, 0.46, 0.60];
const HZ5_TURF      = [0.24, 0.49, 0.22];
const HZ5_TURF_D    = [0.19, 0.40, 0.18];
const HZ5_ZSOL_G    = [0.14, 0.50, 0.28];
const HZ5_ZSOL_T    = [0.18, 0.56, 0.52];
const HZ5_ZSOL_Y    = [0.86, 0.68, 0.18];
const HZ5_ZSOL_R    = [0.70, 0.24, 0.17];

function HZ5_makeBuilder(demAt, registerFootprint) {
  const V = new FBuf(), C = new FBuf(), I = new FBuf();
  const trees = [];
  let curDestruct = 0;

  const push = (p, col) => {
    V.push(p[0], p[1], -p[2]);
    C.push(col[0], col[1], col[2]);
    if (curDestruct > 0) {
      const dg = demAt(p[0], p[2]);
      I.push(isFinite(dg) ? dg : p[1], -2.0, 0, curDestruct);
    } else {
      I.push(0, 0, 0, 0);
    }
  };
  const setDestruct = (seed = 0) => { curDestruct = seed; };
  const tri = (a, b, c, col) => { push(a, col); push(b, col); push(c, col); };
  const quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };

  const frame = (ox, oy, ang) => {
    const g0 = demAt(ox, oy);
    if (!isFinite(g0)) return null;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const P = (u, v, w) => [ox + u * ca - v * sa, g0 + w, oy + u * sa + v * ca];
    const bdg = (u, v) => {
      const h = demAt(ox + u * ca - v * sa, oy + u * sa + v * ca);
      return isFinite(h) ? h - g0 : 0;
    };
    const box = (u0, u1, v0, v1, w0, w1, side, top) => {
      const a0 = Math.min(u0, u1), a1 = Math.max(u0, u1);
      const b0 = Math.min(v0, v1), b1 = Math.max(v0, v1);
      const c0 = Math.min(w0, w1), c1 = Math.max(w0, w1);
      quad(P(a0, b0, c0), P(a1, b0, c0), P(a1, b0, c1), P(a0, b0, c1), side);
      quad(P(a1, b1, c0), P(a0, b1, c0), P(a0, b1, c1), P(a1, b1, c1), side);
      quad(P(a0, b1, c0), P(a0, b0, c0), P(a0, b0, c1), P(a0, b1, c1), side);
      quad(P(a1, b0, c0), P(a1, b1, c0), P(a1, b1, c1), P(a1, b0, c1), side);
      quad(P(a0, b0, c1), P(a1, b0, c1), P(a1, b1, c1), P(a0, b1, c1), top || side);
    };
    const polyPrism = (pts, w0, w1, side, top) => {
      const n = pts.length;
      if (n < 3) return;
      for (let i = 0; i < n; i++) {
        const [u0, v0] = pts[i], [u1, v1] = pts[(i + 1) % n];
        quad(P(u0, v0, w0), P(u1, v1, w0), P(u1, v1, w1), P(u0, v0, w1), side);
      }
      const cTop = pts.reduce((acc, q) => [acc[0] + q[0] / n, acc[1] + q[1] / n], [0, 0]);
      const cp = P(cTop[0], cTop[1], w1);
      for (let i = 0; i < n; i++) {
        tri(cp, P(pts[i][0], pts[i][1], w1), P(pts[(i + 1) % n][0], pts[(i + 1) % n][1], w1), top || side);
      }
    };
    const groundPad = (u0, u1, v0, v1, h0, h1, side, top, step = 12) => {
      const a0 = Math.min(u0, u1), a1 = Math.max(u0, u1);
      const c0 = Math.min(v0, v1), c1 = Math.max(v0, v1);
      const nu = Math.max(1, Math.ceil((a1 - a0) / step));
      const nv = Math.max(1, Math.ceil((c1 - c0) / step));
      for (let i = 0; i < nu; i++) {
        const ua = a0 + (a1 - a0) * (i / nu), ub = a0 + (a1 - a0) * ((i + 1) / nu);
        for (let j = 0; j < nv; j++) {
          const va = c0 + (c1 - c0) * (j / nv), vb = c0 + (c1 - c0) * ((j + 1) / nv);
          const d00 = bdg(ua, va), d10 = bdg(ub, va), d11 = bdg(ub, vb), d01 = bdg(ua, vb);
          quad(P(ua, va, d00 + h1), P(ub, va, d10 + h1), P(ub, vb, d11 + h1), P(ua, vb, d01 + h1), top || side);
          if (j === 0)      quad(P(ua, va, d00 + h0), P(ub, va, d10 + h0), P(ub, va, d10 + h1), P(ua, va, d00 + h1), side);
          if (j === nv - 1) quad(P(ub, vb, d11 + h0), P(ua, vb, d01 + h0), P(ua, vb, d01 + h1), P(ub, vb, d11 + h1), side);
          if (i === 0)      quad(P(ua, vb, d01 + h0), P(ua, va, d00 + h0), P(ua, va, d00 + h1), P(ua, vb, d01 + h1), side);
          if (i === nu - 1) quad(P(ub, va, d10 + h0), P(ub, vb, d11 + h0), P(ub, vb, d11 + h1), P(ub, va, d10 + h1), side);
        }
      }
    };
    const cyl = (cu, cv, r, w0, w1, segs, side, top) => {
      const pcTop = P(cu, cv, w1);
      for (let i = 0; i < segs; i++) {
        const t0 = (i / segs) * Math.PI * 2, t1 = ((i + 1) / segs) * Math.PI * 2;
        const u0 = cu + Math.cos(t0) * r, v0 = cv + Math.sin(t0) * r;
        const u1 = cu + Math.cos(t1) * r, v1 = cv + Math.sin(t1) * r;
        quad(P(u0, v0, w0), P(u1, v1, w0), P(u1, v1, w1), P(u0, v0, w1), side);
        tri(pcTop, P(u0, v0, w1), P(u1, v1, w1), top || side);
      }
    };
    const dome = (cu, cv, rBase, w0, hDome, segs, rings, col) => {
      for (let ri = 0; ri < rings; ri++) {
        const ph0 = (ri / rings) * (Math.PI * 0.5);
        const ph1 = ((ri + 1) / rings) * (Math.PI * 0.5);
        const r0 = Math.cos(ph0) * rBase, r1 = Math.cos(ph1) * rBase;
        const z0 = w0 + Math.sin(ph0) * hDome, z1 = w0 + Math.sin(ph1) * hDome;
        for (let si = 0; si < segs; si++) {
          const th0 = (si / segs) * Math.PI * 2, th1 = ((si + 1) / segs) * Math.PI * 2;
          const a = P(cu + Math.cos(th0) * r0, cv + Math.sin(th0) * r0, z0);
          const b = P(cu + Math.cos(th1) * r0, cv + Math.sin(th1) * r0, z0);
          const c = P(cu + Math.cos(th1) * r1, cv + Math.sin(th1) * r1, z1);
          const d = P(cu + Math.cos(th0) * r1, cv + Math.sin(th0) * r1, z1);
          if (ri === rings - 1) tri(a, b, c, col);
          else quad(a, b, c, d, col);
        }
      }
    };
    const gableRoof = (u0, u1, v0, v1, wEave, wPeak, colSide, colGable) => {
      const vm = (v0 + v1) * 0.5;
      quad(P(u0, v0, wEave), P(u1, v0, wEave), P(u1, vm, wPeak), P(u0, vm, wPeak), colSide);
      quad(P(u1, v1, wEave), P(u0, v1, wEave), P(u0, vm, wPeak), P(u1, vm, wPeak), colSide);
      tri(P(u0, v0, wEave), P(u0, vm, wPeak), P(u0, v1, wEave), colGable || colSide);
      tri(P(u1, v1, wEave), P(u1, vm, wPeak), P(u1, v0, wEave), colGable || colSide);
    };
    const spire = (cu, cv, r, w0, wTop, segs, col) => {
      const apex = P(cu, cv, wTop);
      for (let i = 0; i < segs; i++) {
        const t0 = (i / segs) * Math.PI * 2, t1 = ((i + 1) / segs) * Math.PI * 2;
        tri(P(cu + Math.cos(t0) * r, cv + Math.sin(t0) * r, w0),
            P(cu + Math.cos(t1) * r, cv + Math.sin(t1) * r, w0), apex, col);
      }
    };
    const tree = (u, v, h = 8.5, sp = 1) => {
      const wx = ox + u * ca - v * sa, wy = oy + u * sa + v * ca;
      const g = demAt(wx, wy);
      if (isFinite(g)) trees.push([wx, g, wy, sp, h, h * 0.62]);
    };
    const excludeRect = (hw, hl) => {
      if (!registerFootprint) return;
      registerFootprint((wx, wy) => {
        const du = (wx - ox) * ca + (wy - oy) * sa;
        const dv = -(wx - ox) * sa + (wy - oy) * ca;
        return Math.abs(du) < hw && Math.abs(dv) < hl;
      });
    };
    return { P, quad, tri, box, polyPrism, groundPad, cyl, dome, gableRoof, spire, tree, excludeRect, g0 };
  };

  return { V, C, I, trees, frame, setDestruct };
}

// 1. FŐVÁM TÉR — Nagyvásárcsarnok (Zsolnay diamond roof) & Corvinus Main Building
function HZ5_buildFovamZone(B) {
  // 1a) Nagyvásárcsarnok (Great Market Hall) on exact OSM footprint (E=21488.1, N=3343.7, ang=-0.901 rad; -u = Fővám tér NW)
  {
    const F = B.frame(21488.1, 3343.7, -0.901);
    if (F) {
      const { P, quad, tri, box, gableRoof, spire, tree, excludeRect } = F;
      excludeRect(98, 34);
      // Stone plinth & apron spanning full OSM length (L~154 m, W~54 m)
      box(-76, 76, -27, 27, -2.5, 1.4, HZ5_STONE_D, HZ5_PAVE);
      // Side aisles & brick nave piers
      box(-71, 71, -24.5, 24.5, 1.4, 9.8, HZ5_KLINK, HZ5_SLATE);
      for (const sd of [-1, 1]) {
        quad(P(-70, sd * 24.52, 9.8), P(70, sd * 24.52, 9.8), P(70, sd * 16.2, 12.6), P(-70, sd * 16.2, 12.6), HZ5_SLATE);
      }
      // Tall clerestory nave
      box(-69, 69, -16.0, 16.0, 9.8, 16.4, HZ5_KLINK_D, HZ5_KLINK);
      for (let u = -62; u <= 62; u += 10.3) {
        for (const sd of [-1, 1]) {
          box(u - 3.6, u + 3.6, sd * 24.55 - 0.1, sd * 24.55 + 0.1, 2.2, 8.6, HZ5_GLASS, HZ5_STONE);
          box(u - 0.55, u + 0.55, sd * 24.62 - 0.1, sd * 24.62 + 0.1, 1.4, 9.8, HZ5_STONE, HZ5_STONE);
          box(u - 3.4, u + 3.4, sd * 16.05 - 0.1, sd * 16.05 + 0.1, 12.6, 15.5, HZ5_GLASS_L, HZ5_STONE);
        }
      }
      // Twin Neo-Gothic NW front entrance pavilions & SE apse pavilions
      for (const uEnd of [-69, 68]) {
        for (const vSd of [-19.5, 19.5]) {
          box(uEnd - 5.4, uEnd + 5.4, vSd - 5.6, vSd + 5.6, 1.4, 21.5, HZ5_KLINK, HZ5_STONE);
          box(uEnd - 5.6, uEnd + 5.6, vSd - 5.8, vSd + 5.8, 13.0, 13.6, HZ5_STONE, HZ5_STONE);
          box(uEnd - 3.0, uEnd + 3.0, vSd - 3.2, vSd + 3.2, 14.5, 19.5, HZ5_GLASS, HZ5_STONE);
          spire(uEnd, vSd, 4.6, 21.5, 31.5, 4, uEnd < 0 ? HZ5_ZSOL_G : HZ5_TERR);
          spire(uEnd, vSd, 0.35, 31.5, 35.0, 4, HZ5_GOLD);
        }
      }
      // Grand triple-arched NW main facade facing Fővám tér (-u)
      box(-75.2, -68.0, -14.0, 14.0, 1.4, 22.8, HZ5_CREAM, HZ5_STONE);
      tri(P(-75.25, -14.0, 22.8), P(-75.25, 0, 29.8), P(-75.25, 14.0, 22.8), HZ5_KLINK);
      for (const vp of [-8.0, 0, 8.0]) {
        box(-75.35, -74.8, vp - 2.6, vp + 2.6, 1.6, 10.4, HZ5_GLASS_L, HZ5_STONE);
        box(-75.40, -74.8, vp - 2.8, vp + 2.8, 10.4, 11.1, HZ5_STONE, HZ5_STONE);
      }
      box(-75.45, -74.7, -3.5, 3.5, 14.2, 20.8, HZ5_GLASS_L, HZ5_GLOW);
      // Zsolnay glazed diamond-pattern ceramic pitched roof across nave (18 authentic faceted bays)
      const zCols = [
        [0.16, 0.44, 0.25], [0.76, 0.60, 0.18], [0.62, 0.24, 0.18],
        [0.18, 0.46, 0.42], [0.16, 0.44, 0.25], [0.76, 0.60, 0.18],
      ];
      const nBays = 18;
      for (let i = 0; i < nBays; i++) {
        const u0 = -67 + (i / nBays) * 134, u1 = -67 + ((i + 1) / nBays) * 134;
        const c1 = zCols[i % zCols.length], c2 = zCols[(i + 2) % zCols.length];
        for (const sd of [-1, 1]) {
          quad(P(u0, sd * 16.2, 16.4), P(u1, sd * 16.2, 16.4), P(u1, sd * 8.2, 22.2), P(u0, sd * 8.2, 22.2), c1);
          quad(P(u0, sd * 8.2, 22.2), P(u1, sd * 8.2, 22.2), P(u1, 0, 27.8), P(u0, 0, 27.8), c2);
        }
      }
      box(-58, 58, -1.6, 1.6, 27.4, 29.6, HZ5_IRON, HZ5_ZSOL_T);
      gableRoof(67, 75, -13.5, 13.5, 16.4, 24.5, HZ5_ZSOL_Y, HZ5_KLINK);
      tree(-80, -28, 9.0, 1);
      tree(-80, 28, 9.0, 1);
    }
  }

  // 1b) Corvinus University Main Building (Fővámház) on exact OSM footprint (E=21433.0, N=3297.0, ang=-0.895 rad; -v = Danube SW)
  {
    const F = B.frame(21433.0, 3297.0, -0.895);
    if (F) {
      const { P, tri, box, cyl, tree, excludeRect } = F;
      excludeRect(90, 34);
      box(-74, 74, -22.5, 22.5, -2.5, 1.2, HZ5_STONE_D, HZ5_PAVE);
      // Rusticated ground base + 3 Neo-Renaissance storeys spanning full 144 m riverfront
      box(-72, 72, -20.5, 20.5, 1.2, 6.2, HZ5_STONE_D, HZ5_STONE);
      box(-71.5, 71.5, -20.0, 20.0, 6.2, 19.8, HZ5_CREAM, HZ5_STONE);
      box(-72.4, 72.4, -21.0, 21.0, 19.6, 20.8, HZ5_STONE, HZ5_CREAM);
      box(-72.2, 72.2, -20.7, 20.7, 12.6, 13.1, HZ5_STONE, HZ5_STONE);
      // Slate mansard hip roof
      box(-70.0, 70.0, -18.0, 18.0, 20.8, 25.0, HZ5_SLATE, HZ5_SLATE);
      // Central Danube portico: recessed wall at -21.5, columns proud at -23.2, pediment projecting!
      box(-16, 16, -21.8, -19.5, 1.2, 21.8, HZ5_CREAM, HZ5_STONE);
      box(-16.6, 16.6, -24.0, -20.5, 19.8, 22.0, HZ5_STONE, HZ5_CREAM);
      tri(P(-15.8, -24.1, 22.0), P(0, -24.1, 27.4), P(15.8, -24.1, 22.0), HZ5_STONE);
      tri(P(15.8, -22.0, 22.0), P(0, -22.0, 27.4), P(-15.8, -22.0, 22.0), HZ5_STONE_D);
      for (let u = -12.6; u <= 12.6; u += 4.2) {
        cyl(u, -23.2, 0.45, 6.2, 19.8, 8, HZ5_STONE, HZ5_CREAM);
        box(u - 0.85, u + 0.85, -23.8, -22.6, 1.2, 6.2, HZ5_STONE_D, HZ5_STONE);
      }
      // Flanking corner risalits + continuous arched window colonnade
      for (const ur of [-62, 62]) {
        box(ur - 10.5, ur + 10.5, -21.6, 21.6, 1.2, 22.2, HZ5_CREAM, HZ5_STONE);
        box(ur - 9.2, ur + 9.2, -20.0, 20.0, 22.2, 26.8, HZ5_SLATE, HZ5_SLATE);
      }
      for (let u = -66; u <= 66; u += 5.5) {
        for (const h of [8.0, 14.2]) {
          const vWall = Math.abs(u) < 16 ? -21.9 : (Math.abs(u) > 51 ? -21.75 : -20.15);
          box(u - 1.05, u + 1.05, vWall - 0.15, vWall + 0.15, h, h + 3.4, HZ5_GLASS, HZ5_STONE);
        }
        if (Math.abs(u) > 15 && Math.abs(u) < 52) {
          box(u - 1.1, u + 1.1, -20.65, -20.4, 2.2, 5.2, HZ5_GLASS, HZ5_STONE_D);
        }
      }
      for (const ut of [-64, -36, 36, 64]) tree(ut, -29, 9.2, 1);
    }
  }
}

// 2. BME K ÉPÜLET (Műegyetem rakpart, Buda side)
function HZ5_buildBmeZone(B) {
  const F = B.frame(21222, 2764, -1.24);
  if (!F) return;
  const { P, tri, box, cyl, dome, spire, tree, excludeRect } = F;
  excludeRect(82, 26);

  // Monumental stone plinth & riverfront stair terrace (+v faces ENE toward Danube)
  box(-78, 78, -19, 20, -2.5, 1.4, HZ5_STONE_D, HZ5_PAVE);
  box(-18, 18, 19.5, 25.0, -1.5, 1.4, HZ5_STONE, HZ5_PAVE);
  // Twin longitudinal Neo-Renaissance red-brick & sandstone wings (152 m span)
  box(-74, 74, -17.5, 17.5, 1.4, 19.2, HZ5_CREAM, HZ5_STONE);
  box(-72, 72, -17.6, 17.6, 1.4, 6.2, HZ5_STONE_D, HZ5_STONE);
  for (let u = -66; u <= 66; u += 6.0) {
    if (Math.abs(u) < 16) continue;
    box(u - 1.3, u + 1.3, 17.45, 17.7, 7.6, 11.4, HZ5_GLASS, HZ5_STONE);
    box(u - 1.3, u + 1.3, 17.45, 17.7, 13.2, 17.0, HZ5_GLASS_L, HZ5_STONE);
    box(u - 0.6, u + 0.6, 17.55, 17.85, 6.4, 18.8, HZ5_TERR, HZ5_STONE);
  }
  box(-73, 73, -16.0, 16.0, 19.2, 24.4, HZ5_SLATE, HZ5_SLATE);
  // Central projecting monumental entrance rotunda & portico
  box(-16, 16, -18.5, 20.8, 1.4, 22.8, HZ5_CREAM, HZ5_STONE);
  for (let u = -12; u <= 12; u += 4.0) {
    cyl(u, 20.6, 0.45, 6.2, 19.6, 8, HZ5_STONE, HZ5_CREAM);
  }
  tri(P(-15, 20.9, 22.8), P(0, 20.9, 28.8), P(15, 20.9, 22.8), HZ5_STONE);
  // Drum & iconic copper-patina central BME dome
  cyl(0, 0, 11.2, 22.8, 28.5, 14, HZ5_CREAM, HZ5_STONE);
  dome(0, 0, 11.0, 28.5, 9.8, 16, 6, HZ5_COPPER);
  cyl(0, 0, 2.2, 37.8, 41.2, 8, HZ5_CREAM, HZ5_COPPER);
  spire(0, 0, 2.4, 41.2, 46.0, 8, HZ5_COPPER);
  // Flanking corner pavilions & copper corner cupolas
  for (const ur of [-67, 67]) {
    box(ur - 7.5, ur + 7.5, -18.8, 18.8, 1.4, 23.2, HZ5_CREAM, HZ5_STONE);
    spire(ur, 0, 5.2, 23.2, 31.2, 4, HZ5_COPPER);
  }
  for (const ut of [-64, -44, -24, 24, 44, 64]) tree(ut, 26.5, 9.5, 1);
}

// 3. BÁLNA BUDAPEST & NEHRU PART PARK
function HZ5_buildBalnaAndNehru(B) {
  // 3a) Bálna Budapest (Közraktárak + curving glass Whale shell) at (E=21655, N=2990), ang=-1.15 rad
  {
    const F = B.frame(21655, 2990, -1.15);
    if (F) {
      const { P, quad, box, groundPad, tree, excludeRect } = F;
      excludeRect(98, 38);
      groundPad(-76, 76, -19, 19, -2.5, 0.6, HZ5_STONE_D, HZ5_PAVE, 14);
      // Twin historic 19th-century red-brick riverfront warehouses
      for (const sd of [-1, 1]) {
        box(-62, 54, sd * 13.8, sd * 6.2, 0.6, 12.8, HZ5_KLINK, HZ5_TERR);
        for (let u = -54; u <= 48; u += 8.0) {
          box(u - 2.1, u + 2.1, sd * 13.9, sd * 13.6, 2.4, 9.2, HZ5_GLASS, HZ5_STONE);
        }
      }
      // Iconic sweeping faceted geodesic glass-and-steel "Whale" shell arching between warehouses
      // +u = tail (SSE), -u = Danube whale head prow (NNW)
      const segs = 14;
      const profile = (uNorm) => {
        // uNorm: -1 (whale head prow at u=-72) .. +1 (tail at u=+62)
        const s = (uNorm + 1) * 0.5;
        const hw = uNorm < -0.55 ? 8.5 + (s / 0.225) * 6.5 : 15.0 * (1.0 - 0.35 * Math.pow(s, 1.4));
        const hSpine = 12.2 + 10.6 * Math.sin(Math.pow(s, 0.72) * Math.PI * 0.94);
        return { hw, hSpine, u: -72 + s * 134 };
      };
      for (let i = 0; i < segs; i++) {
        const a = profile(-1 + (i / segs) * 2), b = profile(-1 + ((i + 1) / segs) * 2);
        // Inner warm illuminated atrium core
        quad(P(a.u, -a.hw * 0.65, 1.5), P(b.u, -b.hw * 0.65, 1.5), P(b.u, -b.hw * 0.35, b.hSpine * 0.85), P(a.u, -a.hw * 0.35, a.hSpine * 0.85), HZ5_GLOW);
        // Outer 5-facet diagrid glass arch profile
        const arch = [[-1.0, 9.2], [-0.72, 16.5], [-0.28, 21.0], [0.0, 22.0], [0.28, 21.0], [0.72, 16.5], [1.0, 9.2]];
        for (let k = 0; k + 1 < arch.length; k++) {
          const vA0 = arch[k][0] * a.hw, hA0 = Math.min(a.hSpine, arch[k][1] * (a.hSpine / 22.0));
          const vA1 = arch[k + 1][0] * a.hw, hA1 = Math.min(a.hSpine, arch[k + 1][1] * (a.hSpine / 22.0));
          const vB0 = arch[k][0] * b.hw, hB0 = Math.min(b.hSpine, arch[k][1] * (b.hSpine / 22.0));
          const vB1 = arch[k + 1][0] * b.hw, hB1 = Math.min(b.hSpine, arch[k + 1][1] * (b.hSpine / 22.0));
          const col = (i + k) % 2 === 0 ? HZ5_GLASS_L : HZ5_GLASS;
          quad(P(a.u, vA0, hA0), P(b.u, vB0, hB0), P(b.u, vB1, hB1), P(a.u, vA1, hA1), col);
        }
        // Dark steel structural diagrid rib collar
        quad(P(a.u - 0.35, -a.hw * 0.72, 16.5 * (a.hSpine / 22.0) + 0.12),
             P(a.u + 0.35, -a.hw * 0.72, 16.5 * (a.hSpine / 22.0) + 0.12),
             P(a.u + 0.35,  a.hw * 0.72, 16.5 * (a.hSpine / 22.0) + 0.12),
             P(a.u - 0.35,  a.hw * 0.72, 16.5 * (a.hSpine / 22.0) + 0.12), HZ5_IRON);
      }
      // Whale Head cantilevered glass prow closing (-72)
      const head = profile(-1);
      quad(P(-72.5, -head.hw * 0.72, 1.4), P(-72.5, head.hw * 0.72, 1.4), P(-68.0, head.hw * 0.65, head.hSpine), P(-68.0, -head.hw * 0.65, head.hSpine), HZ5_GLASS_L);
      for (const ut of [-66, -34, 18, 56]) tree(ut, -20.5, 8.5, 1);
    }
  }

  // 3b) Nehru part Riverfront Park (south of Bálna, dry Pest embankment) at (E=21792, N=2815), ang=-0.92 rad
  {
    const F = B.frame(21792, 2815, -0.92);
    if (F) {
      const { groundPad, box, tree } = F;
      groundPad(-65, 65, -16, 16, -1.8, 0.25, HZ5_STONE_D, HZ5_TURF, 12);
      // Stone quay promenade ribbon & curved riverside seating terrace
      groundPad(-65, 65, -16, -9, -1.8, 0.35, HZ5_STONE_D, HZ5_PAVE, 12);
      // Riverside café & wooden pergola deck
      box(-10, 10, -5, 5, 0.25, 3.8, HZ5_GLASS, HZ5_WOOD);
      box(-14, 14, -10, -5, 0.25, 0.65, HZ5_WOOD, HZ5_WOOD);
      for (const uBench of [-44, -22, 24, 46]) {
        box(uBench - 1.6, uBench + 1.6, -13.5, -12.6, 0.35, 0.85, HZ5_WOOD, HZ5_WOOD);
      }
      for (const [tu, tv, th] of [[-52, 4, 8.5], [-34, 8, 9.2], [-18, -2, 7.8], [16, 6, 9.0], [36, 9, 8.2], [54, 3, 9.4]]) {
        tree(tu, tv, th, 1);
      }
    }
  }
}

// 4. NEMZETI SZÍNHÁZ, ZIGGURAT & MÜPA BUDAPEST (Millennium Cultural Quarter)
function HZ5_buildMupaNemzeti(B) {
  // 4a) Nemzeti Színház + Reflecting Water Basin at (E=22405, N=1600), ang=-1.35 rad
  {
    const F = B.frame(22405, 1600, -1.35);
    if (F) {
      const { box, cyl, dome, tree, excludeRect } = F;
      excludeRect(62, 58);
      // Grand travertine plaza & shallow turquoise reflecting basin around the ship prow (-v = West Danube side)
      box(-40, 40, -28, 24, -2.0, 0.7, HZ5_STONE_D, HZ5_PAVE);
      box(-32, 32, -26, -4, 0.4, 0.82, HZ5_STONE, HZ5_WATER);
      // Semicircular ship-prow stage deck projecting into water basin
      cyl(0, -10, 17.5, 0.7, 5.2, 14, HZ5_CREAM, HZ5_PAVE);
      // Main drum rotunda + glazed colonnade & warm golden interior lantern glow
      cyl(0, 2, 16.2, 5.2, 18.8, 16, HZ5_CREAM, HZ5_STONE);
      cyl(0, 2, 14.5, 7.0, 17.2, 14, HZ5_GLOW, HZ5_GLASS);
      for (let i = 0; i < 12; i++) {
        const th = (i / 12) * Math.PI * 2;
        cyl(Math.cos(th) * 16.6, 2 + Math.sin(th) * 16.6, 0.48, 5.2, 18.8, 6, HZ5_STONE, HZ5_CREAM);
      }
      // Tall fly-tower + arched copper crown
      box(-11, 11, -2, 16, 18.8, 32.5, HZ5_SLATE, HZ5_COPPER);
      dome(0, 2, 14.2, 18.8, 6.2, 14, 4, HZ5_COPPER);
      // Ship prow sculptural masts / bowsprit pointing toward Danube (-v)
      box(-1.2, 1.2, -25, -10, 5.2, 8.4, HZ5_IRON, HZ5_STEEL);
      tree(-36, 18, 8.5, 1);
      tree(36, 18, 8.5, 1);
    }
  }

  // 4b) Spiral Ziggurat Lookout Tower north of Nemzeti Színház at (E=22364, N=1658)
  {
    const F = B.frame(22364, 1658, 0.0);
    if (F) {
      const { cyl, spire, excludeRect } = F;
      excludeRect(20, 20);
      for (let tier = 0; tier < 6; tier++) {
        const r = 17.5 - tier * 2.3;
        const w0 = -1.2 + tier * 2.1, w1 = w0 + 2.2;
        cyl(0, 0, r, w0, w1, 12, tier % 2 === 0 ? HZ5_TURF : HZ5_TURF_D, HZ5_PAVE);
      }
      cyl(0, 0, 3.8, 11.4, 14.8, 8, HZ5_STEEL, HZ5_GLASS_L);
      spire(0, 0, 4.4, 14.8, 16.8, 8, HZ5_IRON);
    }
  }

  // 4c) Müpa Budapest + Ludwig Museum of Contemporary Art on exact OSM footprint (E=22436, N=1438, ang=0.03 rad)
  {
    const F = B.frame(22436, 1438, 0.03);
    if (F) {
      const { box, cyl, excludeRect, tree } = F;
      excludeRect(88, 52);
      // Continuous Millennium limestone plinth & waterfront terrace (-u = West Danube side, +v = North Nemzeti Színház)
      box(-74, 62, -32, 32, -2.5, 1.2, HZ5_STONE_D, HZ5_PAVE);
      // Ludwig Museum (West/NW sculptural rounded & stepped travertine gallery wing facing Danube & Nemzeti)
      box(-64, -22, -24, 24, 1.2, 22.4, HZ5_CREAM, HZ5_STONE);
      cyl(-56, 4, 21.5, 1.2, 22.8, 16, HZ5_CREAM, HZ5_STONE);
      cyl(-56, 4, 21.8, 9.5, 13.2, 16, HZ5_GLASS_L, HZ5_STEEL);   // signature Ludwig glass gallery band
      cyl(-56, 4, 12.0, 22.8, 25.4, 14, HZ5_GLASS_L, HZ5_STEEL);  // rooftop skylight rotunda
      box(-71, -46, -16, 16, 1.2, 5.6, HZ5_GLOW, HZ5_STONE);      // glowing West Danube lobby portico
      box(-73, -44, -18, 18, 5.6, 6.6, HZ5_STONE, HZ5_STEEL);
      // Bartók Béla Concert Hall & Festival Theatre (Main Müpa volume, u ∈ [-22, +56])
      box(-22, 52, -24, 22, 1.2, 23.6, HZ5_GLOW, HZ5_STONE);      // warm illuminated atrium core
      // Danube-facing (-u) & Nemzeti-facing (+v) glazed curtain walls + vertical limestone brise-soleil fins
      box(-23, 53, 21.8, 22.8, 1.2, 24.4, HZ5_GLASS_L, HZ5_IRON);
      for (let u = -20; u <= 50; u += 4.6) {
        box(u - 0.35, u + 0.35, 22.1, 23.3, 1.2, 24.6, HZ5_CREAM, HZ5_STONE);
      }
      box(-20, 56, -25, 19, 1.2, 25.8, HZ5_CREAM, HZ5_STONE_D);
      // Iconic thin cantilevered modernist flat roof overhang crowning Müpa + Ludwig wing
      box(-68, 58, -28.5, 27.5, 24.6, 27.2, HZ5_STONE, HZ5_STEEL);
      for (const ut of [-68, -32, 0, 34]) tree(ut, 30, 9.0, 1);
    }
  }
}

// 5. BUDAPART & MOL CAMPUS (143 m Twisted Glass Skyscraper)
function HZ5_buildMolCampusAndBudaPart(B) {
  // 5a) MOL Campus (143 m iconic twisted glass tower) on exact site at (E=21520, N=1246), ang=-1.20 rad
  {
    const F = B.frame(21520, 1246, -1.20);
    if (F) {
      const { P, quad, box, polyPrism, tree, excludeRect } = F;
      excludeRect(85, 65);
      // Curved 5-storey glass-and-limestone podium sweeping above BudaPart plaza (H = 0..20 m)
      box(-32, 32, -22, 22, -2.5, 1.0, HZ5_STONE_D, HZ5_PAVE);
      for (let st = 0; st < 4; st++) {
        const shrink = st * 1.4;
        const w0 = 1.0 + st * 4.5, w1 = w0 + 4.3;
        box(-29 + shrink, 29 - shrink, -19 + shrink, 19 - shrink, w0, w1, st % 2 === 0 ? HZ5_GLASS_MOL : HZ5_STEEL, HZ5_TURF);
        box(-29.4 + shrink, 29.4 - shrink, -19.4 + shrink, 19.4 - shrink, w1, w1 + 0.45, HZ5_STEEL, HZ5_STEEL);
      }
      // Sculptural twisted & subtly tapering glass tower shaft (18 tiers: 19 m -> 143 m)
      const nTiers = 18;
      const basePts = [[-16, -9.5], [16, -10.5], [18, 0], [15, 10.5], [-16, 9.5], [-18.5, 0]];
      const ringAt = (tNorm, wH) => {
        const taper = 1.0 - 0.16 * Math.pow(tNorm, 0.9);
        const twist = tNorm * 0.40; // helical architectural twist
        const shearU = Math.sin(tNorm * Math.PI) * 3.5;
        const ct = Math.cos(twist), st = Math.sin(twist);
        return basePts.map(([bu, bv]) => {
          const su = bu * taper, sv = bv * taper;
          const tu = su * ct - sv * st + shearU;
          const tv = su * st + sv * ct;
          return [tu, tv, wH];
        });
      };
      for (let i = 0; i < nTiers; i++) {
        const t0 = i / nTiers, t1 = (i + 1) / nTiers;
        const w0 = 19.0 + t0 * 116.0, w1 = 19.0 + t1 * 116.0;
        const r0 = ringAt(t0, w0), r1 = ringAt(t1, w1);
        for (let k = 0; k < r0.length; k++) {
          const kn = (k + 1) % r0.length;
          // Glass curtain facade quad
          const col = (i === 5 || i === 11) ? HZ5_TURF : (k % 2 === 0 ? HZ5_GLASS_MOL : HZ5_GLASS_L);
          quad(P(r0[k][0], r0[k][1], w0), P(r0[kn][0], r0[kn][1], w0),
               P(r1[kn][0], r1[kn][1], w1 - 0.45), P(r1[k][0], r1[k][1], w1 - 0.45), col);
          // Horizontal brushed silver floor-slab band
          quad(P(r1[k][0], r1[k][1], w1 - 0.45), P(r1[kn][0], r1[kn][1], w1 - 0.45),
               P(r1[kn][0], r1[kn][1], w1 + 0.1), P(r1[k][0], r1[k][1], w1 + 0.1), HZ5_STEEL);
        }
      }
      // Sculptural angled SkyDeck crown (135 m -> 143 m)
      const crownPts = ringAt(1.0, 135.0).map(q => [q[0], q[1]]);
      polyPrism(crownPts, 135.0, 141.5, HZ5_GLASS_L, HZ5_STEEL);
      const topCap = crownPts.map(q => [q[0] * 0.72 + 1.8, q[1] * 0.72]);
      polyPrism(topCap, 141.5, 143.0, HZ5_STEEL, HZ5_IRON);
      // Subtle rooftop aviation beacon accent
      box(-0.4, 0.4, -0.4, 0.4, 143.0, 145.5, HZ5_ZSOL_R, HZ5_GLOW);
      for (const [tu, tv] of [[-26, -24], [26, -24], [-26, 24], [26, 24]]) tree(tu, tv, 8.8, 1);
    }
  }

  // 5b) BudaPart Waterfront Boardwalk & Promenade along north shore of Lágymányosi-öböl (E=21690, N=1162)
  {
    const F = B.frame(21690, 1162, -0.04);
    if (F) {
      const { groundPad, box, tree } = F;
      groundPad(-72, 72, -10, 12, -2.2, 0.45, HZ5_STONE_D, HZ5_WOOD, 14);
      groundPad(-72, 72, 6, 16, -1.8, 0.55, HZ5_STONE_D, HZ5_PAVE, 14);
      // Sleek modern BudaPart lakeside pavilion & timber pier decks
      box(-14, 14, 7, 15, 0.55, 6.8, HZ5_GLASS_L, HZ5_STONE);
      box(-15, 15, 6.2, 15.6, 6.8, 7.4, HZ5_STEEL, HZ5_STEEL);
      for (const up of [-48, 0, 48]) {
        box(up - 6, up + 6, -14, -9, -1.2, 0.42, HZ5_WOOD, HZ5_WOOD);
      }
      for (const ut of [-60, -34, -18, 20, 38, 62]) tree(ut, 10, 8.0, 1);
    }
  }
}

export function buildHeroZonesP5(demAt, registerFootprint) {
  const B = HZ5_makeBuilder(demAt, registerFootprint);
  B.setDestruct(0.19);
  HZ5_buildFovamZone(B);
  B.setDestruct(0.37);
  HZ5_buildBmeZone(B);
  B.setDestruct(0.53);
  HZ5_buildBalnaAndNehru(B);
  B.setDestruct(0.71);
  HZ5_buildMupaNemzeti(B);
  B.setDestruct(0.89);
  HZ5_buildMolCampusAndBudaPart(B);
  B.setDestruct(0);
  return { verts: B.V.arr(), cols: B.C.arr(), info: B.I.arr(), count: B.V.length / 3, trees: B.trees };
}
