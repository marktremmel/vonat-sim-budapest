import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING PHASE 3 SWARM ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 8112;
const CDP_PORT = 9248;
const userDataDir = `/tmp/chrome-test-phase3-swarm-${Date.now()}`;
fs.mkdirSync(userDataDir, { recursive: true });

const server = http.createServer((req, res) => {
  let reqPath = req.url.split("?")[0];
  if (reqPath === "/") reqPath = "/szob-fele.html";
  if (reqPath === "/favicon.ico") {
    res.writeHead(204);
    res.end();
    return;
  }
  const filePath = path.join(DIST_DIR, reqPath);
  if (!fs.existsSync(filePath)) {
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
const chrome = spawn(chromePath, chromeArgs);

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
  console.error("Failed to connect to Chrome tab CDP");
  chrome.kill();
  server.close();
  process.exit(1);
}

const ws = new WebSocket(tab.webSocketDebuggerUrl);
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
  const outPath = path.isAbsolute(filename) ? filename : path.join(ARTIFACT_DIR, filename);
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
    expression: "Boolean(window.SIM && window.SIM.state && window.SIM.state.bootMs && window.SIM.demAt)"
  });
  if (res?.result?.value) { booted = true; break; }
}
if (!booted) {
  console.error("Game failed to boot within timeout");
  if (errors.length) console.error("Boot errors:\n" + errors.join("\n"));
  ws.close(); chrome.kill(); server.close(); process.exit(1);
}
await new Promise(r => setTimeout(r, 2500));

// Dismiss menus and configure crisp sunny midday lighting at native 1280x800
await send("Runtime.evaluate", {
  expression: `(() => {
    if (window.__toggleMenu) window.__toggleMenu(false);
    if (window.__setBare) window.__setBare(2);
    const m = document.getElementById("menu");
    if (m) m.style.display = "none";
    const p = document.getElementById("panel");
    if (p) p.style.display = "none";
    const mm = document.getElementById("minimap");
    if (mm) mm.style.display = "none";
    const s = window.SIM.state;
    s.menu = false;
    s.paused = false;
    s.sharp = 3.0;
    s.dynRes = 1.0;
    s.resT = -999;
    window.dispatchEvent(new Event("resize"));
    s.tour = null; s.fly = null; s.follow = false; s.followIdx = -1;
    s.cab = false; s.passenger = null;
    if (s.person) s.person.active = false;
    if (s.car) s.car.active = false;
    if (s.plane) s.plane.active = false;
    if (s.drone) s.drone.active = false;
    s.tram = null;
    const ds = document.getElementById("daySlider");
    if (ds) { ds.value = 165; ds.dispatchEvent(new Event("input")); }
    const ts = document.getElementById("timeSlider");
    if (ts) { ts.value = 14.5; ts.dispatchEvent(new Event("input")); }
    s.hour = 14.5;
    s.day = 165;
    s.wxChanging = false;
    if (window.__setWeather) window.__setWeather("derult");
    s.fog = 1.0;
    s.danube = 0;
    s.messages = [];
    s.map = false;
    window.SIM.tick(performance.now());
  })()`
});
await new Promise(r => setTimeout(r, 800));

