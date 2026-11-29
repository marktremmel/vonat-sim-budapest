import { FBuf } from "./engine.js";

// ------------------------------------------------------------ herozones_p6
// Phase 6 Run 9 — Iconic Budapest Transit Hubs (Line 70):
//   1. Kálvin tér + Református Templom + Fővárosi Szabó Ervin Könyvtár (Wenckheim Palace)
//   2. Móricz Zsigmond körtér — Circular Bauhaus "Gomba" Pavilion & Szent Imre Monument
//   3. Széll Kálmán tér — Fan-Roof M2 Hall, Red Clock Tower, Plaza & Mammut I–II Skybridge
//   4. Puskás Aréna (67,000-seat National Stadium) & Papp László Budapest Sportaréna
//
// All top-level symbols are prefixed with HZ6_ for flat-bundle safety.

const HZ6_STONE    = [0.82, 0.78, 0.69];
const HZ6_STONE_D  = [0.65, 0.61, 0.54];
const HZ6_CREAM    = [0.88, 0.83, 0.71];
const HZ6_OCHRE    = [0.84, 0.70, 0.44];
const HZ6_TERR     = [0.69, 0.35, 0.24];
const HZ6_SLATE    = [0.25, 0.27, 0.30];
const HZ6_COPPER   = [0.30, 0.56, 0.45];
const HZ6_GOLD     = [0.88, 0.73, 0.24];
const HZ6_WHITE    = [0.91, 0.91, 0.89];
const HZ6_CONC     = [0.74, 0.75, 0.76];
const HZ6_STEEL    = [0.76, 0.79, 0.83];
const HZ6_STEEL_D  = [0.24, 0.27, 0.31];
const HZ6_IRON     = [0.19, 0.20, 0.22];
const HZ6_GLASS    = [0.23, 0.38, 0.47];
const HZ6_GLASS_L  = [0.48, 0.65, 0.73];
const HZ6_GLOW     = [0.95, 0.79, 0.48];
const HZ6_PAVE     = [0.58, 0.56, 0.52];
const HZ6_PAVE_D   = [0.43, 0.42, 0.39];
const HZ6_WATER    = [0.16, 0.47, 0.62];
const HZ6_TURF     = [0.24, 0.52, 0.22];
const HZ6_TURF_D   = [0.20, 0.45, 0.19];
const HZ6_PITCH_L  = [0.20, 0.58, 0.22];
const HZ6_PITCH_D  = [0.16, 0.50, 0.19];
const HZ6_RED      = [0.76, 0.14, 0.16];
const HZ6_M2_RED   = [0.88, 0.14, 0.16];
const HZ6_WOOD     = [0.54, 0.36, 0.21];

function HZ6_makeBuilder(demAt, registerFootprint) {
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
    const ring = (cu, cv, rIn, rOut, rxScale, ryScale, w0, w1, segs, colOuter, colTop, colInner) => {
      for (let i = 0; i < segs; i++) {
        const t0 = (i / segs) * Math.PI * 2, t1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        const ix0 = cu + c0 * rIn * rxScale, iy0 = cv + s0 * rIn * ryScale;
        const ix1 = cu + c1 * rIn * rxScale, iy1 = cv + s1 * rIn * ryScale;
        const ox0 = cu + c0 * rOut * rxScale, oy0 = cv + s0 * rOut * ryScale;
        const ox1 = cu + c1 * rOut * rxScale, oy1 = cv + s1 * rOut * ryScale;
        quad(P(ox0, oy0, w0), P(ox1, oy1, w0), P(ox1, oy1, w1), P(ox0, oy0, w1), colOuter);
        quad(P(ix1, iy1, w0), P(ix0, iy0, w0), P(ix0, iy0, w1), P(ix1, iy1, w1), colInner || colOuter);
        quad(P(ix0, iy0, w1), P(ox0, oy0, w1), P(ox1, oy1, w1), P(ix1, iy1, w1), colTop || colOuter);
        quad(P(ox0, oy0, w0), P(ix0, iy0, w0), P(ix1, iy1, w0), P(ox1, oy1, w0), colInner || colOuter);
      }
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
    const excludeRect = (hw, hl, cu = 0, cv = 0) => {
      if (!registerFootprint) return;
      registerFootprint((wx, wy) => {
        const du = (wx - ox) * ca + (wy - oy) * sa - cu;
        const dv = -(wx - ox) * sa + (wy - oy) * ca - cv;
        return Math.abs(du) < hw && Math.abs(dv) < hl;
      });
    };
    return { P, quad, tri, box, groundPad, cyl, ring, spire, tree, excludeRect, g0 };
  };

  return { V, C, I, trees, frame, setDestruct };
}

