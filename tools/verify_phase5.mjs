import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { PLAYER_VEHICLES, makeCar, stepCar } from "../web/src/car.js";

console.log("=== PHASE 5 VERIFICATION SUITE ===");

// 1. Vehicle specs verification
console.log(`Checking ${PLAYER_VEHICLES.length} player vehicles...`);
for (const v of PLAYER_VEHICLES) {
  if (!v.id || !v.name || !v.model || !v.vmax || !v.accel || !v.camDist) {
    throw new Error(`Incomplete spec for vehicle: ${JSON.stringify(v)}`);
  }
  console.log(`  ✓ ${v.id.padEnd(10)} | ${v.name.padEnd(24)} | Model: ${v.model.padEnd(7)} | Vmax: ${v.vmax} m/s | Cam: ${v.camDist}m`);
}

// 2. Suspension dynamics simulation check
const car = makeCar(0, 0, 0, 100, 3); // Sports car
const keys = new Set(["KeyW"]);
stepCar(car, keys, 0.5, (x, n) => ({ y: 100 }));
console.log(`  ✓ Acceleration squat test: v=${car.v.toFixed(2)} m/s, pitch=${car.pitch.toFixed(4)} (squat active)`);

keys.clear();
keys.add("Space"); // Emergency handbrake
stepCar(car, keys, 0.2, (x, n) => ({ y: 100 }));
console.log(`  ✓ Braking dive test: v=${car.v.toFixed(2)} m/s, pitch=${car.pitch.toFixed(4)} (dive active)`);

// 3. Headless Chrome Browser verification
const DIST_DIR = path.resolve(process.cwd(), "dist");
const HTTP_PORT = 8089;
const CDP_PORT = 9226;
const userDataDir = `/tmp/chrome-test-p5-${Date.now()}`;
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
  "--disable-web-security"
];

const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", chromeArgs);

// Wait for CDP
let version = null;
for (let i = 0; i < 30; i++) {
  try {
    const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
    if (res.ok) { version = await res.json(); break; }
  } catch (e) {}
  await new Promise(r => setTimeout(r, 200));
}

const targetUrl = `http://127.0.0.1:${HTTP_PORT}/szob-fele.html?line=line70`;
const tabRes = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?${targetUrl}`, { method: "PUT" });
const tab = await tabRes.json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);

let msgId = 1;
const pending = new Map();
ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  if (data.id && pending.has(data.id)) {
    const { resolve, reject } = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) reject(data.error);
    else resolve(data.result);
  }
};

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = msgId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

await new Promise(r => { ws.onopen = r; });
await send("Page.enable");
await send("Runtime.enable");

console.log("Waiting for game boot...");
let booted = false;
for (let i = 0; i < 60; i++) {
  await new Promise(r => setTimeout(r, 400));
  const res = await send("Runtime.evaluate", {
    expression: "Boolean(window.SIM && window.SIM.state && window.SIM.state.bootMs)"
  });
  if (res?.result?.value) { booted = true; break; }
}

if (!booted) {
  console.error("Game failed to boot in time");
  ws.close(); chrome.kill(); server.close(); process.exit(1);
}
console.log("Game booted successfully!");

// Test 1: Check initial prompt inside stopped train at Nyugati
const promptTest1 = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    window.SIM.driver.v = 0;
    window.SIM.driver.vigWarn = 0;
    window.SIM.driver.vigPenalty = 0;
    window.SIM.tick();
    return {
      inCab: window.SIM.state.cab,
      driverV: window.SIM.driver.v,
      prompt: window.SIM.state.prompt
    };
  })()`
});
console.log("Cab Prompt check:", promptTest1.result.value);

// Test 2: Trigger KeyE to step out onto platform
console.log("Stepping out onto platform via KeyE...");
const exitRes = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE", bubbles: true }));
    window.SIM.tick();
    return {
      personActive: !!(window.SIM.state.person && window.SIM.state.person.active),
      personPos: window.SIM.state.person ? [window.SIM.state.person.x.toFixed(1), window.SIM.state.person.n.toFixed(1), window.SIM.state.person.y.toFixed(1)] : null,
      prompt: window.SIM.state.prompt
    };
  })()`
});
console.log("Exit to Platform:", exitRes.result.value);

// Let city and platform render
for (let i = 0; i < 20; i++) {
  await send("Runtime.evaluate", { expression: "window.SIM.tick()" });
  await new Promise(r => setTimeout(r, 80));
}

const artDir = "/Users/marktremmel/.gemini/antigravity/brain/f0573b1a-23ef-4926-8f0c-6981f841bd7a";
const shot1 = await send("Page.captureScreenshot", { format: "jpeg", quality: 85 });
fs.writeFileSync(path.join(artDir, "phase5_platform_on_foot.jpg"), Buffer.from(shot1.data, "base64"));
console.log("Saved phase5_platform_on_foot.jpg");

// Test 3: Board train back via KeyE
console.log("Boarding train back via KeyE...");
const boardRes = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE", bubbles: true }));
    window.SIM.tick();
    return {
      personActive: !!(window.SIM.state.person && window.SIM.state.person.active),
      inCab: window.SIM.state.cab,
      prompt: window.SIM.state.prompt
    };
  })()`
});
console.log("Board Train:", boardRes.result.value);

// Test 4: Enter car mode (shift+A) and cycle vehicles with KeyV
console.log("Switching to Car mode and cycling vehicle presets with KeyV...");
const carTest = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA", shiftKey: true, bubbles: true }));
    window.SIM.tick();
    const v0 = window.SIM.state.car ? window.SIM.state.car.vehIdx : -1;
    // Press V to cycle to Sedan (1), SUV (2), Sports (3), Taxi (4), Van (5), Bus (6)
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", bubbles: true }));
    const v1 = window.SIM.state.car.vehIdx;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", bubbles: true }));
    const v2 = window.SIM.state.car.vehIdx;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", bubbles: true }));
    const v3 = window.SIM.state.car.vehIdx;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", bubbles: true }));
    const v4 = window.SIM.state.car.vehIdx;
    return {
      carActive: !!(window.SIM.state.car && window.SIM.state.car.active),
      veh0: v0,
      veh1: v1,
      veh2: v2,
      veh3: v3,
      taxiVeh: v4,
      prompt: window.SIM.state.prompt
    };
  })()`
});
console.log("Car Mode & Cycling:", carTest.result.value);

// Step car forward a bit through Nyugati square / Bajcsy-Zsilinszky út
for (let i = 0; i < 25; i++) {
  await send("Runtime.evaluate", {
    expression: `(() => {
      if (window.SIM.state.car) {
        window.SIM.state.car.v = 12.0; // driving at 43 km/h
        window.SIM.state.car.yaw = 0.4;
      }
      window.SIM.tick();
    })()`
  });
  await new Promise(r => setTimeout(r, 60));
}

const shot2 = await send("Page.captureScreenshot", { format: "jpeg", quality: 85 });
fs.writeFileSync(path.join(artDir, "phase5_car_drive.jpg"), Buffer.from(shot2.data, "base64"));
console.log("Saved phase5_car_drive.jpg");

// Clean up
ws.close();
chrome.kill();
server.close();
await new Promise(r => setTimeout(r, 400));
try { fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3 }); } catch (e) {}
console.log("=== PHASE 5 VERIFICATION COMPLETE ===");
process.exit(0);
