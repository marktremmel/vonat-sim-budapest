import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING RUN 9: M3 BLUE METRO & 4 ICONIC TRANSIT HUBS ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 18769;
const CDP_PORT = 9269;
const userDataDir = `/tmp/chrome-test-run9-${Date.now()}`;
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
        s.fog = 0.6; s.danube = 0; s.messages = []; s.map = false;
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

  // Shot 1: M3 Blue Metro (81-717.2K Panda) entering underground station + M3 HUD & #tramBar
  const m3Check = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      const metroRoutes = tr.routes.filter(r => r.mode === "metro");
      const ri = tr.routes.findIndex(r => r.ref === "M3");
      if (ri < 0) return { ok: false, metroCount: metroRoutes.length };
      const r = tr.routes[ri];
      // Find arrival approach right into Kalvin ter or Ferenciek tere (stop ~8)
      const targetS = Math.max(20, (r.stops[8] || 1500) - 24);
      let ageTarget = 0;
      for (const [evT, evS] of r.events) { if (evS >= targetS) { ageTarget = evT - 2.0; break; } }
      window.__boardTram(ri, s.hour * 3600 - Math.max(10, ageTarget), true);
      s.tram.manual = true; s.tram.s = targetS; s.tram.v = 14.5;
      s.tram.out = true; s.yaw = 0.22; s.pitch = -0.05; s.fov = 58;
      if (window.__setBare) window.__setBare(0);
      window.SIM.step(16, 40);
      window.SIM.tick(performance.now());
      return { ok: true, metroCount: metroRoutes.length, stops: r.stops.length, ref: r.ref, glErr: window.SIM.glError ? window.SIM.glError() : -1 };
    })()`
  });
  console.log("M3 Metro check:", JSON.stringify(m3Check?.result?.value));
  if (!m3Check?.result?.value?.ok || m3Check?.result?.value?.metroCount !== 8) {
    errors.push(`M3 verification failed: ${JSON.stringify(m3Check?.result?.value)}`);
  }
  await new Promise(r => setTimeout(r, 350));
  await capture("run9_1_m3_blue_metro.jpg");

  // Switch back to bare HUD for scenic architectural shots
  await send("Runtime.evaluate", { expression: "window.__setBare && window.__setBare(2)" });

  // Shot 2: Kalvin ter + Reformatus Templom + Szabo Ervin Library (Wenckheim Palace) from SSE
  await lookAt(21825, 178, 3505, 21765, 114, 3645);
  await waitCityTiles();
  await capture("run9_2_kalvin_szabo_ervin.jpg");

  // Shot 3: Moricz Zsigmond korter — Circular Bauhaus "Gomba" Pavilion & Szent Imre Monument
  await lookAt(20650, 146, 2235, 20568, 110, 2295);
  await waitCityTiles();
  await capture("run9_3_moricz_gomba.jpg");

  // Shot 4: Szell Kalman ter (Fan-roof M2 Hall + Red Clock) & Mammut I-II Skybridge (clear foreground roofs)
  await lookAt(18848, 178, 5580, 19015, 116, 5735);
  await waitCityTiles();
  await capture("run9_4_szell_kalman_mammut.jpg");

  // Shot 5: Puskas Arena (38 pylons, sweeping roof, emerald football pitch & crimson tiered bowl)
  await lookAt(24220, 272, 5030, 24412, 120, 5180);
  await waitCityTiles();
  await capture("run9_5_puskas_arena_bowl.jpg");

  // Shot 6: Papp Laszlo Budapest Sportarena ("The Pebble") with Puskas Arena behind
  await lookAt(25140, 174, 4930, 24830, 122, 5095);
  await waitCityTiles();
  const glCheck = await send("Runtime.evaluate", { returnByValue: true, expression: "window.SIM.glError ? window.SIM.glError() : -1" });
  await capture("run9_6_papp_laszlo_sportarena.jpg");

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
