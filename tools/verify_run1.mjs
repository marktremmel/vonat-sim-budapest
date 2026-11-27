import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING RUN 1: SHADOWS, DESTRUCTION, BUSHES/WIND & FOCUS ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 8117;
const CDP_PORT = 9253;
const userDataDir = `/tmp/chrome-test-run1-${Date.now()}`;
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
      expression: "Boolean(window.SIM && window.SIM.state && window.SIM.state.bootMs && window.SIM.demAt && window.SIM.shadowMap)"
    });
    if (res?.result?.value) { booted = true; break; }
  }
  if (!booted) {
    if (errors.length) console.error("Boot errors:\n" + errors.join("\n"));
    if (warnings.length) console.warn("Boot warnings:\n" + warnings.join("\n"));
    throw new Error("Game failed to boot within timeout");
  }
  await new Promise(r => setTimeout(r, 2000));

  // Feature assertions before cameras
  const featureRes = await send("Runtime.evaluate", {
    awaitPromise: true,
    returnByValue: true,
    expression: `(async () => {
      if (window.__toggleMenu) window.__toggleMenu(false);
      if (window.__setBare) window.__setBare(2);
      const s = window.SIM.state;
      s.menu = false; s.paused = false; s.sharp = 3.0; s.dynRes = 1.0; s.resT = -999;
      window.dispatchEvent(new Event("resize"));
      s.tour = null; s.fly = null; s.follow = false; s.followIdx = -1;
      s.cab = false; s.passenger = null;
      if (s.person) s.person.active = false;
      if (s.car) s.car.active = false;
      if (s.plane) s.plane.active = false;
      if (s.drone) s.drone.active = false;
      s.tram = null;
      s.hour = 15.6; s.day = 165; s.wxChanging = false;
      if (window.__setWeather) window.__setWeather("derult");
      s.fog = 1.0; s.danube = 0; s.messages = []; s.map = false;

      // Force high shadow setting & check ShadowMap
      const shEl = document.getElementById("gfxShadow");
      if (shEl) {
        shEl.value = "2";
        shEl.dispatchEvent(new Event("change"));
      }
      window.SIM.tick(performance.now());
      const sm = window.SIM.shadowMap();
      const shadowMapOk = Boolean(sm && sm.active === true && sm.size === 2048);

      // Focus bug fix check: slider/select focused should NOT swallow game keys or mutate via W/Space
      const wsEl = document.getElementById("waterSpeedSlider");
      let sliderFocusFixOk = false;
      if (wsEl) {
        wsEl.focus();
        const beforeVal = wsEl.value;
        let bubbled = false;
        const onWinKey = () => { bubbled = true; };
        window.addEventListener("keydown", onWinKey, { once: true });
        wsEl.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", key: "w", bubbles: true, cancelable: true }));
        wsEl.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true, cancelable: true }));
        sliderFocusFixOk = (wsEl.value === beforeVal) && bubbled;
        wsEl.blur();
      }

      // Now hide HUD panels cleanly for clear 3D screenshots
      const m = document.getElementById("menu"); if (m) m.style.display = "none";
      const p = document.getElementById("panel"); if (p) p.style.display = "none";
      const mm = document.getElementById("minimap"); if (mm) mm.style.display = "none";
      return { shadowMapOk, sm, sliderFocusFixOk, gfxShadowVal: shEl ? shEl.value : null };
    })()`
  });

  const fv = featureRes?.result?.value;
  console.log("Feature checks:", JSON.stringify(fv));
  if (!fv?.shadowMapOk || !fv?.sliderFocusFixOk) {
    errors.push(`Feature check failed: ${JSON.stringify(fv)}`);
  }

  async function waitTilesAndStep(steps = 40) {
    const tStart = Date.now();
    while (Date.now() - tStart < 14000) {
      await new Promise(r => setTimeout(r, 400));
      const st = await send("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => {
          window.SIM.tick(performance.now());
          const c = window.SIM.city ? window.SIM.city() : null;
          return { loaded: c ? c.loaded.size : 0, pending: c ? c.pending.size : 0, queue: c ? c.queue.length : 0 };
        })()`
      });
      const v = st?.result?.value;
      if (Date.now() - tStart >= 3000 && v && v.pending === 0 && v.queue === 0 && v.loaded > 0) break;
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
    await new Promise(r => setTimeout(r, 250));
  }

  async function shootCam({ name, camX, camY, camZ, lookX, lookY, lookZ, file, steps = 40, setupFn = null }) {
    const dx = lookX - camX;
    const dn = lookY - camY;
    const dz = lookZ - camZ;
    const horiz = Math.hypot(dx, dn) || 1;
    const yaw = Math.atan2(dx, dn);
    const pitch = dz / horiz;

    console.log(`Capturing ${name} from (${camX}, ${camY}, ${camZ}) -> (${lookX}, ${lookY}, ${lookZ})...`);
    await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const s = window.SIM.state;
        s.cab = false; s.follow = false; s.followIdx = -1; s.tour = null; s.tram = null; s.passenger = null;
        s.photo = false; s.fov = 72; s.danube = 0; s.waterSpeed = 1.0;
        if (s.person) s.person.active = false;
        if (s.car) s.car.active = false;
        if (s.plane) s.plane.active = false;
        if (s.drone) s.drone.active = false;
        s.fly = { p: [${camX}, ${camZ}, ${-camY}], speed: 0 };
        s.yaw = ${yaw}; s.pitch = ${pitch};
        ${setupFn || ""}
        window.SIM.tick(performance.now());
      })()`
    });

    await waitTilesAndStep(steps);

    await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const s = window.SIM.state;
        s.fly = { p: [${camX}, ${camZ}, ${-camY}], speed: 0 };
        s.yaw = ${yaw}; s.pitch = ${pitch};
        window.SIM.tick(performance.now());
      })()`
    });
    await new Promise(r => setTimeout(r, 250));
    await captureScreenshot(file);
  }

  // 1. Blaha / Corvin / Europeum at afternoon sun (shadows + brightened north walls)
  await shootCam({
    name: "1 - Blaha / Corvin / Europeum afternoon shadows",
    camX: 22305, camY: 4535, camZ: 182,
    lookX: 22288, lookY: 4385, lookZ: 112,
    file: "run1_1_shadows_golden_blaha.jpg",
    setupFn: "s.hour = 15.6;"
  });

  // 2. Deák / Erzsébet tér (herozones_p4 white wheel, Akvárium, leafy bushes & shadows)
  await shootCam({
    name: "2 - Deak / Erzsebet ter hz4Mesh & shadows",
    camX: 21035, camY: 4785, camZ: 195,
    lookX: 21065, lookY: 4610, lookZ: 110,
    file: "run1_2_shadows_deak_erzsebet.jpg",
    setupFn: "s.hour = 16.0;"
  });

  // 6 (before explosions). Low close-up of multi-stem leafy bushes + spring blossoms casting sun shadows
  const ezElev = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: "window.SIM.demAt(20963, 4667)"
  });
  const gEz = ezElev?.result?.value || 105;
  await shootCam({
    name: "6 - Multi-stem leafy bushes & blossoms close-up",
    camX: 20944, camY: 4652, camZ: gEz + 4.8,
    lookX: 20966, lookY: 4667, lookZ: gEz + 0.9,
    file: "run1_6_bushes_wind_closeup.jpg",
    setupFn: "s.hour = 15.8; s.fov = 60;"
  });

  // 3. Destructible Citadella & Liberty Statue collapsed into crater
  const gCit = (await send("Runtime.evaluate", {
    returnByValue: true,
    expression: "window.SIM.demAt(20661.5, 3358.9)"
  }))?.result?.value || 235;
  await shootCam({
    name: "3 - Destroyed Citadella & Liberty Statue",
    camX: 20810, camY: 3175, camZ: gCit + 70,
    lookX: 20545, lookY: 3390, lookZ: gCit - 5,
    file: "run1_3_citadella_destroyed.jpg",
    steps: 45,
    setupFn: `
      s.hour = 15.6;
      window.SIM.triggerImpact(20661.5, 3358.9, 1.6);
      window.SIM.triggerImpact(20545, 3398, 1.6);
      window.SIM.triggerImpact(20435, 3435, 1.6);
    `
  });

  // 4. Destructible Budavár Palace collapsed into crater
  const gBud = (await send("Runtime.evaluate", {
    returnByValue: true,
    expression: "window.SIM.demAt(20039.7, 4405.18)"
  }))?.result?.value || 165;
  await shootCam({
    name: "4 - Destroyed Budavar Palace dome & parts",
    camX: 20235, camY: 4445, camZ: gBud + 78,
    lookX: 20025, lookY: 4400, lookZ: gBud + 4,
    file: "run1_4_budavar_destroyed.jpg",
    steps: 45,
    setupFn: `
      s.hour = 15.6;
      window.SIM.triggerImpact(20039.7, 4405.18, 1.6);
      window.SIM.triggerImpact(20015.0, 4345.0, 1.5);
      window.SIM.triggerImpact(20025.0, 4460.0, 1.5);
    `
  });

  const impactCheck = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: "window.SIM.state.craters.length"
  });
  console.log("Craters after Citadella + Budavar impacts:", impactCheck?.result?.value);
  if ((impactCheck?.result?.value || 0) < 5) {
    errors.push(`Expected >= 5 craters after Citadella + Budavar impacts, got ${impactCheck?.result?.value}`);
  }

  // 5. Real Gripen plane crash into urban block (Andrássy / Terézváros area) -> Hancock crater + collapse + fireball/smoke
  console.log("Testing real stepPlane Gripen crash...");
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const g = window.SIM.demAt(21680, 5040) || 105;
      s.fly = { p: [21680, g + 80, -5040], speed: 0 };
      window.SIM.tick(performance.now());
    })()`
  });
  await waitTilesAndStep(15);

  const crashRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const g = window.SIM.demAt(21680, 5040) || 105;
      const cratersBefore = s.craters.length;
      s.fly = null; s.photo = false; s.paused = false; s.hour = 15.6; s.fov = 72;
      s.plane = {
        type: "gripen",
        p: [21680, g + 16, -5040],
        vel: [0, -75, -130],
        yaw: 0, pitch: -0.55, roll: 0.08,
        throttle: 1.0, active: true, cockpit: false,
        stall: 0, crashed: 0, crashes: 0, crashSeen: 0,
        prop: 0, ground: false, drift: 0
      };
      window.SIM.step(12, 50);
      window.SIM.tick(performance.now());
      const out = {
        crashes: s.plane.crashes,
        cratersBefore,
        cratersAfter: s.craters.length,
        crashAt: s.plane.crashAt ? s.plane.crashAt.slice() : null,
        crashSpeed: s.plane.crashSpeed
      };
      // Advance past the 2.5s red "crashed" overlay and aim free camera onto the crash site
      window.SIM.step(52, 50);
      if (out.crashAt) {
        const cx = out.crashAt[0], cy = out.crashAt[1], cn = -out.crashAt[2];
        const eyeX = cx + 65, eyeN = cn - 55, eyeZ = cy + 42;
        const dx = cx - eyeX, dn = cn - eyeN, dz = (cy + 3) - eyeZ;
        s.plane.active = false;
        s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
        s.yaw = Math.atan2(dx, dn);
        s.pitch = dz / (Math.hypot(dx, dn) || 1);
      }
      window.SIM.tick(performance.now());
      return out;
    })()`
  });
  const cr = crashRes?.result?.value;
  console.log("Plane crash check:", JSON.stringify(cr));
  if (!cr || cr.crashes < 1 || cr.cratersAfter <= cr.cratersBefore) {
    errors.push(`Plane crash did not trigger Hancock destruction: ${JSON.stringify(cr)}`);
  }
  await new Promise(r => setTimeout(r, 250));
  await captureScreenshot("run1_5_plane_crash_hancock.jpg");

  console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
  if (errors.length) console.error(errors.join("\n"));
  if (warnings.length) console.warn(warnings.join("\n"));
  if (errors.length) process.exitCode = 1;
} finally {
  if (ws) try { ws.close(); } catch {}
  if (chrome) try { chrome.kill(); } catch {}
  try { server.close(); } catch {}
}
