import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING PHASE 6 HERO ZONES, DANUBE FLOW & REF OVERLAY ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 8116;
const CDP_PORT = 9252;
const userDataDir = `/tmp/chrome-test-phase6-${Date.now()}`;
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
    expression: "Boolean(window.SIM && window.SIM.state && window.SIM.state.bootMs && window.SIM.demAt)"
  });
  if (res?.result?.value) { booted = true; break; }
}
if (!booted) {
  console.error("Game failed to boot within timeout");
  if (errors.length) console.error("Boot errors:\n" + errors.join("\n"));
  ws.close(); chrome.kill(); server.close(); process.exit(1);
}
await new Promise(r => setTimeout(r, 2000));

// Configure crisp daylight and test waterSpeedSlider + SIM.setRefPhoto before shots
const featureCheck = await send("Runtime.evaluate", {
  awaitPromise: true,
  returnByValue: true,
  expression: `(async () => {
    if (window.__toggleMenu) window.__toggleMenu(false);
    if (window.__setBare) window.__setBare(2);
    const m = document.getElementById("menu"); if (m) m.style.display = "none";
    const p = document.getElementById("panel"); if (p) p.style.display = "none";
    const mm = document.getElementById("minimap"); if (mm) mm.style.display = "none";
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
    const ds = document.getElementById("daySlider"); if (ds) { ds.value = 165; ds.dispatchEvent(new Event("input")); }
    const ts = document.getElementById("timeSlider"); if (ts) { ts.value = 14.5; ts.dispatchEvent(new Event("input")); }
    s.hour = 14.5; s.day = 165; s.wxChanging = false;
    if (window.__setWeather) window.__setWeather("derult");
    s.fog = 1.0; s.danube = 0; s.messages = []; s.map = false;

    // Verify waterSpeedSlider binding
    const wsEl = document.getElementById("waterSpeedSlider");
    let sliderOk = false;
    if (wsEl) {
      wsEl.value = "1.7";
      wsEl.dispatchEvent(new Event("input"));
      sliderOk = Math.abs(s.waterSpeed - 1.7) < 0.01 && document.getElementById("waterSpeedOut")?.textContent === "1.7×";
      wsEl.value = "1";
      wsEl.dispatchEvent(new Event("input"));
    }

    // Verify SIM.setRefPhoto + actual /docs/Screenshot PNG loading
    const refSt = window.SIM.setRefPhoto({ preset: "blaha", visible: true, alpha: 50, snap: true });
    const imgEl = document.getElementById("refOverlay");
    await new Promise(res => {
      if (!imgEl || imgEl.complete) return res();
      imgEl.onload = res; imgEl.onerror = res;
      setTimeout(res, 2000);
    });
    const refLoaded = Boolean(imgEl && imgEl.classList.contains("on") && imgEl.naturalWidth > 100 && Math.abs(parseFloat(imgEl.style.opacity) - 0.5) < 0.02);
    const refOff = window.SIM.setRefPhoto({ visible: false });
    window.SIM.tick(performance.now());
    return {
      sliderOk,
      refSt,
      refLoaded,
      refHidden: !refOff.visible,
      dunakesziCover: window.SIM.coverAt(25569, 22181)
    };
  })()`
});

console.log("Feature checks:", JSON.stringify(featureCheck?.result?.value));
const fv = featureCheck?.result?.value;
if (!fv?.sliderOk || !fv?.refLoaded || !fv?.refHidden) {
  errors.push(`Feature check failed: ${JSON.stringify(fv)}`);
}

