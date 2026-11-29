import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING RUN 9.6: 3D FLEET INTEGRATION, CULLING & METRO FIX ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 18772;
const CDP_PORT = 9272;
const userDataDir = `/tmp/chrome-test-run96-${Date.now()}`;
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
        await new Promise(r => setTimeout(r, 2000));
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
        s.fog = 0.5; s.danube = 0; s.messages = []; s.map = false;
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
  await prepClean(172, 15.6);

  // 1. Clean 3D Budapest Yellow Taxi (no specular hood patch, zero torn fender artifacts via BACK culling) + 3D Skoda Octavia traffic
  const carRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const btn = document.querySelector('button[data-mode="car"]');
      if (btn) btn.click();
      const s = window.SIM.state;
      if (s.car) {
        s.car.vehIdx = 4; // Budapest Yellow Taxi (cee_car_1 skin 1)
        s.car.x = 21752; s.car.n = 4236;
        const g = window.SIM.demAt ? window.SIM.demAt(s.car.x, s.car.n) : 104.5;
        s.car.y = g; s.car.yaw = 1.25; s.car.v = 0; s.car.cockpit = false;
      }
      s.yaw = 2.45; s.pitch = -0.22; s.zoom = 0.80; s.fov = 52;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { hasCar: !!(s.car && s.car.active), vehIdx: s.car?.vehIdx };
    })()`
  });
  console.log("Shot 1 Taxi+traffic:", JSON.stringify(carRes?.result?.value));
  await waitCityTiles();
  await capture("run96_1_cars_clean.jpg");

  // 1b. Player Skoda Octavia Sedan (vehIdx=1) closeup to confirm clean 3D mesh & orientation
  const skodaRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      if (s.car) {
        s.car.vehIdx = 1; // Comfort Sedan (Skoda Octavia 3D)
        s.car.x = 21752; s.car.n = 4236;
        const g = window.SIM.demAt ? window.SIM.demAt(s.car.x, s.car.n) : 104.5;
        s.car.y = g; s.car.yaw = 1.25; s.car.v = 0; s.car.cockpit = false;
      }
      s.yaw = 2.45; s.pitch = -0.20; s.zoom = 0.78; s.fov = 50;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { vehIdx: s.car?.vehIdx };
    })()`
  });
  console.log("Shot 1b Skoda Octavia:", JSON.stringify(skodaRes?.result?.value));
  await new Promise(r => setTimeout(r, 350));
  await capture("run96_1b_skoda_octavia.jpg");

  // 2. Real 3D BKK Mercedes-Benz Citaro Bus on Route 7E (scheduled BKK transit closeup)
  const busRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      if (s.car) s.car.active = false;
      const ri = tr.routes.findIndex(r => r.ref === "7E");
      const r = tr.routes[ri];
      const midS = r.len * 0.42;
      window.__boardTram(ri, s.hour * 3600 - 120, true);
      s.tram.manual = true; s.tram.s = midS; s.tram.v = 8.0; s.tram.out = true;
      s.yaw = 0.65; s.pitch = -0.14; s.zoom = 0.72; s.fov = 52;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      const q = tr.at(r, midS);
      return { ref: r.ref, x: Math.round(q.x), n: Math.round(q.n) };
    })()`
  });
  console.log("Shot 2 3D BKK 7E Citaro bus:", JSON.stringify(busRes?.result?.value));
  await waitCityTiles();
  await capture("run96_2_3d_citaro_bus.jpg");

  // 3. Real 3D BKK Crimson Trolleybus on Route 70 (3D Citaro Crimson + overhead collector poles, open avenue angle)
  const trolRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      const ri = tr.routes.findIndex(r => r.ref === "70");
      const r = tr.routes[ri];
      const midS = r.len * 0.25;
      window.__boardTram(ri, s.hour * 3600 - 120, true);
      s.tram.manual = true; s.tram.s = midS; s.tram.v = 6.0; s.tram.out = true;
      s.yaw = 0.0; s.pitch = -0.12; s.zoom = 0.68; s.fov = 52;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      const q = tr.at(r, midS);
      return { ref: r.ref, x: Math.round(q.x), n: Math.round(q.n) };
    })()`
  });
  console.log("Shot 3 3D Trolley 70:", JSON.stringify(trolRes?.result?.value));
  await waitCityTiles();
  await capture("run96_3_3d_trolleybus.jpg");

  // 4. Real 3D BKK Yellow CAF Urbos Tram on Line 1 / 3
  const cafRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      const ri = tr.routes.findIndex(r => r.ref === "1");
      const r = tr.routes[ri];
      const midS = r.len * 0.40;
      window.__boardTram(ri, s.hour * 3600 - 120, true);
      s.tram.manual = true; s.tram.s = midS; s.tram.v = 7.0; s.tram.out = true;
      s.yaw = 0.45; s.pitch = -0.18; s.zoom = 1.45; s.fov = 56;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      const q = tr.at(r, midS);
      return { ref: r.ref, x: Math.round(q.x), n: Math.round(q.n) };
    })()`
  });
  console.log("Shot 4 3D CAF Urbos Line 1:", JSON.stringify(cafRes?.result?.value));
  await waitCityTiles();
  await capture("run96_4_3d_caf_tram.jpg");

  // 5. Clean single-line M3 Panda Blue/White Metro at Kálvin tér (NO stacked/overlapping metros!)
  const m3Res = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      const ri = tr.routes.findIndex(r => r.ref === "M3");
      const r = tr.routes[ri];
      const kalvinIdx = r.stopList.findIndex(st => st.name.includes("Kálvin"));
      const targetS = Math.max(40, r.stopList[kalvinIdx >= 0 ? kalvinIdx : 8].s - 12);
      window.__boardTram(ri, s.hour * 3600 - 120, true);
      s.tram.manual = true; s.tram.s = targetS; s.tram.v = 4.0; s.tram.out = true;
      s.yaw = 0.35; s.pitch = -0.12; s.zoom = 1.15; s.fov = 56;
      if (window.__setBare) window.__setBare(0);
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { station: r.stopList[kalvinIdx]?.name, s: Math.round(targetS) };
    })()`
  });
  console.log("Shot 5 3D Metro M3 Kalvin:", JSON.stringify(m3Res?.result?.value));
  await new Promise(r => setTimeout(r, 350));
  await capture("run96_5_3d_metro_m3_clean.jpg");

  // 6. Clean single-line M4 Alstom White/Emerald Metro at Szent Gellért tér
  const m4Res = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      const ri = tr.routes.findIndex(r => r.ref === "M4");
      const r = tr.routes[ri];
      const gellIdx = r.stopList.findIndex(st => st.name.includes("Gellért"));
      const targetS = Math.max(40, r.stopList[gellIdx >= 0 ? gellIdx : 4].s - 10);
      window.__boardTram(ri, s.hour * 3600 - 120, true);
      s.tram.manual = true; s.tram.s = targetS; s.tram.v = 4.0; s.tram.out = true;
      s.yaw = 0.35; s.pitch = -0.12; s.zoom = 1.15; s.fov = 56;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { station: r.stopList[gellIdx]?.name, s: Math.round(targetS), glErr: window.SIM.glError ? window.SIM.glError() : -1 };
    })()`
  });
  console.log("Shot 6 3D Metro M4 Gellert:", JSON.stringify(m4Res?.result?.value));
  await new Promise(r => setTimeout(r, 350));
  await capture("run96_6_3d_metro_m4_clean.jpg");

  const glCheck = await send("Runtime.evaluate", { returnByValue: true, expression: "window.SIM.glError ? window.SIM.glError() : -1" });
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
