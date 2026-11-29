// A car you drive yourself (shift+A, or "Autó" on the mode bar): anywhere,
// on the roads of the line and of the city tiles. It rides the same road
// surfaces the traffic does — the terrain-graded road, a bridge deck where it
// is on a bridge (way.deckAt), an underpass floor where it is in one
// (way.floorAt) — and stops at the river's edge rather than driving in.
//
// Arcade physics: a bicycle model (the front wheels steer, the car turns
// about the rear axle), engine force falling off with speed, drag, brakes,
// reverse, a handbrake. World frame as everywhere: x east, y up, z SOUTH;
// yaw 0 faces north, forward is [sin yaw, 0, −cos yaw].

export const PLAYER_VEHICLES = [
  {
    id: "hatchback",
    name: "Kompakt ferdehátú",
    nameEn: "Compact Hatchback",
    model: "Car 03",
    fleetModel: "cee_car_3",
    fleetSkin: 2,
    vmax: 48,
    vrev: 9,
    accel: 3.8,
    brake: 9.5,
    wheelbase: 2.50,
    lock: 0.62,
    rollK: 0.022,
    pitchK: 0.007,
    len: 4.1,
    camDist: 8.5,
    camHeight: 1.25,
    skin: 1,
    mass: 1.3
  },
  {
    id: "sedan",
    name: "Szedán (Skoda Octavia)",
    nameEn: "Comfort Sedan (Skoda Octavia)",
    model: "Car 02",
    fleetModel: "skoda_octavia",
    fleetSkin: 0,
    vmax: 52,
    vrev: 9,
    accel: 3.4,
    brake: 9.0,
    wheelbase: 2.70,
    lock: 0.58,
    rollK: 0.024,
    pitchK: 0.008,
    len: 4.6,
    camDist: 8.8,
    camHeight: 1.25,
    skin: 0,
    mass: 1.5
  },
  {
    id: "suv",
    name: "Szabadidő-autó (SUV)",
    nameEn: "Crossover SUV",
    model: "Car 04",
    fleetModel: "cee_car_2",
    fleetSkin: 0,
    vmax: 46,
    vrev: 8.5,
    accel: 3.2,
    brake: 8.8,
    wheelbase: 2.82,
    lock: 0.54,
    rollK: 0.030,
    pitchK: 0.010,
    len: 4.7,
    camDist: 9.2,
    camHeight: 1.5,
    skin: 0,
    mass: 2.1
  },
  {
    id: "sports",
    name: "Sportkocsi",
    nameEn: "Sports Coupe",
    model: "Car 05",
    vmax: 65,
    vrev: 10,
    accel: 4.8,
    brake: 11.5,
    wheelbase: 2.45,
    lock: 0.56,
    rollK: 0.014,
    pitchK: 0.005,
    len: 4.3,
    camDist: 8.2,
    camHeight: 1.1,
    skin: 0,
    mass: 1.4
  },
  {
    id: "taxi",
    name: "Budapesti Taxi",
    nameEn: "Budapest Yellow Taxi",
    model: "Car 07",
    fleetModel: "cee_car_1",
    fleetSkin: 1,
    vmax: 46,
    vrev: 9,
    accel: 3.3,
    brake: 9.0,
    wheelbase: 2.65,
    lock: 0.60,
    rollK: 0.022,
    pitchK: 0.008,
    len: 4.4,
    camDist: 8.6,
    camHeight: 1.3,
    skin: 0,
    mass: 1.5
  },
  {
    id: "van",
    name: "Csomagszállító Furgon",
    nameEn: "Delivery Van",
    model: "Car 08",
    vmax: 40,
    vrev: 8,
    accel: 2.7,
    brake: 8.0,
    wheelbase: 3.20,
    lock: 0.52,
    rollK: 0.035,
    pitchK: 0.011,
    len: 5.3,
    camDist: 9.8,
    camHeight: 1.8,
    skin: 0,
    mass: 2.5
  },
  {
    id: "bus",
    name: "BKK / Arriva Citaro C2 (12 m)",
    nameEn: "BKK / Arriva Solo Bus (12 m)",
    model: "Bus 01",
    fleetModel: "citaro_bus",
    fleetSkin: 0,
    kind: "bus_solo",
    vmax: 25,
    vrev: 6.5,
    accel: 1.85,
    brake: 6.8,
    wheelbase: 5.85,
    lock: 0.45,
    rollK: 0.024,
    pitchK: 0.008,
    radius: 1.25,
    len: 12.0,
    camDist: 13.2,
    camHeight: 2.9,
    skin: 0,
    mass: 14.0
  },
  {
    id: "bus_artic",
    name: "BKK / Arriva Citaro G Csuklós (18 m)",
    nameEn: "BKK Articulated Bus (18 m)",
    model: "Bus 01",
    fleetModel: "citaro_bus",
    fleetSkin: 0,
    kind: "bus_artic",
    vmax: 23,
    vrev: 5.5,
    accel: 1.55,
    brake: 6.4,
    wheelbase: 5.90,
    lock: 0.44,
    rollK: 0.022,
    pitchK: 0.007,
    radius: 1.25,
    len: 13.0,
    camDist: 15.0,
    camHeight: 3.1,
    skin: 0,
    mass: 22.0
  },
  {
    id: "trolley",
    name: "BKK Solaris Trollino Trolibusz",
    nameEn: "BKK Crimson Trolleybus",
    model: "Bus 01",
    fleetModel: "citaro_bus",
    fleetSkin: 1,
    kind: "trolley",
    vmax: 24,
    vrev: 6.0,
    accel: 2.25,
    brake: 7.0,
    wheelbase: 5.85,
    lock: 0.46,
    rollK: 0.022,
    pitchK: 0.007,
    radius: 1.25,
    len: 12.0,
    camDist: 13.2,
    camHeight: 3.0,
    skin: 0,
    mass: 14.5
  },
  {
    id: "bubi",
    name: "MOL Bubi Kerékpár",
    nameEn: "MOL Bubi City Bicycle",
    model: "Car 03",
    procedural: true,
    kind: "bike",
    vmax: 9.5,
    vrev: 1.5,
    accel: 2.4,
    brake: 6.5,
    wheelbase: 1.08,
    lock: 0.72,
    leanIn: true,
    rollK: 0.01,
    pitchK: 0.004,
    radius: 0.42,
    len: 1.85,
    camDist: 4.4,
    camHeight: 1.55,
    skin: 0,
    mass: 0.14
  },
  {
    id: "escooter",
    name: "E-Roller (Lime / Tier)",
    nameEn: "Electric Kick Scooter",
    model: "Car 03",
    procedural: true,
    kind: "scooter",
    vmax: 7.2,
    vrev: 1.2,
    accel: 3.4,
    brake: 7.2,
    wheelbase: 0.92,
    lock: 0.78,
    leanIn: true,
    rollK: 0.01,
    pitchK: 0.004,
    radius: 0.35,
    len: 1.25,
    camDist: 3.8,
    camHeight: 1.65,
    skin: 0,
    mass: 0.12
  }
];