// 1. KÁLVIN TÉR — Református Templom & Fővárosi Szabó Ervin Könyvtár (Wenckheim Palace)
function HZ6_buildKalvinZone(B) {
  // 1a) Kálvin téri Református Templom at (E=21690, N=3588), facing NNW (+v) toward Kálvin tér
  {
    const F = B.frame(21690, 3588, 0.08);
    if (F) {
      const { P, quad, tri, box, cyl, spire, tree, excludeRect } = F;
      excludeRect(28, 32);
      // Granite church forecourt & steps
      box(-17, 17, -20, 22, -2.5, 0.8, HZ6_STONE_D, HZ6_PAVE);
      box(-9.5, 9.5, 16, 22.5, 0.4, 1.4, HZ6_STONE_D, HZ6_PAVE);
      // Warm neoclassical ochre/cream nave
      box(-12.5, 12.5, -17.5, 15.0, 0.8, 15.2, HZ6_OCHRE, HZ6_STONE);
      box(-13.0, 13.0, -18.0, 15.5, 14.8, 15.8, HZ6_STONE, HZ6_CREAM);
      // Terracotta pitched roof over nave
      quad(P(-13, -17.5, 15.8), P(-13, 15.0, 15.8), P(0, 15.0, 21.8), P(0, -17.5, 21.8), HZ6_TERR);
      quad(P(13, 15.0, 15.8), P(13, -17.5, 15.8), P(0, -17.5, 21.8), P(0, 15.0, 21.8), HZ6_TERR);
      // Monumental north portico (4 Corinthian columns + triangular pediment facing Kálvin tér)
      box(-8.5, 8.5, 14.5, 20.8, 14.8, 16.5, HZ6_STONE, HZ6_CREAM);
      tri(P(-8.5, 20.9, 16.5), P(8.5, 20.9, 16.5), P(0, 20.9, 20.8), HZ6_CREAM);
      tri(P(8.5, 15.0, 16.5), P(-8.5, 15.0, 16.5), P(0, 15.0, 20.8), HZ6_STONE_D);
      for (const cu of [-6.4, -2.2, 2.2, 6.4]) {
        cyl(cu, 19.6, 0.48, 1.4, 14.8, 8, HZ6_CREAM, HZ6_STONE);
      }
      // Tall square bell tower & green copper Baroque onion/pyramid spire
      box(-4.4, 4.4, 10.5, 18.2, 15.5, 26.8, HZ6_OCHRE, HZ6_STONE);
      box(-4.8, 4.8, 10.1, 18.6, 26.2, 27.2, HZ6_STONE, HZ6_STONE);
      for (const sd of [-1, 1]) {
        box(-1.6, 1.6, sd > 0 ? 18.1 : 10.4, sd > 0 ? 18.35 : 10.65, 20.5, 24.5, HZ6_SLATE, HZ6_STONE);
      }
      spire(0, 14.35, 3.6, 27.2, 37.8, 4, HZ6_COPPER);
      spire(0, 14.35, 0.28, 37.8, 40.5, 4, HZ6_GOLD);
      // Tall arched nave side windows
      for (let v = -13; v <= 10; v += 5.5) {
        for (const sg of [-1, 1]) box(sg * 12.6, sg * 12.4, v - 1.2, v + 1.2, 4.2, 11.4, HZ6_GLASS, HZ6_STONE);
      }
      tree(-18, 22, 8.8, 1);
      tree(18, 22, 8.8, 1);
    }
  }

  // 1b) Fővárosi Szabó Ervin Könyvtár (Wenckheim Palace) at (E=21863, N=3693), ang=-0.18 rad
  {
    const F = B.frame(21863, 3693, -0.18);
    if (F) {
      const { box, cyl, spire, tree, excludeRect } = F;
      excludeRect(30, 26);
      box(-23, 23, -15, 16, -2.5, 1.0, HZ6_STONE_D, HZ6_PAVE);
      // Rusticated ground base + ornate Neo-Baroque sandstone palace
      box(-21.5, 21.5, -13.5, 13.5, 1.0, 5.8, HZ6_STONE_D, HZ6_STONE);
      box(-21.0, 21.0, -13.0, 13.0, 5.8, 17.6, HZ6_CREAM, HZ6_STONE);
      box(-21.6, 21.6, -13.6, 13.6, 17.4, 18.4, HZ6_STONE, HZ6_CREAM);
      // Mansard slate roof & Neo-Baroque corner cupola crowns
      box(-19.5, 19.5, -11.5, 11.5, 18.4, 22.6, HZ6_SLATE, HZ6_SLATE);
      for (const ur of [-18, 18]) {
        box(ur - 3.8, ur + 3.8, -14.2, 14.2, 1.0, 19.0, HZ6_CREAM, HZ6_STONE);
        spire(ur, -10.5, 2.8, 19.0, 24.8, 4, HZ6_COPPER);
      }
      // Curved projecting central entrance wing facing Szabó Ervin tér (-v)
      cyl(0, -13.2, 6.2, 1.0, 18.5, 12, HZ6_CREAM, HZ6_STONE);
      spire(0, -13.2, 5.4, 18.5, 25.5, 12, HZ6_COPPER);
      box(-3.6, 3.6, -19.6, -18.8, 1.2, 5.8, HZ6_IRON, HZ6_GLASS_L);
      //Tall reading-room window rhythm
      for (let u = -14; u <= 14; u += 4.6) {
        if (Math.abs(u) < 4.5) continue;
        box(u - 1.0, u + 1.0, -13.2, -12.9, 7.6, 11.4, HZ6_GLASS, HZ6_STONE);
        box(u - 1.0, u + 1.0, -13.2, -12.9, 12.8, 16.0, HZ6_GLASS_L, HZ6_STONE);
      }
      tree(-24, -18, 9.0, 1);
      tree(24, -18, 9.0, 1);
    }
  }

  // 1c) Kálvin tér Pedestrian Pocket Plaza (corner north-east terrace clear of roads/tram rails)
  {
    const F = B.frame(21712, 3706, 0.25);
    if (F) {
      const { groundPad, box, tree } = F;
      groundPad(-14, 14, -10, 10, -1.0, 0.25, HZ6_STONE_D, HZ6_PAVE, 10);
      box(-2.4, 2.4, -2.4, 2.4, 0.25, 1.5, HZ6_STONE, HZ6_TURF);
      for (const [tu, tv] of [[-10, 6], [10, 6], [0, -7]]) tree(tu, tv, 8.2, 1);
    }
  }
}

