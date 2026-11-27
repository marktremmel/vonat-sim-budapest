import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING SHADER UNIFICATION, WATER GRASS SUPPRESSION & MULTI-MODAL CONTROLS ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/f0573b1a-23ef-4926-8f0c-6981f841bd7a";
const HTTP_PORT = 8099;
const CDP_PORT = 9235;
const userDataDir = `/tmp/chrome-test-unify-${Date.now()}`;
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
  } catch { }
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

// Wait for engine boot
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
    window.SIM.state.hour = 14.5;
    window.SIM.state.weather = 'clear';
    window.SIM.state.fog = 0.00006;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 1000));

// 1. Verify Danube Water Surface & Shore: NO grass on water
console.log("1. Teleporting to Danube Margaret Bridge view...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false; s.follow = false; s.followIdx = -1;
    s.person = s.person || {};
    s.person.active = true;
    s.person.flying = true;
    s.person.firstPerson = true;
    // Margaret Bridge elevated deck overlooking the Danube river
    s.person.x = 19120;
    s.person.n = 6450;
    s.person.y = 118.0;
    s.yaw = 1.62;
    s.pitch = -0.15;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 3500));
await captureScreenshot("fix_danube_water_clean.jpg");

// 2. Verify Softened Vehicle Textures, Contemporary Hungarian Palette & Contact AO
console.log("2. Teleporting to Budapest street corridor with road vehicles...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false; s.follow = false; s.followIdx = -1;
    s.person = s.person || {};
    s.person.active = true;
    s.person.flying = false;
    s.person.firstPerson = false;
    s.person.x = 20550;
    s.person.n = 5380;
    s.person.y = 106.5;
    s.yaw = -1.15;
    s.pitch = 0.02;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 3500));
await captureScreenshot("fix_softened_vehicles_pastel.jpg");

// 3. Verify Multi-modal Boarding: Walking up to car / train and checking prompt
console.log("3. Testing multi-modal prompt detection & boarding...");
const promptTest = await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    // Step near car
    s.car = window.SIM.carSurf ? { x: 20555, n: 5382, y: 106.5, yaw: 0, v: 0, active: false } : null;
    s.person.x = 20553; s.person.n = 5382;
    window.SIM.tick();
    const prompt1 = s.prompt ? { ...s.prompt } : null;
    
    // Test car physics tuning
    const car = s.car;
    car.active = true;
    s.person.active = false;
    window.SIM.step(5, 50);
    const camYawInit = car.camYaw;
    
    // Turn car to verify smooth chase cam yaw
    car.yaw += 0.5;
    window.SIM.step(5, 50);
    const camYawAfter = car.camYaw;
    const isDamped = Math.abs(camYawAfter - car.yaw) > 0.01;
    
    return { prompt1, isDamped, camYawInit, camYawAfter };
  })()`,
  returnByValue: true
});
console.log("Prompt and car physics evaluation:", JSON.stringify(promptTest?.result?.value, null, 2));

// 4. Capture Car Driving with Smooth Chase Camera
console.log("4. Teleporting into player car mode with smooth chase camera...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false; s.follow = false; s.followIdx = -1;
    if (s.person) s.person.active = false;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA", shiftKey: true, bubbles: true }));
    if (!s.car || !s.car.active) {
      const startY = (window.SIM && SIM.carSurf) ? SIM.carSurf(24650, 5300, 110).y : 108;
      s.car = (typeof makeCar === 'function') ? makeCar(24650, 5300, 0.45, startY) : { x: 24650, n: 5300, y: startY, yaw: 0.45, v: 12.0, active: true };
    }
    s.car.active = true;
    s.car.v = 14.0;
    s.yaw = 0.0;
    s.pitch = 0.0;
    for (let i = 0; i < 20; i++) window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 2500));
await captureScreenshot("fix_smooth_chase_car.jpg");

console.log("All verifications captured successfully!");
ws.close();
chrome.kill();
server.close();
process.exit(0);
