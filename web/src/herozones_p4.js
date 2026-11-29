import { FBuf } from "./engine.js";

// ------------------------------------------------------------ herozones_p4
// Phase 4 Belváros Hero Zones (Hero Zóna v3 Protokoll):
//   1. Astoria (E=21570, N=4204): Hotel Astoria, corner canopy, M2 metro, cafés
//   2. Deák Ferenc tér – Erzsébet tér (Óriáskerék, Akvárium Klub) – Vörösmarty tér
//   3. Dohány utcai Zsinagóga (E=21600, N=4382) & Madách Imre tér (E=21330, N=4604)
//
// All top-level symbols are prefixed with HZ4_ for flat-bundle safety.

const HZ4_STONE   = [0.80, 0.76, 0.67];
const HZ4_STONE_D = [0.65, 0.61, 0.54];
const HZ4_CREAM   = [0.85, 0.80, 0.69];
const HZ4_OCHRE   = [0.80, 0.66, 0.42];
const HZ4_TERR    = [0.66, 0.34, 0.24];
const HZ4_KLINK   = [0.52, 0.25, 0.19];
const HZ4_KLINK_D = [0.40, 0.19, 0.14];
const HZ4_SLATE   = [0.27, 0.29, 0.32];
const HZ4_COPPER  = [0.32, 0.53, 0.44];
const HZ4_GOLD    = [0.86, 0.71, 0.28];
const HZ4_IRON    = [0.20, 0.21, 0.23];
const HZ4_STEEL   = [0.76, 0.78, 0.81];
const HZ4_GLASS   = [0.26, 0.38, 0.44];
const HZ4_GLASS_L = [0.48, 0.62, 0.68];
const HZ4_GLOW    = [0.90, 0.74, 0.44];
const HZ4_PAVE    = [0.56, 0.54, 0.50];
const HZ4_PAVE_D  = [0.42, 0.40, 0.38];
const HZ4_ASPH    = [0.28, 0.29, 0.31];
const HZ4_WOOD    = [0.52, 0.35, 0.20];
const HZ4_WALNUT  = [0.25, 0.16, 0.11];
const HZ4_WATER   = [0.16, 0.45, 0.58];
const HZ4_LEAF1   = [0.23, 0.45, 0.21];
const HZ4_LEAF2   = [0.30, 0.54, 0.25];
const HZ4_TURF    = [0.24, 0.48, 0.22];
const HZ4_M2_BLUE = [0.16, 0.46, 0.78];
const HZ4_WHITE   = [0.88, 0.87, 0.84];
const HZ4_ROSE_B  = [0.24, 0.42, 0.68];
const HZ4_BRONZE  = [0.34, 0.29, 0.21];
const HZ4_MOSS    = [0.28, 0.34, 0.28];
const HZ4_RIVER_S = [0.38, 0.37, 0.34];

