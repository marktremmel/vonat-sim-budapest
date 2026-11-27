import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING RUN 3: SHOPFRONTS, PARALLAX WINDOWS, STREET PROPS & WIND PHYSICS ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 8121;
const CDP_PORT = 9257;
const userDataDir = `/tmp/chrome-test-run3-${Date.now()}`;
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
  await new Promise(r => setTimeout(r, 1500));

  async function waitTilesAndStep(steps = 16) {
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
        s.paused = false; s.sharp = 1.5; s.dynRes = 1.0; s.resT = -999;
        window.dispatchEvent(new Event("resize"));
        window.SIM.step(${steps}, 50);
        window.SIM.tick(performance.now());
      })()`
    });
  }

  // Init clean afternoon lighting + wind + shadows around inner Budapest (Nagykörút / Rákóczi út)
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      if (window.__toggleMenu) window.__toggleMenu(false);
      if (window.__setBare) window.__setBare(2);
      const s = window.SIM.state;
      s.menu = false; s.paused = false; s.sharp = 1.5; s.dynRes = 1.0; s.resT = -999;
      s.hour = 15.8; s.day = 285; s.wxChanging = false;
      if (window.__setWeather) window.__setWeather("szeles");
      s.fog = 1.0; s.danube = 0; s.messages = []; s.map = false;
      const shEl = document.getElementById("gfxShadow");
      if (shEl) { shEl.value = "2"; shEl.dispatchEvent(new Event("change")); }
      const m = document.getElementById("menu"); if (m) m.style.display = "none";
      const p = document.getElementById("panel"); if (p) p.style.display = "none";
      const mm = document.getElementById("minimap"); if (mm) mm.style.display = "none";
      s.fly = { p: [21660, 128, -4680], speed: 0 };
      window.SIM.tick(performance.now());
    })()`
  });
  await waitTilesAndStep(18);

  // Inspect placed StreetBits prop breakdown around inner Budapest
  const countsRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const sb = window.SIM.streetBits();
      const rt = window.SIM.roadTraffic;
      if (rt) rt.populate(21660, 4680, 700);
      const counts = {};
      let sampleUmbrella = null, sampleBubi = null, samplePostbox = null, sampleHydrant = null, sampleKiosk = null;
      if (sb && sb.propColliders) {
        for (const list of sb.propColliders.values()) {
          for (const pr of list) {
            counts[pr.kind] = (counts[pr.kind] || 0) + 1;
            const nearBlaha = Math.hypot(pr.x - 21660, pr.n - 4680) < 900;
            if (!sampleUmbrella && pr.kind === "umbrella" && nearBlaha) sampleUmbrella = { x: pr.x, y: pr.y, n: pr.n, ang: pr.ang };
            if (!sampleBubi && pr.kind === "totem" && nearBlaha) sampleBubi = { x: pr.x, y: pr.y, n: pr.n, ang: pr.ang };
            if (!samplePostbox && pr.kind === "postbox" && nearBlaha) samplePostbox = { x: pr.x, y: pr.y, n: pr.n, ang: pr.ang };
            if (!sampleHydrant && pr.kind === "hydrant" && nearBlaha) sampleHydrant = { x: pr.x, y: pr.y, n: pr.n, ang: pr.ang };
            if (!sampleKiosk && pr.kind === "kiosk" && nearBlaha) sampleKiosk = { x: pr.x, y: pr.y, n: pr.n, ang: pr.ang };
          }
        }
      }
      return { counts, sampleUmbrella, sampleBubi, samplePostbox, sampleHydrant, sampleKiosk };
    })()`
  });
  const propSummary = countsRes?.result?.value;
  console.log("Run 3 StreetBits prop counts:", JSON.stringify(propSummary));
  if (!propSummary?.counts?.umbrella || !propSummary?.counts?.postbox || !propSummary?.counts?.hydrant) {
    errors.push(`Run 3 props missing: ${JSON.stringify(propSummary?.counts)}`);
  }

  // 1. Open sunlit boulevard view of diversified Budapest shopfronts + 3D parallax upper windows
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const sb = window.SIM.streetBits();
      let tgt = null, bestD = 1e9;
      if (sb && sb.propColliders) {
        for (const list of sb.propColliders.values()) {
          for (const pr of list) {
            if (pr.kind === "umbrella" && window.SIM.coverAt(pr.x, pr.n) !== 13) {
              const d = Math.hypot(pr.x - 21695, pr.n - 4920);
              if (d < bestD) { bestD = d; tgt = pr; }
            }
          }
        }
      }
      if (tgt) {
        const ang = tgt.ang || 0;
        const cA = Math.cos(ang), sA = Math.sin(ang);
        const rSide = window.SIM.isRoad?.(tgt.x - sA * 5, tgt.n + cA * 5) ? 1 : -1;
        // Stand out across the avenue looking across at the illuminated Budapest facade row
        const eyeX = tgt.x - sA * 18 * rSide - cA * 4;
        const eyeN = tgt.n + cA * 18 * rSide - sA * 4;
        const eyeZ = tgt.y + 3.6;
        const lookX = tgt.x + cA * 6 + sA * 6 * rSide;
        const lookN = tgt.n + sA * 6 - cA * 6 * rSide;
        const dx = lookX - eyeX, dn = lookN - eyeN, dz = (tgt.y + 6.8) - eyeZ;
        s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
        s.yaw = Math.atan2(dx, dn);
        s.pitch = dz / (Math.hypot(dx, dn) || 1);
        s.fov = 56;
      }
      window.SIM.step(8, 50);
      window.SIM.tick(performance.now());
    })()`
  });
  await new Promise(r => setTimeout(r, 250));
  await captureScreenshot("run3_1_shopfronts_parallax.jpg");

  // 2. Sidewalk Cafe Terrace close-up on paved boulevard (avoiding grassy tracks)
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const sb = window.SIM.streetBits();
      let tgt = null, bestD = 1e9;
      if (sb && sb.propColliders) {
        for (const list of sb.propColliders.values()) {
          for (const pr of list) {
            if (pr.kind === "umbrella" && !pr.knocked && window.SIM.coverAt(pr.x, pr.n) !== 13) {
              const d = Math.hypot(pr.x - 21695, pr.n - 4920);
              if (d < bestD) { bestD = d; tgt = pr; }
            }
          }
        }
      }
      if (tgt) {
        const ang = tgt.ang || 0;
        const cA = Math.cos(ang), sA = Math.sin(ang);
        const rSide = window.SIM.isRoad?.(tgt.x - sA * 4, tgt.n + cA * 4) ? 1 : -1;
        const eyeX = tgt.x - sA * 4.4 * rSide - cA * 2.2;
        const eyeN = tgt.n + cA * 4.4 * rSide - sA * 2.2;
        const eyeZ = tgt.y + 1.85;
        const dx = tgt.x - eyeX, dn = tgt.n - eyeN, dz = (tgt.y + 0.95) - eyeZ;
        s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
        s.yaw = Math.atan2(dx, dn);
        s.pitch = dz / (Math.hypot(dx, dn) || 1);
        s.fov = 54;
      }
      window.SIM.step(8, 50);
      window.SIM.tick(performance.now());
    })()`
  });
  await new Promise(r => setTimeout(r, 250));
  await captureScreenshot("run3_2_cafe_terrace_bubi_props.jpg");

  // 3. Car smashing directly through Cafe Terrace umbrella/table -> mid-air flying debris shot
  const smashRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, sb = window.SIM.streetBits();
      if (s.car) s.car.active = false;
      const pool = [];
      if (sb && sb.propColliders) {
        for (const list of sb.propColliders.values()) {
          for (const pr of list) {
            if (!pr.hard && !pr.knocked && pr.kind === "umbrella" && Math.hypot(pr.x - 21695, pr.n - 4920) < 900) {
              pool.push(pr);
            }
          }
        }
      }
      pool.sort((a, b) => Math.hypot(a.x - 21695, a.n - 4920) - Math.hypot(b.x - 21695, b.n - 4920));
      const tgt = pool[0];
      if (!tgt) return { ok: false, reason: "no run3 prop" };
      s.fly = { p: [tgt.x, tgt.y + 8, -tgt.n], speed: 0 };
      window.SIM.tick(performance.now());
      s.fly = null;
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA", key: "A", shiftKey: true, bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA", key: "a", bubbles: true }));
      const c = s.car;
      c.vehIdx = 0; // Sedan
      const ang = tgt.ang || 0;
      const cA = Math.cos(ang), sA = Math.sin(ang);
      const rSide = window.SIM.isRoad?.(tgt.x - sA * 4, tgt.n + cA * 4) ? 1 : -1;
      // Drive cleanly from carriageway side straight into the umbrella & tables
      const driveAng = Math.atan2(sA * rSide, -cA * rSide);
      c.yaw = driveAng;
      c.x = tgt.x - Math.sin(driveAng) * 3.8;
      c.n = tgt.n - Math.cos(driveAng) * 3.8;
      c.y = tgt.y; c.groundY = tgt.y; c.v = 13.0;
      window.SIM.step(7, 50);
      const knocked = window.__knockedProps ? window.__knockedProps.length : 0;
      const fx = Math.sin(c.yaw), fn = Math.cos(c.yaw), rx = fn, rn = -fx;
      const eyeX = c.x + rx * 5.2 - fx * 2.5, eyeN = c.n + rn * 5.2 - fn * 2.5, eyeZ = c.y + 2.4;
      const dx = (c.x + fx * 1.5) - eyeX, dn = (c.n + fn * 1.5) - eyeN, dz = (c.y + 1.4) - eyeZ;
      s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
      s.yaw = Math.atan2(dx, dn);
      s.pitch = dz / (Math.hypot(dx, dn) || 1);
      s.fov = 58;
      window.SIM.tick(performance.now());
      return { ok: true, hitKind: tgt.kind, knocked };
    })()`
  });
  const sv = smashRes?.result?.value;
  console.log("Run 3 Cafe/Prop smash check:", JSON.stringify(sv));
  if (!sv?.ok || sv.knocked < 1) {
    errors.push(`Run 3 prop smash failed: ${JSON.stringify(sv)}`);
  }
  await new Promise(r => setTimeout(r, 250));
  await captureScreenshot("run3_3_cafe_hydrant_smash.jpg");

  // 4. Golden-hour lively boulevard overview aligned strictly along open József körút centerline
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const sb = window.SIM.streetBits();
      if (s.car) s.car.active = false;
      s.hour = 16.55; s.day = 290;
      const rt = window.SIM.roadTraffic;
      if (rt) rt.populate(21700, 5020, 700);
      let tgt = null, bestD = 1e9;
      if (sb && sb.propColliders) {
        for (const list of sb.propColliders.values()) {
          for (const pr of list) {
            if (pr.kind === "umbrella" && window.SIM.coverAt(pr.x, pr.n) !== 13) {
              const d = Math.hypot(pr.x - 21695, pr.n - 4920);
              if (d < bestD) { bestD = d; tgt = pr; }
            }
          }
        }
      }
      if (tgt) {
        const ang = tgt.ang || 0;
        const cA = Math.cos(ang), sA = Math.sin(ang);
        const rSide = window.SIM.isRoad?.(tgt.x - sA * 5, tgt.n + cA * 5) ? 1 : -1;
        // Center camera right over the open avenue 12 m off the sidewalk, 11 m high, looking along the road
        const eyeX = tgt.x - sA * 12 * rSide - cA * 18;
        const eyeN = tgt.n + cA * 12 * rSide - sA * 18;
        const gy = window.SIM.demAt(eyeX, eyeN) || 105;
        s.fly = { p: [eyeX, gy + 11.5, -eyeN], speed: 0 };
        s.yaw = Math.atan2(cA, sA);
        s.pitch = -0.18;
        s.fov = 60;
      }
      window.SIM.step(10, 50);
      window.SIM.tick(performance.now());
    })()`
  });
  await new Promise(r => setTimeout(r, 250));
  await captureScreenshot("run3_4_boulevard_liveliness_overview.jpg");

  console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
  if (errors.length) console.error(errors.join("\n"));
  if (warnings.length) console.warn(warnings.join("\n"));
  if (errors.length) process.exitCode = 1;
} finally {
  if (ws) try { ws.close(); } catch {}
  if (chrome) try { chrome.kill(); } catch {}
  try { server.close(); } catch {}
}
