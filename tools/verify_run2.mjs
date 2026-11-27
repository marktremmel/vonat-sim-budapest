import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING RUN 2: FLEET, BKK BUSES, TROLLEYBUSES & MICROMOBILITY ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 8118;
const CDP_PORT = 9254;
const userDataDir = `/tmp/chrome-test-run2-${Date.now()}`;
fs.mkdirSync(userDataDir, { recursive: true });

const server = http.createServer((req, res) => {
  const rawPath = decodeURIComponent(req.url.split("?")[0]);
  const reqPath = rawPath === "/" ? "/szob-fele.html" : rawPath;
  if (reqPath === "/favicon.ico") {
    res.writeHead(204);
    res.end();
    return;
  }
  let filePath = null;
  if (reqPath.startsWith("/docs/")) {
    const candidate = path.resolve(DOCS_DIR, reqPath.slice("/docs/".length));
    if (candidate.startsWith(DOCS_DIR + path.sep)) filePath = candidate;
  } else {
    const candidate = path.resolve(DIST_DIR, reqPath.replace(/^\/+/, ""));
    if (candidate === DIST_DIR || candidate.startsWith(DIST_DIR + path.sep)) filePath = candidate;
  }
  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end("Not found: " + reqPath);
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    ".html": "text/html",
    ".js": "application/javascript",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".webp": "image/webp",
    ".bin": "audio/octet-stream",
    ".m4a": "audio/mp4",
    ".css": "text/css"
  };
  res.writeHead(200, {
    "Content-Type": types[ext] || "application/octet-stream",
    "Cache-Control": "no-store"
  });
  fs.createReadStream(filePath).pipe(res);
});