function HZ4_makeBuilder(demAt) {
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
      quad(P(a0,b0,c0), P(a1,b0,c0), P(a1,b0,c1), P(a0,b0,c1), side);
      quad(P(a1,b1,c0), P(a0,b1,c0), P(a0,b1,c1), P(a1,b1,c1), side);
      quad(P(a0,b1,c0), P(a0,b0,c0), P(a0,b0,c1), P(a0,b1,c1), side);
      quad(P(a1,b0,c0), P(a1,b1,c0), P(a1,b1,c1), P(a1,b0,c1), side);
      quad(P(a0,b0,c1), P(a1,b0,c1), P(a1,b1,c1), P(a0,b1,c1), top || side);
    };
    const placeBox = (u0, u1, v0, v1, h0, h1, side, top, step = 10) => {
      const a0 = Math.min(u0, u1), a1 = Math.max(u0, u1);
      const c0 = Math.min(v0, v1), c1 = Math.max(v0, v1);
      const nu = Math.max(1, Math.ceil((a1 - a0) / step));
      const nv = Math.max(1, Math.ceil((c1 - c0) / step));
      for (let i = 0; i < nu; i++) {
        const ua = a0 + (a1 - a0) * (i / nu), ub = a0 + (a1 - a0) * ((i + 1) / nu);
        for (let j = 0; j < nv; j++) {
          const va = c0 + (c1 - c0) * (j / nv), vb = c0 + (c1 - c0) * ((j + 1) / nv);
          const d00 = bdg(ua, va), d10 = bdg(ub, va), d11 = bdg(ub, vb), d01 = bdg(ua, vb);
          quad(P(ua,va,d00+h1), P(ub,va,d10+h1), P(ub,vb,d11+h1), P(ua,vb,d01+h1), top || side);
          if (j === 0)      quad(P(ua,va,d00+h0), P(ub,va,d10+h0), P(ub,va,d10+h1), P(ua,va,d00+h1), side);
          if (j === nv - 1) quad(P(ub,vb,d11+h0), P(ua,vb,d01+h0), P(ua,vb,d01+h1), P(ub,vb,d11+h1), side);
          if (i === 0)      quad(P(ua,vb,d01+h0), P(ua,va,d00+h0), P(ua,va,d00+h1), P(ua,vb,d01+h1), side);
          if (i === nu - 1) quad(P(ub,va,d10+h0), P(ub,vb,d11+h0), P(ub,vb,d11+h1), P(ub,va,d10+h1), side);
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
    const dome = (cu, cv, r, wBase, h, segs, rings, col, onion = false) => {
      for (let j = 0; j < rings; j++) {
        const f0 = j / rings, f1 = (j + 1) / rings;
        const a0 = f0 * Math.PI * 0.5, a1 = f1 * Math.PI * 0.5;
        const r0 = onion ? r * Math.sin(f0 * Math.PI * 0.85 + 0.35) * 1.15 : r * Math.cos(a0);
        const r1 = onion ? (j === rings - 1 ? 0.02 : r * Math.sin(f1 * Math.PI * 0.85 + 0.35) * 1.15) : r * Math.cos(a1);
        const z0 = wBase + (onion ? f0 * h : Math.sin(a0) * h);
        const z1 = wBase + (onion ? f1 * h : Math.sin(a1) * h);
        for (let i = 0; i < segs; i++) {
          const t0 = (i / segs) * Math.PI * 2, t1 = ((i + 1) / segs) * Math.PI * 2;
          const p00 = P(cu + Math.cos(t0) * r0, cv + Math.sin(t0) * r0, z0);
          const p10 = P(cu + Math.cos(t1) * r0, cv + Math.sin(t1) * r0, z0);
          const p11 = P(cu + Math.cos(t1) * r1, cv + Math.sin(t1) * r1, z1);
          const p01 = P(cu + Math.cos(t0) * r1, cv + Math.sin(t0) * r1, z1);
          quad(p00, p10, p11, p01, col);
        }
      }
    };
    const beam = (p0, p1, halfW, col) => {
      const du = p1[0] - p0[0], dv = p1[1] - p0[1], dw = p1[2] - p0[2];
      const len = Math.hypot(du, dv, dw) || 1;
      // Perpendicular in u-v or w
      let nu = -dv, nv = du, nw = 0;
      if (Math.hypot(nu, nv) < 1e-4) { nu = 1; nv = 0; nw = 0; }
      const nl = Math.hypot(nu, nv, nw) || 1;
      nu = (nu / nl) * halfW; nv = (nv / nl) * halfW; nw = (nw / nl) * halfW;
      const bu = (dv * nw - dw * nv) / len * halfW;
      const bv = (dw * nu - du * nw) / len * halfW;
      const bw = (du * nv - dv * nu) / len * halfW;
      const a0 = P(p0[0] - nu, p0[1] - nv, p0[2] - nw);
      const a1 = P(p0[0] + nu, p0[1] + nv, p0[2] + nw);
      const b1 = P(p1[0] + nu, p1[1] + nv, p1[2] + nw);
      const b0 = P(p1[0] - nu, p1[1] - nv, p1[2] - nw);
      quad(a0, a1, b1, b0, col);
      const c0 = P(p0[0] - bu, p0[1] - bv, p0[2] - bw);
      const c1 = P(p0[0] + bu, p0[1] + bv, p0[2] + bw);
      const d1 = P(p1[0] + bu, p1[1] + bv, p1[2] + bw);
      const d0 = P(p1[0] - bu, p1[1] - bv, p1[2] - bw);
      quad(c0, c1, d1, d0, col);
    };
    const HZ_SP = [1, 2, 9, 3, 6];
    const tree = (tu, tv, h = 7.5) => {
      const tg = bdg(tu, tv);
      const wp = P(tu, tv, tg);
      if (!isFinite(wp[1])) return;
      const sp = HZ_SP[Math.abs(Math.floor(wp[0] * 13 + wp[2] * 7)) % HZ_SP.length];
      trees.push([wp[0], wp[1], wp[2], sp, Math.max(6.5, h * 1.12), Math.max(4.5, h * 0.68)]);
    };
    return { P, bdg, box, placeBox, cyl, dome, beam, tree };
  };

  return { V, C, I, tri, quad, frame, setDestruct, trees };
}

// --------------------------------------------------------------------------
// 1. ASTORIA (E=21570, N=4204): Hotel Astoria + Corner Canopy + M2 Metro
// --------------------------------------------------------------------------
function HZ4_buildAstoria(B) {
  // Kossuth Lajos u. runs ~0.27 rad (ENE), Múzeum krt. perpendicular (SSE)
  const F = B.frame(21570, 4204, 0.27);
  if (!F) return;
  const { box, placeBox, cyl, dome, tree } = F;

  // Paved corner plaza & intersection crosswalks
  placeBox(-18, 46, -34, 24, -0.18, 0.14, HZ4_ASPH, HZ4_ASPH, 12);
  placeBox(16, 48, -32, -2, -0.10, 0.22, HZ4_PAVE_D, HZ4_PAVE, 10);
  // Zebra crosswalks across Kossuth Lajos u. & Múzeum krt.
  for (let k = 0; k < 6; k++) {
    const zv = 2.0 + k * 2.5;
    placeBox(8.0, 11.4, zv, zv + 1.0, 0.14, 0.17, HZ4_WHITE, HZ4_WHITE, 6);
  }
  for (let k = 0; k < 5; k++) {
    const zu = -6.0 + k * 2.5;
    placeBox(zu, zu + 1.0, -3.5, -0.3, 0.14, 0.17, HZ4_WHITE, HZ4_WHITE, 6);
  }

  // Historic Danubius Hotel Astoria (SE corner: u ∈ [24, 68], v ∈ [-38, -6])
  const u0 = 24.0, u1 = 68.0, v0 = -38.0, v1 = -6.0;
  const hg = F.bdg(44, -22);
  // Main 5-story fin-de-siècle stone mass
  box(u0 + 2.5, u1, v0, v1, hg - 0.2, hg + 22.8, HZ4_CREAM, HZ4_STONE_D);
  // Chamfered/curved corner rotunda facing intersection (u ≈ 24..30, v ≈ -12..-6)
  cyl(u0 + 4.5, v1 - 4.5, 5.2, hg - 0.2, hg + 23.2, 12, HZ4_CREAM, HZ4_STONE_D);
  // Corner mansard cupola dome + finial
  dome(u0 + 4.5, v1 - 4.5, 4.8, hg + 23.2, 5.6, 12, 5, HZ4_SLATE, false);
  cyl(u0 + 4.5, v1 - 4.5, 0.25, hg + 28.6, hg + 31.2, 6, HZ4_COPPER, HZ4_GOLD);

  // Rusticated ground floor & classical stringcourse cornices
  box(u0 + 2.3, u1 + 0.3, v0 - 0.2, v1 + 0.3, hg - 0.2, hg + 0.85, HZ4_STONE_D, HZ4_STONE);
  box(u0 + 2.2, u1 + 0.4, v0 - 0.3, v1 + 0.4, hg + 4.8, hg + 5.35, HZ4_STONE, HZ4_STONE_D);
  box(u0 + 2.1, u1 + 0.5, v0 - 0.4, v1 + 0.5, hg + 22.4, hg + 23.4, HZ4_STONE, HZ4_STONE_D);
  // Slate mansard roof
  box(u0 + 3.8, u1 - 1.0, v0 + 1.0, v1 - 1.0, hg + 23.4, hg + 26.5, HZ4_SLATE, HZ4_COPPER);

  // Curved corner entrance canopy (wrought-iron & glass) + Astoria Café glow
  cyl(u0 + 4.5, v1 - 4.5, 7.6, hg + 3.8, hg + 4.15, 12, HZ4_IRON, HZ4_GLASS_L);
  cyl(u0 + 4.5, v1 - 4.5, 5.35, hg + 0.85, hg + 4.4, 12, HZ4_GLOW, HZ4_GLOW);

  // Lively 3D recessed ground-floor cafés/shops & upper balconies along Kossuth Lajos u. (v = v1)
  const nBaysU = 7;
  for (let i = 0; i < nBaysU; i++) {
    const bu0 = u0 + 8.5 + i * 5.4;
    const bu1 = bu0 + 3.8;
    // Recessed ground-floor café/shopfront with warm interior glow & awning
    box(bu0, bu1, v1 - 0.6, v1 + 0.08, hg + 0.85, hg + 4.3, HZ4_GLOW, HZ4_GLOW);
    box(bu0 - 0.1, bu1 + 0.1, v1 + 0.05, v1 + 1.35, hg + 3.45, hg + 3.75, HZ4_TERR, HZ4_TERR);
    // Upper 4 floors rhythmic windows + wrought-iron balconies on floors 2 & 3
    for (let fl = 0; fl < 4; fl++) {
      const wz = hg + 6.4 + fl * 3.8;
      box(bu0 + 0.4, bu1 - 0.4, v1 - 0.05, v1 + 0.18, wz, wz + 2.4, HZ4_GLASS, HZ4_GLASS);
      if (fl === 0 || fl === 2) {
        box(bu0 + 0.1, bu1 - 0.1, v1 + 0.1, v1 + 0.95, wz - 0.25, wz - 0.05, HZ4_STONE_D, HZ4_STONE);
        box(bu0 + 0.1, bu1 - 0.1, v1 + 0.85, v1 + 0.96, wz - 0.05, wz + 0.75, HZ4_IRON, HZ4_IRON);
      }
    }
  }
  // Múzeum körút west-facing facade bays (u = u0)
  for (let j = 0; j < 4; j++) {
    const bv0 = v0 + 3.0 + j * 6.2;
    const bv1 = bv0 + 4.0;
    box(u0 + 2.3, u0 + 2.65, bv0, bv1, hg + 0.85, hg + 4.3, HZ4_GLOW, HZ4_GLOW);
    box(u0 + 1.2, u0 + 2.55, bv0 - 0.1, bv1 + 0.1, hg + 3.45, hg + 3.75, HZ4_TERR, HZ4_TERR);
    for (let fl = 0; fl < 4; fl++) {
      const wz = hg + 6.4 + fl * 3.8;
      box(u0 + 2.35, u0 + 2.6, bv0 + 0.4, bv1 - 0.4, wz, wz + 2.4, HZ4_GLASS, HZ4_GLASS);
    }
  }
  // Outdoor café terrace tables & parasols on corner plaza
  for (const [cu, cv] of [[19.5, -7.5], [19.5, -13.0], [22.0, -3.5]]) {
    const cg = F.bdg(cu, cv);
    cyl(cu, cv, 0.55, cg + 0.22, cg + 0.95, 6, HZ4_WOOD, HZ4_WHITE);
    cyl(cu, cv, 0.08, cg + 0.95, cg + 2.55, 5, HZ4_IRON, HZ4_IRON);
    dome(cu, cv, 1.55, cg + 2.35, 0.55, 8, 2, HZ4_CREAM, false);
  }

  // M2 Metro Entrance Pavilion on corner plaza (u ∈ [14, 21], v ∈ [4, 10])
  {
    const mg = F.bdg(17.5, 7.0);
    box(14.0, 21.0, 4.0, 9.8, mg + 0.14, mg + 0.45, HZ4_PAVE_D, HZ4_PAVE);
    for (const pu of [14.3, 17.5, 20.7]) {
      for (const pv of [4.2, 9.6]) {
        box(pu - 0.10, pu + 0.10, pv - 0.10, pv + 0.10, mg + 0.45, mg + 3.35, HZ4_IRON, HZ4_IRON);
      }
    }
    box(13.8, 21.2, 3.8, 10.0, mg + 3.35, mg + 3.55, HZ4_IRON, HZ4_GLASS_L);
    // Blue M2 metro pylon
    box(13.2, 13.9, 3.8, 4.5, mg + 0.14, mg + 4.4, HZ4_IRON, HZ4_M2_BLUE);
    box(13.15, 13.95, 3.75, 4.55, mg + 3.5, mg + 4.2, HZ4_M2_BLUE, HZ4_M2_BLUE);
  }
  tree(19.0, -24.0, 7.8);
  tree(44.0, -2.5, 7.2);
}

// --------------------------------------------------------------------------
// 2. DEÁK FERENC TÉR – ERZSÉBET TÉR (ÓRIÁSKERÉK, AKVÁRIUM) – VÖRÖSMARTY TÉR
// --------------------------------------------------------------------------
function HZ4_buildDeakErzsebet(B) {
  // A) Budapest Eye (Óriáskerék) at (20962.8, 4634.9) — pure white lattice & gondolas
  {
    const F = B.frame(20962.8, 4634.9, 0.35);
    if (F) {
      const { P, box, cyl, beam, placeBox } = F;
      const EYE_W = [0.95, 0.95, 0.96], EYE_S = [0.89, 0.91, 0.93];
      const EYE_GLS = [0.68, 0.80, 0.88], EYE_DECK = [0.76, 0.74, 0.70];
      // Boarding deck & ticket kiosk
      placeBox(-14, 14, -10, 10, -0.15, 0.45, HZ4_PAVE_D, EYE_DECK, 8);
      box(-12.5, 12.5, -6.0, 6.0, 0.45, 1.45, EYE_S, HZ4_WOOD);
      box(-11.5, -7.0, 4.0, 6.8, 1.45, 4.2, EYE_W, HZ4_GLOW);

      // Dual A-frame white steel support legs (wheel spins in u-w plane, v = ±4.2)
      const hubW = 34.5, R = 27.5;
      for (const sv of [-4.2, 4.2]) {
        beam([-11.0, sv, 1.4], [0, sv, hubW], 0.46, EYE_W);
        beam([ 11.0, sv, 1.4], [0, sv, hubW], 0.46, EYE_W);
      }
      // Central axle hub
      for (let i = 0; i < 12; i++) {
        const a0 = (i / 12) * Math.PI * 2, a1 = ((i + 1) / 12) * Math.PI * 2;
        const rH = 1.6;
        B.quad(
          P(Math.cos(a0) * rH, -4.5, hubW + Math.sin(a0) * rH),
          P(Math.cos(a1) * rH, -4.5, hubW + Math.sin(a1) * rH),
          P(Math.cos(a1) * rH,  4.5, hubW + Math.sin(a1) * rH),
          P(Math.cos(a0) * rH,  4.5, hubW + Math.sin(a0) * rH),
          EYE_W
        );
      }

      // Open pure-white lattice double rim + radial spokes + 24 white passenger gondolas
      const N = 24;
      const rIn = R - 1.8;
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        for (const rv of [-2.1, 2.1]) {
          beam([c0 * R, rv, hubW + s0 * R], [c1 * R, rv, hubW + s1 * R], 0.22, EYE_W);
          beam([c0 * rIn, rv, hubW + s0 * rIn], [c1 * rIn, rv, hubW + s1 * rIn], 0.16, EYE_S);
          beam([0, rv * 1.4, hubW], [c0 * R, rv, hubW + s0 * R], 0.11, EYE_W);
          beam([c0 * rIn, rv, hubW + s0 * rIn], [c1 * R, rv, hubW + s1 * R], 0.10, EYE_S);
        }
        const gu = c0 * R, gw = hubW + s0 * R;
        beam([gu, -2.1, gw], [gu, 2.1, gw], 0.12, EYE_S);
        box(gu - 0.95, gu + 0.95, -1.05, 1.05, gw - 2.35, gw - 0.35, EYE_GLS, EYE_W);
        box(gu - 0.85, gu + 0.85, -0.95, 0.95, gw - 2.15, gw - 1.25, EYE_W, EYE_W);
      }
      cyl(0, 0, 0.2, 0.45, 0.46, 6, EYE_W, EYE_W);
    }
  }

  // B) Akvárium Klub sunken pool/steps, amphitheater terraces & dense Erzsébet tér parklands at (21045, 4636)
  {
    const F = B.frame(21045, 4636, 0.25);
    if (F) {
      const { box, placeBox, cyl, dome, tree } = F;
      const AKV_POOL = [0.18, 0.58, 0.66], AKV_SAND = [0.83, 0.77, 0.64], AKV_WOOD = [0.64, 0.47, 0.29];
      const AKV_GRASS = [0.22, 0.47, 0.20];
      const bench = (bu, bv, rot = false) => {
        const bg = F.bdg(bu, bv);
        if (rot) {
          box(bu - 0.35, bu + 0.35, bv - 1.6, bv + 1.6, bg + 0.22, bg + 0.66, HZ4_IRON, AKV_WOOD);
          box(bu - 0.34, bu - 0.22, bv - 1.6, bv + 1.6, bg + 0.66, bg + 1.05, AKV_WOOD, AKV_WOOD);
        } else {
          box(bu - 1.6, bu + 1.6, bv - 0.35, bv + 0.35, bg + 0.22, bg + 0.66, HZ4_IRON, AKV_WOOD);
          box(bu - 1.6, bu + 1.6, bv + 0.22, bv + 0.34, bg + 0.66, bg + 1.05, AKV_WOOD, AKV_WOOD);
        }
      };
      const lantern = (lu, lv) => {
        const lg = F.bdg(lu, lv);
        cyl(lu, lv, 0.14, lg + 0.22, lg + 0.95, 6, HZ4_IRON, HZ4_IRON);
        cyl(lu, lv, 0.07, lg + 0.95, lg + 3.85, 6, HZ4_IRON, HZ4_IRON);
        box(lu - 0.22, lu + 0.22, lv - 0.22, lv + 0.22, lg + 3.85, lg + 4.35, HZ4_GLOW, HZ4_IRON);
      };
      const planter = (pu, pv, rw = 3.2, rl = 3.2, withTree = true, th = 8.0) => {
        const pg = F.bdg(pu, pv);
        box(pu - rw, pu + rw, pv - rl, pv + rl, pg + 0.16, pg + 0.62, HZ4_STONE_D, HZ4_STONE);
        box(pu - rw + 0.3, pu + rw - 0.3, pv - rl + 0.3, pv + rl - 0.3, pg + 0.62, pg + 0.72, AKV_GRASS, AKV_GRASS);
        if (withTree) tree(pu, pv, th);
      };

      // Main Erzsébet tér warm limestone-granite promenade deck
      placeBox(-58, 58, -38, 38, -0.15, 0.22, HZ4_PAVE_D, AKV_SAND, 12);

      // Green perimeter Erzsébet tér park lawns with square underground club skylights
      for (const [lu0, lu1, lv0, lv1] of [
        [-64, -27, -37, -14], [-64, -27, 15, 37],
        [29, 58, -37, -14], [29, 58, 15, 37],
        [-25, 27, -37, -21], [-25, 27, 21, 37]
      ]) {
        placeBox(lu0, lu1, lv0, lv1, 0.20, 0.42, HZ4_STONE_D, AKV_GRASS, 10);
      }
      // Sunken glass skylights framing the lawn wings above Akvárium Klub
      for (const [su, sv] of [[-23, -10], [-23, 0], [-23, 10], [23, -10], [23, 10]]) {
        box(su - 1.9, su + 1.9, sv - 1.9, sv + 1.9, 1.32, 1.56, HZ4_IRON, HZ4_GLASS_L);
      }

      // Diagonal & curved paved pedestrian promenades radiating toward Budapest Eye (-u), Deák (+u), & József Attila u. (+v)
      for (let i = 0; i < 14; i++) {
        const t = i / 13;
        const cu = -68 + t * 136;
        const cv = -28 + Math.sin(t * Math.PI) * 14;
        placeBox(cu - 5.2, cu + 5.2, cv - 3.4, cv + 3.4, -0.12, 0.44, HZ4_PAVE_D, AKV_SAND, 8);
        const du = -54 + t * 108;
        const dv = 34 - t * 62;
        placeBox(du - 3.8, du + 3.8, dv - 3.0, dv + 3.0, -0.12, 0.44, HZ4_PAVE_D, AKV_SAND, 8);
      }

      // Stepped Akvárium Klub amphitheater limestone & timber terraces (Napozó Terasz)
      for (let st = 0; st < 5; st++) {
        const d = st * 1.45;
        const w0 = 0.22 + st * 0.28;
        const w1 = w0 + 0.28;
        box(-18 - d, 18 + d, -11 - d, 11 + d, w0, w1, HZ4_STONE_D, st % 2 === 0 ? AKV_SAND : AKV_WOOD);
      }
      box(-22.5, 16.5, -18.5, -13.5, 1.35, 1.52, AKV_WOOD, AKV_WOOD);
      box(-24.5, -19.5, -13.5, 12.5, 1.35, 1.52, AKV_WOOD, AKV_WOOD);

      // Sunlit turquoise reflecting pool + recessed skylight glazing panels
      box(-16.5, 16.5, -9.5, 9.5, 0.22, 1.32, AKV_POOL, AKV_POOL);
      for (let gx = -13; gx <= 13; gx += 6.5) {
        box(gx - 2.3, gx + 2.3, -6.0, 6.0, 1.30, 1.36, HZ4_GLASS_L, HZ4_GLOW);
      }

      // Akvárium glass entrance pavilion & bar canopy on east terrace
      box(19.0, 28.5, -8.5, 8.5, 0.22, 4.1, HZ4_GLASS, HZ4_STEEL);
      box(18.5, 29.0, -9.0, 9.0, 4.1, 4.45, HZ4_IRON, HZ4_STEEL);
      box(20.0, 27.5, -7.5, 7.5, 0.22, 1.1, HZ4_GLOW, HZ4_GLOW);

      // Timber-and-steel Pergolas & Café Kiosks along north & west promenade
      for (const [ku, kv] of [[-34, 18], [26, 20]]) {
        const kg = F.bdg(ku, kv);
        box(ku - 3.8, ku + 3.8, kv - 2.2, kv + 2.2, kg + 0.42, kg + 3.2, HZ4_SLATE, AKV_WOOD);
        box(ku - 3.4, ku + 3.4, kv - 2.35, kv - 2.15, kg + 1.1, kg + 2.5, HZ4_GLOW, HZ4_GLOW);
        for (const pu of [ku - 7.5, ku - 4.2, ku + 4.2, ku + 7.5]) {
          for (const pv of [kv - 3.8, kv + 3.8]) {
            box(pu - 0.12, pu + 0.12, pv - 0.12, pv + 0.12, kg + 0.42, kg + 3.45, HZ4_IRON, HZ4_IRON);
          }
        }
        for (let su = ku - 7.8; su <= ku + 7.8; su += 1.3) {
          box(su - 0.12, su + 0.12, kv - 4.1, kv + 4.1, kg + 3.35, kg + 3.55, AKV_WOOD, AKV_WOOD);
        }
      }
      for (const [tu, tv] of [[-16, -16], [-8, -16], [0, -16], [8, -16], [-34, 12], [-28, 12], [24, 14], [30, 14]]) {
        const tg = F.bdg(tu, tv);
        cyl(tu, tv, 0.55, tg + 0.42, tg + 0.95, 6, AKV_WOOD, HZ4_WHITE);
        cyl(tu, tv, 0.07, tg + 0.95, tg + 2.45, 5, HZ4_IRON, HZ4_IRON);
        dome(tu, tv, 1.45, tg + 2.25, 0.5, 8, 2, HZ4_CREAM, false);
      }

      // Park benches & Budapest street lanterns
      for (const bu of [-42, -30, -18, -6, 6, 18, 30, 42]) {
        bench(bu, 25.0, false);
        bench(bu, -25.0, false);
        if (Math.abs(bu) % 24 === 6 || Math.abs(bu) === 42) {
          lantern(bu, 23.6);
          lantern(bu, -23.6);
        }
      }
      for (const bv of [-16, -4, 8]) {
        bench(-44, bv, true);
        bench(44, bv, true);
      }
      lantern(-28, 0);
      lantern(34, 0);

      // Raised stone planters & dense lush Erzsébet tér park canopy trees (matching ground-truth aerial foliage)
      const erzsTrees = [
        // West parkland & promenade framing around Budapest Eye
        [-60, -32, 9.2], [-52, -24, 8.6], [-44, -33, 9.4], [-34, -29, 8.8], [-28, -22, 8.0],
        [-58, -16, 9.0], [-48, -17, 8.2], [-38, -22, 8.9], [-60, 18, 9.2], [-50, 22, 8.6],
        [-58, 31, 9.6], [-46, 32, 9.0], [-34, 31, 9.2], [-40, 26, 8.4], [-29, 24, 8.0],
        [-70, -18, 9.8], [-68, 8, 10.2], [-72, 26, 9.6], [-66, 44, 10.0],
        // South lush border trees
        [-22, -33, 9.0], [-11, -31, 8.4], [0, -33, 9.2], [11, -31, 8.6], [22, -33, 9.0],
        [-16, -24, 8.0], [16, -24, 8.0],
        // North lush border trees & outer Erzsébet tér grove toward József Attila u.
        [-22, 33, 9.2], [-11, 30, 8.6], [0, 33, 9.4], [11, 30, 8.8], [22, 33, 9.0],
        [-16, 23, 8.1], [16, 23, 8.2],
        [-56, 46, 10.6], [-42, 48, 11.2], [-28, 45, 10.4], [-14, 49, 11.0], [0, 46, 10.5], [14, 49, 10.8], [28, 46, 10.2], [42, 44, 9.8],
        [-52, 62, 11.4], [-36, 64, 10.8], [-20, 61, 11.6], [-4, 65, 10.9], [12, 62, 11.2], [28, 60, 10.4],
        [-46, 78, 10.8], [-28, 80, 11.4], [-10, 77, 10.6], [8, 79, 10.2],
        // East groves & promenade toward Deák tér
        [33, -32, 9.0], [42, -26, 8.4], [50, -32, 9.4], [54, -20, 8.8], [38, -19, 8.2],
        [33, 32, 9.2], [42, 26, 8.6], [50, 32, 9.4], [54, 18, 8.8], [38, 19, 8.1],
        [32, -8, 8.2], [36, 6, 8.4], [52, -4, 9.0], [64, 12, 9.8], [66, -14, 9.5], [62, 30, 10.0]
      ];
      for (const [pu, pv, th] of erzsTrees) {
        if (Math.abs(pu) > 27 && Math.abs(pv) > 25 && (Math.abs(pu) === 48 || Math.abs(pu) === 32)) {
          planter(pu, pv, 2.7, 2.7, true, th);
        } else {
          tree(pu, pv, th);
        }
      }
    }
  }

  // C) Deák Ferenc tér M1/M2/M3 Metro Hub, Pavilion & Városháza Park at (21127, 4604)
  {
    const F = B.frame(21127, 4604, 0.27);
    if (F) {
      const { box, placeBox, cyl, tree } = F;
      placeBox(-34, 34, -32, 30, -0.15, 0.20, HZ4_PAVE_D, HZ4_PAVE, 12);
      placeBox(-36, 36, -3.5, 3.5, -0.10, 0.22, HZ4_STONE_D, HZ4_STONE, 10);
      placeBox(-3.5, 3.5, -32, 30, -0.10, 0.22, HZ4_STONE_D, HZ4_STONE, 10);

      // Central M1/M2/M3 glass-and-steel metro entrance canopy & stairwell balustrade
      box(-11.5, 11.5, -5.8, 5.8, 0.20, 0.65, HZ4_STONE_D, HZ4_PAVE);
      box(-9.5, 9.5, -3.8, 3.8, 0.22, 0.68, HZ4_SLATE, HZ4_GLOW);
      for (const pu of [-11.0, -3.7, 3.7, 11.0]) {
        for (const pv of [-5.4, 5.4]) {
          box(pu - 0.14, pu + 0.14, pv - 0.14, pv + 0.14, 0.65, 4.10, HZ4_IRON, HZ4_IRON);
        }
      }
      box(-12.0, 12.0, -6.2, 6.2, 4.10, 4.38, HZ4_IRON, HZ4_GLASS_L);
      box(-13.4, -12.4, -5.8, -4.8, 0.20, 5.6, HZ4_IRON, HZ4_IRON);
      box(-13.45, -12.35, -5.85, -4.75, 3.8, 4.35, HZ4_GOLD, HZ4_GOLD);
      box(-13.45, -12.35, -5.85, -4.75, 4.4, 4.95, HZ4_TERR, HZ4_TERR);
      box(-13.45, -12.35, -5.85, -4.75, 5.0, 5.55, HZ4_M2_BLUE, HZ4_M2_BLUE);

      box(16.0, 22.0, 9.0, 13.5, 0.20, 3.1, HZ4_SLATE, HZ4_CREAM);
      box(15.9, 22.1, 8.8, 9.1, 1.0, 2.3, HZ4_GLOW, HZ4_GLOW);
      for (const bu of [-22, -14, 14, 22]) {
        box(bu - 1.5, bu + 1.5, 11.0, 11.7, 0.20, 0.65, HZ4_IRON, HZ4_WOOD);
        cyl(bu, 12.6, 0.08, 0.20, 3.8, 6, HZ4_IRON, HZ4_IRON);
        box(bu - 0.2, bu + 0.2, 12.4, 12.8, 3.8, 4.25, HZ4_GLOW, HZ4_IRON);
      }

      // Circular Deák tér limestone fountain & water jets on SE quadrant (10.5, -13.5)
      {
        const fu = 10.5, fv = -13.5, fg = F.bdg(fu, fv);
        cyl(fu, fv, 4.6, fg + 0.18, fg + 0.62, 16, HZ4_STONE_D, HZ4_STONE);
        cyl(fu, fv, 4.0, fg + 0.20, fg + 0.56, 16, HZ4_WATER, HZ4_WATER);
        cyl(fu, fv, 0.55, fg + 0.54, fg + 1.05, 8, HZ4_STONE_D, HZ4_STONE);
        for (const [ju, jv, jh] of [[0, 0, 2.3], [-1.7, 0, 1.5], [1.7, 0, 1.5], [0, -1.7, 1.5], [0, 1.7, 1.5]]) {
          box(fu + ju - 0.11, fu + ju + 0.11, fv + jv - 0.11, fv + jv + 0.11, fg + 0.54, fg + jh, HZ4_GLASS_L, HZ4_WHITE);
        }
        for (const bv of [-19.4, -7.6]) {
          const bg = F.bdg(fu, bv);
          box(fu - 1.6, fu + 1.6, bv - 0.35, bv + 0.35, bg + 0.18, bg + 0.62, HZ4_IRON, HZ4_WOOD);
        }
      }

      // Second glass-and-steel BKK Info & Café Pavilion + terrace parasols (-19, -12.5)
      {
        const pg = F.bdg(-19.0, -12.5);
        box(-23.0, -15.0, -16.0, -9.0, pg + 0.20, pg + 3.45, HZ4_GLASS_L, HZ4_STEEL);
        box(-23.4, -14.6, -16.4, -8.6, pg + 3.45, pg + 3.72, HZ4_IRON, HZ4_SLATE);
        box(-22.4, -15.6, -15.4, -9.6, pg + 0.22, pg + 1.15, HZ4_GLOW, HZ4_GLOW);
        for (const [tu, tv] of [[-12.0, -10.5], [-12.0, -15.5], [-18.5, -19.2]]) {
          const tg = F.bdg(tu, tv);
          cyl(tu, tv, 0.48, tg + 0.20, tg + 0.92, 6, HZ4_WOOD, HZ4_WHITE);
          cyl(tu, tv, 0.06, tg + 0.92, tg + 2.38, 5, HZ4_IRON, HZ4_IRON);
          F.dome(tu, tv, 1.38, tg + 2.18, 0.48, 8, 2, HZ4_TERR, false);
        }
      }

      // 4 raised limestone floral planters framing the Deák cross-axis
      for (const [pu, pv] of [[-19.5, 5.2], [19.5, 5.2], [-6.5, -19.5], [22.0, -7.5]]) {
        const pg = F.bdg(pu, pv);
        box(pu - 2.2, pu + 2.2, pv - 2.2, pv + 2.2, pg + 0.18, pg + 0.62, HZ4_STONE_D, HZ4_STONE);
        box(pu - 1.9, pu + 1.9, pv - 1.9, pv + 1.9, pg + 0.62, pg + 0.74, HZ4_TURF, HZ4_TERR);
      }

      // Expanded Városháza Park green lawns, limestone border & dense parkland grove (26 trees)
      placeBox(-38, 32, -46, -24, 0.16, 0.52, HZ4_STONE_D, HZ4_TURF, 12);
      placeBox(-39, -24, -24, 18, 0.16, 0.48, HZ4_STONE_D, HZ4_TURF, 10);
      box(-38.2, 32.2, -24.3, -23.8, 0.20, 0.85, HZ4_STONE_D, HZ4_STONE);
      box(-38.0, 32.0, -24.1, -24.0, 0.85, 1.35, HZ4_IRON, HZ4_IRON);
      for (const [tu, tv, th] of [
        [-34, -41, 8.8], [-23, -40, 8.2], [-12, -42, 8.6], [0, -40, 8.4], [12, -41, 8.8], [24, -40, 8.0],
        [-32, -32, 8.0], [-20, -33, 8.4], [-8, -32, 7.8], [4, -33, 8.6], [16, -32, 8.2], [28, -33, 7.8],
        [-26, -27, 8.0], [-13, -27, 8.2], [0, -27, 8.0], [13, -27, 8.0], [25, -27, 7.8],
        [-35, -16, 8.2], [-34, -4, 7.8], [-35, 8, 8.4], [-29, 14, 7.6],
        [-22, 18, 7.8], [-12, 22, 7.6], [12, 22, 7.8], [26, -15, 7.6], [28, 16, 8.0]
      ]) {
        tree(tu, tv, th);
      }
    }
  }

  // D) Vörösmarty tér Focal Plaza & Vörösmarty Monument at (20888, 4538)
  {
    const F = B.frame(20888, 4538, 0.22);
    if (F) {
      const { box, placeBox, cyl, tree } = F;
      placeBox(-26, 26, -22, 22, -0.15, 0.22, HZ4_PAVE_D, HZ4_PAVE, 12);
      // Stepped marble monument pedestal & Vörösmarty statue silhouette
      box(-4.2, 4.2, -4.2, 4.2, 0.22, 0.85, HZ4_STONE_D, HZ4_STONE);
      box(-2.8, 2.8, -2.8, 2.8, 0.85, 2.25, HZ4_STONE, HZ4_WHITE);
      box(-1.6, 1.6, -1.6, 1.6, 2.25, 4.60, HZ4_WHITE, HZ4_STONE);
      cyl(0, 0, 0.95, 4.60, 6.80, 8, HZ4_WHITE, HZ4_WHITE);
      // Café Gerbeaud terrace canopies on north edge
      for (const tu of [-14, -5, 5, 14]) {
        box(tu - 3.6, tu + 3.6, 14.0, 19.5, 0.22, 0.36, HZ4_WOOD, HZ4_WOOD);
        box(tu - 3.4, tu + 3.4, 14.2, 19.3, 3.1, 3.35, HZ4_CREAM, HZ4_CREAM);
      }
      tree(-20, -14, 7.4);
      tree(20, -14, 7.6);
    }
  }
}

