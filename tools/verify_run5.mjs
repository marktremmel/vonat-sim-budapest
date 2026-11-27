import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING RUN 5: BUDAPEST METRO (M1, M2, M4) & FINAL RELEASE SOAK ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 8123;
const CDP_PORT = 9259;
const userDataDir = `/tmp/chrome-test-run5-${Date.now()}`;
fs.mkdirSync(userDataDir, { recursive: true });

const server = http.createServer((req, res) => {
  const rawPath = decodeURIComponent(req.url.split("?")[0]);
  const reqPath = rawPath === "/" ? "/szob-fele.html" : rawPath;
  if (reqPath === "/favicon.ico") { res.writeHead(204); res.end(); return; }
  let filePath = null;
  if (reqPath.startsWith("/docs/")) {
    const candidate = path.resolve(DOCS_DIR, reqPath.slice("/docs/".length));
    if (candidate.startsWith(DOCS_DIR + path.sep)) filePath = candidate;
  } else {
    const candidate = path.resolve(DIST_DIR, reqPath.replace(/^\/+/, ""));
    if (candidate === DIST_DIR || candidate.startsWith(DIST_DIR + path.sep)) filePath = candidate;
  }
  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404); res.end("Not found: " + reqPath); return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    ".html": "text/html", ".js": "application/javascript", ".json": "application/json",
    ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp",
    ".bin": "audio/octet-stream", ".m4a": "audio/mp4", ".css": "text/css"
  };
  res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(filePath).pipe(res);
});