// 2. MÓRICZ ZSIGMOND KÖRTÉR — Bauhaus "Gomba" Pavilion & Szent Imre Monument
function HZ6_buildMoriczGomba(B) {
  const F = B.frame(20572, 2292, 0.0);
  if (!F) return;
  const { P, quad, box, cyl, ring, spire, tree, excludeRect } = F;
  excludeRect(28, 28);

  // Granite circular hub pad + dark kerb apron sitting cleanly inside the central roundabout loop
  cyl(0, 0, 26.0, -1.6, 0.35, 24, HZ6_STONE_D, HZ6_PAVE);
  ring(0, 0, 24.5, 26.0, 1, 1, 0.35, 0.55, 24, HZ6_PAVE_D, HZ6_STONE, HZ6_PAVE_D);

  // Iconic 1942 Bauhaus "Gomba" floating circular canopy roof (R_in=7.2 m open lightwell court -> R_out=20.2 m)
  ring(0, 0, 7.2, 20.2, 1, 1, 4.95, 5.65, 28, HZ6_WHITE, HZ6_CONC, HZ6_STONE);
  ring(0, 0, 19.8, 20.4, 1, 1, 5.20, 5.75, 28, HZ6_CONC, HZ6_WHITE, HZ6_CONC);

  // Central courtyard reflecting pool fountain inside open Gomba oculus
  cyl(0, 0, 6.4, 0.35, 0.92, 18, HZ6_STONE, HZ6_WATER);
  cyl(0, 0, 1.4, 0.85, 2.05, 10, HZ6_STONE_D, HZ6_STEEL);

  // 12 slender Bauhaus perimeter colonnade pillars under cantilevered ring roof
  for (let i = 0; i < 12; i++) {
    const th = (i / 12) * Math.PI * 2;
    cyl(Math.cos(th) * 18.6, Math.sin(th) * 18.6, 0.24, 0.35, 5.0, 8, HZ6_STEEL, HZ6_WHITE);
  }

  // Three radial curved limestone & illuminated glass café/BKK pavilions tucked under the ring
  for (let w = 0; w < 3; w++) {
    const a0 = w * ((Math.PI * 2) / 3) + 0.22;
    const a1 = a0 + 1.05;
    const steps = 4;
    for (let s = 0; s < steps; s++) {
      const th0 = a0 + (a1 - a0) * (s / steps);
      const th1 = a0 + (a1 - a0) * ((s + 1) / steps);
      const rIn = 8.4, rOut = 15.8;
      const p0i = P(Math.cos(th0) * rIn, Math.sin(th0) * rIn, 0.35);
      const p1i = P(Math.cos(th1) * rIn, Math.sin(th1) * rIn, 0.35);
      const p0o = P(Math.cos(th0) * rOut, Math.sin(th0) * rOut, 0.35);
      const p1o = P(Math.cos(th1) * rOut, Math.sin(th1) * rOut, 0.35);
      const q0i = [p0i[0], p0i[1] + 4.55, p0i[2]], q1i = [p1i[0], p1i[1] + 4.55, p1i[2]];
      const q0o = [p0o[0], p0o[1] + 4.55, p0o[2]], q1o = [p1o[0], p1o[1] + 4.55, p1o[2]];
      quad(p0o, p1o, q1o, q0o, HZ6_GLASS_L);
      quad(p1i, p0i, q0i, q1i, HZ6_CREAM);
      if (s === 0) quad(p0i, p0o, q0o, q0i, HZ6_STONE);
      if (s === steps - 1) quad(p1o, p1i, q1i, q1o, HZ6_STONE);
      // Warm interior café glow strip visible behind glass
      quad(P(Math.cos(th0) * (rOut - 0.6), Math.sin(th0) * (rOut - 0.6), 1.0),
           P(Math.cos(th1) * (rOut - 0.6), Math.sin(th1) * (rOut - 0.6), 1.0),
           P(Math.cos(th1) * (rOut - 0.6), Math.sin(th1) * (rOut - 0.6), 4.0),
           P(Math.cos(th0) * (rOut - 0.6), Math.sin(th0) * (rOut - 0.6), 4.0), HZ6_GLOW);
    }
  }

  // Szent Imre Monument on NW garden edge + surrounding körtér trees
  cyl(-34, 24, 3.8, -1.0, 1.4, 10, HZ6_STONE_D, HZ6_PAVE);
  cyl(-34, 24, 1.1, 1.4, 8.8, 8, HZ6_STONE, HZ6_CREAM);
  spire(-34, 24, 0.8, 8.8, 12.2, 6, HZ6_GOLD);
  for (const [tu, tv] of [[-28, 18], [27, 17], [-25, -24], [26, -22]]) tree(tu, tv, 8.5, 1);
}

