import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING RUN 9.7: ASPHALT DEPTH, CAMERA/FPV ZOOM & HUNGARIAN 3D FLEET ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 18773;
const CDP_PORT = 9273;
const userDataDir = `/tmp/chrome-test-run97-${Date.now()}`;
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

  // 1. Mid-distance (45m) Rákóczi út view with 3D Taxi + Citaro + cars proving wheels/lower bodies are NOT cut by asphalt
  const carRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      s.mode = 3; s.car = null; s.plane = null; s.tram = null;
      if (s.person) s.person.active = false;
      const tr = window.__trams;
      const ri = tr.routes.findIndex(r => r.ref === "105");
      const r = tr.routes[ri];
      const midS = r.len * 0.45;
      window.__boardTram(ri, s.hour * 3600 - 120, true);
      s.tram.manual = true; s.tram.s = midS; s.tram.v = 0; s.tram.out = true;
      s.yaw = 0.85; s.pitch = -0.14; s.zoom = 0.72; s.fov = 54;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { ref: r.ref, zoom: s.zoom };
    })()`
  });
  console.log("Shot 1 Asphalt distance check (Citaro 105 + traffic):", JSON.stringify(carRes?.result?.value));
  await waitCityTiles();
  await capture("run97_1_asphalt_cars_distance.jpg");

  // 2. Tight chase view of 3D Articulated BKV Volvo 7700A (7E) + zoom-in-to-FPV test
  const volvoRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      const ri = tr.routes.findIndex(r => r.ref === "7E");
      const r = tr.routes[ri];
      const midS = r.len * 0.42;
      window.__boardTram(ri, s.hour * 3600 - 120, true);
      s.tram.manual = true; s.tram.s = midS; s.tram.v = 6.0; s.tram.out = true;
      s.yaw = 0.52; s.pitch = -0.12; s.zoom = 1.05; s.fov = 54;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      const q = tr.at(r, midS);
      return { ref: r.ref, x: Math.round(q.x), n: Math.round(q.n), zoom: s.zoom };
    })()`
  });
  console.log("Shot 2 3D BKV Volvo 7700A (7E):", JSON.stringify(volvoRes?.result?.value));
  await waitCityTiles();
  await capture("run97_2_volvo_bus_chase_fpv.jpg");

  // Test programmatic wheel zoom-in from outside chase -> enters current vehicle FPV (state.tram.out === false, state.passenger === null)
  const zoomFpvRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const cv = document.getElementById("c") || document.querySelector("canvas");
      for (let i = 0; i < 6; i++) {
        cv.dispatchEvent(new WheelEvent("wheel", { deltaY: -320, cancelable: true, bubbles: true }));
      }
      const inFpv = !!(s.tram && s.tram.out === false && !s.passenger && !s.follow);
      // Now test scrolling back out -> returns to outside chase of SAME vehicle!
      for (let i = 0; i < 6; i++) {
        cv.dispatchEvent(new WheelEvent("wheel", { deltaY: 320, cancelable: true, bubbles: true }));
      }
      const backOut = !!(s.tram && s.tram.out === true && !s.passenger);
      return { inFpv, backOut, zoom: Number(s.zoom.toFixed(2)), ref: s.tram ? window.__trams.routes[s.tram.ri]?.ref : null };
    })()`
  });
  console.log("Zoom-to-FPV check:", JSON.stringify(zoomFpvRes?.result?.value));
  if (!zoomFpvRes?.result?.value?.inFpv || !zoomFpvRes?.result?.value?.backOut) {
    throw new Error("Wheel zoom-to-FPV failed: " + JSON.stringify(zoomFpvRes?.result?.value));
  }

  // 3. 3D Combino Supra Budapest on Tram Line 4
  const combRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      const ri = tr.routes.findIndex(r => r.ref === "4");
      const r = tr.routes[ri];
      const midS = r.len * 0.44;
      window.__boardTram(ri, s.hour * 3600 - 120, true);
      s.tram.manual = true; s.tram.s = midS; s.tram.v = 6.0; s.tram.out = true;
      s.yaw = 0.55; s.pitch = -0.14; s.zoom = 1.05; s.fov = 55;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { ref: r.ref, s: Math.round(midS) };
    })()`
  });
  console.log("Shot 3 3D Combino Supra Line 4:", JSON.stringify(combRes?.result?.value));
  await waitCityTiles();
  await capture("run97_3_combino_tram_4_6.jpg");

  // 4. 3D Classic Yellow Tram on Line 2 along Danube
  const clRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      const ri = tr.routes.findIndex(r => r.ref === "2");
      const r = tr.routes[ri];
      const midS = r.len * 0.45;
      window.__boardTram(ri, s.hour * 3600 - 120, true);
      s.tram.manual = true; s.tram.s = midS; s.tram.v = 6.0; s.tram.out = true;
      s.yaw = 0.45; s.pitch = -0.14; s.zoom = 1.05; s.fov = 54;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { ref: r.ref, s: Math.round(midS) };
    })()`
  });
  console.log("Shot 4 3D Classic Tram Line 2:", JSON.stringify(clRes?.result?.value));
  await waitCityTiles();
  await capture("run97_4_classic_tram_2.jpg");

  // 5. Dedicated 3D Alstom Metropolis on Metro M2 (Crimson/White)
  const m2Res = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      const ri = tr.routes.findIndex(r => r.ref === "M2");
      const r = tr.routes[ri];
      const stIdx = r.stopList.findIndex(st => st.name.includes("Astoria") || st.name.includes("Deák"));
      const targetS = Math.max(40, r.stopList[stIdx >= 0 ? stIdx : 3].s - 10);
      window.__boardTram(ri, s.hour * 3600 - 120, true);
      s.tram.manual = true; s.tram.s = targetS; s.tram.v = 4.0; s.tram.out = true;
      if (window.__setBare) window.__setBare(0);
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { ref: r.ref, station: r.stopList[stIdx]?.name, s: Math.round(targetS) };
    })()`
  });
  console.log("Shot 5 3D Alstom Metropolis M2:", JSON.stringify(m2Res?.result?.value));
  await new Promise(r => setTimeout(r, 350));
  await capture("run97_5_alstom_metro_m2.jpg");

  // 6. 3D MÁV Stadler FLIRT on Line 70 (outside chase cam)
  const trRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      if (window.__setBare) window.__setBare(2);
      if (window.__toCab) window.__toCab();
      const trs = window.SIM.traffic.trains.filter(t => t.svc.id !== "player");
      let fi = trs.findIndex(t => t.stock === "FLIRT" || t.stock === "EC");
      if (fi < 0) fi = 0;
      s.follow = true;
      s.followIdx = fi;
      s.yaw = 0.55; s.pitch = -0.10; s.zoom = 2.0; s.fov = 50;
      window.SIM.step(20, 40);
      window.SIM.tick(performance.now());
      return { followIdx: fi, stock: trs[fi]?.stock, svc: trs[fi]?.svc?.id, m: Math.round(trs[fi]?.m || 0) };
    })()`
  });
  console.log("Shot 6 3D MAV Train:", JSON.stringify(trRes?.result?.value));
  await waitCityTiles();
  await capture("run97_6_mav_3d_trains.jpg");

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