let chrome = null;
let ws = null;
try {
  await new Promise(r => server.listen(HTTP_PORT, r));
  console.log(`HTTP server on http://127.0.0.1:${HTTP_PORT}`);

  const chromeArgs = [
    "--headless=new",
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${userDataDir}`,
    "--use-gl=angle",
    "--use-angle=metal",
    "--window-size=1280,800",
    "about:blank"
  ];
  const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  chrome = spawn(chromePath, chromeArgs);

  const targetUrl = `http://127.0.0.1:${HTTP_PORT}/szob-fele.html?line=line70`;
  let tab = null;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 200));
    try {
      const tabRes = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?${targetUrl}`, { method: "PUT" });
      if (tabRes.ok) {
        tab = await tabRes.json();
        break;
      }
    } catch {}
  }
  if (!tab || !tab.webSocketDebuggerUrl) {
    throw new Error("Failed to connect to Chrome tab CDP");
  }

  ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let msgId = 1;
  const callbacks = new Map();
  const errors = [];
  const warnings = [];

  ws.onmessage = (evt) => {
    const msg = JSON.parse(evt.data);
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params?.exceptionDetails;
      errors.push(`Exception: ${d?.text || ""} ${d?.exception?.description || ""}`);
    } else if (msg.method === "Runtime.consoleAPICalled") {
      const type = msg.params?.type;
      const text = (msg.params?.args || []).map(a => a.value ?? a.description ?? "").join(" ");
      if (type === "error" || /GL_INVALID|shader|COMPILE/i.test(text)) errors.push(`Console[${type}]: ${text}`);
      else if (type === "warning" && /GL_|WebGL|shader/i.test(text)) warnings.push(`Warn: ${text}`);
    } else if (msg.method === "Log.entryAdded") {
      const e = msg.params?.entry;
      if (e && (e.level === "error" || /GL_INVALID|WebGL|shader/i.test(e.text || ""))) {
        errors.push(`Log[${e.level}]: ${e.text}`);
      }
    }
    if (callbacks.has(msg.id)) {
      const cb = callbacks.get(msg.id);
      callbacks.delete(msg.id);
      if (msg.error) cb.reject(msg.error);
      else cb.resolve(msg.result);
    }
  };

  function send(method, params = {}) {
    const id = msgId++;
    return new Promise((resolve, reject) => {
      callbacks.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async function captureScreenshot(filename) {
    const res = await send("Page.captureScreenshot", { format: "jpeg", quality: 92 });
    const buf = Buffer.from(res.data, "base64");
    const outPath = path.join(ARTIFACT_DIR, filename);
    fs.writeFileSync(outPath, buf);
    console.log(`Saved screenshot: ${outPath} (${buf.length} bytes)`);
  }

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false
  });

  console.log("Waiting for game boot...");
  let booted = false;
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 500));
    const res = await send("Runtime.evaluate", {
      expression: "Boolean(window.SIM && window.SIM.state && window.SIM.state.bootMs && window.SIM.trams && window.SIM.shadowMap)"
    });
    if (res?.result?.value) { booted = true; break; }
  }
  if (!booted) {
    if (errors.length) console.error("Boot errors:\n" + errors.join("\n"));
    throw new Error("Game failed to boot within timeout");
  }
  await new Promise(r => setTimeout(r, 1500));

  // Verify routes, #tramBar buttons, shadows, and clean viewport
  const featureRes = await send("Runtime.evaluate", {
    awaitPromise: true,
    returnByValue: true,
    expression: `(() => {
      if (window.__toggleMenu) window.__toggleMenu(false);
      if (window.__setBare) window.__setBare(2);
      const s = window.SIM.state;
      s.menu = false; s.paused = false; s.sharp = 3.0; s.dynRes = 1.0; s.resT = -999;
      window.dispatchEvent(new Event("resize"));
      s.tour = null; s.fly = null; s.follow = false; s.followIdx = -1;
      s.cab = false; s.passenger = null; s.tram = null;
      if (s.person) s.person.active = false;
      if (s.car) s.car.active = false;
      if (s.plane) s.plane.active = false;
      if (s.drone) s.drone.active = false;
      s.hour = 15.6; s.day = 165; s.wxChanging = false;
      if (window.__setWeather) window.__setWeather("derult");
      s.fog = 1.0; s.danube = 0; s.messages = []; s.map = false;

      const shEl = document.getElementById("gfxShadow");
      if (shEl) {
        shEl.value = "2";
        shEl.dispatchEvent(new Event("change"));
      }
      window.SIM.tick(performance.now());
      const tr = window.SIM.trams();
      const routes = tr ? tr.routes : [];
      const refs = [...new Set(routes.map(r => r.ref + ":" + (r.mode || "tram")))];
      const hasTrams = ["1", "2", "3", "4", "6", "56", "61"].every(k => routes.some(r => r.ref === k && r.mode === "tram"));
      const hasBuses = ["7E", "9", "16", "105"].every(k => routes.some(r => r.ref === k && r.mode === "bus"));
      const hasTrolleys = ["70", "72", "76"].every(k => routes.some(r => r.ref === k && r.mode === "trolley"));
      const bar = document.getElementById("tramBar");
      const busBtns = bar ? bar.querySelectorAll("button.bkk-bus").length : 0;
      const trolBtns = bar ? bar.querySelectorAll("button.bkk-trol").length : 0;
      const sm = window.SIM.shadowMap();

      const m = document.getElementById("menu"); if (m) m.style.display = "none";
      const p = document.getElementById("panel"); if (p) p.style.display = "none";
      const mm = document.getElementById("minimap"); if (mm) mm.style.display = "none";
      return {
        routesCount: routes.length,
        hasTrams, hasBuses, hasTrolleys,
        busBtns, trolBtns,
        shadowActive: Boolean(sm && sm.active && sm.size === 2048),
        refsSample: refs.slice(0, 20)
      };
    })()`
  });
  const fv = featureRes?.result?.value;
  console.log("Route & UI feature checks:", JSON.stringify(fv));
  if (!fv?.hasTrams || !fv?.hasBuses || !fv?.hasTrolleys || fv.busBtns < 4 || fv.trolBtns < 3 || !fv.shadowActive) {
    errors.push(`Run 2 feature checks failed: ${JSON.stringify(fv)}`);
  }

  async function waitTilesAndStep(steps = 30) {
    const tStart = Date.now();
    while (Date.now() - tStart < 14000) {
      await new Promise(r => setTimeout(r, 350));
      const st = await send("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => {
          window.SIM.tick(performance.now());
          const c = window.SIM.city ? window.SIM.city() : null;
          return { loaded: c ? c.loaded.size : 0, pending: c ? c.pending.size : 0, queue: c ? c.queue.length : 0 };
        })()`
      });
      const v = st?.result?.value;
      if (Date.now() - tStart >= 2500 && v && v.pending === 0 && v.queue === 0 && v.loaded > 0) break;
    }
    await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const s = window.SIM.state;
        s.paused = false; s.sharp = 3.0; s.dynRes = 1.0; s.resT = -999;
        window.dispatchEvent(new Event("resize"));
        window.SIM.step(${steps}, 50);
        window.SIM.tick(performance.now());
      })()`
    });
    await new Promise(r => setTimeout(r, 200));
  }

  async function frameActiveRoute({ ref, midOff, camRight = 14, camFwd = 15, camUp = 6.2, fov = 62, file, targetHint = [21600, 4900] }) {
    // 1. Find an active vehicle on ref closest to targetHint, load tiles there, pause & frame it
    const pick = await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const s = window.SIM.state;
        s.paused = false; s.fly = null; s.car && (s.car.active = false); s.tram = null;
        s.fov = ${fov};
        const tr = window.SIM.trams();
        const tSec = s.hour * 3600;
        let best = null;
        for (let ri = 0; ri < tr.routes.length; ri++) {
          const r = tr.routes[ri];
          if (r.ref !== ${JSON.stringify(ref)}) continue;
          const t0 = Math.max(4.5 * 3600, Math.floor((tSec - 4.5 * 3600 - r.phase) / r.head) * r.head + r.phase + 4.5 * 3600 - 2 * r.head);
          for (let k = 0; k < 6; k++) {
            const dep = t0 + k * r.head;
            const age = tSec - dep;
            if (age < 40 || age > 2400) continue;
            const front = tr.sAt(r, age);
            if (front < 80 || front > r.len - 80) continue;
            const midS = Math.max(10, front - ${midOff});
            const pt = tr.at(r, midS);
            const d = Math.hypot(pt.x - ${targetHint[0]}, pt.n - ${targetHint[1]});
            if (!best || d < best.d) best = { ri, dep, age, front, midS, pt, d };
          }
        }
        if (!best) return null;
        const p = best.pt;
        const rx = p.fn, rn = -p.fx;
        const eyeX = p.x + rx * ${camRight} + p.fx * ${camFwd};
        const eyeN = p.n + rn * ${camRight} + p.fn * ${camFwd};
        const eyeZ = p.y + ${camUp};
        const dx = p.x - eyeX, dn = p.n - eyeN, dz = (p.y + 1.4) - eyeZ;
        s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
        s.yaw = Math.atan2(dx, dn);
        s.pitch = dz / (Math.hypot(dx, dn) || 1);
        window.SIM.tick(performance.now());
        return { ri: best.ri, dep: best.dep, pt: best.pt };
      })()`
    });
    const info = pick?.result?.value;
    if (!info) {
      errors.push(`Could not find active ${ref} service near Central Budapest`);
      return;
    }
    await waitTilesAndStep(16);

    // Re-aim at updated vehicle position after stepping
    await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const s = window.SIM.state;
        const tr = window.SIM.trams();
        const r = tr.routes[${info.ri}];
        const age = s.hour * 3600 - ${info.dep};
        const front = tr.sAt(r, Math.max(0, age));
        const p = tr.at(r, Math.max(10, front - ${midOff}));
        const rx = p.fn, rn = -p.fx;
        const eyeX = p.x + rx * ${camRight} + p.fx * ${camFwd};
        const eyeN = p.n + rn * ${camRight} + p.fn * ${camFwd};
        const eyeZ = p.y + ${camUp};
        const dx = p.x - eyeX, dn = p.n - eyeN, dz = (p.y + 1.4) - eyeZ;
        s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
        s.yaw = Math.atan2(dx, dn);
        s.pitch = dz / (Math.hypot(dx, dn) || 1);
        s.fov = ${fov};
        window.SIM.tick(performance.now());
      })()`
    });
    await new Promise(r => setTimeout(r, 200));
    await captureScreenshot(file);
  }

  // 1. Upgraded Combino Supra (Route 4 on Nagykorut / Margit korut)
  console.log("Shot 1: Upgraded Combino Supra (4)...");
  await frameActiveRoute({
    ref: "4", midOff: 22, camRight: 16, camFwd: 18, camUp: 7.0, fov: 62,
    file: "run2_1_combino_caf_trams.jpg", targetHint: [22250, 4450]
  });

  // 3. Scheduled Crimson BKK Trolleybus (Route 72 with twin overhead poles)
  console.log("Shot 3: BKK Crimson Trolleybus (72)...");
  await frameActiveRoute({
    ref: "72", midOff: 5.8, camRight: 11.5, camFwd: 12.5, camUp: 5.2, fov: 58,
    file: "run2_3_bkk_red_trolleybus.jpg", targetHint: [21500, 5200]
  });

  // Check roadTraffic vehicle mix near Andrássy / Blaha
  const trafficMix = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const rt = window.SIM.roadTraffic;
      if (!rt) return null;
      rt.closeTraffic = true;
      rt.populate(21700, 5250, 1400);
      window.SIM.step(12, 50);
      const counts = {};
      for (const v of rt.vehicles) {
        const k = (v.type && v.type.kind) || v.kind || "unknown";
        counts[k] = (counts[k] || 0) + 1;
      }
      return { total: rt.vehicles.length, counts };
    })()`
  });
  const tmv = trafficMix?.result?.value;
  console.log("Road traffic fleet distribution:", JSON.stringify(tmv));
  const cMap = (tmv && tmv.counts) || {};
  if (!tmv || tmv.total < 10 || ((cMap.bike || 0) + (cMap.scooter || 0) + (cMap.bus_artic || 0)) === 0) {
    errors.push(`Road traffic fleet distribution check failed: ${JSON.stringify(tmv)}`);
  }

  // Helper to spawn player vehicle at (east, north), load tiles, drive & frame a close 3/4 view
  async function driveAndShootPlayerVehicle({ name, east, north, vehIdx, steerKey, steps, camRight, camFwd, camUp, fov, file }) {
    console.log(`Capturing ${name} (vehIdx=${vehIdx}) at (${east}, ${north})...`);
    await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const s = window.SIM.state;
        s.fly = { p: [${east}, (window.SIM.demAt(${east}, ${north}) || 105) + 45, ${-north}], speed: 0 };
        window.SIM.tick(performance.now());
      })()`
    });
    await waitTilesAndStep(10);

    const drvRes = await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const s = window.SIM.state;
        s.fly = null; s.follow = false; s.followIdx = -1; s.cab = false; s.tram = null;
        if (s.car) s.car.active = false;
        s.fly = { p: [${east}, (window.SIM.demAt(${east}, ${north}) || 105) + 8, ${-north}], speed: 0 };
        window.SIM.tick(performance.now());
        s.fly = null;
        // Toggle player car on nearest road via Shift+A (and release KeyA explicitly)
        window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA", key: "A", shiftKey: true, bubbles: true }));
        window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA", key: "a", bubbles: true }));
        if (!s.car || !s.car.active) return { ok: false };
        s.car.vehIdx = ${vehIdx};
        // Hold throttle + steer keys across simulation steps
        window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", key: "w", bubbles: true }));
        ${steerKey ? `window.dispatchEvent(new KeyboardEvent("keydown", { code: ${JSON.stringify(steerKey)}, key: "d", bubbles: true }));` : ""}
        window.SIM.step(${steps}, 50);
        window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW", key: "w", bubbles: true }));
        ${steerKey ? `window.dispatchEvent(new KeyboardEvent("keyup", { code: ${JSON.stringify(steerKey)}, key: "d", bubbles: true }));` : ""}

        // Aim free cam right beside & ahead of vehicle's midpoint so detail + lean/articulation + shadow show clearly
        const c = s.car;
        const yaw = c.yaw || 0;
        const fx = Math.sin(yaw), fn = Math.cos(yaw);
        const rx = fn, rn = -fx;
        const midShift = ${vehIdx === 7 ? -2.2 : 0};
        const tx = c.x + fx * midShift, tn = c.n + fn * midShift, ty = c.y + 1.05;
        const eyeX = tx + rx * ${camRight} + fx * ${camFwd};
        const eyeN = tn + rn * ${camRight} + fn * ${camFwd};
        const eyeZ = c.y + ${camUp};
        const dx = tx - eyeX, dn = tn - eyeN, dz = ty - eyeZ;
        s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
        s.yaw = Math.atan2(dx, dn);
        s.pitch = dz / (Math.hypot(dx, dn) || 1);
        s.fov = ${fov};
        window.SIM.tick(performance.now());
        let articBend = c.yaw - (c.trailerYaw != null ? c.trailerYaw : c.yaw);
        while (articBend > Math.PI) articBend -= Math.PI * 2;
        while (articBend < -Math.PI) articBend += Math.PI * 2;
        return {
          ok: true,
          vehIdx: c.vehIdx,
          v: +c.v.toFixed(2),
          roll: +(c.roll || 0).toFixed(4),
          trailerYaw: +(c.trailerYaw || 0).toFixed(4),
          articBend: +articBend.toFixed(4)
        };
      })()`
    });
    const dv = drvRes?.result?.value;
    console.log(`${name} drive metrics:`, JSON.stringify(dv));
    if (!dv?.ok) errors.push(`${name} failed to spawn/drive`);
    await new Promise(r => setTimeout(r, 200));
    await captureScreenshot(file);
    return dv;
  }

  // 2. Player 18m Articulated BKK/Arriva Bus (vehIdx = 7) turning on Rákóczi út
  const articDv = await driveAndShootPlayerVehicle({
    name: "2 - BKK Articulated Bus (18 m) mid-turn",
    east: 21680, north: 4255, vehIdx: 7, steerKey: "KeyD", steps: 48,
    camRight: 13.5, camFwd: 13.5, camUp: 5.5, fov: 58,
    file: "run2_2_bkk_artic_bus_7e.jpg"
  });
  if (articDv && (Math.abs(articDv.v) < 2.0 || Math.abs(articDv.articBend) < 0.08)) {
    errors.push(`Articulated bus did not articulate noticeably: ${JSON.stringify(articDv)}`);
  }

  // 4. Player MOL Bubi Bicycle (vehIdx = 9) leaning into a turn on Andrássy út
  const bikeDv = await driveAndShootPlayerVehicle({
    name: "4 - MOL Bubi Bicycle leaning turn",
    east: 21700, north: 5285, vehIdx: 9, steerKey: "KeyD", steps: 30,
    camRight: 3.1, camFwd: 3.2, camUp: 1.9, fov: 52,
    file: "run2_4_mol_bubi_bike.jpg"
  });
  if (bikeDv && Math.abs(bikeDv.roll) < 0.08) {
    errors.push(`MOL Bubi bike did not lean into turn: ${JSON.stringify(bikeDv)}`);
  }

  // 5. Player Electric Kick Scooter (vehIdx = 10) near Deák / Bajcsy-Zsilinszky út
  const scootDv = await driveAndShootPlayerVehicle({
    name: "5 - E-Scooter Micromobility",
    east: 21095, north: 4755, vehIdx: 10, steerKey: "KeyA", steps: 24,
    camRight: 2.8, camFwd: 2.9, camUp: 2.0, fov: 54,
    file: "run2_5_escooter_micromobility.jpg"
  });
  if (scootDv && Math.abs(scootDv.roll) < 0.08) {
    errors.push(`E-scooter did not lean into turn: ${JSON.stringify(scootDv)}`);
  }

  console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
  if (errors.length) console.error(errors.join("\n"));
  if (warnings.length) console.warn(warnings.join("\n"));
  if (errors.length) process.exitCode = 1;
} finally {
  if (ws) try { ws.close(); } catch {}
  if (chrome) try { chrome.kill(); } catch {}
  try { server.close(); } catch {}
}