// 3. SZÉLL KÁLMÁN TÉR & MAMMUT I–II SKYBRIDGE
function HZ6_buildSzellKalmanAndMammut(B) {
  // 3a) Széll Kálmán tér Fan-Roof M2 Metro Hall, Red Clock Tower & Plaza Terraces (exact OSM orientation -0.62 rad: -u opens WSW into square!)
  {
    const F = B.frame(18928, 5622, -0.62);
    if (F) {
      const { P, quad, box, groundPad, cyl, tree, excludeRect } = F;
      excludeRect(32, 26); // covers underlying OSM M2 hall PART (18927.5, 5621.5) + (18944.8, 5629.1)
      // Broad renovated modern granite plaza pad extending WSW (-u) to tram stops & Red Clock Tower
      groundPad(-64, 24, -28, 28, -1.6, 0.28, HZ6_STONE_D, HZ6_PAVE, 12);
      // Circular recessed M2 entrance podium centered right on the hall footprint (0, 0)
      cyl(0, 0, 17.0, 0.28, 0.68, 16, HZ6_STONE, HZ6_PAVE_D);
      // Illuminated glass concourse wall tucked under fan shell
      box(-10, 14, -12, 12, 0.68, 6.4, HZ6_GLASS, HZ6_SLATE);
      box(-8.5, 12.5, -11.0, 11.0, 1.2, 5.8, HZ6_GLOW, HZ6_STONE);
      // Iconic 1972 pleated concrete fan-shell roof: apex on ENE (+u=13) flaring grandly WSW (-u) toward Red Clock Tower!
      const nRibs = 10;
      const cuApex = 13.5, cvApex = 0.0;
      for (let i = 0; i < nRibs; i++) {
        const a0 = Math.PI - 0.85 + (i / nRibs) * 1.70;
        const a1 = Math.PI - 0.85 + ((i + 1) / nRibs) * 1.70;
        const aMid = (a0 + a1) * 0.5;
        const rIn = 4.2, rOut = 23.0;
        const hIn = 6.2, hOutEdge = 8.9, hOutPeak = 10.8;
        const pIn0 = P(cuApex + Math.cos(a0) * rIn, cvApex + Math.sin(a0) * rIn, hIn);
        const pIn1 = P(cuApex + Math.cos(a1) * rIn, cvApex + Math.sin(a1) * rIn, hIn);
        const pOut0 = P(cuApex + Math.cos(a0) * rOut, cvApex + Math.sin(a0) * rOut, hOutEdge);
        const pOutMid = P(cuApex + Math.cos(aMid) * (rOut + 0.6), cvApex + Math.sin(aMid) * (rOut + 0.6), hOutPeak);
        const pOut1 = P(cuApex + Math.cos(a1) * rOut, cvApex + Math.sin(a1) * rOut, hOutEdge);
        quad(pIn0, pIn1, pOutMid, pOut0, HZ6_WHITE);
        quad(pIn1, P(cuApex + Math.cos(a1) * rIn, cvApex + Math.sin(a1) * rIn, hIn + 0.1), pOut1, pOutMid, HZ6_CONC);
      }
      // Red M2 Metro totem pylon facing plaza approach
      box(-17.5, -16.2, -1.0, 0.8, 0.3, 6.8, HZ6_STEEL_D, HZ6_M2_RED);
      box(-17.6, -16.1, -1.1, 0.9, 4.6, 6.4, HZ6_M2_RED, HZ6_M2_RED);

      // Iconic Széll Kálmán tér Red Clock Tower (Óra) & circular meeting bench (-36, 0) in front of M2 hall
      cyl(-36, 0, 4.4, 0.28, 0.92, 12, HZ6_CONC, HZ6_WOOD);
      box(-36.8, -35.2, -0.8, 0.8, 0.92, 11.8, HZ6_RED, HZ6_STEEL_D);
      box(-37.0, -35.0, -1.0, 1.0, 8.8, 10.8, HZ6_WHITE, HZ6_IRON);

      // White cantilevered tram/bus plaza shelter canopies along southern & western transit island
      for (const [uc, vc] of [[-52, -16], [-32, -18]]) {
        box(uc - 6, uc + 6, vc - 2.2, vc + 2.2, 3.8, 4.2, HZ6_GLASS_L, HZ6_WHITE);
        cyl(uc - 4, vc, 0.18, 0.28, 3.8, 6, HZ6_STEEL_D, HZ6_STEEL);
        cyl(uc + 4, vc, 0.18, 0.28, 3.8, 6, HZ6_STEEL_D, HZ6_STEEL);
      }
      for (const [tu, tv] of [[-46, 14], [-24, 16], [-18, -20], [16, 18]]) tree(tu, tv, 8.5, 1);
    }
  }

  // 3b) Mammut I & Mammut II Shopping Centres on exact OSM footprints (18973,5777 & 19062,5847, midpoint (19018,5812), ang=0.669 rad)
  {
    const F = B.frame(19018, 5812, 0.669);
    if (F) {
      const { P, quad, box, groundPad, tree, excludeRect } = F;
      // Tight per-wing exclusions matching real Mammut I & II footprints without deleting surrounding residential blocks
      excludeRect(52, 56, -54, -4);
      excludeRect(54, 54, 54, 0);
      // Lövőház utca paved pedestrian promenade running between Mammut I (-u) and Mammut II (+u)
      groundPad(-96, 96, -42, 42, -2.0, 0.35, HZ6_STONE_D, HZ6_PAVE, 16);
      // Twin contemporary Mammut wings in authentic pale limestone, brushed steel fins & blue-grey curtain glass (no loud orange!)
      for (const [u0, u1, v0, v1, glassCol, facadeCol] of [
        [-94, -12, -38, 32, HZ6_GLASS, HZ6_CREAM],
        [ 12,  92, -36, 36, HZ6_GLASS_L, HZ6_STONE],
      ]) {
        box(u0, u1, v0, v1, 0.35, 18.8, facadeCol, HZ6_CONC);
        box(u0 + 2.5, u1 - 2.5, v0 - 0.35, v1 + 0.35, 1.4, 17.2, glassCol, HZ6_STONE_D);
        // Horizontal brushed aluminum mall cornice & floor bands
        for (let h = 5.2; h <= 16.5; h += 4.2) {
          box(u0 - 0.3, u1 + 0.3, v0 - 0.55, v1 + 0.55, h, h + 0.55, HZ6_STEEL, HZ6_STEEL);
        }
        // Central illuminated entrance atrium slot facing Lövőház utca skybridge
        const ue = u0 < 0 ? u1 - 0.3 : u0 + 0.3;
        box(ue - 1.5, ue + 1.5, -12, 12, 1.2, 16.2, HZ6_GLOW, HZ6_STEEL);
        // Rooftop glass gallery skylight lantern
        box(u0 + 12, u1 - 12, v0 + 12, v1 - 12, 18.8, 21.6, HZ6_GLASS_L, HZ6_STEEL);
      }
      // Signature arched tubular steel-and-glass Skybridge spanning Lövőház utca (u ∈ [-12, +12])
      const segs = 6;
      for (let i = 0; i < segs; i++) {
        const f0 = i / segs, f1 = (i + 1) / segs;
        const u0 = -12.5 + f0 * 25.0, u1 = -12.5 + f1 * 25.0;
        const a0 = Math.sin(f0 * Math.PI) * 1.4, a1 = Math.sin(f1 * Math.PI) * 1.4;
        const wLo0 = 10.2 + a0 * 0.4, wLo1 = 10.2 + a1 * 0.4;
        const wHi0 = 15.0 + a0, wHi1 = 15.0 + a1;
        quad(P(u0, -4.4, wLo0), P(u1, -4.4, wLo1), P(u1, -4.4, wHi1), P(u0, -4.4, wHi0), HZ6_GLASS_L);
        quad(P(u1,  4.4, wLo1), P(u0,  4.4, wLo0), P(u0,  4.4, wHi0), P(u1,  4.4, wHi1), HZ6_GLASS_L);
        quad(P(u0, -4.4, wHi0), P(u1, -4.4, wHi1), P(u1,  4.4, wHi1), P(u0,  4.4, wHi0), HZ6_STEEL);
        quad(P(u1, -4.4, wLo1), P(u0, -4.4, wLo0), P(u0,  4.4, wLo0), P(u1,  4.4, wLo1), HZ6_STEEL_D);
        quad(P(u0 - 0.22, -4.55, wLo0), P(u0 + 0.22, -4.55, wLo0), P(u0 + 0.22, -4.55, wHi0 + 0.2), P(u0 - 0.22, -4.55, wHi0 + 0.2), HZ6_IRON);
        quad(P(u0 + 0.22,  4.55, wLo0), P(u0 - 0.22,  4.55, wLo0), P(u0 - 0.22,  4.55, wHi0 + 0.2), P(u0 + 0.22,  4.55, wHi0 + 0.2), HZ6_IRON);
      }
      box(-12, 12, -3.2, 3.2, 11.0, 13.6, HZ6_GLOW, HZ6_GLOW);
      for (const tv of [-30, -14, 14, 30]) tree(0, tv, 7.6, 1);
    }
  }
}

