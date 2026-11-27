import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING HERO ZONE BATCH 1 (PHASE 5) ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 8101;
const CDP_PORT = 9237;
const userDataDir = `/tmp/chrome-test-hero1-${Date.now()}`;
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
    ".bin": "application/octet-stream",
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
  "--window-size=1440,900",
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
  const res = await send("Page.captureScreenshot", { format: "jpeg", quality: 90 });
  const buf = Buffer.from(res.data, "base64");
  const outPath = path.join(ARTIFACT_DIR, filename);
  fs.writeFileSync(outPath, buf);
  console.log(`Saved screenshot: ${outPath} (${buf.length} bytes)`);
}

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");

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
  ws.close(); chrome.kill(); server.close(); process.exit(1);
}
await new Promise(r => setTimeout(r, 2500));

// Dismiss menus and configure crisp sunny daylight weather
await send("Runtime.evaluate", {
  expression: `(() => {
    const m = document.getElementById("menu");
    if (m) m.style.display = "none";
    const p = document.getElementById("panel");
    if (p) p.style.display = "none";
    const s = window.SIM.state;
    s.menu = false;
    s.tour = null; s.fly = null; s.follow = false; s.followIdx = -1;
    s.cab = false; s.passenger = null;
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
    const mm = document.getElementById("minimap");
    if (mm) mm.style.display = "none";
    window.SIM.tick(performance.now());
  })()`
});
await new Promise(r => setTimeout(r, 800));

async function shootHero({ name, x, n, yOffset, yaw, pitch, file }) {
  console.log(`Capturing ${name} at (${x}, ${n})...`);
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const gyRaw = window.SIM.demAt(${x}, ${n});
      const gy = Number.isFinite(gyRaw) ? gyRaw : 108.0;
      s.cab = false; s.follow = false; s.followIdx = -1; s.tour = null; s.fly = null; s.tram = null; s.passenger = null;
      s.car = null; s.plane = null; if (s.drone) s.drone.active = false;
      s.person = s.person || { charIdx: 0, height: 1.82, tintScale: 1.0, heroAbilities: true, walkDist: 0, phase: -1.0 };
      s.person.active = true;
      s.person.ride = null;
      s.person.flying = true;
      s.person.onGround = false;
      s.person.firstPerson = true;
      s.person.x = ${x};
      s.person.n = ${n};
      s.person.y = gy + ${yOffset};
      s.person.v = [0, 0, 0];
      s.yaw = ${yaw};
      s.pitch = ${pitch};
      s.person.yaw = ${yaw};
      s.person.pitch = ${pitch};
      window.SIM.tick(performance.now());
      return { gy, y: s.person.y };
    })()`
  });
  await new Promise(r => setTimeout(r, 4500));
  const settle = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const gyRaw = window.SIM.demAt(${x}, ${n});
      const gy = Number.isFinite(gyRaw) ? gyRaw : 108.0;
      s.person.x = ${x}; s.person.n = ${n};
      s.person.y = gy + ${yOffset};
      s.person.v = [0, 0, 0];
      s.yaw = ${yaw}; s.pitch = ${pitch};
      s.person.yaw = ${yaw}; s.person.pitch = ${pitch};
      window.SIM.tick(performance.now());
      return { gy, y: s.person.y, yaw: s.yaw, pitch: s.pitch };
    })()`
  });
  console.log("  camera settled:", JSON.stringify(settle?.result?.value));
  await new Promise(r => setTimeout(r, 400));
  await captureScreenshot(file);
}

await shootHero({
  name: "1 - Lanchid, Clark Adam ter, Siklo, Budavar & Halaszbastya",
  x: 20520, n: 4780, yOffset: 46.0,
  yaw: -2.00, pitch: -0.18,
  file: "verify_hero1_lanchid_clark_budavar.jpg"
});

await shootHero({
  name: "2 - Gellert-hegy, Citadella & Szabadsag-szobor (no 35m box / no false mast)",
  x: 20890, n: 3460, yOffset: 155.0,
  yaw: -1.89, pitch: -0.12,
  file: "verify_hero2_gellert_citadella.jpg"
});

await shootHero({
  name: "3 - Margit hid (unified single deck, ochre arches, stone piers) & Parlament",
  x: 20370, n: 5980, yOffset: 52.0,
  yaw: -0.103, pitch: -0.16,
  file: "verify_hero3_margithid_parlament.jpg"
});

await shootHero({
  name: "4 - Keleti palyaudvar & Baross ter (hollow glass-and-iron shed + facade)",
  x: 23150, n: 4886, yOffset: 34.0,
  yaw: 1.571, pitch: -0.13,
  file: "verify_hero4_keleti_baross.jpg"
});

console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
if (errors.length) console.error(errors.join("\n"));
if (warnings.length) console.warn(warnings.join("\n"));

ws.close();
chrome.kill();
server.close();
process.exit(errors.length ? 1 : 0);