// --------------------------------------------------------------------------
// 3. DOHÁNY UTCAI ZSINAGÓGA (E=21600, N=4382) & MADÁCH IMRE TÉR (E=21330, N=4604)
// --------------------------------------------------------------------------
function HZ4_buildZsinagogaAndMadach(B) {
  // A) Dohány utcai Zsinagóga (Great Synagogue, 1859, Ludwig Förster)
  {
    const F = B.frame(21605.6, 4381.4, 0.27);
    if (F) {
      const { P, box, placeBox, cyl, dome, tree } = F;
      // Forecourt & Herzl Tivadar tér paving
      placeBox(-32, 34, -22, 52, -0.15, 0.20, HZ4_PAVE_D, HZ4_PAVE, 12);

      // Main basilica nave (u ∈ [-24, 24], v ∈ [-14, 14], facing -u toward Dohány u.)
      const u0 = -24.0, u1 = 24.0, v0 = -13.5, v1 = 13.5;
      // Polychrome striped Moorish-revival brickwork bands
      const bands = [
        [0.0, 3.8, HZ4_STONE_D],
        [3.8, 7.6, HZ4_OCHRE],
        [7.6, 9.6, HZ4_TERR],
        [9.6, 13.4, HZ4_OCHRE],
        [13.4, 15.2, HZ4_TERR],
        [15.2, 19.5, HZ4_OCHRE],
        [19.5, 21.0, HZ4_STONE]
      ];
      for (const [w0, w1, col] of bands) {
        box(u0, u1, v0, v1, w0, w1, col, HZ4_SLATE);
      }
      // Pitched nave roof
      for (const [w0, w1, ins, col] of [[21.0, 23.2, 2.2, HZ4_SLATE], [23.2, 25.0, 5.2, HZ4_COPPER]]) {
        box(u0 + 0.8, u1 - 0.8, v0 + ins, v1 - ins, w0, w1, col, col);
      }
      // Side clerestory arched windows
      for (let i = 0; i < 6; i++) {
        const wu = u0 + 5.5 + i * 7.0;
        box(wu - 1.3, wu + 1.3, v0 - 0.15, v0 + 0.1, 6.0, 14.2, HZ4_GLASS, HZ4_GLASS);
        box(wu - 1.3, wu + 1.3, v1 - 0.1, v1 + 0.15, 6.0, 14.2, HZ4_GLASS, HZ4_GLASS);
      }

      // West Facade (-u): Grand triple portal, stained-glass rose window, Ten Commandments gable
      box(u0 - 1.4, u0 + 0.2, -7.2, 7.2, 0.2, 22.8, HZ4_OCHRE, HZ4_STONE);
      // Triple arched entrance portals
      for (const pv of [-4.2, 0.0, 4.2]) {
        box(u0 - 1.65, u0 - 1.15, pv - 1.35, pv + 1.35, 0.2, 5.6, HZ4_WALNUT, HZ4_GOLD);
      }
      // Rose window (octagonal/circular frame + glowing amber/blue stained glass)
      for (let i = 0; i < 12; i++) {
        const a0 = (i / 12) * Math.PI * 2, a1 = ((i + 1) / 12) * Math.PI * 2;
        const rO = 3.8, rI = 2.6, wc = 14.8;
        B.tri(P(u0 - 1.55, 0, wc),
              P(u0 - 1.55, Math.cos(a0) * rI, wc + Math.sin(a0) * rI),
              P(u0 - 1.55, Math.cos(a1) * rI, wc + Math.sin(a1) * rI),
              i % 2 === 0 ? HZ4_GLOW : HZ4_ROSE_B);
        B.quad(P(u0 - 1.52, Math.cos(a0) * rI, wc + Math.sin(a0) * rI),
               P(u0 - 1.52, Math.cos(a0) * rO, wc + Math.sin(a0) * rO),
               P(u0 - 1.52, Math.cos(a1) * rO, wc + Math.sin(a1) * rO),
               P(u0 - 1.52, Math.cos(a1) * rI, wc + Math.sin(a1) * rI),
               HZ4_GOLD);
      }
      // Ten Commandments tablets at gable apex
      box(u0 - 1.6, u0 - 0.8, -1.6, -0.1, 22.8, 25.4, HZ4_WHITE, HZ4_GOLD);
      box(u0 - 1.6, u0 - 0.8,  0.1,  1.6, 22.8, 25.4, HZ4_WHITE, HZ4_GOLD);

      // Twin 43 m Octagonal Moorish Towers with gilded onion domes (v = ±11.2)
      for (const tv of [-11.2, 11.2]) {
        const tu = u0 - 0.6;
        cyl(tu, tv, 4.2, 0.2, 14.0, 8, HZ4_OCHRE, HZ4_STONE);
        cyl(tu, tv, 4.35, 14.0, 15.8, 8, HZ4_TERR, HZ4_STONE);
        cyl(tu, tv, 3.8, 15.8, 28.5, 8, HZ4_OCHRE, HZ4_STONE);
        cyl(tu, tv, 4.0, 28.5, 30.2, 8, HZ4_TERR, HZ4_GOLD);
        cyl(tu, tv, 3.2, 30.2, 35.0, 8, HZ4_STONE, HZ4_GOLD);
        // Onion dome + golden finial
        dome(tu, tv, 3.3, 35.0, 7.2, 10, 6, HZ4_GOLD, true);
        cyl(tu, tv, 0.18, 42.0, 44.5, 6, HZ4_GOLD, HZ4_GOLD);
      }

      // Heroes' Temple & Raoul Wallenberg Memorial Garden (north wing, v ∈ [18, 46])
      box(-14, 18, 28, 44, 0.2, 11.5, HZ4_STONE, HZ4_SLATE);
      dome(2, 36, 5.2, 11.5, 5.5, 10, 5, HZ4_COPPER, false);
      tree(-12, 22, 7.5);
      tree(14, 22, 7.8);
    }
  }

  // B) Madách Imre tér & Madách-házak twin red-brick gateway blocks at (21330, 4604)
  {
    const F = B.frame(21337.8, 4585.0, 0.27);
    if (F) {
      const { box, placeBox, tree } = F;
      // Ceremonial Madách tér plaza paving
      placeBox(-38, 38, -28, 32, -0.15, 0.20, HZ4_PAVE_D, HZ4_PAVE, 12);

      // Twin klinkertégla red-brick modernist blocks flanking central gateway (v ∈ [-24, 22])
      // South-west & North-east wing blocks (u ∈ [-32, -8] and u ∈ [8, 32])
      for (const [bu0, bu1] of [[-32.0, -7.5], [7.5, 32.0]]) {
        // Ground-floor recessed brick arcade / colonnade (0..5.2 m)
        box(bu0 + 2.2, bu1 - 2.2, -14.0, 14.0, 0.2, 5.2, HZ4_GLOW, HZ4_KLINK_D);
        for (let p = 0; p <= 4; p++) {
          const pu = bu0 + (bu1 - bu0) * (p / 4);
          box(pu - 0.75, pu + 0.75, 12.6, 14.4, 0.2, 5.2, HZ4_KLINK_D, HZ4_STONE);
          box(pu - 0.75, pu + 0.75, -14.4, -12.6, 0.2, 5.2, HZ4_KLINK_D, HZ4_STONE);
        }
        // Upper 6 stories in warm klinkertégla red brick
        box(bu0, bu1, -14.4, 14.4, 5.2, 25.4, HZ4_KLINK, HZ4_SLATE);
        // White limestone cornice & roof parapet
        box(bu0 - 0.4, bu1 + 0.4, -14.8, 14.8, 25.2, 26.2, HZ4_STONE, HZ4_SLATE);
        // Rhythmic limestone-framed window grid
        for (let i = 0; i < 4; i++) {
          const wu = bu0 + 2.4 + i * 5.6;
          for (let fl = 0; fl < 5; fl++) {
            const wz = 6.6 + fl * 3.6;
            box(wu, wu + 3.0, 14.2, 14.55, wz, wz + 2.2, HZ4_GLASS, HZ4_WHITE);
            box(wu, wu + 3.0, -14.55, -14.2, wz, wz + 2.2, HZ4_GLASS, HZ4_WHITE);
          }
        }
      }

      // Central Monumental Red-Brick Arch Gateway (Diadalív spanning u ∈ [-7.5, 7.5])
      // Upper bridge mass above the 12.5 m tall ceremonial arch
      box(-7.5, 7.5, -10.5, 10.5, 12.5, 25.4, HZ4_KLINK, HZ4_SLATE);
      box(-7.8, 7.8, -10.9, 10.9, 25.2, 26.2, HZ4_STONE, HZ4_SLATE);
      // Stepped arch soffit shoulders
      box(-7.5, -4.8, -10.5, 10.5, 9.5, 12.5, HZ4_KLINK_D, HZ4_STONE);
      box( 4.8,  7.5, -10.5, 10.5, 9.5, 12.5, HZ4_KLINK_D, HZ4_STONE);
      // Stone keystone & arch trim
      box(-1.2, 1.2, -10.8, 10.8, 12.2, 14.2, HZ4_STONE, HZ4_WHITE);

      // Plaza planters & trees
      tree(-20, 22, 7.4);
      tree(20, 22, 7.6);
    }
  }
}