// 4. PUSKÁS ARÉNA (67,000-seat National Stadium) & PAPP LÁSZLÓ SPORTARÉNA
function HZ6_buildPuskasAndSportarena(B) {
  // 4a) Puskás Aréna at (E=24412, N=5180), ang=0.26 rad
  {
    const F = B.frame(24412, 5180, 0.26);
    if (F) {
      const { P, quad, box, groundPad, tree, excludeRect } = F;
      excludeRect(142, 120);
      // Monumental travertine podium deck & ceremonial approach stairs
      groundPad(-138, 138, -114, 114, -3.5, 4.2, HZ6_STONE_D, HZ6_PAVE, 24);
      // Emerald striped international football pitch (106 x 68 m) + crisp white pitch lines
      for (let i = 0; i < 12; i++) {
        const u0 = -53 + (i / 12) * 106, u1 = -53 + ((i + 1) / 12) * 106;
        quad(P(u0, -34, 4.28), P(u1, -34, 4.28), P(u1, 34, 4.28), P(u0, 34, 4.28), i % 2 === 0 ? HZ6_PITCH_L : HZ6_PITCH_D);
      }
      // Pitch perimeter & centre line
      quad(P(-52.5, -33.6, 4.34), P(52.5, -33.6, 4.34), P(52.5, -32.8, 4.34), P(-52.5, -32.8, 4.34), HZ6_WHITE);
      quad(P(-52.5,  32.8, 4.34), P(52.5,  32.8, 4.34), P(52.5,  33.6, 4.34), P(-52.5,  33.6, 4.34), HZ6_WHITE);
      quad(P(-0.4, -33.6, 4.34), P(0.4, -33.6, 4.34), P(0.4, 33.6, 4.34), P(-0.4, 33.6, 4.34), HZ6_WHITE);

      // 3-tier raked elliptical grandstand bowl (crimson seats + white concrete Vomitories) + outer concourse
      const segs = 38;
      const tiers = [
        { rIn: 1.0, rOut: 1.24, w0: 5.0, w1: 15.5, col: HZ6_RED },
        { rIn: 1.26, rOut: 1.48, w0: 16.5, w1: 27.5, col: HZ6_RED },
        { rIn: 1.50, rOut: 1.70, w0: 28.5, w1: 39.5, col: HZ6_TERR },
      ];
      const rx0 = 60, ry0 = 42;
      for (const tr of tiers) {
        for (let i = 0; i < segs; i++) {
          const t0 = (i / segs) * Math.PI * 2, t1 = ((i + 1) / segs) * Math.PI * 2;
          const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
          const u0i = c0 * rx0 * tr.rIn, v0i = s0 * ry0 * tr.rIn;
          const u1i = c1 * rx0 * tr.rIn, v1i = s1 * ry0 * tr.rIn;
          const u0o = c0 * rx0 * tr.rOut, v0o = s0 * ry0 * tr.rOut;
          const u1o = c1 * rx0 * tr.rOut, v1o = s1 * ry0 * tr.rOut;
          quad(P(u0i, v0i, tr.w0), P(u1i, v1i, tr.w0), P(u1o, v1o, tr.w1), P(u0o, v0o, tr.w1), tr.col);
        }
      }

      // Iconic 38 monumental concrete pylons + bronze-gold metallic facade screen + Hungarian tricolor crown accent
      const rxP = 128, ryP = 102;
      for (let i = 0; i < segs; i++) {
        const t0 = (i / segs) * Math.PI * 2, t1 = ((i + 1) / segs) * Math.PI * 2;
        const tm = (t0 + t1) * 0.5;
        const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        const cm = Math.cos(tm), sm = Math.sin(tm);
        // Tall vertical concrete Népstadion-style pylon blade
        const pu = cm * rxP, pv = sm * ryP;
        quad(P(pu - cm * 2.2 - sm * 1.4, pv - sm * 2.2 + cm * 1.4, 4.0),
             P(pu + cm * 2.2 - sm * 1.4, pv + sm * 2.2 + cm * 1.4, 4.0),
             P(pu + cm * 1.6 - sm * 1.4, pv + sm * 1.6 + cm * 1.4, 47.0),
             P(pu - cm * 1.6 - sm * 1.4, pv - sm * 1.6 + cm * 1.4, 47.0), HZ6_CONC);
        quad(P(pu + cm * 2.2 + sm * 1.4, pv + sm * 2.2 - cm * 1.4, 4.0),
             P(pu + cm * 2.2 - sm * 1.4, pv + sm * 2.2 + cm * 1.4, 4.0),
             P(pu + cm * 1.6 - sm * 1.4, pv + sm * 1.6 + cm * 1.4, 47.0),
             P(pu + cm * 1.6 + sm * 1.4, pv + sm * 1.6 - cm * 1.4, 47.0), HZ6_WHITE);
        // Inner warm illuminated facade curtain behind pylons
        quad(P(c0 * (rxP - 5), s0 * (ryP - 5), 4.2), P(c1 * (rxP - 5), s1 * (ryP - 5), 4.2),
             P(c1 * (rxP - 5), s1 * (ryP - 5), 41.5), P(c0 * (rxP - 5), s0 * (ryP - 5), 41.5), i % 3 === 0 ? HZ6_GOLD : HZ6_STONE_D);
        // Hungarian tricolor illuminated crown band around top fascia (41.5..45.2 m)
        const triCol = i % 3 === 0 ? HZ6_RED : (i % 3 === 1 ? HZ6_WHITE : HZ6_TURF);
        quad(P(c0 * (rxP - 3.2), s0 * (ryP - 3.2), 41.8), P(c1 * (rxP - 3.2), s1 * (ryP - 3.2), 41.8),
             P(c1 * (rxP - 3.2), s1 * (ryP - 3.2), 45.0), P(c0 * (rxP - 3.2), s0 * (ryP - 3.2), 45.0), triCol);
        // Sweeping cantilevered white elliptical stadium roof leaving open oval oculus (rxIn=74, ryIn=50)
        quad(P(c0 * (rxP + 1.5), s0 * (ryP + 1.5), 47.2), P(c1 * (rxP + 1.5), s1 * (ryP + 1.5), 47.2),
             P(c1 * 74, s1 * 50, 44.5), P(c0 * 74, s0 * 50, 44.5), HZ6_WHITE);
        // Underside roof fascia + floodlight ring glow
        quad(P(c1 * 74, s1 * 50, 44.2), P(c0 * 74, s0 * 50, 44.2),
             P(c0 * (rxP - 2), s0 * (ryP - 2), 46.5), P(c1 * (rxP - 2), s1 * (ryP - 2), 46.5), HZ6_GLASS_L);
      }
      // Corner plaza trees
      for (const [tu, tv] of [[-132, -98], [132, -98], [-132, 98], [132, 98]]) tree(tu, tv, 10.0, 1);
    }
  }

  // 4b) Papp László Budapest Sportaréna ("The Pebble") on exact site at (E=24970, N=5061), ang=0.28 rad
  {
    const F = B.frame(24970, 5061, 0.28);
    if (F) {
      const { P, quad, tri, groundPad, tree, excludeRect } = F;
      excludeRect(96, 76);
      groundPad(-78, 78, -60, 60, -2.5, 0.9, HZ6_STONE_D, HZ6_PAVE, 16);
      // Recessed continuous glass concourse base (H = 0.9 .. 7.8 m)
      const segs = 28;
      for (let i = 0; i < segs; i++) {
        const t0 = (i / segs) * Math.PI * 2, t1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        quad(P(c0 * 64, s0 * 47, 0.9), P(c1 * 64, s1 * 47, 0.9), P(c1 * 64, s1 * 47, 8.2), P(c0 * 64, s0 * 47, 8.2), HZ6_GLASS);
        quad(P(c0 * 61.5, s0 * 44.5, 1.5), P(c1 * 61.5, s1 * 44.5, 1.5), P(c1 * 61.5, s1 * 44.5, 7.6), P(c0 * 61.5, s0 * 44.5, 7.6), HZ6_GLOW);
      }
      // Smooth sculpted brushed-silver & steel-blue elliptical Pebble shell (4 curved dome rings -> 27.5 m)
      const shell = [
        { rx: 69, ry: 51, w: 7.8, col: HZ6_STEEL },
        { rx: 64, ry: 47, w: 14.8, col: HZ6_CONC },
        { rx: 48, ry: 35, w: 22.0, col: HZ6_STEEL },
        { rx: 24, ry: 17, w: 26.8, col: HZ6_GLASS_L },
      ];
      for (let r = 0; r < shell.length - 1; r++) {
        const a = shell[r], b = shell[r + 1];
        for (let i = 0; i < segs; i++) {
          const t0 = (i / segs) * Math.PI * 2, t1 = ((i + 1) / segs) * Math.PI * 2;
          quad(P(Math.cos(t0) * a.rx, Math.sin(t0) * a.ry, a.w),
               P(Math.cos(t1) * a.rx, Math.sin(t1) * a.ry, a.w),
               P(Math.cos(t1) * b.rx, Math.sin(t1) * b.ry, b.w),
               P(Math.cos(t0) * b.rx, Math.sin(t0) * b.ry, b.w), a.col);
        }
      }
      const apex = P(0, 0, 28.0);
      const topR = shell[shell.length - 1];
      for (let i = 0; i < segs; i++) {
        const t0 = (i / segs) * Math.PI * 2, t1 = ((i + 1) / segs) * Math.PI * 2;
        tri(P(Math.cos(t0) * topR.rx, Math.sin(t0) * topR.ry, topR.w),
            P(Math.cos(t1) * topR.rx, Math.sin(t1) * topR.ry, topR.w), apex, HZ6_STEEL);
      }
      for (const [tu, tv] of [[-72, -52], [72, -52], [-72, 52], [72, 52]]) tree(tu, tv, 9.2, 1);
    }
  }
}

export function buildHeroZonesP6(demAt, registerFootprint) {
  const B = HZ6_makeBuilder(demAt, registerFootprint);
  B.setDestruct(0.17);
  HZ6_buildKalvinZone(B);
  B.setDestruct(0.41);
  HZ6_buildMoriczGomba(B);
  B.setDestruct(0.67);
  HZ6_buildSzellKalmanAndMammut(B);
  B.setDestruct(0.83);
  HZ6_buildPuskasAndSportarena(B);
  B.setDestruct(0);
  return { verts: B.V.arr(), cols: B.C.arr(), info: B.I.arr(), count: B.V.length / 3, trees: B.trees };
}