async function waitTilesAndStep(steps = 40) {
  const tStart = Date.now();
  while (Date.now() - tStart < 14000) {
    await new Promise(r => setTimeout(r, 500));
    const st = await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        window.SIM.tick(performance.now());
        const c = window.SIM.city ? window.SIM.city() : null;
        return {
          loaded: c ? c.loaded.size : 0,
          pending: c ? c.pending.size : 0,
          queue: c ? c.queue.length : 0
        };
      })()`
    });
    const v = st?.result?.value;
    if (Date.now() - tStart >= 3500 && v && v.pending === 0 && v.queue === 0 && v.loaded > 0) {
      break;
    }
  }
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      s.paused = false;
      s.sharp = 3.0;
      s.dynRes = 1.0;
      s.resT = -999;
      window.dispatchEvent(new Event("resize"));
      window.SIM.step(${steps}, 50);
      window.SIM.tick(performance.now());
    })()`
  });
  await new Promise(r => setTimeout(r, 300));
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
      if (s.person) s.person.active = false;
      if (s.car) s.car.active = false;
      if (s.plane) s.plane.active = false;
      if (s.drone) s.drone.active = false;
      s.fly = { p: [${camX}, ${camZ}, ${-camY}], speed: 0 };
      s.yaw = ${yaw};
      s.pitch = ${pitch};
      ${setupFn || ""}
      window.SIM.tick(performance.now());
      return { dem: window.SIM.demAt(${camX}, ${camY}) };
    })()`
  });

  await waitTilesAndStep(steps);

  // Re-apply camera & optional setup after step so fly/plane stay framed
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      s.fly = { p: [${camX}, ${camZ}, ${-camY}], speed: 0 };
      s.yaw = ${yaw};
      s.pitch = ${pitch};
      ${setupFn || ""}
      window.SIM.tick(performance.now());
    })()`
  });
  await new Promise(r => setTimeout(r, 250));
  await captureScreenshot(file);
}

// 1. Danube waves/shimmer from elevated/distant view + plane flying over water for reflection
await shootCam({
  name: "1 - Danube waves & plane reflection",
  camX: 20020, camY: 5750, camZ: 128.0,
  lookX: 20240, lookY: 5980, lookZ: 100.0,
  file: "verify_p3_1_danube_waves_far.jpg",
  steps: 25,
  setupFn: `
    if (typeof makePlane === "function") {
      s.plane = makePlane([20220, 108.5, -5950], 0.35, "gripen");
      s.plane.cockpit = false;
      s.plane.v = 0;
    }
  `
});

// 2. Oktogon street-level: no #FFFFFF quad, smooth kerbs, 3D parallax glazed storefronts
await shootCam({
  name: "2 - Oktogon street-level parallax shops & smooth kerbs",
  camX: 21782, camY: 5386, camZ: 112.2,
  lookX: 21845, lookY: 5442, lookZ: 111.0,
  file: "verify_p3_2_oktogon_parallax_shops.jpg",
  steps: 40
});

// 3. Baross tér sunken aluljáró depth + nearby overpass clearance
await shootCam({
  name: "3 - Baross ter sunken aluljaro & overpass clearance",
  camX: 23140, camY: 4862, camZ: 123.0,
  lookX: 23230, lookY: 4885, lookZ: 112.0,
  file: "verify_p3_3_baross_underground_overpass.jpg",
  steps: 40
});

// 4. Blaha Lujza tér / Corvin Áruház Hero Zone (anchored at 22360, 4493)
await shootCam({
  name: "4 - Blaha Lujza ter / Corvin Aruhaz Hero Zone",
  camX: 22310, camY: 4515, camZ: 121.0,
  lookX: 22365, lookY: 4465, lookZ: 112.0,
  file: "verify_p3_4_blaha_hero_zone.jpg",
  steps: 40
});

// 5. Decorative wrought-iron property fences + WestEnd rails with zero grass strips
await shootCam({
  name: "5 - Wrought-iron fences & WestEnd rails (zero grass)",
  camX: 21395, camY: 6165, camZ: 134.0,
  lookX: 21535, lookY: 6320, lookZ: 114.0,
  file: "verify_p3_5_fences_westend_rails.jpg",
  steps: 40
});