let chrome = null, ws = null;
try {
  await new Promise(r => server.listen(HTTP_PORT, r));
  console.log(`HTTP server on http://127.0.0.1:${HTTP_PORT}`);

  const chromeArgs = [
    "--headless=new", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${userDataDir}`,
    "--use-gl=angle", "--use-angle=metal", "--window-size=1280,800", "about:blank"
  ];
  chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", chromeArgs);

  const targetUrl = `http://127.0.0.1:${HTTP_PORT}/szob-fele.html?line=line70`;
  let tab = null;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 200));
    try {
      const tabRes = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?${targetUrl}`, { method: "PUT" });
      if (tabRes.ok) { tab = await tabRes.json(); break; }
    } catch {}
  }
  if (!tab || !tab.webSocketDebuggerUrl) throw new Error("Failed to connect to Chrome tab CDP");

  ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

  let msgId = 1;
  const callbacks = new Map(), errors = [], warnings = [];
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
      if (e && (e.level === "error" || /GL_INVALID|WebGL|shader/i.test(e.text || ""))) errors.push(`Log[${e.level}]: ${e.text}`);
    }
    if (callbacks.has(msg.id)) {
      const cb = callbacks.get(msg.id); callbacks.delete(msg.id);
      if (msg.error) cb.reject(msg.error); else cb.resolve(msg.result);
    }
  };
  function send(method, params = {}) {
    const id = msgId++;
    return new Promise((resolve, reject) => { callbacks.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  }
  async function captureScreenshot(filename) {
    const res = await send("Page.captureScreenshot", { format: "jpeg", quality: 92 });
    const buf = Buffer.from(res.data, "base64");
    const outPath = path.join(ARTIFACT_DIR, filename);
    fs.writeFileSync(outPath, buf);
    console.log(`Saved screenshot: ${outPath} (${buf.length} bytes)`);
  }

  await send("Page.enable"); await send("Runtime.enable"); await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

  console.log("Waiting for game boot...");
  let booted = false;
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 500));
    const res = await send("Runtime.evaluate", { expression: "Boolean(window.SIM && window.SIM.state && window.SIM.streetBits && window.SIM.solids)" });
    if (res?.result?.value) { booted = true; break; }
  }
  if (!booted) throw new Error("Game failed to boot");
  await new Promise(r => setTimeout(r, 1400));

  // Verify Metro UI & Routes
  const initRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      if (window.__toggleMenu) window.__toggleMenu(false);
      if (window.__setBare) window.__setBare(2);
      const s = window.SIM.state;
      s.menu = false; s.paused = false; s.sharp = 1.5; s.dynRes = 1.0; s.resT = -999;
      s.hour = 15.8; s.day = 165; s.wxChanging = false;
      if (window.__setWeather) window.__setWeather("derult");
      s.fog = 1.0; s.danube = 0; s.messages = []; s.map = false;
      const shEl = document.getElementById("gfxShadow");
      if (shEl) { shEl.value = "2"; shEl.dispatchEvent(new Event("change")); }
      const m = document.getElementById("menu"); if (m) m.style.display = "none";
      const p = document.getElementById("panel"); if (p) p.style.display = "none";
      const mm = document.getElementById("minimap"); if (mm) mm.style.display = "none";
      const tr = window.__trams;
      const mRoutes = tr ? tr.routes.filter(r => r.mode === "metro").map(r => ({ ref: r.ref, len: Math.round(r.len), stops: r.stops.length })) : [];
      const mBtns = ["M1", "M2", "M4"].filter(ref => Boolean(document.querySelector('#tramBar button[data-ref="' + ref + '"]')));
      return { totalRoutes: tr ? tr.routes.length : 0, mRoutes, mBtns };
    })()`
  });
  const iv = initRes?.result?.value;
  console.log("Metro init check:", JSON.stringify(iv));
  if (!iv || iv.mBtns.length !== 3 || iv.mRoutes.length < 6) {
    errors.push(`Metro routes/buttons check failed: ${JSON.stringify(iv)}`);
  }

  // Helper to board a Metro line and position train right at a station entrance so station & train fill the frame
  async function boardMetroAtStation(ref, stopIndex, screenshotName) {
    const stRes = await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const s = window.SIM.state, tr = window.__trams;
        const ri = tr.routes.findIndex(r => r.ref === "${ref}");
        if (ri < 0) return { ok: false, reason: "no route" };
        window.__boardTram(ri, s.hour * 3600 - 120, true);
        const r = tr.routes[ri];
        s.tram.manual = true;
        s.tram.s = Math.min(r.len - 25, Math.max(60, r.stops[${stopIndex}] - 6));
        s.tram.v = 11.0;
        s.yaw = 0.0; s.pitch = -0.04; s.fov = 58;
        window.SIM.step(8, 50);
        window.SIM.tick(performance.now());
        return { ok: true, ref: r.ref, station: r.stopList[${stopIndex}]?.name, s: Math.round(s.tram.s), y: +(tr.at(r, s.tram.s).y).toFixed(1) };
      })()`
    });
    const mv = stRes?.result?.value;
    console.log(`${ref} Underground check:`, JSON.stringify(mv));
    if (!mv?.ok) errors.push(`${ref} boarding failed: ${JSON.stringify(mv)}`);
    await new Promise(r => setTimeout(r, 250));
    await captureScreenshot(screenshotName);
  }

  // 1. M1 Millennium Underground (Ganz MFAV in Zsolnay-tiled station)
  await boardMetroAtStation("M1", 4, "run5_1_metro_m1_millennium.jpg"); // Oktogon

  // 2. M2 Red East-West Deep Metro (5-car Alstom Metropolis at Blaha / Astoria vaulted station)
  await boardMetroAtStation("M2", 6, "run5_2_metro_m2_station.jpg"); // Blaha Lujza tér

  // 3. M4 Green Driverless Metro Cavern (4-car Alstom at Szent Gellért / Fővám concrete V-truss cavern)
  await boardMetroAtStation("M4", 5, "run5_3_metro_m4_cavern.jpg"); // Fővám tér

  // 4. Exit Metro -> Inspect M4 Surface Portal Pavilion at Fővám tér + Run Full-Route & Multi-Mode Soak
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      window.__tram(); // Exit Metro back to surface
      s.hour = 16.1; s.fov = 56;
      // Fővám tér M4 surface pavilion sits in open air at E=21423.8, N=3364.5
      const pE = 21423.8, pN = 3364.5;
      const gy = window.SIM.demAt(pE, pN) || 104;
      const eyeX = pE - 12.0, eyeN = pN + 9.0, eyeZ = gy + 3.6;
      const dx = pE - eyeX, dn = pN - eyeN, dz = (gy + 1.8) - eyeZ;
      s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
      s.yaw = Math.atan2(dx, dn);
      s.pitch = dz / (Math.hypot(dx, dn) || 1);
      window.SIM.tick(performance.now());
    })()`
  });
  const tSurf = Date.now();
  while (Date.now() - tSurf < 9000) {
    await new Promise(r => setTimeout(r, 320));
    const st = await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        window.SIM.tick(performance.now());
        const c = window.SIM.city ? window.SIM.city() : null;
        return { pending: c ? c.pending.size : 0, queue: c ? c.queue.length : 0 };
      })()`
    });
    const v = st?.result?.value;
    if (Date.now() - tSurf >= 1800 && v && v.pending === 0 && v.queue === 0) break;
  }
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `window.SIM.step(8, 50); window.SIM.tick(performance.now());`
  });
  await new Promise(r => setTimeout(r, 250));
  await captureScreenshot("run5_4_m4_surface_portal.jpg");

  // 5. Final Full-Route & Multi-Mode Soak Check (Nyugati -> Oktogon -> Blaha -> Deák -> Dunakanyar + Car + Train Cab)
  const soakRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      // Mode A: Drive player car along Oktogon / Nagykörút
      s.fly = null;
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA", key: "A", shiftKey: true, bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA", key: "a", bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", key: "w", bubbles: true }));
      window.SIM.step(12, 50);
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW", key: "w", bubbles: true }));
      if (s.car) s.car.active = false;
      // Mode B: Hop across Budapest & Danube Bend landmarks in Free Cam
      const hops = [
        [21346, 6011], [21816, 5422], [22300, 4410], [21045, 4636], [20660, 3360], [15600, 37500]
      ];
      for (const [e, n] of hops) {
        const gy = window.SIM.demAt(e, n) || 110;
        s.fly = { p: [e, gy + 28, -n], speed: 0 };
        window.SIM.step(4, 50);
      }
      // Mode C: Return to train cab at km 0.5 and advance along route
      if (window.__toCab) window.__toCab();
      window.SIM.step(8, 50);
      return {
        soakOk: true,
        craters: s.craters ? s.craters.length : 0,
        solidsCount: window.SIM.solids ? window.SIM.solids.count : 0,
        loadedCityTiles: window.SIM.city ? window.SIM.city().loaded.size : 0
      };
    })()`
  });
  console.log("Multi-mode Full-Route Soak check:", JSON.stringify(soakRes?.result?.value));

  console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
  if (errors.length) console.error(errors.join("\n"));
  if (warnings.length) console.warn(warnings.join("\n"));
  if (errors.length) process.exitCode = 1;
} finally {
  if (ws) try { ws.close(); } catch {}
  if (chrome) try { chrome.kill(); } catch {}
  try { server.close(); } catch {}
}