// --------------------------------------------------------------------------
// 4. ELTE BTK CAMPUS & TREFORT-KERT (E=21705, N=4071, Múzeum körút 4–8)
// --------------------------------------------------------------------------
function HZ4_buildElteBtk(B) {
  const F = B.frame(21705, 4071, 0.27);
  if (!F) return;
  const { box, placeBox, cyl, dome, tree } = F;

  // Courtyard paved paths (central ceremonial axis + cross-walks + circular statue plaza)
  placeBox(-26, 30, -3.0, 3.0, -0.12, 0.18, HZ4_PAVE_D, HZ4_PAVE, 10);
  placeBox(-1.5, 5.5, -24, 24, -0.12, 0.18, HZ4_PAVE_D, HZ4_PAVE, 10);
  // Circular granite plaza around Trefort statue at (2.0, 0.0)
  cyl(2.0, 0.0, 6.4, -0.10, 0.20, 16, HZ4_STONE_D, HZ4_PAVE);

  // Stone arched Múzeum körút gateway at courtyard entrance (u = -22, v = 0)
  // Built as an open portal arch + low flanking fence so pKit street facades remain unobstructed
  {
    const gg = F.bdg(-22.0, 0.0);
    // Twin rusticated limestone gate piers
    for (const pv of [-3.6, 3.6]) {
      box(-23.2, -20.8, pv - 0.95, pv + 0.95, gg + 0.10, gg + 5.6, HZ4_STONE_D, HZ4_STONE);
      box(-23.4, -20.6, pv - 1.10, pv + 1.10, gg + 5.6, gg + 6.1, HZ4_STONE, HZ4_STONE_D);
      cyl(-22.0, pv, 0.45, gg + 6.1, gg + 6.8, 8, HZ4_STONE, HZ4_GOLD);
    }
    // Stone arch lintel & keystone spanning the gateway
    box(-23.0, -21.0, -3.8, 3.8, gg + 5.0, gg + 6.3, HZ4_STONE, HZ4_STONE_D);
    box(-23.15, -20.85, -0.65, 0.65, gg + 4.8, gg + 6.6, HZ4_WHITE, HZ4_STONE);
    // Central wrought-iron gateway lantern
    box(-22.2, -21.8, -0.25, 0.25, gg + 4.2, gg + 4.8, HZ4_GLOW, HZ4_IRON);
    // Open wrought-iron gate leaves folded back against piers
    box(-21.2, -18.8, -3.2, -3.0, gg + 0.25, gg + 3.4, HZ4_IRON, HZ4_IRON);
    box(-21.2, -18.8,  3.0,  3.2, gg + 0.25, gg + 3.4, HZ4_IRON, HZ4_IRON);
    // Low stone-and-iron courtyard boundary plinths flanking the gate
    for (const [v0, v1] of [[-16.0, -4.6], [4.6, 16.0]]) {
      box(-22.4, -21.6, v0, v1, gg + 0.10, gg + 0.85, HZ4_STONE_D, HZ4_STONE);
      box(-22.1, -21.9, v0, v1, gg + 0.85, gg + 2.10, HZ4_IRON, HZ4_IRON);
    }
  }

  // Ágoston Trefort statue & stepped stone pedestal at (2.0, 0.0)
  {
    const sg = F.bdg(2.0, 0.0);
    box(0.0, 4.0, -2.0, 2.0, sg + 0.18, sg + 0.55, HZ4_STONE_D, HZ4_STONE);
    box(0.6, 3.4, -1.4, 1.4, sg + 0.55, sg + 1.05, HZ4_STONE, HZ4_STONE_D);
    box(1.1, 2.9, -0.9, 0.9, sg + 1.05, sg + 3.10, HZ4_STONE, HZ4_WHITE);
    // Bronze-patina full-length statue silhouette
    cyl(2.0, 0.0, 0.42, sg + 3.10, sg + 4.75, 8, HZ4_BRONZE, HZ4_BRONZE);
    cyl(2.0, 0.0, 0.24, sg + 4.75, sg + 5.25, 8, HZ4_BRONZE, HZ4_COPPER);
  }

  // Manicured lawn borders with limestone curbing (4 quadrant parterres)
  for (const [u0, u1, v0, v1] of [
    [-17.5, -3.5, -18.0, -4.5],
    [-17.5, -3.5,   4.5, 18.0],
    [  7.5, 22.0, -18.0, -4.5],
    [  7.5, 22.0,   4.5, 18.0]
  ]) {
    const lg = F.bdg((u0 + u1) * 0.5, (v0 + v1) * 0.5);
    box(u0, u1, v0, v1, lg + 0.05, lg + 0.34, HZ4_STONE_D, HZ4_STONE);
    box(u0 + 0.35, u1 - 0.35, v0 + 0.35, v1 - 0.35, lg + 0.30, lg + 0.38, HZ4_TURF, HZ4_TURF);
  }

  // "Névsor a fugákban" (Trefort Garden bronze-in-brick memorial wall accent along south garden edge)
  {
    const mg = F.bdg(2.0, -21.0);
    box(-16.0, 20.0, -21.4, -20.6, mg + 0.10, mg + 2.45, HZ4_KLINK, HZ4_STONE);
    box(-16.05, 20.05, -21.45, -20.55, mg + 1.32, mg + 1.48, HZ4_BRONZE, HZ4_GOLD);
  }

  // Monumental Campus Grounding: ensure every vertical structure extends solidly below sloping DEM
  // Historic campus wing courtyard accents:
  // A) Gólyavár (octagonal red-brick & Zsolnay-green-tiled lecture pavilion + arched windows) at (32, -10)
  {
    const gv = F.bdg(32.0, -10.0);
    cyl(32.0, -10.0, 6.2, gv - 2.2, gv + 9.2, 8, HZ4_KLINK, HZ4_STONE);
    cyl(32.0, -10.0, 6.5, gv + 9.0, gv + 9.6, 8, HZ4_STONE, HZ4_STONE_D);
    dome(32.0, -10.0, 6.1, gv + 9.6, 4.8, 8, 4, HZ4_COPPER, false);
    cyl(32.0, -10.0, 0.25, gv + 14.3, gv + 16.2, 6, HZ4_GOLD, HZ4_GOLD);
    for (let i = 0; i < 8; i++) {
      const th = (i / 8) * Math.PI * 2;
      const wu = 32.0 + Math.cos(th) * 6.0, wv = -10.0 + Math.sin(th) * 6.0;
      box(wu - 0.55, wu + 0.55, wv - 0.55, wv + 0.55, gv + 2.1, gv + 6.4, HZ4_GLASS, HZ4_STONE);
    }
  }
  // A2) Neo-Renaissance Main Building (4/A) Courtyard Facade Wing along E-N edge (u ∈ [25, 42], v ∈ [4, 24])
  {
    const bg = F.bdg(33.5, 14.0);
    box(25.0, 42.0, 4.0, 24.0, bg - 2.4, bg + 15.2, HZ4_CREAM, HZ4_SLATE);
    box(24.7, 42.3, 3.7, 24.3, bg - 2.4, bg + 3.4, HZ4_STONE_D, HZ4_STONE);
    box(24.6, 42.4, 3.6, 24.4, bg + 14.8, bg + 15.7, HZ4_STONE, HZ4_STONE_D);
    box(26.2, 40.8, 5.2, 22.8, bg + 15.7, bg + 18.2, HZ4_SLATE, HZ4_COPPER);
    // Projecting central library portico + classical pediment facing courtyard (-u)
    box(24.1, 25.4, 9.5, 18.5, bg - 2.2, bg + 15.8, HZ4_STONE, HZ4_STONE_D);
    box(24.0, 25.2, 10.5, 17.5, bg + 15.8, bg + 17.4, HZ4_CREAM, HZ4_STONE);
    // Rhythmic tall recessed arched windows (HZ4_GLASS picks up Fresnel sky reflection in TRACK_FS)
    for (let k = 0; k < 4; k++) {
      const wv = 5.8 + k * 4.4;
      for (let fl = 0; fl < 3; fl++) {
        const wz = bg + 1.2 + fl * 4.3;
        box(24.85, 25.15, wv - 0.95, wv + 0.95, wz, wz + 2.75, HZ4_GLASS, HZ4_GLASS);
        box(24.80, 25.05, wv - 1.10, wv + 1.10, wz + 2.75, wz + 3.05, HZ4_STONE, HZ4_STONE_D);
      }
    }
  }
  // B) Inner courtyard wing stone arcade/balustrade trim along north wing (v = 23) — uniform datum so lintels sit flush
  {
    const agBase = F.bdg(2.0, 22.5);
    for (let i = 0; i < 6; i++) {
      const au = -14.0 + i * 6.4;
      box(au - 0.45, au + 0.45, 21.8, 22.8, agBase - 2.0, agBase + 4.4, HZ4_CREAM, HZ4_STONE);
      box(au - 3.2, au + 3.2, 21.6, 23.0, agBase + 4.4, agBase + 5.0, HZ4_STONE, HZ4_STONE_D);
    }
  }

  // Ornamental flowerbed ring around Trefort statue & student courtyard study tables
  {
    const fg = F.bdg(2.0, 0.0);
    for (let k = 0; k < 4; k++) {
      const th = (k + 0.5) * Math.PI * 0.5;
      const fu = 2.0 + Math.cos(th) * 4.9, fv = Math.sin(th) * 4.9;
      box(fu - 0.9, fu + 0.9, fv - 0.9, fv + 0.9, fg + 0.18, fg + 0.48, HZ4_STONE_D, [0.76, 0.30, 0.34]);
    }
    for (const [su, sv] of [[-12, -8.5], [-12, 8.5], [14, -8.5], [14, 8.5]]) {
      const tg = F.bdg(su, sv);
      box(su - 0.75, su + 0.75, sv - 0.45, sv + 0.45, tg + 0.36, tg + 1.02, HZ4_IRON, HZ4_WOOD);
      box(su - 0.85, su + 0.85, sv - 0.82, sv - 0.55, tg + 0.36, tg + 0.72, HZ4_IRON, HZ4_WOOD);
      box(su - 0.85, su + 0.85, sv + 0.55, sv + 0.82, tg + 0.36, tg + 0.72, HZ4_IRON, HZ4_WOOD);
    }
  }

  // Courtyard wooden benches & cast-iron lanterns
  for (const [bu, bv] of [[-12, -3.6], [-12, 3.6], [12, -3.6], [12, 3.6], [2.0, -12], [2.0, 12]]) {
    const bg = F.bdg(bu, bv);
    box(bu - 1.5, bu + 1.5, bv - 0.35, bv + 0.35, bg + 0.18, bg + 0.62, HZ4_IRON, HZ4_WOOD);
    box(bu - 1.5, bu + 1.5, bv + 0.20, bv + 0.32, bg + 0.62, bg + 0.98, HZ4_WOOD, HZ4_WOOD);
  }
  for (const [lu, lv] of [[-16, -3.5], [-16, 3.5], [16, -3.5], [16, 3.5], [2.0, -18], [2.0, 18]]) {
    const lg = F.bdg(lu, lv);
    cyl(lu, lv, 0.11, lg + 0.18, lg + 3.6, 6, HZ4_IRON, HZ4_IRON);
    box(lu - 0.2, lu + 0.2, lv - 0.2, lv + 0.2, lg + 3.6, lg + 4.05, HZ4_GLOW, HZ4_IRON);
  }

  // Mature Trefort-kert campus trees
  for (const [tu, tv] of [[-11, -11], [-11, 11], [14, -11], [14, 11], [24, 10]]) {
    tree(tu, tv, 8.2);
  }
}