export function makeCar(x, north, yaw, initialY = 0, vehIdx = 0) {
  return {
    x, n: north, y: initialY, groundY: initialY, yaw, v: 0, steer: 0, active: true, cockpit: false,
    pitch: 0, roll: 0, wheel: 0, onBridge: false, bump: 0, vehIdx,
    vz: 0, airY: 0, airTime: 0, jumpHeld: false, bail: null
  };
}

/** Eject rider from bike/scooter into a playful tumbling ragdoll wipeout. */
export function triggerCarBail(car, ivx = 0, ivz = 0, reason = "") {
  if (!car || car.bail) return false;
  const spec = PLAYER_VEHICLES[car.vehIdx || 0] || PLAYER_VEHICLES[0];
  if (!spec.leanIn) return false;
  const fx = Math.sin(car.yaw || 0), fn = Math.cos(car.yaw || 0);
  const gy = (car.groundY != null ? car.groundY : car.y) || 105;
  car.bail = {
    rx: car.x, ry: gy + (car.airY || 0) + 0.95, rn: car.n,
    rvx: fx * car.v * 1.15 + ivx, rvn: fn * car.v * 1.15 + ivz,
    rvy: 4.8 + Math.min(3.5, Math.abs(car.v) * 0.35),
    rPitch: 0, rRoll: 0, rYaw: car.yaw || 0,
    rSpin: (Math.random() >= 0.5 ? 1 : -1) * 9.5,
    tipSide: Math.random() >= 0.5 ? 1 : -1,
    t: 0, dur: 2.3, landed: false, reason
  };
  car.v *= 0.45;
  car.airY = 0; car.vz = 0; car.airTime = 0;
  return true;
}

function carProjectTangent(vx, vn, nx, nn) {
  const dot = vx * nx + vn * nn;
  return dot < 0 ? [vx - dot * nx, vn - dot * nn] : [vx, vn];
}

function carResolveColliders(x, n, y, yaw, vx, vn, colliders, radius = 0.95) {
  const list = Array.isArray(colliders) ? colliders : [colliders];
  const fx = Math.sin(yaw), fy = Math.cos(yaw);
  const r = radius, tall = 1.5;
  let hit = false, hnx = 0, hnn = 0;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const off of (r < 0.6 ? [0.45, -0.45] : [1.3, -1.3])) {
      let cx = x + fx * off, cn = n + fy * off;
      for (const c of list) {
        if (!c) continue;
        if (typeof c.push === "function") {
          const res = c.push(cx, cn, y, r, tall);
          if (res && res.hit) {
            x += res.x - cx; n += res.n - cn;
            cx = res.x; cn = res.n;
            [vx, vn] = carProjectTangent(vx, vn, res.nx, res.nn);
            hnx += res.nx; hnn += res.nn;
            hit = moved = true;
          }
          continue;
        }
        if (c.y0 != null && c.y1 != null && (y + tall < c.y0 || y > c.y1 - 0.3)) continue;
        const x0 = c.minx ?? c.x0, x1 = c.maxx ?? c.x1;
        const n0 = c.minn ?? c.n0 ?? c.minz ?? c.z0, n1 = c.maxn ?? c.n1 ?? c.maxz ?? c.z1;
        if (x0 == null || x1 == null || n0 == null || n1 == null) continue;
        const qx = Math.max(x0, Math.min(cx, x1));
        const qn = Math.max(n0, Math.min(cn, n1));
        const dx = cx - qx, dn = cn - qn;
        const d2 = dx * dx + dn * dn;
        if (d2 >= r * r) continue;
        let ux, un, pen;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          ux = dx / d; un = dn / d;
          pen = r - d + 0.002;
        } else {
          // Disc centre is inside the AABB: push out along the shallowest face
          const dl = cx - x0, dr = x1 - cx, db = cn - n0, dtFace = n1 - cn;
          const m = Math.min(dl, dr, db, dtFace);
          if (m === dl) { ux = -1; un = 0; }
          else if (m === dr) { ux = 1; un = 0; }
          else if (m === db) { ux = 0; un = -1; }
          else { ux = 0; un = 1; }
          pen = m + r + 0.002;
        }
        x += ux * pen; n += un * pen;
        cx += ux * pen; cn += un * pen;
        [vx, vn] = carProjectTangent(vx, vn, ux, un);
        hnx += ux; hnn += un;
        hit = moved = true;
      }
    }
    if (!moved) break;
  }
  const hLen = Math.hypot(hnx, hnn);
  return { x, n, vx, vn, hit, wnx: hLen > 1e-4 ? hnx / hLen : 0, wnn: hLen > 1e-4 ? hnn / hLen : 0 };
}

function carBlockedSurf(s, refY, v) {
  if (!s || !isFinite(s.y)) return true;
  if (s.wall || s.solid || s.hit) return true;
  if (refY && (s.water || (s.y - refY > 2.6 && Math.abs(v) > 0.2))) return true;
  return false;
}

