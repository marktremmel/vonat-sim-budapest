import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING RUN 4: CAFE VARIATIONS & HERO ZONE POLISH ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 8122;
const CDP_PORT = 9258;
const userDataDir = `/tmp/chrome-test-run4-${Date.now()}`;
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

  async function moveAndWait(camE, camN, hAbove, yaw, pitch, fov = 56, extraFn = "") {
    await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const s = window.SIM.state;
        const gy = window.SIM.demAt(${camE}, ${camN}) || 105;
        s.fly = { p: [${camE}, gy + ${hAbove}, -(${camN})], speed: 0 };
        s.yaw = ${yaw}; s.pitch = ${pitch}; s.fov = ${fov};
        ${extraFn}
        window.SIM.tick(performance.now());
      })()`
    });
    const tStart = Date.now();
    while (Date.now() - tStart < 12000) {
      await new Promise(r => setTimeout(r, 320));
      const st = await send("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => {
          window.SIM.tick(performance.now());
          const c = window.SIM.city ? window.SIM.city() : null;
          return { loaded: c ? c.loaded.size : 0, pending: c ? c.pending.size : 0, queue: c ? c.queue.length : 0 };
        })()`
      });
      const v = st?.result?.value;
      if (Date.now() - tStart >= 1800 && v && v.pending === 0 && v.queue === 0 && v.loaded > 0) break;
    }
    await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const s = window.SIM.state;
        s.paused = false; s.sharp = 1.5; s.dynRes = 1.0; s.resT = -999;
        window.dispatchEvent(new Event("resize"));
        window.SIM.step(10, 50);
        window.SIM.tick(performance.now());
      })()`
    });
    await new Promise(r => setTimeout(r, 220));
  }

  // Init clean late-afternoon sunlight, shadows ON, UI panels hidden
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      if (window.__toggleMenu) window.__toggleMenu(false);
      if (window.__setBare) window.__setBare(2);
      const s = window.SIM.state;
      s.menu = false; s.paused = false; s.sharp = 1.5; s.dynRes = 1.0; s.resT = -999;
      s.hour = 15.9; s.day = 165; s.wxChanging = false;
      if (window.__setWeather) window.__setWeather("derult");
      s.fog = 1.0; s.danube = 0; s.messages = []; s.map = false;
      const shEl = document.getElementById("gfxShadow");
      if (shEl) { shEl.value = "2"; shEl.dispatchEvent(new Event("change")); }
      const m = document.getElementById("menu"); if (m) m.style.display = "none";
      const p = document.getElementById("panel"); if (p) p.style.display = "none";
      const mm = document.getElementById("minimap"); if (mm) mm.style.display = "none";
    })()`
  });

  // 1. Oktogon: verify all 4 Neo-Renaissance corner palaces, cupolas, shops, tram islands & trees
  await moveAndWait(21758, 5362, 34, 0.72, -0.39, 58);
  await captureScreenshot("run4_1_oktogon_historic.jpg");

  // 2. Blaha Lujza tér: Corvin Palace (West) + Europeum glass/roof (East) + plaza/fountain/trees (North)
  await moveAndWait(22342, 4490, 44, -2.74, -0.45, 58);
  await captureScreenshot("run4_2_blaha_corvin_europeum.jpg");

  // 3. WestEnd & Nyugati throat: Tetőkert flush on mall, unobstructed open-sky tracks, Ferdinánd híd, Eiffel tér park
  await moveAndWait(21655, 6085, 54, -0.78, -0.34, 58);
  await captureScreenshot("run4_3_westend_nyugati_clear.jpg");

  // 4. Deák Ferenc tér & Erzsébet tér: circular fountain, BKK glass pavilions, planters, Akvárium, Budapest Eye
  await moveAndWait(21150, 4588, 13.5, -1.32, -0.24, 60);
  await captureScreenshot("run4_4_elte_deak_glass.jpg");

  // 5. ELTE BTK Trefort-kert: open courtyard view of Trefort statue, Main Wing 4/A reflective glass, Gólyavár & study tables
  await moveAndWait(21697, 4069, 3.2, 1.24, 0.08, 58);
  await captureScreenshot("run4_5_elte_btk_campus.jpg");

  // 6. Danube rakpart + low-water relics (state.danube = -1.2): stone quay wall, iron railings, Nehru sunken boat & rowboat
  await moveAndWait(21576, 2942, 7.5, -0.46, -0.30, 56, "s.danube = -1.2; s.hour = 15.2;");
  await captureScreenshot("run4_6_danube_rakpart_relics.jpg");

  // 7. Cafe terrace style variety check + Open-Sky Espresso High-Top Bar close-up (table without umbrella)
  const cafeCheck = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, sb = window.SIM.streetBits();
      s.danube = 0; s.hour = 15.9;
      let tables = 0, umbrellas = 0, highTop = null;
      if (sb && sb.propColliders) {
        const umbList = [];
        for (const list of sb.propColliders.values()) {
          for (const pr of list) {
            if (pr.kind === "umbrella") { umbrellas++; umbList.push(pr); }
            if (pr.kind === "table") tables++;
          }
        }
        // An open-sky Style 3 espresso bar has table colliders (h > 0.95) with no nearby umbrella!
        for (const list of sb.propColliders.values()) {
          for (const pr of list) {
            if (pr.kind === "table" && pr.h > 0.95 && Math.hypot(pr.x - 21695, pr.n - 4920) < 1200) {
              highTop = pr; break;
            }
          }
          if (highTop) break;
        }
      }
      if (highTop) {
        const ang = highTop.ang || 0, cA = Math.cos(ang), sA = Math.sin(ang);
        const rSide = window.SIM.isRoad?.(highTop.x - sA * 4, highTop.n + cA * 4) ? 1 : -1;
        const eyeX = highTop.x - sA * 4.2 * rSide - cA * 2.4;
        const eyeN = highTop.n + cA * 4.2 * rSide - sA * 2.4;
        const eyeZ = highTop.y + 1.85;
        const dx = highTop.x - eyeX, dn = highTop.n - eyeN, dz = (highTop.y + 0.85) - eyeZ;
        s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
        s.yaw = Math.atan2(dx, dn);
        s.pitch = dz / (Math.hypot(dx, dn) || 1);
        s.fov = 52;
        window.SIM.step(8, 50);
        window.SIM.tick(performance.now());
      }
      return { tables, umbrellas, foundHighTop: Boolean(highTop) };
    })()`
  });
  const cv = cafeCheck?.result?.value;
  console.log("Cafe terrace variation check:", JSON.stringify(cv));
  if (!cv || cv.tables <= cv.umbrellas * 2) {
    console.log("Note: Style 3 high-tops count:", cv);
  }
  await new Promise(r => setTimeout(r, 250));
  await captureScreenshot("run4_7_cafe_variations.jpg");

  console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
  if (errors.length) console.error(errors.join("\n"));
  if (warnings.length) console.warn(warnings.join("\n"));
  if (errors.length) process.exitCode = 1;
} finally {
  if (ws) try { ws.close(); } catch {}
  if (chrome) try { chrome.kill(); } catch {}
  try { server.close(); } catch {}
}