// --------------------------------------------------------------------------
// 5. DANUBE RAKPART RETAINING WALLS, UNDERWATER STONES, NEHRU BOATS & GELLÉRT CLIFF
//    Central Budapest stretch: N ∈ [2800, 6400]
// --------------------------------------------------------------------------
const HZ4_waterAt = (n) => 95.978 + 8.6883e-5 * n;

function HZ4_buildDanubeRakpartAndBed(B, demAt) {
  const waterAt = HZ4_waterAt;

  // Sampled Buda & Pest bank Eastings from cover_near at 200 m Northing steps (2800..6400)
  const buPts = [
    [2800, 21210], [3000, 21105], [3200, 20990], [3400, 20855],
    [3600, 20720], [3800, 20590], [4000, 20465], [4200, 20360], [4400, 20260],
    [4600, 20180], [4800, 20130], [5000, 20105], [5200, 20050], [5400, 20050],
    [5600, 20050], [5800, 20025], [6000, 20025], [6200, 20050], [6400, 20080]
  ];
  const pePts = [
    [2800, 21740], [3000, 21545], [3200, 21365], [3400, 21210],
    [3600, 21050], [3800, 20895], [4000, 20820], [4200, 20715], [4400, 20640],
    [4600, 20560], [4800, 20510], [5000, 20460], [5200, 20435], [5400, 20405],
    [5600, 20405], [5800, 20435], [6000, 20460], [6200, 20510], [6400, 20535]
  ];
  const interpBank = (pts, n) => {
    const t = Math.max(0, Math.min(pts.length - 1.0001, (n - 2800) / 200));
    const i = Math.floor(t), f = t - i;
    return pts[i][1] * (1 - f) + pts[i + 1][1] * f;
  };

  const wallSeg = (e0, n0, e1, n1, wBot, wTop, thick, sideCol, topCol) => {
    const dx = e1 - e0, dy = n1 - n0, len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * (thick * 0.5), ny = (dx / len) * (thick * 0.5);
    const a0 = [e0 - nx, wBot, n0 - ny], b0 = [e1 - nx, wBot, n1 - ny];
    const a1 = [e0 + nx, wBot, n0 + ny], b1 = [e1 + nx, wBot, n1 + ny];
    const c0 = [e0 - nx, wTop, n0 - ny], d0 = [e1 - nx, wTop, n1 - ny];
    const c1 = [e0 + nx, wTop, n0 + ny], d1 = [e1 + nx, wTop, n1 + ny];
    B.quad(a0, b0, d0, c0, sideCol);
    B.quad(b1, a1, c1, d1, sideCol);
    B.quad(c0, d0, d1, c1, topCol);
  };

  // A) Rakpart Stone Retaining Walls (rakpart fal) along Buda & Pest banks (N ∈ [2880, 6400])
  const stepN = 28;
  for (let n0 = 2880; n0 < 6400; n0 += stepN) {
    const n1 = Math.min(6400, n0 + stepN);
    const nm = (n0 + n1) * 0.5;
    const wy = waterAt(nm);
    for (const [pts, dir] of [[buPts, -1], [pePts, 1]]) {
      const e0 = interpBank(pts, n0) - dir * 1.5;
      const e1 = interpBank(pts, n1) - dir * 1.5;
      const em = (e0 + e1) * 0.5;
      const bankH = demAt(em + dir * 6, nm);
      const wallTop = Math.max(wy + 3.4, Math.min(wy + 5.2, (isFinite(bankH) ? bankH : wy + 3.4) + 0.65));
      const wallBot = wy - 2.8;

      wallSeg(e0, n0, e1, n1, wallBot, wallTop, 2.4, HZ4_STONE_D, HZ4_STONE);
      wallSeg(e0, n0, e1, n1, wallTop - 0.35, wallTop + 0.18, 2.8, HZ4_STONE, HZ4_STONE);
      wallSeg(e0 - dir * 0.3, n0, e1 - dir * 0.3, n1, wallBot, wy + 0.45, 2.7, HZ4_PAVE_D, HZ4_STONE_D);
      // Classic Danube rakpart embankment parapet piers + dark iron railing along top wall edge
      wallSeg(e0 + dir * 0.65, n0, e1 + dir * 0.65, n1, wallTop + 0.18, wallTop + 0.92, 0.12, HZ4_IRON, HZ4_IRON);
      wallSeg(e0 + dir * 0.65, n0, e1 + dir * 0.65, n1, wallTop + 0.86, wallTop + 0.98, 0.20, HZ4_IRON, HZ4_IRON);

      if (Math.round((n0 - 2880) / stepN) % 2 === 0) {
        const bf = B.frame(em, nm, 0);
        const g0 = demAt(em, nm);
        if (bf && isFinite(g0)) {
          const bw = wallBot - g0;
          const tw = wallTop - g0;
          bf.box(-1.5, 1.5, -1.5, 1.5, bw, tw + 0.20, HZ4_STONE_D, HZ4_STONE);
          bf.cyl(0, 0, 0.24, tw + 0.20, tw + 0.72, 6, HZ4_IRON, HZ4_IRON);
          bf.box(-dir * 1.55, -dir * 1.25, -0.25, 0.25, (wy + 0.8) - g0, (wy + 1.25) - g0, HZ4_IRON, HZ4_IRON);
        }
      }
      if (Math.round((n0 - 2880) / stepN) % 8 === 3) {
        const se = em - dir * 1.7;
        const sf = B.frame(se, nm, 0);
        const g0 = demAt(se, nm);
        if (sf && isFinite(g0)) {
          for (let s = 0; s < 5; s++) {
            const sw0 = (wy - 0.4 + s * 0.48) - g0;
            const su = dir * (s * 0.55 - 1.2);
            sf.box(su - 0.6, su + 0.6, -2.6, 2.6, sw0 - 0.5, sw0 + 0.35, HZ4_STONE_D, HZ4_STONE);
          }
        }
      }
    }
  }

  // B) Underwater Riverbed Boulders/Stones (kövek) scattered along submerged Danube bank beds
  let seed = 18490521;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 195; i++) {
    const rn = 2900 + rnd() * 3470;
    const eb = interpBank(buPts, rn) + 22;
    const ep = interpBank(pePts, rn) - 22;
    if (ep <= eb + 20) continue;
    const re = eb + rnd() * (ep - eb);
    const wy = waterAt(rn);
    const bedW = wy - (1.0 + rnd() * 2.1);
    const rSize = 0.8 + rnd() * 2.1;
    const rf = B.frame(re, rn, rnd() * Math.PI * 2);
    const g0 = demAt(re, rn);
    if (!rf || !isFinite(g0)) continue;
    const gOff = bedW - g0;
    const col = i % 3 === 0 ? HZ4_MOSS : (i % 3 === 1 ? HZ4_RIVER_S : HZ4_SLATE);
    rf.box(-rSize, rSize, -rSize * 0.78, rSize * 0.78, gOff - 0.6, gOff + rSize * 0.55, col, HZ4_MOSS);
    if (rSize > 1.5) {
      rf.box(-rSize * 0.55, rSize * 0.45, -rSize * 0.5, rSize * 0.5, gOff + rSize * 0.3, gOff + rSize * 0.85, HZ4_RIVER_S, col);
    }
  }

  // C) Nehru part Sunken Wooden Boat (régi fahajó) & Small Wooden Rowboat (kis csónak) clear on river shoal (W of wall)
  {
    const bn = 2972, be = 21544;
    const F = B.frame(be, bn, -0.52);
    const g0 = demAt(be, bn);
    if (F && isFinite(g0)) {
      const wy = waterAt(bn);
      const baseW = (wy - 1.05) - g0;
      const TP = (u, v, w) => F.P(u, v * 0.96 - w * 0.28, baseW + w * 0.96 + v * 0.28 + u * 0.08);
      const tbox = (u0, u1, v0, v1, w0, w1, side, top) => {
        B.quad(TP(u0,v0,w0), TP(u1,v0,w0), TP(u1,v0,w1), TP(u0,v0,w1), side);
        B.quad(TP(u1,v1,w0), TP(u0,v1,w0), TP(u0,v1,w1), TP(u1,v1,w1), side);
        B.quad(TP(u0,v1,w0), TP(u0,v0,w0), TP(u0,v0,w1), TP(u0,v1,w1), side);
        B.quad(TP(u1,v0,w0), TP(u1,v1,w0), TP(u1,v1,w1), TP(u1,v0,w1), side);
        B.quad(TP(u0,v0,w1), TP(u1,v0,w1), TP(u1,v1,w1), TP(u0,v1,w1), top || side);
      };
      tbox(-8.5, 8.5, -0.35, 0.35, -0.35, 0.15, HZ4_WALNUT, HZ4_WALNUT);
      tbox(-7.5, 7.5, -2.4, 2.4, 0.10, 0.45, HZ4_WALNUT, HZ4_WOOD);
      for (let i = -5; i <= 5; i++) {
        const ru = i * 1.45;
        const halfW = 2.6 * Math.sqrt(Math.max(0.15, 1 - (ru / 9.0) ** 2));
        tbox(ru - 0.18, ru + 0.18, -halfW - 0.18, -halfW + 0.15, 0.35, 1.75, HZ4_WALNUT, HZ4_WOOD);
        tbox(ru - 0.18, ru + 0.18,  halfW - 0.15,  halfW + 0.18, 0.35, 1.75, HZ4_WALNUT, HZ4_WOOD);
      }
      for (let p = -4; p <= 4; p++) {
        if (p === 1 || p === -2) continue;
        const pu = p * 1.5;
        tbox(pu - 0.55, pu + 0.55, -2.1, 2.1, 1.35, 1.50, HZ4_WOOD, HZ4_WOOD);
      }
      tbox(7.5, 9.6, -0.3, 0.3, 0.1, 2.2, HZ4_WALNUT, HZ4_WOOD);
      tbox(-8.6, -8.1, -1.9, 1.9, 0.2, 1.9, HZ4_WALNUT, HZ4_WOOD);
      tbox(-0.3, 0.3, -0.3, 0.3, 1.35, 3.6, HZ4_WOOD, HZ4_WALNUT);
      tbox(-2.5, 4.5, 3.2, 3.6, -0.1, 0.3, HZ4_WOOD, HZ4_WALNUT);
    }
    // Companion small weathered wooden rowboat (kis csónak) at shallow Nehru bank
    const rbN = 2956, rbE = 21551;
    const RF = B.frame(rbE, rbN, -0.35);
    const rg0 = demAt(rbE, rbN);
    if (RF && isFinite(rg0)) {
      const wy = waterAt(rbN);
      const rw0 = (wy - 0.35) - rg0;
      const RP = (u, v, w) => RF.P(u, v * 0.97 - w * 0.24, rw0 + w * 0.97 + v * 0.24 + u * 0.05);
      const rbox = (u0, u1, v0, v1, w0, w1, side, top) => {
        B.quad(RP(u0,v0,w0), RP(u1,v0,w0), RP(u1,v0,w1), RP(u0,v0,w1), side);
        B.quad(RP(u1,v1,w0), RP(u0,v1,w0), RP(u0,v1,w1), RP(u1,v1,w1), side);
        B.quad(RP(u0,v1,w0), RP(u0,v0,w0), RP(u0,v0,w1), RP(u0,v1,w1), side);
        B.quad(RP(u1,v0,w0), RP(u1,v1,w0), RP(u1,v1,w1), RP(u1,v0,w1), side);
        B.quad(RP(u0,v0,w1), RP(u1,v0,w1), RP(u1,v1,w1), RP(u0,v1,w1), top || side);
      };
      rbox(-2.4, 2.4, -0.82, 0.82, 0.0, 0.14, HZ4_WALNUT, HZ4_WOOD);
      for (const sgn of [-1, 1]) {
        rbox(-2.2, 2.2, sgn * 0.78 - 0.06, sgn * 0.78 + 0.06, 0.14, 0.68, HZ4_WOOD, HZ4_WALNUT);
      }
      rbox(2.0, 2.55, -0.45, 0.45, 0.14, 0.75, HZ4_WOOD, HZ4_WALNUT);
      rbox(-2.45, -2.25, -0.78, 0.78, 0.14, 0.68, HZ4_WALNUT, HZ4_WOOD);
      // 3 thwarts + crossed wooden oars
      for (const tu of [-1.2, 0.0, 1.2]) {
        rbox(tu - 0.18, tu + 0.18, -0.75, 0.75, 0.42, 0.50, HZ4_WOOD, HZ4_CREAM);
      }
      rbox(-1.6, 1.9, -0.25, -0.15, 0.50, 0.56, HZ4_CREAM, HZ4_WOOD);
      rbox(-1.4, 2.1, 0.18, 0.28, 0.50, 0.56, HZ4_CREAM, HZ4_WOOD);
    }
  }

  // D) Old Bridge Pier Ruins (híd maradvány) at Szabadság híd Buda head, Ínség-szikla, Lánchíd & Margit híd
  const LIB_GREEN = [0.28, 0.42, 0.36];
  for (const [rn, re, ang, depthOff, isSzabadsag] of [
    [3110, 21052, -0.58, -1.35, true],   // Szabadság híd Buda abutment ruin
    [3055, 21075, -0.52, -1.25, false],  // Ínség-szikla reef outcrop
    [4665, 20360, -2.84, -1.55, false],  // Lánchíd ruin
    [6310, 20295, -0.22, -1.55, false]   // Margit híd ruin
  ]) {
    const F = B.frame(re, rn, ang);
    const g0 = demAt(re, rn);
    if (!F || !isFinite(g0)) continue;
    const wy = waterAt(rn);
    const bedOff = (wy + depthOff) - g0;
    F.box(-4.2, 4.2, -5.8, 5.8, bedOff - 0.6, bedOff + 1.5, HZ4_STONE_D, HZ4_MOSS);
    F.box(-3.0, 3.0, -7.2, 7.2, bedOff - 0.6, bedOff + 1.2, HZ4_STONE_D, HZ4_MOSS);
    for (let k = 0; k < 5; k++) {
      const au = 4.5 + k * 1.45;
      const aw = bedOff + 1.45 - k * k * 0.10;
      F.box(au - 0.65, au + 0.65, -3.2, 3.2, aw - 0.75, aw + 0.38, HZ4_STONE, HZ4_MOSS);
    }
    if (isSzabadsag) {
      // Rusted patina-green lattice girder stub from pre-war Ferenc József híd remnant
      F.box(-2.8, 3.8, -1.6, -1.25, bedOff + 1.25, bedOff + 1.65, LIB_GREEN, HZ4_IRON);
      F.box(-2.8, 3.8, 1.25, 1.6, bedOff + 1.25, bedOff + 1.65, LIB_GREEN, HZ4_IRON);
      for (const bu of [-2.2, 0.0, 2.2]) {
        F.box(bu - 0.16, bu + 0.16, -1.5, 1.5, bedOff + 1.35, bedOff + 1.55, HZ4_IRON, LIB_GREEN);
      }
    }
    for (const [du, dv, dh] of [[-7.2, -3.0, 0.85], [-6.5, 4.2, 1.05], [12.8, -2.2, 0.75], [13.5, 2.8, 0.95]]) {
      F.box(du - 1.1, du + 1.1, dv - 0.9, dv + 0.9, bedOff - 0.4, bedOff + dh, HZ4_RIVER_S, HZ4_MOSS);
    }
  }
}