function carWallNormalAt(px, pn, surf, refY, v) {
  let gx = 0, gn = 0;
  for (let k = 0; k < 8; k++) {
    const a = k * (Math.PI * 0.25);
    const ux = Math.cos(a), un = Math.sin(a);
    const blocked = carBlockedSurf(surf(px + ux * 0.55, pn + un * 0.55), refY, v);
    if (blocked) { gx -= ux; gn -= un; }
    else { gx += ux; gn += un; }
  }
  const len = Math.hypot(gx, gn);
  return len > 1e-4 ? [gx / len, gn / len] : null;
}

function carSlideSurface(car, surf, nx, nn, vx, vn, dt, s1) {
  const refY = car.y;
  let ax = car.x, an = car.n;
  const s0 = surf(ax, an);
  const startBlocked = carBlockedSurf(s0, refY, car.v);
  let wnx = 0, wnn = 0;

  if (s1 && isFinite(s1.nx) && isFinite(s1.nn)) {
    const nLen = Math.hypot(s1.nx, s1.nn) || 1;
    wnx = s1.nx / nLen; wnn = s1.nn / nLen;
  } else if (!startBlocked) {
    let bx = nx, bn = nn;
    for (let it = 0; it < 5; it++) {
      const mx = 0.5 * (ax + bx), mn = 0.5 * (an + bn);
      if (carBlockedSurf(surf(mx, mn), refY, car.v)) { bx = mx; bn = mn; }
      else { ax = mx; an = mn; }
    }
    const nrm = carWallNormalAt(0.5 * (ax + bx), 0.5 * (an + bn), surf, refY, car.v);
    if (nrm) { wnx = nrm[0]; wnn = nrm[1]; }
  } else {
    const nrm = carWallNormalAt(ax, an, surf, refY, car.v);
    if (nrm) { wnx = nrm[0]; wnn = nrm[1]; }
  }

  if (!wnx && !wnn) {
    const spd = Math.hypot(vx, vn);
    if (spd > 1e-4) { wnx = -vx / spd; wnn = -vn / spd; }
  }

  const [svx, svn] = carProjectTangent(vx, vn, wnx, wnn);
  const sx = ax + svx * dt, sn = an + svn * dt;
  const sSlide = surf(sx, sn);
  if (!carBlockedSurf(sSlide, refY, car.v)) {
    return { ok: true, x: sx, n: sn, vx: svx, vn: svn, wnx, wnn, s: sSlide };
  }
  for (const push of [0.1, 0.25, 0.5, 0.9]) {
    const px = sx + wnx * push, pn = sn + wnn * push;
    const sp = surf(px, pn);
    if (!carBlockedSurf(sp, refY, car.v)) {
      return { ok: true, x: px, n: pn, vx: svx, vn: svn, wnx, wnn, s: sp };
    }
  }
  if (!startBlocked) {
    return { ok: true, x: ax, n: an, vx: 0, vn: 0, wnx, wnn, s: surf(ax, an) };
  }
  return { ok: false, s: s0 };
}

/**
 * @param surf (x, north) => {y, water} — the drivable surface at a point and
 *             whether it is river
 * @param colliders optional building AABBs or Solids instance for wall-sliding
 */
