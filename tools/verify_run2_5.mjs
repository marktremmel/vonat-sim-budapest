import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING RUN 2.5: PHYSICS CRASHES, TRAM/HERO COLLISIONS, HINGED AI BUS & #carBar ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 8119;
const CDP_PORT = 9255;
const userDataDir = `/tmp/chrome-test-run25-${Date.now()}`;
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
    const res = await send("Runtime.evaluate", { expression: "Boolean(window.SIM && window.SIM.state && window.SIM.trams && window.SIM.roadTraffic)" });
    if (res?.result?.value) { booted = true; break; }
  }
  if (!booted) throw new Error("Game failed to boot");
  await new Promise(r => setTimeout(r, 1500));

  async function waitTilesAndStep(steps = 20) {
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

  // Setup clean afternoon weather & shadows + test #carBar switcher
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
      s.fly = { p: [21680, 145, -4255], speed: 0 };
      window.SIM.tick(performance.now());
    })()`
  });
  await waitTilesAndStep(12);

  // 1. Test #carBar UI one-click picker & 18m bus_artic (22t) ramming AI car (1.5t) -> blast shove
  const ramRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, rt = window.SIM.roadTraffic;
      s.fly = { p: [21680, (window.SIM.demAt(21680, 4255) || 105) + 8, -4255], speed: 0 };
      window.SIM.tick(performance.now());
      s.fly = null;
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA", key: "A", shiftKey: true, bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA", key: "a", bubbles: true }));
      if (!s.car || !s.car.active) return { ok: false, reason: "no car" };

      // Check #carBar buttons (Bubi=9, Scooter=10, ArticBus=7)
      const cb = document.getElementById("carBar");
      const btns = cb ? cb.querySelectorAll("button[data-vi]").length : 0;
      const bBubi = cb ? cb.querySelector('button[data-vi="9"]') : null;
      const bScoot = cb ? cb.querySelector('button[data-vi="10"]') : null;
      const bArtic = cb ? cb.querySelector('button[data-vi="7"]') : null;
      bBubi && bBubi.click();
      const switchedBubi = s.car.vehIdx === 9;
      bScoot && bScoot.click();
      const switchedScoot = s.car.vehIdx === 10;
      bArtic && bArtic.click();
      const switchedArtic = s.car.vehIdx === 7;

      // Spawn an AI passenger car directly ahead in path of accelerating 22t bus
      const c = s.car;
      const fx = Math.sin(c.yaw), fn = Math.cos(c.yaw);
      rt.populate(c.x, c.n, 600);
      const victim = rt.vehicles.find(v => !v.blast && v.type && (v.type.kind === "car" || v.type.kind === "hatchback" || v.type.kind === "sedan"));
      if (!victim) return { ok: false, reason: "no victim car" };
      victim.free = { x: c.x + fx * 13.2, z: c.n + fn * 13.2, fx, fz: fn, t: 0, look: 20 };
      victim.v = 0;

      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", key: "w", bubbles: true }));
      window.SIM.step(56, 50);
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW", key: "w", bubbles: true }));

      const shovedOk = Boolean(victim.blast);
      const eyeX = c.x + fn * 14 + fx * 14, eyeN = c.n - fx * 14 + fn * 14, eyeZ = c.y + 6.5;
      const dx = c.x - eyeX, dn = c.n - eyeN, dz = (c.y + 1.0) - eyeZ;
      s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
      s.yaw = Math.atan2(dx, dn);
      s.pitch = dz / (Math.hypot(dx, dn) || 1);
      s.fov = 62;
      window.SIM.tick(performance.now());
      return {
        ok: true, btns, switchedBubi, switchedScoot, switchedArtic,
        busSpeed: +c.v.toFixed(2), shovedOk,
        victimBlast: victim.blast ? { vx: +victim.blast.vx.toFixed(2), vz: +victim.blast.vz.toFixed(2), vy: +victim.blast.vy.toFixed(2) } : null
      };
    })()`
  });
  const rv = ramRes?.result?.value;
  console.log("CarBar & Bus Ram check:", JSON.stringify(rv));
  if (!rv?.ok || rv.btns < 7 || !rv.switchedBubi || !rv.switchedScoot || !rv.switchedArtic || !rv.shovedOk || rv.busSpeed < 1.5) {
    errors.push(`CarBar/BusRam check failed: ${JSON.stringify(rv)}`);
  }
  await new Promise(r => setTimeout(r, 200));
  await captureScreenshot("run25_1_bus_ram_crash.jpg");

  // 2. Solid Tram vs Hero & Player Car OBB collision test (road vehicle & pedestrian cannot pass through tram)
  const tramColRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, tr = window.SIM.trams();
      s.fly = null; s.tram = null;
      const tSec = s.hour * 3600;
      const cands = tr.activeBodies(tSec, 22250, 4450, 1200, null).filter(b => b.mode === "tram" && b.v > 1.5 && Math.abs(b.y - (window.SIM.demAt(b.x, b.n) || b.y)) < 2.2);
      if (!cands.length) return { ok: false, reason: "no ground-level active moving tram" };
      const tb = cands[0];

      // Test Player Car pushed out of tram OBB (ensure s.car is inactive first so Shift+A spawns cleanly)
      if (s.car) s.car.active = false;
      s.fly = { p: [tb.x + 8, tb.y + 8, -tb.n], speed: 0 };
      window.SIM.tick(performance.now());
      s.fly = null;
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA", key: "A", shiftKey: true, bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA", key: "a", bubbles: true }));
      s.car.vehIdx = 0; s.car.x = tb.x; s.car.n = tb.n; s.car.y = tb.y; s.car.v = 0; s.car.yaw = Math.atan2(tb.fx, tb.fn);
      window.SIM.step(3, 50);
      const bodiesNow = tr.activeBodies(s.hour * 3600, s.car.x, s.car.n, 60, null);
      const tbNow = bodiesNow[0] || tb;
      const carSide = Math.abs((s.car.x - tbNow.x) * (-tbNow.fn) + (s.car.n - tbNow.n) * tbNow.fx);
      const carAlong = Math.abs((s.car.x - tbNow.x) * tbNow.fx + (s.car.n - tbNow.n) * tbNow.fn);
      const tramPushedCar = (carSide >= tbNow.hw * 0.9 || carAlong >= tbNow.hl * 0.9);
      s.car.active = false;

      // Test Hero pushed cleanly out of tram OBB (cannot stand inside tram)
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyH", key: "H", shiftKey: true, bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyH", key: "h", bubbles: true }));
      if (!s.person || !s.person.active) return { ok: false, reason: "no hero" };
      s.person.flying = false; s.person.x = tbNow.x; s.person.n = tbNow.n; s.person.y = tbNow.y;
      window.SIM.step(3, 50);
      const tbHero = tr.activeBodies(s.hour * 3600, s.person.x, s.person.n, 60, null)[0] || tbNow;
      const heroSide = Math.abs((s.person.x - tbHero.x) * (-tbHero.fn) + (s.person.n - tbHero.n) * tbHero.fx);
      const heroAlong = Math.abs((s.person.x - tbHero.x) * tbHero.fx + (s.person.n - tbHero.n) * tbHero.fn);
      const tramPushedHero = (heroSide >= tbHero.hw + 0.30 || heroAlong >= tbHero.hl + 0.30);

      // Elevated 3/4 street overview above Hero & Tram so neither track nor neighbouring tram blocks lens
      const eyeX = s.person.x + (-tbHero.fn) * 14 + tbHero.fx * 12;
      const eyeN = s.person.n + tbHero.fx * 14 + tbHero.fn * 12;
      const eyeZ = tbHero.y + 11.5;
      const dx = tbHero.x - eyeX, dn = tbHero.n - eyeN, dz = (tbHero.y + 1.2) - eyeZ;
      s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
      s.yaw = Math.atan2(dx, dn);
      s.pitch = dz / (Math.hypot(dx, dn) || 1);
      s.fov = 64;
      window.SIM.tick(performance.now());
      return { ok: true, tramPushedCar, tramPushedHero, carSide: +carSide.toFixed(2), heroSide: +heroSide.toFixed(2), tbHw: tbHero.hw };
    })()`
  });
  const tcv = tramColRes?.result?.value;
  console.log("Tram solid collision check:", JSON.stringify(tcv));
  if (!tcv?.ok || !tcv.tramPushedCar || !tcv.tramPushedHero) {
    errors.push(`Tram collision check failed: ${JSON.stringify(tcv)}`);
  }
  await new Promise(r => setTimeout(r, 200));
  await captureScreenshot("run25_2_tram_hero_car_collision.jpg");

  // 3. Hinged AI bus_artic & 3D AI scooter close-up along the avenue (unobstructed cam)
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      if (s.person) s.person.active = false;
      if (s.car) s.car.active = false;
      s.fly = { p: [21700, 145, -5250], speed: 0 };
      window.SIM.tick(performance.now());
    })()`
  });
  await waitTilesAndStep(15);

  const aiRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state, rt = window.SIM.roadTraffic;
      rt.closeTraffic = true;
      rt.populate(21700, 5250, 900);
      window.SIM.step(40, 50);
      const busArtics = rt.vehicles.filter(v => v.type && v.type.kind === "bus_artic" && !v.blast);
      const hasTrailerYaw = busArtics.some(v => v.trailerYaw != null);
      const scoot = rt.vehicles.find(v => v.type && v.type.kind === "scooter" && !v.blast);
      const tgt = scoot || busArtics[0] || rt.vehicles[0];
      if (!tgt) return { ok: false };
      const q = rt.place(tgt);
      const qy = window.SIM.carSurf(q.x, q.z, 110).y;
      // Offset camera diagonally *toward street centerline* (q.fx forward + rx*1.4 toward lane center, not into buildings)
      const rx = -q.fz * (tgt.dir || 1), rn = q.fx * (tgt.dir || 1);
      const distF = scoot ? 3.2 : 12.0, distL = scoot ? 1.8 : 7.0;
      const eyeX = q.x + q.fx * distF - rx * distL, eyeN = q.z + q.fz * distF - rn * distL, eyeZ = qy + (scoot ? 1.8 : 4.8);
      const dx = q.x - eyeX, dn = q.z - eyeN, dz = (qy + 0.9) - eyeZ;
      s.fly = { p: [eyeX, eyeZ, -eyeN], speed: 0 };
      s.yaw = Math.atan2(dx, dn);
      s.pitch = dz / (Math.hypot(dx, dn) || 1);
      s.fov = 58;
      window.SIM.tick(performance.now());
      return { ok: true, busArticCount: busArtics.length, hasTrailerYaw, framed: tgt.type.kind };
    })()`
  });
  const av = aiRes?.result?.value;
  console.log("AI Articulated Bus & 3D Scooter check:", JSON.stringify(av));
  if (!av?.ok || (av.busArticCount > 0 && !av.hasTrailerYaw)) {
    errors.push(`AI Articulated bus trailerYaw check failed: ${JSON.stringify(av)}`);
  }
  await new Promise(r => setTimeout(r, 200));
  await captureScreenshot("run25_3_ai_artic_and_3d_scooter.jpg");

  console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
  if (errors.length) console.error(errors.join("\n"));
  if (warnings.length) console.warn(warnings.join("\n"));
  if (errors.length) process.exitCode = 1;
} finally {
  if (ws) try { ws.close(); } catch {}
  if (chrome) try { chrome.kill(); } catch {}
  try { server.close(); } catch {}
}