// --------------------------------------------------------------------------
// 6. GELLÉRT-HEGY STEEP DOLOMITE CLIFF, SZIKLATEMPLOM & GELLÉRT WATERFALL CASCADE
// --------------------------------------------------------------------------
function HZ4_buildGellertCliff(B, demAt) {
  const DOL_L = [0.75, 0.72, 0.65], DOL_D = [0.56, 0.54, 0.49], DOL_CREV = [0.40, 0.39, 0.35];
  const buCliff = [
    [3000, 21105], [3200, 20990], [3400, 20855], [3600, 20720], [3800, 20590], [4000, 20465]
  ];
  const interpB = (n) => {
    const t = Math.max(0, Math.min(buCliff.length - 1.0001, (n - 3000) / 200));
    const i = Math.floor(t), f = t - i;
    return buCliff[i][1] * (1 - f) + buCliff[i + 1][1] * f;
  };
  let seed = 19040924;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  // Natural stepped dolomite outcrops strictly between Sziklatemplom (3195) and Gellért Waterfall (3605),
  // kept >= 26 m west of the shoreline so Szent Gellért rakpart, Rudas Baths, Erzsébet híd and Tabán stay clean.
  for (let n = 3195; n <= 3605; n += 45) {
    const eRoad = interpB(n) - 27.0 - rnd() * 5.0;
    const roadG = demAt(interpB(n) - 10, n);
    if (!isFinite(roadG)) continue;
    const f = B.frame(eRoad, n, -0.52);
    if (!f) continue;
    const hBase = 4.5 + Math.sin(n * 0.017) * 1.8 + rnd() * 3.5;
    // Tapered limestone/dolomite rock shelves hugging the hillside slope
    f.box(-6.0, 1.5, -9.5, 9.5, -1.2, hBase * 0.65, DOL_D, DOL_L);
    f.box(-12.5, -4.5, -7.5, 7.5, hBase * 0.35, hBase * 1.15, DOL_L, DOL_D);
    if (rnd() > 0.35) {
      const spur = (rnd() - 0.5) * 6.0;
      f.box(-3.8, 2.5, spur - 2.8, spur + 2.8, -0.8, hBase * 0.52, DOL_L, DOL_CREV);
    }
    f.tree(-7.0, -4.5 + (rnd() - 0.5) * 4, 7.0 + rnd() * 2.2);
    if (n % 90 < 45) f.tree(-14.0, 3.5 + (rnd() - 0.5) * 4, 7.8 + rnd() * 2.2);
  }

  // Gellért Sziklatemplom (Rock Church) stone cave entrance, terrace & glowing cliff cross at (20977, 3181)
  {
    const F = B.frame(20977, 3181, 0.42);
    if (F) {
      const { box, cyl } = F;
      box(-9.5, 9.5, -6.5, 6.5, -0.5, 2.4, DOL_D, HZ4_STONE);
      box(-6.8, 6.8, -5.5, -2.5, 2.4, 8.2, HZ4_STONE_D, HZ4_STONE);
      // Recessed rock cave portal arch & golden interior lantern glow
      box(-2.4, 2.4, -2.8, -1.8, 2.4, 6.2, HZ4_IRON, HZ4_GLOW);
      // Stepped approach stairs & limestone parapet
      for (let s = 0; s < 5; s++) {
        box(-4.2, 4.2, s * 0.9 - 1.5, s * 0.9 - 0.5, 0.2 + s * 0.42, 0.65 + s * 0.42, HZ4_STONE, HZ4_PAVE);
      }
      // Tall white glowing stone cliff cross perched on dolomite peak above portal
      box(-0.35, 0.35, -5.2, -4.6, 12.5, 22.8, HZ4_WHITE, HZ4_WHITE);
      box(-2.4, 2.4, -5.2, -4.6, 18.8, 19.6, HZ4_WHITE, HZ4_WHITE);
      cyl(-6.2, -3.5, 0.25, 2.4, 8.8, 6, HZ4_STONE, HZ4_CREAM);
    }
  }

  // Szent Gellért Monument semicircular colonnade & cliff waterfall cascade at (20714, 3637)
  {
    const F = B.frame(20714, 3637, 0.38);
    if (F) {
      const { box, cyl } = F;
      const gRoad = demAt(20728, 3637);
      const baseH = isFinite(gRoad) ? gRoad - (demAt(20714, 3637) || gRoad) : 0;
      const topH = Math.max(baseH + 18.5, 16.0);
      // Upper travertine overlook terrace & semicircular Classical colonnade
      box(-14.0, 2.5, -13.5, 13.5, topH - 2.2, topH, HZ4_STONE_D, HZ4_STONE);
      for (let i = -3; i <= 3; i++) {
        const th = i * 0.34;
        const cu = -9.5 + Math.cos(th) * 6.0, cv = Math.sin(th) * 11.5;
        cyl(cu, cv, 0.48, topH, topH + 6.4, 8, HZ4_WHITE, HZ4_STONE);
      }
      // Central arched statue niche + bishop silhouette & cross
      box(-5.5, -2.0, -2.8, 2.8, topH, topH + 8.6, HZ4_STONE, HZ4_WHITE);
      cyl(-1.4, 0, 0.52, topH + 1.8, topH + 6.8, 8, HZ4_BRONZE, HZ4_GOLD);
      // Frothy waterfall cascade plunging down the cliff into lower basin
      for (let step = 0; step < 5; step++) {
        const t = step / 4;
        const su = -1.5 + t * 11.0;
        const swHi = topH - t * (topH - baseH - 1.5);
        const swLo = Math.max(baseH + 0.5, swHi - 4.2);
        box(su - 1.4, su + 1.4, -3.4, 3.4, swLo, swHi, [0.76, 0.88, 0.94], [0.58, 0.78, 0.88]);
      }
      box(7.0, 13.5, -5.8, 5.8, baseH - 0.2, baseH + 1.4, HZ4_STONE_D, HZ4_WATER);
    }
  }
}

export function buildHeroZonesP4(demAt) {
  const B = HZ4_makeBuilder(demAt);
  B.setDestruct(0.23);
  HZ4_buildAstoria(B);
  B.setDestruct(0.41);
  HZ4_buildDeakErzsebet(B);
  B.setDestruct(0.59);
  HZ4_buildZsinagogaAndMadach(B);
  B.setDestruct(0.73);
  HZ4_buildElteBtk(B);
  B.setDestruct(0);
  HZ4_buildDanubeRakpartAndBed(B, demAt);
  B.setDestruct(0.87);
  HZ4_buildGellertCliff(B, demAt);
  B.setDestruct(0);
  return { verts: B.V.arr(), cols: B.C.arr(), info: B.I.arr(), count: B.V.length / 3, trees: B.trees };
}
