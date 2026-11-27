import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING PHASE 4 SWARM ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 8114;
const CDP_PORT = 9250;
const userDataDir = `/tmp/chrome-test-phase4-swarm-${Date.now()}`;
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

// 1. Elevated & mid-distance view over Danube showing non-grid organic FBM waves + shimmer
await shootCam({
  name: "1 - Danube organic FBM waves & shimmer",
  camX: 20100, camY: 5720, camZ: 132.0,
  lookX: 20360, lookY: 6020, lookZ: 100.0,
  file: "verify_p4_1_danube_waves.jpg",
  steps: 30
});

// 2. Oktogon street-level showing 3D recessed lit shopfronts + clean SE plaza with zero white quad
await shootCam({
  name: "2 - Oktogon 3D recessed shops & clean SE plaza",
  camX: 21808, camY: 5432, camZ: 112.2,
  lookX: 21855, lookY: 5412, lookZ: 111.5,
  file: "verify_p4_2_oktogon_shops_se.jpg",
  steps: 40
});

// 3. Blaha Lujza tér from Rákóczi út / József krt showing Corvin Áruház squarely on its block, NOT in the road
await shootCam({
  name: "3 - Blaha Lujza ter / Corvin Aruhaz OSM snap",
  camX: 22265, camY: 4465, camZ: 128.0,
  lookX: 22365, lookY: 4415, lookZ: 112.0,
  file: "verify_p4_3_blaha_corvin_fixed.jpg",
  steps: 40
});

// 4. Astoria junction + Hotel Astoria + M2 entrance (E=21570, N=4204)
await shootCam({
  name: "4 - Astoria Hero Zone",
  camX: 21505, camY: 4255, camZ: 124.0,
  lookX: 21575, lookY: 4200, lookZ: 110.0,
  file: "verify_p4_4_astoria_hero.jpg",
  steps: 40
});

// 5. Erzsébet tér Budapest Eye Ferris Wheel + Akvárium pool + Deák/Vörösmarty (E=21127, N=4604)
await shootCam({
  name: "5 - Deak / Erzsebet ter Budapest Eye & Akvarium",
  camX: 21135, camY: 4555, camZ: 138.0,
  lookX: 20990, lookY: 4635, lookZ: 118.0,
  file: "verify_p4_5_deak_ferris_erzsebet.jpg",
  steps: 40
});

// 6. Dohány utcai Zsinagóga twin onion-domed towers / Madách tér (E=21600, N=4382 / 21330, 4604)
await shootCam({
  name: "6 - Dohany Zsinagoga & Madach ter",
  camX: 21500, camY: 4330, camZ: 142.0,
  lookX: 21605, lookY: 4385, lookZ: 118.0,
  file: "verify_p4_6_zsinagoga_madach.jpg",
  steps: 40
});

// 7. Nyugati/WestEnd rails with zero green park strips
await shootCam({
  name: "7 - WestEnd rails (zero green park strips)",
  camX: 21380, camY: 6150, camZ: 138.0,
  lookX: 21520, lookY: 6300, lookZ: 112.0,
  file: "verify_p4_7_westend_nopark.jpg",
  steps: 40
});

console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
if (errors.length) console.error(errors.join("\n"));
if (warnings.length) console.warn(warnings.join("\n"));

ws.close();
chrome.kill();
server.close();
process.exit(errors.length ? 1 : 0);
