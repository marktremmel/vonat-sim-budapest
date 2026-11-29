import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING RUN 9.8: FULL HUNGARIAN 3D FLEET, WHITE M3, GEN M1, CITARO G, S70/FLIRT GANGWAYS & ZOOM ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 18774;
const CDP_PORT = 9274;
const userDataDir = `/tmp/chrome-test-run98-${Date.now()}`;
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
        s.menu = false; s.paused = false; s.sharp = 1.0; s.dynRes = 1.0; s.resT = -999;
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

  // 1. 3D Hinged Articulated Citaro G Bus on Route 7E + Golf/Police/Skoda traffic (no flat rectangle!)
  const busRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      if (s.car) s.car.active = false;
      const ri = tr.routes.findIndex(r => r.ref === "7E");
      const r = tr.routes[ri];
      const midS = r.len * 0.42;
      window.__boardTram(ri, s.hour * 3600 - 120, true);
      s.tram.manual = true; s.tram.s = midS; s.tram.v = 6.0; s.tram.out = true;
      s.yaw = 0.62; s.pitch = -0.14; s.zoom = 1.05; s.fov = 54;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { ref: r.ref, s: Math.round(midS) };
    })()`
  });
  console.log("Shot 1 3D Hinged Citaro G (7E):", JSON.stringify(busRes?.result?.value));
  await waitCityTiles();
  await capture("run98_1_artic_citaro_7e_and_cars.jpg");

  // 2. Authentic 3D Ganz KCSV-7 Tram on Line 2 along Danube (NOT 1890s streetcar!)
  const kcsvRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      const ri = tr.routes.findIndex(r => r.ref === "2");
      const r = tr.routes[ri];
      const midS = r.len * 0.45;
      window.__boardTram(ri, s.hour * 3600 - 120, true);
      s.tram.manual = true; s.tram.s = midS; s.tram.v = 6.0; s.tram.out = true;
      s.yaw = 0.55; s.pitch = -0.14; s.zoom = 1.05; s.fov = 54;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { ref: r.ref, s: Math.round(midS) };
    })()`
  });
  console.log("Shot 2 3D Ganz KCSV-7 Tram 2:", JSON.stringify(kcsvRes?.result?.value));
  await waitCityTiles();
  await capture("run98_2_kcsv_tram2_and_tatra56.jpg");

  // 3. M1 Millennium Underground using generic procedural yellow/cream train
  const m1Res = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      const ri = tr.routes.findIndex(r => r.ref === "M1");
      const r = tr.routes[ri];
      const stIdx = r.stopList.findIndex(st => st.name.includes("Opera") || st.name.includes("Oktogon"));
      const targetS = Math.max(40, r.stopList[stIdx >= 0 ? stIdx : 3].s - 10);
      window.__boardTram(ri, s.hour * 3600 - 120, true);
      s.tram.manual = true; s.tram.s = targetS; s.tram.v = 4.0; s.tram.out = true;
      if (window.__setBare) window.__setBare(0);
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { ref: r.ref, station: r.stopList[stIdx]?.name, s: Math.round(targetS) };
    })()`
  });
  console.log("Shot 3 M1 Generic Procedural:", JSON.stringify(m1Res?.result?.value));
  await new Promise(r => setTimeout(r, 350));
  await capture("run98_3_metro_m1_generic.jpg");

  // 4. Refurbished Pure White 3D M3 "Panda" Metro at Kálvin tér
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
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { ref: r.ref, station: r.stopList[kalvinIdx]?.name, s: Math.round(targetS) };
    })()`
  });
  console.log("Shot 4 White 3D M3 Panda:", JSON.stringify(m3Res?.result?.value));
  await new Promise(r => setTimeout(r, 350));
  await capture("run98_4_metro_m3_white.jpg");

  // 5. 3D MAV-START Blue/White/Yellow S70 (KISS stock) + verify zooming in stays outside!
  const s70Res = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      if (window.__setBare) window.__setBare(2);
      if (window.__toCab) window.__toCab();
      const trs = window.SIM.traffic.trains.filter(t => t.svc.id !== "player");
      let fi = trs.findIndex(t => t.stock === "KISS");
      if (fi < 0) fi = 0;
      s.cab = false; s.follow = true; s.followIdx = -1; // Player train IS S70 (KISS), Outside camera!
      s.yaw = 0.65; s.pitch = -0.14; s.zoom = 1.0; s.fov = 52;
      // Zoom in aggressively via wheel on player train outside view -> must NOT yank to cab!
      const cv = document.getElementById("c") || document.querySelector("canvas");
      for (let i = 0; i < 6; i++) {
        cv.dispatchEvent(new WheelEvent("wheel", { deltaY: -260, cancelable: true, bubbles: true }));
      }
      const zoomedVal = Number(s.zoom.toFixed(2));
      const stayedOutside = !!(s.follow && !s.cab && s.zoom > 1.5);
      s.zoom = 1.45;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { stayedOutside, zoomedVal, cab: s.cab, follow: s.follow };
    })()`
  });
  console.log("Shot 5 3D S70 EMU + zoom test:", JSON.stringify(s70Res?.result?.value));
  if (!s70Res?.result?.value?.stayedOutside) {
    throw new Error("Outside train zoom-in was yanked to cab/FPV! " + JSON.stringify(s70Res?.result?.value));
  }
  await waitCityTiles();
  await capture("run98_5_s70_3d_emu.jpg");

  // 6. 3D MAV Red/White FLIRT (with black fuggony gangways + mirrored rear cab)
  const flRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const trs = window.SIM.traffic.trains.filter(t => t.svc.id !== "player");
      let fi = trs.findIndex(t => t.stock === "FLIRT");
      if (fi < 0) fi = trs.findIndex(t => t.stock === "EC");
      if (fi < 0) fi = 0;
      s.follow = true; s.followIdx = fi;
      s.yaw = 0.65; s.pitch = -0.12; s.zoom = 1.65; s.fov = 52;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { followIdx: fi, stock: trs[fi]?.stock, svc: trs[fi]?.svc?.id, m: Math.round(trs[fi]?.m || 0) };
    })()`
  });
  console.log("Shot 6 3D FLIRT/EC:", JSON.stringify(flRes?.result?.value));
  await waitCityTiles();
  await capture("run98_6_flirt_gangways_v43.jpg");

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