async function waitTilesAndStep(steps = 40) {
  const tStart = Date.now();
  while (Date.now() - tStart < 14000) {
    await new Promise(r => setTimeout(r, 450));
    const st = await send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        window.SIM.tick(performance.now());
        const c = window.SIM.city ? window.SIM.city() : null;
        return { loaded: c ? c.loaded.size : 0, pending: c ? c.pending.size : 0, queue: c ? c.queue.length : 0 };
      })()`
    });
    const v = st?.result?.value;
    if (Date.now() - tStart >= 3500 && v && v.pending === 0 && v.queue === 0 && v.loaded > 0) break;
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
      s.fov = 72; s.danube = 0; s.waterSpeed = 1.0;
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
      ${setupFn || ""}
      window.SIM.tick(performance.now());
    })()`
  });
  await new Promise(r => setTimeout(r, 250));
  await captureScreenshot(file);
}

// 1. Nyugati & WestEnd open tracks, Tetőkert & P on mall roof, Ferdinánd híd, Eiffel Tér
await shootCam({
  name: "1 - Nyugati & WestEnd ground-truth reconstruction",
  camX: 21275, camY: 6100, camZ: 245,
  lookX: 21520, lookY: 6340, lookZ: 112,
  file: "verify_p6_1_westend_nyugati.jpg"
});

// 2. Oktogon green islands, lamps, Historicist pKit shopfronts & corner cupolas
await shootCam({
  name: "2 - Oktogon corner greens, shops & historic palaces",
  camX: 21760, camY: 5355, camZ: 162,
  lookX: 21830, lookY: 5440, lookZ: 114,
  file: "verify_p6_2_oktogon.jpg"
});

// 3. Blaha Lujza tér with Corvin Palace (West) & Europeum (East) + 6 oval planters
await shootCam({
  name: "3 - Blaha Lujza ter Corvin Palace & Europeum",
  camX: 22305, camY: 4535, camZ: 182,
  lookX: 22288, lookY: 4385, lookZ: 112,
  file: "verify_p6_3_blaha_corvin_europeum.jpg"
});

// 4. Deák / Erzsébet tér pure white Budapest Eye, turquoise Akvárium & mature trees
await shootCam({
  name: "4 - Deak / Erzsebet ter white wheel, Akvarium & trees",
  camX: 21035, camY: 4785, camZ: 195,
  lookX: 21065, lookY: 4610, lookZ: 110,
  file: "verify_p6_4_deak_erzsebet.jpg"
});

// 5. Low Danube (-1.6 m): Nehru wooden boats on gravel shoal, Szabadság híd ruins & steep Gellért cliff
await shootCam({
  name: "5 - Nehru boats, Szabadsag bridge ruins & Gellert cliff (danube -1.6)",
  camX: 21520, camY: 2940, camZ: 112,
  lookX: 21080, lookY: 3180, lookZ: 106,
  file: "verify_p6_5_nehru_boat_gellert_cliff.jpg",
  setupFn: "s.danube = -1.6; s.waterSpeed = 1.4;"
});

// 6. Raised Danube (+1.0 m) + southward current + steep Gellért-hegy shoreline
await shootCam({
  name: "6 - Raised Danube (+1.0m) smooth flooding & southward current",
  camX: 20940, camY: 3650, camZ: 132,
  lookX: 20760, lookY: 3250, lookZ: 102,
  file: "verify_p6_6_danube_flow_dunakeszi_lake.jpg",
  setupFn: "s.danube = 1.0; s.waterSpeed = 1.8;"
});

// 7. Extra Lake Fresnel verification at Dunakeszi tó (real water polygon E=25569, N=22181)
await shootCam({
  name: "7 - Dunakeszi lake Fresnel reflection check",
  camX: 25360, camY: 21950, camZ: 128,
  lookX: 25569, lookY: 22181, lookZ: 102,
  file: "verify_p6_7_dunakeszi_lake.jpg",
  setupFn: "s.danube = 0.0; s.waterSpeed = 1.2;",
  steps: 25
});

console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
if (errors.length) console.error(errors.join("\n"));
if (warnings.length) console.warn(warnings.join("\n"));

ws.close();
chrome.kill();
server.close();
process.exit(errors.length ? 1 : 0);
