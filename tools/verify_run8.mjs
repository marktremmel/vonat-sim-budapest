import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING RUN 8: OOM FIX, FLEET POLISH, 27 FACADES & SOUTH DANUBE ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 18768;
const CDP_PORT = 9268;
const userDataDir = `/tmp/chrome-test-run8-${Date.now()}`;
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
    ".bin": "audio/octet-stream", ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".css": "text/css"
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

  const startUrl = `http://127.0.0.1:${HTTP_PORT}/szob-fele.html?line=line70`;
  let tab = null;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 250));
    try {
      const listRes = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      if (listRes.ok) {
        const list = await listRes.json();
        tab = list.find(t => t.type === "page" && t.webSocketDebuggerUrl);
        if (tab) break;
      }
      const tabRes = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, { method: "PUT" });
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
      if (type === "error" || /GL_INVALID|shader|COMPILE|OUT_OF_MEMORY/i.test(text)) errors.push(`Console[${type}]: ${text}`);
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
  async function waitBoot() {
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, 500));
      const res = await send("Runtime.evaluate", { expression: "Boolean(window.SIM && window.SIM.state && window.SIM.solids)" });
      if (res?.result?.value) {
        await new Promise(r => setTimeout(r, 1500));
        console.log("Booted line70");
        return;
      }
    }
    throw new Error("Game failed to boot");
  }
  async function prepClean(day = 172, hour = 15.6) {
    return send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        if (window.__toggleMenu) window.__toggleMenu(false);
        if (window.__setBare) window.__setBare(2);
        const s = window.SIM.state;
        s.menu = false; s.paused = false; s.sharp = 1.4; s.dynRes = 1.0; s.resT = -999;
        s.hour = ${hour}; s.day = ${day}; s.wxChanging = false;
        if (window.__setWeather) window.__setWeather("derult");
        s.fog = 0.7; s.danube = 0; s.messages = []; s.map = false;
        const m = document.getElementById("menu"); if (m) m.style.display = "none";
        const p = document.getElementById("panel"); if (p) p.style.display = "none";
        const mm = document.getElementById("minimap"); if (mm) mm.style.display = "none";
        return true;
      })()`
    });
  }
  async function waitCityTiles() {
    const t0 = Date.now();
    while (Date.now() - t0 < 8000) {
      await new Promise(r => setTimeout(r, 300));
      const st = await send("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => {
          window.SIM.tick(performance.now());
          const c = window.SIM.city ? window.SIM.city() : null;
          return { pending: c ? c.pending.size : 0, queue: c ? c.queue.length : 0 };
        })()`
      });
      const v = st?.result?.value;
      if (Date.now() - t0 >= 1600 && v && v.pending === 0 && v.queue === 0) break;
    }
    await new Promise(r => setTimeout(r, 350));
  }
  async function lookAt(ex, ey, en, tx, ty, tn) {
    return send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const s = window.SIM.state;
        s.mode = 3; s.car = null; s.plane = null; s.tram = null;
        if (s.person) s.person.active = false;
        const dx = ${tx} - ${ex}, dn = ${tn} - ${en}, dy = ${ty} - ${ey};
        s.fly = { p: [${ex}, ${ey}, -${en}], speed: 0 };
        s.yaw = Math.atan2(dx, dn);
        s.pitch = Math.atan2(dy, Math.hypot(dx, dn));
        s.fov = 58;
        window.SIM.step(10, 40);
        window.SIM.tick(performance.now());
        return { glErr: window.SIM.glError ? window.SIM.glError() : -1 };
      })()`
    });
  }
  async function capture(name) {
    const res = await send("Page.captureScreenshot", { format: "jpeg", quality: 92 });
    const out = path.join(ARTIFACT_DIR, name);
    fs.writeFileSync(out, Buffer.from(res.data, "base64"));
    console.log(`Saved ${out}`);
  }

  await send("Page.enable"); await send("Runtime.enable"); await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: startUrl });
  await waitBoot();
  await prepClean(172, 15.8);

  // Shot 1: Player on forward-facing 3D MOL Bubi at Deak/Bajcsy + Drive bar (with SUV & Taxi buttons)
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      if (window.__setBare) window.__setBare(0);
      const s = window.SIM.state;
      s.mode = 6; s.fly = null;
      const g = window.SIM.demAt(21145, 4635) || 105.0;
      s.car = { x: 21145, n: 4635, y: g, groundY: g, yaw: 0.48, v: 4.5, steer: 0, active: true, cockpit: false, pitch: 0, roll: 0, wheel: 0.4, onBridge: false, bump: 0, vehIdx: 9, vz: 0, airY: 0, airTime: 0, jumpHeld: false, bail: null };
      s.yaw = 0.65; s.pitch = -0.18; s.fov = 56;
      window.SIM.step(10, 40);
      window.SIM.tick(performance.now());
      return true;
    })()`
  });
  await waitCityTiles();
  await new Promise(r => setTimeout(r, 350));
  await capture("run8_1_bubi_taxi_bus.jpg");

  // Shot 1b: Player driving drivable CEE Budapest Yellow Taxi (vehIdx=4, cee_car_1 skin 1)
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const g = window.SIM.demAt(21152, 4642) || 105.0;
      s.car.x = 21152; s.car.n = 4642; s.car.y = g; s.car.groundY = g; s.car.yaw = 0.48; s.car.vehIdx = 4; s.car.v = 6.0;
      s.yaw = 0.65; s.pitch = -0.16; s.fov = 56;
      window.SIM.step(10, 40);
      window.SIM.tick(performance.now());
      return true;
    })()`
  });
  await new Promise(r => setTimeout(r, 350));
  await capture("run8_1b_cee_taxi.jpg");
  await send("Runtime.evaluate", { expression: "window.__setBare && window.__setBare(2)" });

  // Shot 2: Newly baked Art Nouveau / Glass Office / Modern Residential facades along Belvaros / Astoria-Deak
  await lookAt(21365, 114, 4445, 21455, 118, 4510);
  await waitCityTiles();
  await capture("run8_2_new_facades.jpg");

  // Shot 3: Fovam ter — Nagyvasarcsarnok (Zsolnay ceramic roof), Corvinus & Szabadsag hid
  await lookAt(21165, 165, 3150, 21430, 112, 3330);
  await waitCityTiles();
  await capture("run8_3_fovam_nagyvasarcsarnok_bme.jpg");

  // Shot 3b: BME K epulet close riverfront panorama (Buda embankment)
  await lookAt(21540, 152, 2845, 21222, 115, 2764);
  await waitCityTiles();
  await capture("run8_3b_bme_k_riverfront.jpg");

  // Shot 4: Balna Budapest (brick warehouses + faceted glass Whale) & Nehru part park
  await lookAt(21435, 146, 2860, 21675, 108, 2945);
  await waitCityTiles();
  await capture("run8_4_balna_nehru.jpg");

  // Shot 5: Nemzeti Szinhaz (prow + water pool + Ziggurat) & Mupa Budapest riverfront view
  await lookAt(22090, 162, 1640, 22410, 112, 1530);
  await waitCityTiles();
  await capture("run8_5_mupa_nemzeti_mol.jpg");

  // Shot 6: MOL Campus (143 m twisted tower on exact Kopaszi/Dombovari site) & BudaPart waterfront
  await lookAt(21825, 168, 995, 21545, 155, 1240);
  await waitCityTiles();
  const glCheck = await send("Runtime.evaluate", { returnByValue: true, expression: "window.SIM.glError ? window.SIM.glError() : -1" });
  await capture("run8_6_mol_campus_closeup.jpg");

  console.log(`Errors (${errors.length}):`, errors);
  console.log(`Warnings (${warnings.length}):`, warnings);
  console.log("Final glError:", glCheck?.result?.value);
  if (errors.length || warnings.length || glCheck?.result?.value !== 0) process.exitCode = 1;
} finally {
  if (ws) try { ws.close(); } catch {}
  if (chrome) try { chrome.kill("SIGKILL"); } catch {}
  server.close();
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}
