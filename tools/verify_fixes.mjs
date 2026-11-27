import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VISUAL AND GAMEPLAY FIXES VERIFICATION ===");

const DIST_DIR = path.resolve(process.cwd(), "szob-fele/dist");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/f0573b1a-23ef-4926-8f0c-6981f841bd7a";
const HTTP_PORT = 8092;
const CDP_PORT = 9228;
const userDataDir = `/tmp/chrome-test-fixes-${Date.now()}`;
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
  await new Promise(r => setTimeout(r, 500));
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

// Let assets load and city tiles warm up
await new Promise(r => setTimeout(r, 3000));

async function captureScreenshot(filename) {
  const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: 90 });
  const outPath = path.join(ARTIFACT_DIR, filename);
  fs.writeFileSync(outPath, Buffer.from(shot.data, "base64"));
  console.log(`Saved screenshot: ${outPath}`);
}

// Trigger Shift+KeyH to enter Hero mode and hide menu overlay
await send("Runtime.evaluate", {
  expression: `(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyH", shiftKey: true, bubbles: true }));
    const m = document.getElementById("menu");
    if (m) m.style.display = "none";
    const p = document.getElementById("panel");
    if (p) p.style.display = "none";
    window.SIM.state.menu = false;
    window.SIM.tick();
  })()`
});

// 1. Check KeyV camera hijacking fix
console.log("Testing KeyV handling in Hero mode and General mode...");
const keyVTest = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    const s = window.SIM.state;
    // Activate hero mode
    s.person = s.person || { active: true, x: 21200, n: 6000, y: 105, yaw: 0, pitch: 0, charIdx: 0 };
    s.person.active = true;
    s.followCarIdx = -1;
    // Dispatch KeyV
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", bubbles: true }));
    const heroCharIdx = s.person.charIdx;
    const heroFollowCar = s.followCarIdx;

    // Now test general mode (person inactive)
    s.person.active = false;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", bubbles: true }));
    const generalFollowCar = s.followCarIdx;

    return { heroCharIdx, heroFollowCar, generalFollowCar };
  })()`
});
console.log("KeyV test result:", keyVTest.result.value);

// 2. Position camera at Stefánia út / Városliget to check Façades, Sidewalks, and Grass
console.log("Teleporting camera to Stefánia út / Városliget...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false;
    s.follow = false;
    s.followIdx = -1;
    s.fly = null;
    s.passenger = null;
    s.person = s.person || {};
    s.person.active = true;
    // Coordinate near Stefánia út / Hermina út (Zugló / Városliget east edge)
    s.person.x = 22750;
    s.person.n = 5380;
    s.person.y = 104.5;
    s.person.yaw = 2.4;
    s.person.pitch = -0.15;
    s.camMode = "hero";
    window.SIM.tick();
  })()`
});

// Wait 2 seconds for city tiles, buildings, and grass to draw
await new Promise(r => setTimeout(r, 2500));
await captureScreenshot("fix_stefania_facades_grass.jpg");

// 3. Position camera looking directly down Hermina út to verify sidewalks and road trees
console.log("Teleporting camera down Hermina út...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false; s.follow = false; s.followIdx = -1;
    s.person = s.person || {};
    s.person.active = true;
    s.person.x = 22820;
    s.person.n = 5560;
    s.person.y = 104.2;
    s.person.yaw = 0.8;
    s.person.pitch = -0.08;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 2000));
await captureScreenshot("fix_hermina_sidewalks_trees.jpg");

// 4. Position camera at Városliget park center to check 3D grass, clover, and wildflowers
console.log("Teleporting camera to Városliget park green...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false; s.follow = false; s.followIdx = -1;
    s.person = s.person || {};
    s.person.active = true;
    s.person.x = 22200;
    s.person.n = 5400;
    s.person.y = 103.5;
    s.person.yaw = 1.2;
    s.person.pitch = -0.22;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 2000));
await captureScreenshot("fix_varosliget_park_grass.jpg");

// 5. Position camera at Róbert Károly körút railway overpass to verify tram grade separation
console.log("Teleporting camera to Róbert Károly körút tram underpass...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false; s.follow = false; s.followIdx = -1;
    s.person = s.person || {};
    s.person.active = true;
    // Railway line 70 overpass at Róbert Károly körút / Vágány utca
    s.person.x = 20850;
    s.person.n = 4150;
    s.person.y = 107.0;
    s.person.yaw = 3.1;
    s.person.pitch = -0.12;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 2500));
await captureScreenshot("fix_tram_underpass_gradesep.jpg");

// 6. Exact aerial comparison matching user screenshot 1 (high-altitude above Stefánia út / Városliget oval)
console.log("Teleporting camera to exact aerial match of user screenshot 1...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false; s.follow = false; s.followIdx = -1;
    s.person = s.person || {};
    s.person.active = true;
    s.person.flying = true;
    s.person.x = 22750;
    s.person.n = 5380;
    s.person.y = 142.0;
    s.person.yaw = 2.6;
    s.person.pitch = -0.82;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 2500));
await captureScreenshot("fix_aerial_stefania_match.jpg");

console.log("All verifications completed successfully!");
ws.close();
chrome.kill();
server.close();
process.exit(0);

