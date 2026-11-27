import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING RUN 2.6: SCOOTER JUMP, RAGDOLL WIPEOUTS, 2-SEG PEDALING & PROP PHYSICS ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 8120;
const CDP_PORT = 9256;
const userDataDir = `/tmp/chrome-test-run26-${Date.now()}`;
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

  async function waitTilesAndStep(steps = 15) {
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
        s.paused = false; s.sharp = 3.0; s.dynRes = 1.0; s.resT = -999;
        window.dispatchEvent(new Event("resize"));
        window.SIM.step(${steps}, 50);
        window.SIM.tick(performance.now());
      })()`
    });
  }

  // Init clean sunny day + shadows
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      if (window.__toggleMenu) window.__toggleMenu(false);
      if (window.__setBare) window.__setBare(2);
      const s = window.SIM.state;
      s.menu = false; s.paused = false; s.sharp = 3.0; s.dynRes = 1.0; s.resT = -999;
      s.hour = 15.6; s.day = 165; s.wxChanging = false;
      if (window.__setWeather) window.__setWeather("derult");
      s.fog = 1.0; s.danube = 0; s.messages = []; s.map = false;
      const shEl = document.getElementById("gfxShadow");
      if (shEl) { shEl.value = "2"; shEl.dispatchEvent(new Event("change")); }
      const m = document.getElementById("menu"); if (m) m.style.display = "none";
      const p = document.getElementById("panel"); if (p) p.style.display = "none";
      const mm = document.getElementById("minimap"); if (mm) mm.style.display = "none";
      s.fly = { p: [21700, 145, -5285], speed: 0 };
      window.SIM.tick(performance.now());
    })()`
  });
  await waitTilesAndStep(15);

  // 1. E-Scooter Bunny-Hop Jump (Space)
  const jumpRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      if (s.car) s.car.active = false;
      s.fly = { p: [21700, (window.SIM.demAt(21700, 5285) || 105) + 8, -5285], speed: 0 };
      window.SIM.tick(performance.now());
      s.fly = null;
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA", key: "A", shiftKey: true, bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA", key: "a", bubbles: true }));
      s.car.vehIdx = 10; // E-Roller
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", key: "w", bubbles: true }));
      window.SIM.step(14, 50);
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true }));
      let maxAirY = 0;
      for (let i = 0; i < 6; i++) {
        window.SIM.step(1, 50);
        if ((s.car.airY || 0) > maxAirY) maxAirY = s.car.airY || 0;
      }
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space", key: " ", bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW", key: "w", bubbles: true }));
      const c = s.car, yaw = c.yaw || 0, fx = Math.sin(yaw), fn = Math.cos(yaw), rx = fn, rn = -fx;
      const eyeX = c.x + rx * 2.8 + fx * 2.4, eyeN = c.n + rn * 2.8 + fn * 2.4, eyeZ = (c.groundY || c.y) + 1.4;
      const dx = c.x - eyeX, dn = c.n - eyeN, dz = (c.y + 0.8) - eyeZ;
      s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
      s.yaw = Math.atan2(dx, dn);
      s.pitch = dz / (Math.hypot(dx, dn) || 1);
      s.fov = 56;
      window.SIM.tick(performance.now());
      return { ok: true, maxAirY: +maxAirY.toFixed(3), airYNow: +(c.airY || 0).toFixed(3), pitch: +c.pitch.toFixed(3) };
    })()`
  });
  const jv = jumpRes?.result?.value;
  console.log("Scooter Bunny-Hop check:", JSON.stringify(jv));
  if (!jv?.ok || jv.maxAirY < 0.65) {
    errors.push(`Scooter jump failed height check: ${JSON.stringify(jv)}`);
  }
  await new Promise(r => setTimeout(r, 200));
  await captureScreenshot("run26_1_scooter_jump.jpg");

  // 2. Car crashes into Player Scooter -> Detached Tumbling Ragdoll Wipeout!
  const bailRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, rt = window.SIM.roadTraffic;
      if (s.car) s.car.active = false;
      s.fly = { p: [21680, (window.SIM.demAt(21680, 4255) || 105) + 8, -4255], speed: 0 };
      window.SIM.tick(performance.now());
      s.fly = null;
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA", key: "A", shiftKey: true, bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA", key: "a", bubbles: true }));
      s.car.vehIdx = 10; s.car.v = 3.0; s.car.airY = 0; s.car.vz = 0; s.car.bail = null;
      const c = s.car, fx = Math.sin(c.yaw), fn = Math.cos(c.yaw);
      rt.populate(c.x, c.n, 600);
      const car = rt.vehicles.find(v => !v.blast && v.type && (v.type.kind === "car" || v.type.kind === "suv"));
      if (!car) return { ok: false, reason: "no ai car" };
      car.free = { x: c.x + fx * 4.2, z: c.n + fn * 4.2, fx: -fx, fz: -fn, t: 0, look: 20 };
      car.v = 9.0;
      window.SIM.step(8, 50);
      const bailed = Boolean(c.bail);
      const bailInfo = c.bail ? { ry: +c.bail.ry.toFixed(2), rSpin: +c.bail.rSpin.toFixed(1), reason: c.bail.reason } : null;
      const eyeX = c.x + fn * 4.2 + fx * 3.0, eyeN = c.n - fx * 4.2 + fn * 3.0, eyeZ = c.y + 2.4;
      const midX = bailed ? (c.x + c.bail.rx) * 0.5 : c.x, midN = bailed ? (c.n + c.bail.rn) * 0.5 : c.n;
      const dx = midX - eyeX, dn = midN - eyeN, dz = (c.y + 0.9) - eyeZ;
      s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
      s.yaw = Math.atan2(dx, dn);
      s.pitch = dz / (Math.hypot(dx, dn) || 1);
      s.fov = 60;
      window.SIM.tick(performance.now());
      return { ok: true, bailed, bailInfo };
    })()`
  });
  const bv = bailRes?.result?.value;
  console.log("Car vs Scooter Wipeout check:", JSON.stringify(bv));
  if (!bv?.ok || !bv.bailed) {
    errors.push(`Scooter ragdoll bail did not trigger on car crash: ${JSON.stringify(bv)}`);
  }
  await new Promise(r => setTimeout(r, 200));
  await captureScreenshot("run26_2_scooter_ragdoll_wipeout.jpg");

  // 3. 2-Segment Bike Pedaling + Knockable StreetBits Props + Solid Tree Colliders
  const propRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, sb = window.SIM.streetBits(), sol = window.SIM.solids;
      if (s.car) s.car.active = false;
      s.fly = { p: [21700, 145, -5285], speed: 0 };
      window.SIM.tick(performance.now());
      // Test player sedan smashing a StreetBits breakable prop
      s.fly = null;
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA", key: "A", shiftKey: true, bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA", key: "a", bubbles: true }));
      s.car.vehIdx = 0; // Sedan
      const c = s.car;
      const nearProps = sb ? sb.queryProps(c.x, c.n, 60).filter(p => !p.hard && !p.knocked) : [];
      let propKnocked = false;
      if (nearProps.length) {
        const tgt = nearProps[0];
        const ang = Math.atan2(tgt.x - c.x, tgt.n - c.n);
        c.x = tgt.x - Math.sin(ang) * 4.5;
        c.n = tgt.n - Math.cos(ang) * 4.5;
        c.y = tgt.y; c.groundY = tgt.y; c.yaw = ang; c.v = 9.0;
        window.SIM.step(14, 50);
        propKnocked = Boolean(tgt.knocked && window.__knockedProps && window.__knockedProps.length > 0);
      }

      // Now switch to MOL Bubi (vehIdx = 9) and pedal cleanly for close-up side shot
      c.vehIdx = 9; c.bail = null; c.roll = 0; c.airY = 0; c.vz = 0;
      c.x = 21700; c.n = 5285;
      c.groundY = window.SIM.carSurf(c.x, c.n, 110).y; c.y = c.groundY;
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", key: "w", bubbles: true }));
      window.SIM.step(16, 50);
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW", key: "w", bubbles: true }));

      const yaw = c.yaw || 0, fx = Math.sin(yaw), fn = Math.cos(yaw), rx = fn, rn = -fx;
      const eyeX = c.x + rx * 2.5 + fx * 1.1, eyeN = c.n + rn * 2.5 + fn * 1.1, eyeZ = c.y + 1.25;
      const dx = c.x - eyeX, dn = c.n - eyeN, dz = (c.y + 0.72) - eyeZ;
      s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
      s.yaw = Math.atan2(dx, dn);
      s.pitch = dz / (Math.hypot(dx, dn) || 1);
      s.fov = 52;
      window.SIM.tick(performance.now());
      return {
        ok: true,
        nearBreakableCount: nearProps.length,
        propKnocked,
        knockedLen: window.__knockedProps ? window.__knockedProps.length : 0,
        solidsCount: sol ? sol.count : 0,
        bubiWheel: +c.wheel.toFixed(2)
      };
    })()`
  });
  const pv = propRes?.result?.value;
  console.log("Breakable Props, Solid Trees & Bike Pedaling check:", JSON.stringify(pv));
  if (!pv?.ok || !pv.propKnocked || pv.solidsCount < 100) {
    errors.push(`Prop smash / solid check failed: ${JSON.stringify(pv)}`);
  }
  await new Promise(r => setTimeout(r, 200));
  await captureScreenshot("run26_3_bubi_pedaling_and_props.jpg");

  console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
  if (errors.length) console.error(errors.join("\n"));
  if (warnings.length) console.warn(warnings.join("\n"));
  if (errors.length) process.exitCode = 1;
} finally {
  if (ws) try { ws.close(); } catch {}
  if (chrome) try { chrome.kill(); } catch {}
  try { server.close(); } catch {}
}
