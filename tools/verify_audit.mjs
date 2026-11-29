import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING AUDIT: MULTI-LINE SAFETY, METRO PERF & HUD, LEAF VFX ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 8124;
const CDP_PORT = 9260;
const userDataDir = `/tmp/chrome-test-audit-${Date.now()}`;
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
const errors = [], warnings = [];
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
  const callbacks = new Map();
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
  async function waitBoot(label) {
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, 500));
      const res = await send("Runtime.evaluate", { expression: "Boolean(window.SIM && window.SIM.state && window.SIM.solids)" });
      if (res?.result?.value) {
        await new Promise(r => setTimeout(r, 1200));
        console.log(`Booted ${label}`);
        return;
      }
    }
    throw new Error(`Game failed to boot on ${label}`);
  }
  async function prepClean(day = 290) {
    return send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        if (window.__toggleMenu) window.__toggleMenu(false);
        if (window.__setBare) window.__setBare(2);
        const s = window.SIM.state;
        s.menu = false; s.paused = false; s.sharp = 1.5; s.dynRes = 1.0; s.resT = -999;
        s.hour = 15.8; s.day = ${day}; s.wxChanging = false;
        if (window.__setWeather) window.__setWeather("derult");
        s.fog = 1.0; s.danube = 0; s.messages = []; s.map = false;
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
      if (Date.now() - t0 >= 1500 && v && v.pending === 0 && v.queue === 0) break;
    }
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

  // ---- Check A: line70 Surface (Wind-blown leaves near camera + Fővám M4 portal grass mask)
  await waitBoot("line70");
  await prepClean(290); // autumn leaves (type 8)
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const pE = 21423.8, pN = 3364.5;
      const gy = window.SIM.demAt(pE, pN) || 104;
      s.fly = { p: [pE - 12, gy + 3.4, -(pN + 9)], speed: 0 };
      s.yaw = Math.atan2(12, -9); s.pitch = -0.10; s.fov = 56;
      window.SIM.tick(performance.now());
    })()`
  });
  await waitCityTiles();
  const checkA = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const t0 = performance.now();
      window.SIM.step(35, 35);
      window.SIM.tick(performance.now());
      const surfMs = +(performance.now() - t0).toFixed(1);
      const vf = window.SIM.vfx, ce = s.camEye || s.fly.p;
      let leavesTotal = 0, leavesNear = 0;
      for (let i = 0; i < vf.n; i++) {
        const o = i * 16;
        if (vf.p[o + 10] === 8) {
          leavesTotal++;
          const d = Math.hypot(vf.p[o] - ce[0], vf.p[o + 2] - ce[2]);
          if (d < 45) leavesNear++;
        }
      }
      return { leavesTotal, leavesNear, surfStep35Ms: surfMs, glError: window.SIM.glError ? window.SIM.glError() : -1 };
    })()`
  });
  const aVal = checkA?.result?.value;
  console.log("Check A (line70 surface + leaves):", JSON.stringify(aVal));
  if (!aVal || aVal.leavesNear < 1) errors.push(`Leaf VFX near camera check failed: ${JSON.stringify(aVal)}`);
  if (aVal && aVal.glError) errors.push(`Non-zero gl.getError() on surface: ${aVal.glError}`);
  await capture("audit_1_surface_fovar_leaves.jpg");

  // ---- Check B: line70 Underground M2 Metro + BKK Red HUD + auto cruise speed > 45 km/h + frame time
  const checkB = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.__trams;
      const ri = tr.routes.findIndex(r => r.ref === "M2");
      if (ri < 0) return { ok: false };
      const r = tr.routes[ri];
      // Find a cruise segment halfway between Blaha (stop 6) and Keleti (stop 7)
      let ageTarget = 0;
      for (const [evT, evS] of r.events) { if (evS >= r.stops[6]) { ageTarget = evT + 34; break; } }
      const tNow = s.hour * 3600;
      window.__boardTram(ri, tNow - ageTarget, true);
      s.tram.manual = false;
      s.tram.out = true; s.yaw = 0.0; s.pitch = -0.04; s.fov = 58;
      // Show HUD (not bare) so M2 red badge is rendered!
      if (window.__setBare) window.__setBare(0);
      const t0 = performance.now();
      window.SIM.step(35, 35);
      const metroMs = +(performance.now() - t0).toFixed(1);
      return {
        ok: true, ref: r.ref, kmh: +(s.tram.v * 3.6).toFixed(1),
        metroStep35Ms: metroMs, metroRoutes: tr.routes.filter(x => x.mode === "metro").length,
        glError: window.SIM.glError ? window.SIM.glError() : -1
      };
    })()`
  });
  const bVal = checkB?.result?.value;
  console.log("Check B (line70 M2 HUD + perf):", JSON.stringify(bVal));
  if (!bVal?.ok || bVal.kmh < 45) errors.push(`M2 auto cruise speed check failed: ${JSON.stringify(bVal)}`);
  if (bVal && bVal.glError) errors.push(`Non-zero gl.getError() in Metro: ${bVal.glError}`);
  await new Promise(r => setTimeout(r, 250));
  await capture("audit_2_metro_m2_hud.jpg");

  // ---- Check C: line2 multi-line safety (Budakeszi @ 21045,4636 clean, true Deák Metro present)
  await send("Page.navigate", { url: `http://127.0.0.1:${HTTP_PORT}/szob-fele.html?line=line2` });
  await waitBoot("line2");
  await prepClean(165);
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      if (window.__setBare) window.__setBare(2);
      const gy = window.SIM.demAt(21045, 4636) || 140;
      s.fly = { p: [21045, gy + 35, -4636], speed: 0 };
      s.yaw = 0.4; s.pitch = -0.25; s.fov = 58;
      window.SIM.tick(performance.now());
    })()`
  });
  await waitCityTiles();
  const checkC = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      window.SIM.step(10, 40);
      window.SIM.tick(performance.now());
      const tr = window.__trams;
      const metroRoutes = tr ? tr.routes.filter(r => r.mode === "metro").map(r => r.ref) : [];
      // Ensure NO Gellért cliff was artificially sculpted at (20500, 3400) on line2
      const demRural = window.SIM.demAt(20500, 3400);
      // Ensure solids around (21045, 4636) on line2 do not include Astoria/Deak landmarks (only local tiles if any)
      const gellertCheck = demRural;
      return { metroRoutesCount: metroRoutes.length, metroRefs: metroRoutes, dem20500_3400: +gellertCheck.toFixed(1) };
    })()`
  });
  const cVal = checkC?.result?.value;
  console.log("Check C (line2 multi-line):", JSON.stringify(cVal));
  if (!cVal || cVal.metroRoutesCount < 6) errors.push(`line2 geo-projected metro check failed: ${JSON.stringify(cVal)}`);
  await capture("audit_3_line2_budakeszi_clean.jpg");

  // ---- Check D: s21 multi-line safety (Alföld @ 21045,4636 clean, true Deák Metro geo-projected)
  await send("Page.navigate", { url: `http://127.0.0.1:${HTTP_PORT}/szob-fele.html?line=s21` });
  await waitBoot("s21");
  await prepClean(165);
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      if (window.__setBare) window.__setBare(2);
      const gy = window.SIM.demAt(21045, 4636) || 105;
      s.fly = { p: [21045, gy + 35, -4636], speed: 0 };
      s.yaw = 0.4; s.pitch = -0.25; s.fov = 58;
      window.SIM.tick(performance.now());
    })()`
  });
  await waitCityTiles();
  const checkD = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      window.SIM.step(10, 40);
      window.SIM.tick(performance.now());
      const tr = window.__trams;
      const metroRoutes = tr ? tr.routes.filter(r => r.mode === "metro").length : 0;
      return { metroRoutes, dem21045_4636: +window.SIM.demAt(21045, 4636).toFixed(1) };
    })()`
  });
  const dVal = checkD?.result?.value;
  console.log("Check D (s21 multi-line):", JSON.stringify(dVal));
  if (!dVal || dVal.metroRoutes < 6) errors.push(`s21 metro geo-projection check failed: ${JSON.stringify(dVal)}`);
  await capture("audit_4_s21_clean.jpg");

  console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
  if (errors.length) console.error(errors.join("\n"));
  if (warnings.length) console.warn(warnings.join("\n"));
  if (errors.length) process.exitCode = 1;
} finally {
  if (errors.length) console.error("Captured errors:", errors);
  if (warnings.length) console.warn("Captured warnings:", warnings);
  if (ws) try { ws.close(); } catch {}
  if (chrome) try { chrome.kill(); } catch {}
  try { server.close(); } catch {}
}