export function stepCar(car, keys, dt, surf, colliders = null) {
  const spec = PLAYER_VEHICLES[car.vehIdx || 0] || PLAYER_VEHICLES[0];
  const wheelbase = spec.wheelbase || 2.65;
  const vmax = spec.vmax || 50;
  const vrev = spec.vrev || 9;
  const accel = spec.accel || 3.6;
  const brake = spec.brake || 9.0;

  const k = c => keys.has(c);
  const up = k("KeyW") || k("ArrowUp"), down = k("KeyS") || k("ArrowDown");
  const left = k("KeyA") || k("ArrowLeft"), right = k("KeyD") || k("ArrowRight");
  const hand = k("Space");

  if (car.bail) {
    const b = car.bail;
    b.t += dt;
    const bfx = Math.sin(car.yaw), bfn = Math.cos(car.yaw);
    car.v *= Math.max(0, 1 - dt * 2.2);
    const bnx = car.x + bfx * car.v * dt, bnn = car.n + bfn * car.v * dt;
    const bs = surf(bnx, bnn);
    if (!carBlockedSurf(bs, car.groundY ?? car.y, car.v)) {
      car.x = bnx; car.n = bnn;
      car.groundY = bs.y;
    } else car.v = 0;
    car.y = car.groundY != null ? car.groundY : car.y;
    car.roll += (b.tipSide * 1.38 - car.roll) * Math.min(1, dt * 8);

    b.rvy -= 22 * dt;
    b.rx += b.rvx * dt; b.rn += b.rvn * dt; b.ry += b.rvy * dt;
    b.rPitch += b.rSpin * dt; b.rRoll += b.rSpin * 0.7 * dt;
    const rs = surf(b.rx, b.rn);
    const rg = isFinite(rs.y) ? rs.y : (car.groundY ?? car.y);
    if (b.ry <= rg + 0.18) {
      b.ry = rg + 0.18;
      b.rvy = Math.abs(b.rvy) * 0.34;
      b.rvx *= 0.62; b.rvn *= 0.62; b.rSpin *= 0.52;
      if (b.rvy < 1.2) { b.rvy = 0; b.landed = true; }
    }
    if (b.landed) {
      const fk = Math.max(0, 1 - dt * 3.0);
      b.rvx *= fk; b.rvn *= fk; b.rSpin *= fk;
    }
    if (b.t >= b.dur) {
      car.bail = null; car.roll = 0; car.v = 0; car.airY = 0; car.vz = 0; car.airTime = 0;
    }
    return;
  }

  if (spec.leanIn) {
    if (hand && !car.jumpHeld && (car.airY || 0) <= 0.02) {
      car.vz = spec.kind === "scooter" ? 6.4 : 5.8;
      car.airY = 0.04; car.airTime = 0; car.jumpHeld = true;
    } else if (!hand) car.jumpHeld = false;
  }

  let acc = 0;
  if (up) acc = car.v < -0.3 ? brake : accel * (1 - Math.max(0, car.v) / vmax);
  if (down) acc = car.v > 0.3 ? -brake : -2.2 * (1 + car.v / vrev);
  acc -= Math.sign(car.v) * (0.25 + 0.0009 * car.v * car.v);
  if (hand && !spec.leanIn) acc -= Math.sign(car.v) * 11;

  const v0 = car.v;
  car.v += acc * dt;
  if (!up && !down && Math.sign(car.v) !== Math.sign(v0)) car.v = 0;   // coast to a stop, not backwards
  car.v = Math.max(-vrev, Math.min(vmax, car.v));

  // steering: less lock at speed, returns to centre when let go
  const lock = (spec.lock || 0.60) / (1 + Math.abs(car.v) / 14);
  const want = (right ? 1 : 0) - (left ? 1 : 0);
  car.steer += (want * lock - car.steer) * Math.min(1, dt * (want ? 3.5 : 5.5));

  const yawRate = car.v / wheelbase * Math.tan(car.steer) * (hand && !spec.leanIn ? 1.6 : 1);
  car.yaw += yawRate * dt;

  const fx = Math.sin(car.yaw), fy = Math.cos(car.yaw);        // east, north
  let vx = fx * car.v, vn = fy * car.v;
  let nx = car.x + vx * dt, nn = car.n + vn * dt;
  let slid = false, wnx = 0, wnn = 0;

  const cols = colliders || car.colliders;
  if (cols && (car.airY || 0) < 1.35) {
    const res = carResolveColliders(nx, nn, car.groundY ?? car.y, car.yaw, vx, vn, cols, spec.radius || 0.95);
    if (res.hit) {
      nx = res.x; nn = res.n; vx = res.vx; vn = res.vn;
      wnx = res.wnx; wnn = res.wnn;
      slid = true;
    }
  }

  let s1 = surf(nx, nn);
  if (carBlockedSurf(s1, car.groundY ?? car.y, car.v)) {
    const res = carSlideSurface(car, surf, nx, nn, vx, vn, dt, s1);
    if (!res.ok) {
      car.v = 0;
      if (!isFinite(s1.y) && !isFinite(res.s.y)) return;
      s1 = res.s;
      nx = car.x; nn = car.n;
    } else {
      nx = res.x; nn = res.n; vx = res.vx; vn = res.vn; s1 = res.s;
      if (!slid) { wnx = res.wnx; wnn = res.wnn; }
      slid = true;
    }
  }

  if (slid) {
    const vSlide = Math.hypot(vx, vn);
    const keepSign = car.v === 0 ? 0 : Math.sign(car.v);
    const impact = -(fx * wnx + fy * wnn) * keepSign;
    if (spec.leanIn && impact > 0.45 && Math.abs(v0) > 4.6) {
      car.x = nx; car.n = nn;
      triggerCarBail(car, wnx * 4.5, wnn * 4.5, "wall");
      return;
    }
    if (impact > 0.88) {
      car.v = vSlide < 0.05 ? 0 : keepSign * vSlide * 0.5;
    } else {
      if (vSlide > 0.2 && impact > 0.02) {
        const tgtYaw = Math.atan2(keepSign * vx, keepSign * vn);
        let dYaw = tgtYaw - car.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        car.yaw += dYaw * Math.min(0.6, dt * 12);
      }
      car.v = vSlide < 0.05 ? 0 : keepSign * Math.min(Math.abs(car.v), vSlide);
    }
  }
  car.x = nx; car.n = nn;
  const gBase = car.groundY != null ? car.groundY : car.y;
  car.groundY = gBase ? gBase + (s1.y - gBase) * Math.min(1, dt * 14) : s1.y;
  if ((car.airY || 0) > 0 || (car.vz || 0) > 0) {
    car.vz = (car.vz || 0) - 22 * dt;
    car.airY = (car.airY || 0) + car.vz * dt;
    car.airTime = (car.airTime || 0) + dt;
    if (car.airY <= 0) {
      const hardLean = Math.abs(car.roll || 0) > 0.29 && Math.abs(car.v) > 3.2;
      const longAir = (car.airTime || 0) > 0.25;
      car.airY = 0; car.vz = 0; car.airTime = 0;
      if (spec.leanIn && hardLean && longAir) {
        car.y = car.groundY;
        triggerCarBail(car, 0, 0, "bad_landing");
        return;
      }
    }
  }
  car.y = car.groundY + (car.airY || 0);
  car.onBridge = !!s1.bridge;

  // Suspension dynamics: pitch & roll with dynamic squat/dive, bunny-hop wheelie tilt & cornering lean
  const halfLen = Math.min(2.5, wheelbase * 0.55);
  const sf = surf(car.x + fx * halfLen, car.n + fy * halfLen).y;
  const sb = surf(car.x - fx * halfLen, car.n - fy * halfLen).y;
  const sr = surf(car.x + fy * 0.85, car.n - fx * 0.85).y;
  const sl = surf(car.x - fy * 0.85, car.n + fx * 0.85).y;

  const airPitch = (car.airY || 0) > 0.02 ? Math.max(-0.22, Math.min(0.28, (car.vz || 0) * 0.045)) : 0;
  const dynPitch = acc * (spec.pitchK || 0.009) + airPitch;
  const latA = car.v * yawRate;
  const dynRoll = spec.leanIn
    ? Math.max(-0.38, Math.min(0.38, -latA * 0.06))
    : latA * (spec.rollK || 0.026);

  if (isFinite(sf) && isFinite(sb)) {
    const tgtPitch = Math.atan2(sf - sb, halfLen * 2) + dynPitch;
    car.pitch += (tgtPitch - car.pitch) * Math.min(1, dt * 9);
  }
  if (isFinite(sr) && isFinite(sl)) {
    const tgtRoll = (spec.leanIn ? 0 : Math.atan2(sl - sr, 1.7)) + dynRoll;
    car.roll += (tgtRoll - car.roll) * Math.min(1, dt * 10);
  }
  if (spec.kind === "bus_artic") {
    if (car.trailerYaw == null) car.trailerYaw = car.yaw;
    let dTra = car.yaw - car.trailerYaw;
    while (dTra > Math.PI) dTra -= Math.PI * 2;
    while (dTra < -Math.PI) dTra += Math.PI * 2;
    car.trailerYaw += Math.sin(dTra) * (car.v * dt / 6.2);
  }
  car.wheel += car.v * dt / (spec.kind === "scooter" ? 0.12 : 0.32);
}

