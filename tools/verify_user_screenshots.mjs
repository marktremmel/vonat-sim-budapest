import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING FIXES FOR USER SCREENSHOTS ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/f0573b1a-23ef-4926-8f0c-6981f841bd7a";
const HTTP_PORT = 8098;
const CDP_PORT = 9234;
const userDataDir = `/tmp/chrome-test-shots-${Date.now()}`;
fs.mkdirSync(userDataDir, { recursive: true });

const server = http.createServer((req, res) => {
  let reqPath = req.url.split("?")[0];
  if (reqPath === "/") reqPath = "/szob-fele.html";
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
  "--window-size=1280,720",
  "about:blank"
];

const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
console.log(`Launching Chrome at ${chromePath}...`);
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
  process.exit(1);
}

const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});

let msgId = 1;
const callbacks = new Map();
ws.onmessage = (evt) => {
  const msg = JSON.parse(evt.data);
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
  const p1 = path.join(ARTIFACT_DIR, filename);
  const p2 = path.join(process.cwd(), filename);
  fs.writeFileSync(p1, buf);
  fs.writeFileSync(p2, buf);
  console.log(`Saved screenshot: ${filename} (${buf.length} bytes)`);
}

await send("Page.enable");
await send("Runtime.enable");

// Wait for game boot
console.log("Waiting for game boot...");
for (let i = 0; i < 60; i++) {
  await new Promise(r => setTimeout(r, 500));
  const res = await send("Runtime.evaluate", {
    expression: "Boolean(window.SIM && window.SIM.state && window.SIM.state.bootMs)"
  });
  if (res?.result?.value) break;
}

await new Promise(r => setTimeout(r, 3500));

// Dismiss menus
await send("Runtime.evaluate", {
  expression: `(() => {
    const m = document.getElementById("menu");
    if (m) m.style.display = "none";
    const p = document.getElementById("panel");
    if (p) p.style.display = "none";
    window.SIM.state.menu = false;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 1000));

// Set authentic sunny daylight weather & time
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.hour = 14.5;
    s.weather = 'clear';
    s.rain = 0;
    s.snow = 0;
    s.fog = 0.00006;
    s.danube = 0;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 1000));

// 1. Exact match of Screenshot 1 (Stefánia út aerial over park oval & stadium)
console.log("1. Teleporting to Stefánia út aerial (Screenshot 1 match)...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false; s.follow = false; s.followIdx = -1;
    s.person = s.person || {};
    s.person.active = true;
    s.person.flying = true;
    s.person.x = 24650;
    s.person.n = 5300;
    s.person.y = 150.0;
    s.person.yaw = -1.45;
    s.person.pitch = -0.78;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 3500));
await captureScreenshot("fix_stefania_aerial_clean.jpg");

// 2. Exact match of Screenshot 4 (Hermina út street view looking down the road)
console.log("2. Teleporting to Hermina út (Screenshot 4 match - no tree in road & normal bottom walls)...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false; s.follow = false; s.followIdx = -1;
    s.person = s.person || {};
    s.person.active = true;
    s.person.flying = false;
    s.person.firstPerson = false;
    s.person.x = 24050;
    s.person.n = 6345;
    s.person.y = 107.5;
    s.yaw = -0.78;
    s.pitch = 0.04;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 3500));
await captureScreenshot("fix_hermina_no_stray_trees_final.jpg");

// 3. Exact match of Screenshot 2 (Street with tram line - no poles in road, traffic yielding)
console.log("3. Teleporting to street with tram line (Screenshot 2 match)...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false; s.follow = false; s.followIdx = -1;
    s.person = s.person || {};
    s.person.active = true;
    s.person.flying = false;
    s.person.firstPerson = true;
    s.person.x = 25170;
    s.person.n = 4880;
    s.person.y = 108.0;
    s.yaw = 2.45;
    s.pitch = 0.02;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 3500));
await captureScreenshot("fix_tram_traffic_yielding.jpg");

// 4. Exact match of Screenshot 5 (Aerial of street and tram stop - NO confetti flower patches)
console.log("4. Teleporting to aerial view of tram stop / street (Screenshot 5 match)...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false; s.follow = false; s.followIdx = -1;
    s.person = s.person || {};
    s.person.active = true;
    s.person.flying = true;
    s.person.x = 25170;
    s.person.n = 4880;
    s.person.y = 145.0;
    s.yaw = 0.0;
    s.pitch = -1.52;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 3500));
await captureScreenshot("fix_aerial_tramstop_no_confetti.jpg");

// 5. Exact match of Screenshot 3 (Sidewalk view with tram tracks)
console.log("5. Teleporting to sidewalk view (Screenshot 3 match)...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false; s.follow = false; s.followIdx = -1;
    s.person = s.person || {};
    s.person.active = true;
    s.person.flying = false;
    s.person.firstPerson = false;
    s.person.x = 24100;
    s.person.n = 5880;
    s.person.y = 108.0;
    s.yaw = -0.85;
    s.pitch = -0.12;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 3500));
await captureScreenshot("fix_sidewalk_catenary_clear.jpg");

console.log("All verifications captured successfully!");
ws.close();
chrome.kill();
server.close();
process.exit(0);