// 6. Hero mode placed/dropped into Danube water showing submerged/splash state
console.log("Capturing 6 - Hero mode in Danube water...");
await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    const s = window.SIM.state;
    s.fly = null; s.cab = false; s.follow = false; s.followIdx = -1; s.tour = null; s.tram = null;
    if (s.car) s.car.active = false;
    if (s.plane) s.plane.active = false;
    if (s.drone) s.drone.active = false;
    const px = 20260, pn = 5950;
    const wy = window.SIM.waterAt ? window.SIM.waterAt(pn) : 99.5;
    s.person = {
      x: px, n: pn, y: wy + 1.5,
      yaw: 0.4, pitch: 0.15, v: [0, -2, 0],
      onGround: false, flying: false,
      charIdx: 0, height: 1.82, tintScale: 1.0,
      heroAbilities: true, walkDist: 0, phase: -1.0,
      active: true, firstPerson: false
    };
    window.SIM.tick(performance.now());
  })()`
});
await waitTilesAndStep(30);
const heroWaterState = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    const p = window.SIM.state.person;
    const wy = window.SIM.waterAt ? window.SIM.waterAt(p.n) : 99.5;
    return { x: p.x, n: p.n, y: p.y, waterY: wy, inWater: !!p.inWater, submerged: p.y < wy };
  })()`
});
console.log("  Hero water state:", JSON.stringify(heroWaterState?.result?.value));
await captureScreenshot("verify_p3_6_hero_in_danube.jpg");

// 7. Automated Settings & Keyboard Focus / Shift+Key test
console.log("Running automated Settings UI & Keyboard test...");
await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    const p = document.getElementById("panel");
    if (p) p.style.display = "block";
    const ts = document.getElementById("timeSlider");
    if (ts) {
      ts.focus();
      ts.value = "15.0";
      ts.dispatchEvent(new Event("input", { bubbles: true }));
      ts.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const qs = document.getElementById("qualSel");
    if (qs) {
      qs.focus();
      qs.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (p) p.style.display = "none";
    const c = document.querySelector("canvas");
    if (c) c.click();
  })()`
});
await new Promise(r => setTimeout(r, 200));

const beforeKeys = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    const ae = document.activeElement;
    const p = window.SIM.state.person;
    return {
      activeTag: ae ? ae.tagName : null,
      activeId: ae ? ae.id : null,
      personBefore: p ? { x: p.x, n: p.n, y: p.y } : null
    };
  })()`
});
const aeTag = beforeKeys?.result?.value?.activeTag;
const aeId = beforeKeys?.result?.value?.activeId;
console.log(`  activeElement after Settings close/blur: <${aeTag}> id="${aeId}"`);
if (aeTag === "INPUT" || aeTag === "SELECT") {
  errors.push(`Focus stuck on Settings control: <${aeTag}> id="${aeId}"`);
}

// Dispatch KeyW, ShiftLeft+KeyW, Space via CDP Input.dispatchKeyEvent
for (const evt of [
  { type: "keyDown", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 },
  { type: "keyDown", code: "ShiftLeft", key: "Shift", windowsVirtualKeyCode: 16, modifiers: 8 },
  { type: "keyDown", code: "Space", key: " ", windowsVirtualKeyCode: 32, modifiers: 8 }
]) {
  await send("Input.dispatchKeyEvent", evt);
}
await send("Runtime.evaluate", {
  expression: "window.SIM.step(15, 50); window.SIM.tick(performance.now());"
});
for (const evt of [
  { type: "keyUp", code: "Space", key: " ", windowsVirtualKeyCode: 32 },
  { type: "keyUp", code: "ShiftLeft", key: "Shift", windowsVirtualKeyCode: 16 },
  { type: "keyUp", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 }
]) {
  await send("Input.dispatchKeyEvent", evt);
}

const afterKeys = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    const p = window.SIM.state.person;
    return p ? { x: p.x, n: p.n, y: p.y } : null;
  })()`
});
const pb = beforeKeys?.result?.value?.personBefore;
const pa = afterKeys?.result?.value;
if (pb && pa) {
  const moved = Math.hypot(pa.x - pb.x, pa.n - pb.n, pa.y - pb.y);
  console.log(`  Hero movement after KeyW + ShiftLeft + Space: ${moved.toFixed(3)} m`);
  if (moved < 0.05) {
    errors.push(`Hero did not respond to KeyW/ShiftLeft/Space (moved ${moved.toFixed(3)} m)`);
  }
}

console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
if (errors.length) console.error(errors.join("\n"));
if (warnings.length) console.warn(warnings.join("\n"));

ws.close();
chrome.kill();
server.close();
process.exit(errors.length ? 1 : 0);