/** The player vehicle's 3D geometry, pushed through quad(a, b, c, d, col) in world coords (x east, y up, -north). */
export function carGeometry(car, quad, skipChassis = false) {
  const spec = PLAYER_VEHICLES[car.vehIdx || 0] || PLAYER_VEHICLES[0];
  const kind = spec.kind || "car";
  const cy = Math.cos(car.yaw), sy = Math.sin(car.yaw);
  const cp = Math.cos(car.pitch), sp = Math.sin(car.pitch);
  const cr = Math.cos(car.roll || 0), srRoll = Math.sin(car.roll || 0);
  const f = [sy * cp, sp, -cy * cp];
  const r0 = [cy, 0, sy];
  const u0 = [-sy * sp, cp, cy * sp];
  const r = [r0[0] * cr + u0[0] * srRoll, r0[1] * cr + u0[1] * srRoll, r0[2] * cr + u0[2] * srRoll];
  const u = [u0[0] * cr - r0[0] * srRoll, u0[1] * cr - r0[1] * srRoll, u0[2] * cr - r0[2] * srRoll];
  const makeFrame = (ox, oy, oz, rr, uu, ff) => {
    const P = (x, yy, z) => [ox + rr[0] * x + uu[0] * yy + ff[0] * z,
    oy + rr[1] * x + uu[1] * yy + ff[1] * z,
    oz + rr[2] * x + uu[2] * yy + ff[2] * z];
    const box = (x0, x1, y0, y1, z0, z1, col, top) => {
      quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), col);
      quad(P(x1, y0, z1), P(x0, y0, z1), P(x0, y1, z1), P(x1, y1, z1), col);
      quad(P(x0, y0, z1), P(x0, y0, z0), P(x0, y1, z0), P(x0, y1, z1), col);
      quad(P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0), col);
      quad(P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1), top || col);
    };
    return { P, box };
  };
  const { P, box } = makeFrame(car.x, car.y + 0.05, -car.n, r, u, f);
  const GLASS = [0.09, 0.14, 0.21], TYRE = [0.07, 0.07, 0.08], LAMP = [1.6, 1.5, 1.2],
    TAIL = [1.3, 0.1, 0.08], TRIM = [0.18, 0.19, 0.21], RIM = [0.76, 0.78, 0.82];

  if (kind === "bike") {
    const BUBI = [0.48, 0.80, 0.14], JACKET = [0.18, 0.34, 0.58], PANTS = [0.16, 0.17, 0.22], HELM = [0.22, 0.24, 0.28];
    const octWheel = (zc, yc, rOut, rIn, hw) => {
      for (let k = 0; k < 8; k++) {
        const a0 = k * Math.PI * 0.25, a1 = (k + 1) * Math.PI * 0.25;
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const z0o = zc + c0 * rOut, y0o = yc + s0 * rOut, z1o = zc + c1 * rOut, y1o = yc + s1 * rOut;
        const z0i = zc + c0 * rIn, y0i = yc + s0 * rIn, z1i = zc + c1 * rIn, y1i = yc + s1 * rIn;
        quad(P(-hw, y0i, z0i), P(-hw, y0o, z0o), P(-hw, y1o, z1o), P(-hw, y1i, z1i), TYRE);
        quad(P(hw, y1i, z1i), P(hw, y1o, z1o), P(hw, y0o, z0o), P(hw, y0i, z0i), TYRE);
        quad(P(-hw, y0o, z0o), P(hw, y0o, z0o), P(hw, y1o, z1o), P(-hw, y1o, z1o), TYRE);
        if (k % 2 === 0) {
          quad(P(-0.012, y0i, z0i), P(0.012, y0i, z0i), P(0.012, yc, zc), P(-0.012, yc, zc), RIM);
        }
      }
      box(-0.045, 0.045, yc - 0.04, yc + 0.04, zc - 0.04, zc + 0.04, TRIM);
    };
    const tube = (y0, z0, y1, z1, rTube, col) => {
      const dz = z1 - z0, dy = y1 - y0, L = Math.hypot(dz, dy) || 1;
      const ny = (-dz / L) * rTube, nz = (dy / L) * rTube;
      quad(P(-rTube, y0 - ny, z0 - nz), P(rTube, y0 - ny, z0 - nz), P(rTube, y1 - ny, z1 - nz), P(-rTube, y1 - ny, z1 - nz), col);
      quad(P(rTube, y0 + ny, z0 + nz), P(-rTube, y0 + ny, z0 + nz), P(-rTube, y1 + ny, z1 + nz), P(rTube, y1 + ny, z1 + nz), col);
      quad(P(-rTube, y0 + ny, z0 + nz), P(-rTube, y0 - ny, z0 - nz), P(-rTube, y1 - ny, z1 - nz), P(-rTube, y1 + ny, z1 + nz), col);
      quad(P(rTube, y0 - ny, z0 - nz), P(rTube, y0 + ny, z0 + nz), P(rTube, y1 + ny, z1 + nz), P(rTube, y1 - ny, z1 - nz), col);
    };
    if (!skipChassis) {
      octWheel(-0.56, 0.31, 0.31, 0.24, 0.032);
      octWheel(0.56, 0.31, 0.31, 0.24, 0.032);
      tube(0.32, -0.56, 0.72, -0.20, 0.024, BUBI); // rear stay
      tube(0.32, -0.18, 0.74, 0.34, 0.028, BUBI); // step-through main tube
      tube(0.31, 0.56, 0.94, 0.32, 0.026, BUBI); // front fork + head tube
      tube(0.32, -0.18, 0.84, -0.22, 0.026, BUBI); // seat tube
      box(-0.07, 0.07, 0.83, 0.88, -0.29, -0.14, TRIM); // saddle
      box(-0.27, 0.27, 0.94, 0.99, 0.30, 0.36, TRIM);   // handlebars
      box(-0.16, 0.16, 0.72, 0.90, 0.42, 0.66, [0.15, 0.17, 0.19]); // Bubi front basket
      box(-0.04, 0.04, 0.78, 0.86, 0.64, 0.68, LAMP);
      box(-0.04, 0.04, 0.48, 0.56, -0.84, -0.80, TAIL);
      // Rotating crank spindle & pedals
      box(-0.06, 0.06, 0.30, 0.38, -0.22, -0.14, TRIM);
    }
    const thL = car.wheel * 1.6, thR = thL + Math.PI;
    for (const [sd, th] of [[-1, thL], [1, thR]]) {
      const fz = -0.18 + Math.cos(th) * 0.155, fy = 0.34 + Math.sin(th) * 0.155;
      const sx = sd * 0.07;
      if (!skipChassis) {
        quad(P(sx, 0.32, -0.18), P(sx, 0.36, -0.18), P(sx, fy + 0.02, fz), P(sx, fy - 0.02, fz), RIM);
        box(sx - 0.04, sx + 0.04, fy - 0.015, fy + 0.015, fz - 0.04, fz + 0.04, TRIM);
      }
    }
    const drawSeg = (x0, x1, y0, z0, y1, z1, rL, col) => {
      const dz = z1 - z0, dy = y1 - y0, L = Math.hypot(dz, dy) || 1;
      const ny = (-dz / L) * rL, nz = (dy / L) * rL;
      quad(P(x0, y0 - ny, z0 - nz), P(x1, y0 - ny, z0 - nz), P(x1, y1 - ny, z1 - nz), P(x0, y1 - ny, z1 - nz), col);
      quad(P(x1, y0 + ny, z0 + nz), P(x0, y0 + ny, z0 + nz), P(x0, y1 + ny, z1 + nz), P(x1, y1 + ny, z1 + nz), col);
      quad(P(x0, y0 + ny, z0 + nz), P(x0, y0 - ny, z0 - nz), P(x0, y1 - ny, z1 - nz), P(x0, y1 + ny, z1 + nz), col);
      quad(P(x1, y0 - ny, z0 - nz), P(x1, y0 + ny, z0 + nz), P(x1, y1 + ny, z1 + nz), P(x1, y1 - ny, z1 - nz), col);
    };
    const drawBailRagdoll = (bx, by, bn, bYaw, bPitch, bRoll, flail, jacket, pants, helm) => {
      const cyB = Math.cos(bYaw), syB = Math.sin(bYaw), cpB = Math.cos(bPitch), spB = Math.sin(bPitch);
      const crB = Math.cos(bRoll), srB = Math.sin(bRoll);
      const fB = [syB * cpB, spB, -cyB * cpB], r0B = [cyB, 0, syB], u0B = [-syB * spB, cpB, cyB * spB];
      const rB = [r0B[0] * crB + u0B[0] * srB, r0B[1] * crB + u0B[1] * srB, r0B[2] * crB + u0B[2] * srB];
      const uB = [u0B[0] * crB - r0B[0] * srB, u0B[1] * crB - r0B[1] * srB, u0B[2] * crB - r0B[2] * srB];
      const rb = makeFrame(bx, by, -bn, rB, uB, fB);
      rb.box(-0.16, 0.16, -0.25, 0.25, -0.14, 0.14, jacket);
      rb.box(-0.10, 0.10, 0.25, 0.48, -0.10, 0.10, helm);
      for (const sd of [-1, 1]) {
        const sFl = sd * flail;
        rb.box(sd * 0.16, sd * 0.34, 0.10 + sFl * 0.20, 0.26 + sFl * 0.20, -0.06 + sFl * 0.25, 0.08 + sFl * 0.25, jacket);
        rb.box(sd * 0.05, sd * 0.17, -0.68 - sFl * 0.15, -0.24, -0.08 - sFl * 0.22, 0.08 - sFl * 0.22, pants);
      }
    };
    if (car.bail) {
      const b = car.bail;
      const flail = b.landed ? 0.25 : Math.sin(b.t * 14);
      drawBailRagdoll(b.rx, b.ry, b.rn, b.rYaw, b.rPitch, b.rRoll, flail, JACKET, PANTS, HELM);
      return;
    }
    // 2-segment articulated hip -> bent knee -> circular pedal foot
    for (const [x0, x1, th] of [[-0.14, -0.06, thL], [0.06, 0.14, thR]]) {
      const fz = -0.18 + Math.cos(th) * 0.155, fy = 0.34 + Math.sin(th) * 0.155;
      const hz = -0.23, hy = 0.86;
      const kz = (hz + fz) * 0.5 + 0.17, ky = (hy + fy) * 0.5 + 0.08;
      drawSeg(x0, x1, hy, hz, ky, kz, 0.052, PANTS);
      drawSeg(x0, x1, ky, kz, fy, fz, 0.044, PANTS);
      box(x0 - 0.005, x1 + 0.005, fy - 0.02, fy + 0.05, fz - 0.05, fz + 0.09, TRIM);
    }
    box(-0.17, 0.17, 0.85, 1.24, -0.32, 0.06, JACKET);
    // Arms reaching from shoulders to handlebars
    for (const sd of [-1, 1]) {
      quad(P(sd * 0.14, 1.16, -0.04), P(sd * 0.18, 1.22, -0.04), P(sd * 0.25, 0.99, 0.32), P(sd * 0.20, 0.94, 0.32), JACKET);
      quad(P(sd * 0.20, 0.94, 0.32), P(sd * 0.25, 0.99, 0.32), P(sd * 0.18, 1.22, -0.04), P(sd * 0.14, 1.16, -0.04), JACKET);
    }
    box(-0.11, 0.11, 1.24, 1.49, -0.04, 0.16, HELM);
    return;
  }

  if (kind === "scooter") {
    const LIME = [0.30, 0.82, 0.16], JACKET = [0.22, 0.24, 0.30], PANTS = [0.14, 0.16, 0.21], HEADC = [0.82, 0.66, 0.54];
    if (!skipChassis) {
      for (const zc of [-0.46, 0.46]) {
        for (let k = 0; k < 8; k++) {
          const a0 = k * Math.PI * 0.25, a1 = (k + 1) * Math.PI * 0.25;
          const y0o = 0.125 + Math.sin(a0) * 0.125, z0o = zc + Math.cos(a0) * 0.125;
          const y1o = 0.125 + Math.sin(a1) * 0.125, z1o = zc + Math.cos(a1) * 0.125;
          const y0i = 0.125 + Math.sin(a0) * 0.065, z0i = zc + Math.cos(a0) * 0.065;
          const y1i = 0.125 + Math.sin(a1) * 0.065, z1i = zc + Math.cos(a1) * 0.065;
          quad(P(-0.032, y0i, z0i), P(-0.032, y0o, z0o), P(-0.032, y1o, z1o), P(-0.032, y1i, z1i), TYRE);
          quad(P(0.032, y1i, z1i), P(0.032, y1o, z1o), P(0.032, y0o, z0o), P(0.032, y0i, z0i), TYRE);
          quad(P(-0.032, y0o, z0o), P(0.032, y0o, z0o), P(0.032, y1o, z1o), P(-0.032, y1o, z1o), TYRE);
        }
        box(-0.038, 0.038, 0.08, 0.17, zc - 0.04, zc + 0.04, RIM);
      }
      box(-0.11, 0.11, 0.11, 0.16, -0.48, 0.38, LIME);
      // Angled stem column up to T-bar
      quad(P(-0.028, 0.16, 0.42), P(0.028, 0.16, 0.42), P(0.028, 1.14, 0.31), P(-0.028, 1.14, 0.31), LIME);
      quad(P(0.028, 0.16, 0.35), P(-0.028, 0.16, 0.35), P(-0.028, 1.14, 0.25), P(0.028, 1.14, 0.25), LIME);
      box(-0.22, 0.22, 1.12, 1.17, 0.26, 0.32, TRIM);
      box(-0.03, 0.03, 1.02, 1.10, 0.36, 0.40, LAMP);
      box(-0.03, 0.03, 0.14, 0.22, -0.52, -0.48, TAIL);
    }
    if (car.bail) {
      const b = car.bail;
      const cyB = Math.cos(b.rYaw), syB = Math.sin(b.rYaw), cpB = Math.cos(b.rPitch), spB = Math.sin(b.rPitch);
      const crB = Math.cos(b.rRoll), srB = Math.sin(b.rRoll);
      const fB = [syB * cpB, spB, -cyB * cpB], r0B = [cyB, 0, syB], u0B = [-syB * spB, cpB, cyB * spB];
      const rB = [r0B[0] * crB + u0B[0] * srB, r0B[1] * crB + u0B[1] * srB, r0B[2] * crB + u0B[2] * srB];
      const uB = [u0B[0] * crB - r0B[0] * srB, u0B[1] * crB - r0B[1] * srB, u0B[2] * crB - r0B[2] * srB];
      const rb = makeFrame(b.rx, b.ry, -b.rn, rB, uB, fB);
      const flail = b.landed ? 0.25 : Math.sin(b.t * 14);
      rb.box(-0.16, 0.16, -0.25, 0.25, -0.14, 0.14, JACKET);
      rb.box(-0.10, 0.10, 0.25, 0.48, -0.10, 0.10, HEADC);
      for (const sd of [-1, 1]) {
        const sFl = sd * flail;
        rb.box(sd * 0.16, sd * 0.34, 0.10 + sFl * 0.20, 0.26 + sFl * 0.20, -0.06 + sFl * 0.25, 0.08 + sFl * 0.25, JACKET);
        rb.box(sd * 0.05, sd * 0.17, -0.68 - sFl * 0.15, -0.24, -0.08 - sFl * 0.22, 0.08 - sFl * 0.22, PANTS);
      }
      return;
    }
    box(-0.12, 0.12, 0.16, 0.88, -0.18, 0.06, PANTS);
    box(-0.16, 0.16, 0.88, 1.40, -0.20, 0.08, JACKET);
    // Rider arms reaching forward from shoulders to T-bar grips
    for (const sd of [-1, 1]) {
      quad(P(sd * 0.13, 1.28, 0.04), P(sd * 0.18, 1.33, 0.04), P(sd * 0.20, 1.16, 0.28), P(sd * 0.15, 1.12, 0.28), JACKET);
      quad(P(sd * 0.15, 1.12, 0.28), P(sd * 0.20, 1.16, 0.28), P(sd * 0.18, 1.33, 0.04), P(sd * 0.13, 1.28, 0.04), JACKET);
    }
    box(-0.10, 0.10, 1.40, 1.63, -0.10, 0.08, HEADC);
    return;
  }

  if (kind === "bus_solo" || kind === "trolley" || kind === "bus_artic") {
    const isTrol = kind === "trolley", isArtic = kind === "bus_artic";
    const MAIN = isTrol ? [0.78, 0.11, 0.14] : [0.06, 0.56, 0.88];
    const WHITE = [0.90, 0.91, 0.93], LED = [1.45, 0.92, 0.18], AC = [0.74, 0.76, 0.78];
    const hw = 1.27, H = isTrol ? 3.28 : 3.16;
    const drawModule = (mBox, z0, z1, hasFront, hasRear, axles) => {
      mBox(-hw, hw, 0.22, 0.44, z0, z1, TRIM);
      mBox(-hw, hw, 0.44, 1.08, z0, z1, MAIN);
      mBox(-hw * 0.99, hw * 0.99, 1.08, 2.58, z0 + 0.15, z1 - 0.12, GLASS);
      mBox(-hw, hw, 2.58, H - 0.14, z0, z1, WHITE);
      mBox(-hw * 0.82, hw * 0.82, H - 0.14, H, z0 + 0.2, z1 - 0.2, AC);
      for (const zp of [z0 + 0.12, (z0 + z1) * 0.5, z1 - 0.15]) {
        mBox(-hw - 0.01, hw + 0.01, 1.08, 2.58, zp - 0.08, zp + 0.08, TRIM);
      }
      // Kerbside (right = +hw) double doors: painted lower kickplate + tall reflective glass upper leaves
      for (const dz of (hasFront && hasRear ? [z0 + 1.4, 0.0, z1 - 1.5] : hasFront ? [0.2, z1 - 1.5] : [z0 + 1.6])) {
        mBox(hw - 0.01, hw + 0.018, 0.32, 2.54, dz - 0.64, dz + 0.64, TRIM);
        mBox(hw - 0.01, hw + 0.024, 0.34, 0.62, dz - 0.58, dz + 0.58, MAIN);
        mBox(hw - 0.01, hw + 0.026, 0.62, 2.48, dz - 0.58, dz + 0.58, GLASS);
        mBox(hw - 0.01, hw + 0.030, 0.34, 2.50, dz - 0.03, dz + 0.03, TRIM);
      }
      for (const az of axles) {
        mBox(-hw - 0.01, -hw + 0.16, 0.22, 0.96, az - 0.54, az + 0.54, TRIM);
        mBox(hw - 0.16, hw + 0.01, 0.22, 0.96, az - 0.54, az + 0.54, TRIM);
        for (const sg of [-1, 1]) {
          mBox(sg < 0 ? -hw - 0.04 : hw - 0.14, sg < 0 ? -hw + 0.14 : hw + 0.04, 0.0, 0.86, az - 0.44, az + 0.44, TYRE);
          mBox(sg < 0 ? -hw - 0.055 : hw - 0.04, sg < 0 ? -hw + 0.04 : hw + 0.055, 0.20, 0.66, az - 0.22, az + 0.22, RIM);
        }
      }
      mBox(-0.9, 0.9, H, H + 0.22, (z0 + z1) * 0.5 - 1.1, (z0 + z1) * 0.5 + 1.1, AC);
      if (hasFront) {
        for (const x of [-0.95, 0.95]) mBox(x - 0.16, x + 0.16, 0.52, 0.78, z1 - 0.02, z1 + 0.04, LAMP);
        mBox(-0.56, 0.56, 2.60, 2.86, z1 - 0.02, z1 + 0.04, LED);
      }
      if (hasRear) {
        for (const x of [-1.04, 1.04]) mBox(x - 0.11, x + 0.11, 0.56, 1.04, z0 - 0.04, z0 + 0.02, TAIL);
      }
    };
    if (isArtic) {
      drawModule(box, -1.6, 8.8, true, false, [-0.3, 6.2]);
      const tYaw = car.trailerYaw != null ? car.trailerYaw : car.yaw;
      const tCy = Math.cos(tYaw), tSy = Math.sin(tYaw);
      const tF = [tSy * cp, sp, -tCy * cp], tR = [tCy, 0, tSy];
      const pivX = car.x - f[0] * 1.9, pivY = car.y + 0.05 - f[1] * 1.9, pivZ = -car.n - f[2] * 1.9;
      const tFrame = makeFrame(pivX, pivY, pivZ, tR, u0, tF);
      // Seamless vertex-to-vertex flexing accordion bellows between front body (-1.6) and trailer front (-0.35)
      quad(P(-1.08, 0.42, -1.6), tFrame.P(-1.08, 0.42, -0.35), tFrame.P(-1.08, H - 0.22, -0.35), P(-1.08, H - 0.22, -1.6), TRIM);
      quad(tFrame.P(1.08, 0.42, -0.35), P(1.08, 0.42, -1.6), P(1.08, H - 0.22, -1.6), tFrame.P(1.08, H - 0.22, -0.35), TRIM);
      quad(P(-1.08, H - 0.22, -1.6), tFrame.P(-1.08, H - 0.22, -0.35), tFrame.P(1.08, H - 0.22, -0.35), P(1.08, H - 0.22, -1.6), TRIM);
      drawModule(tFrame.box, -7.1, -0.35, false, true, [-4.9]);
    } else {
      drawModule(box, -5.9, 5.9, true, true, [-3.3, 3.4]);
      if (isTrol) {
        for (const px of [-0.30, 0.30]) {
          quad(P(px - 0.04, H + 0.22, -1.0), P(px + 0.04, H + 0.22, -1.0),
            P(px + 0.03, 5.52, -5.2), P(px - 0.03, 5.52, -5.2), TRIM);
        }
      }
    }
    return;
  }

  const BODY = [0.62, 0.10, 0.09];
  box(-0.88, 0.88, 0.32, 0.95, -2.1, 2.1, BODY);
  box(-0.80, 0.80, 0.95, 1.45, -1.3, 0.75, GLASS, BODY);
  box(-0.82, 0.82, 1.45, 1.50, -1.2, 0.65, BODY);
  box(-0.89, 0.89, 0.30, 0.42, -2.12, 2.12, TRIM);
  for (const x of [-0.62, 0.62]) {
    box(x - 0.18, x + 0.18, 0.62, 0.78, 2.08, 2.13, LAMP);
    box(x - 0.18, x + 0.18, 0.66, 0.80, -2.13, -2.08, TAIL);
  }
  for (const z of [-1.35, 1.35]) for (const x of [-0.84, 0.84]) {
    box(x - 0.13, x + 0.13, 0.0, 0.64, z - 0.32, z + 0.32, TYRE);
  }
}
