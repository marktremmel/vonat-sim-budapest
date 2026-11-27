import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING VISUAL STYLE UNIFICATION, BUS FORWARD DRIVE & TREE/GRASS FIXES ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/f0573b1a-23ef-4926-8f0c-6981f841bd7a";
const HTTP_PORT = 8097;
const CDP_PORT = 9233;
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
await new Promise(r => setTimeout(r, 3500));

async function captureScreenshot(filename) {
  const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: 90 });
  const outPath = path.join(ARTIFACT_DIR, filename);
  fs.writeFileSync(outPath, Buffer.from(shot.data, "base64"));
  console.log(`Saved screenshot: ${outPath}`);
}

// Hide menus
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

// 1. Hermina út: clean road surface, NO stray tree in center of driving lane, grounded building contact AO
console.log("1. Teleporting to Hermina út...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.cab = false; s.follow = false; s.followIdx = -1;
    s.fly = null;
    s.person = s.person || {};
    s.person.active = true;
    s.person.ride = null;
    s.person.flying = false;
    s.person.firstPerson = false;
    // Hermina út coordinates matching user screenshot 4
    s.person.x = 24100;
    s.person.n = 6450;
    s.person.y = 110.0;
    s.yaw = 0.55;
    s.pitch = -0.15;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 4000));
await captureScreenshot("fix_hermina_no_stray_trees.jpg");

// 2. Bus driving forward in road traffic
console.log("2. Teleporting to road traffic with bus...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    // Find a bus in roadTraffic if available, or spawn a bus on way
    s.person.x = 23900;
    s.person.n = 5800;
    s.person.y = 108.5;
    s.yaw = 1.6;
    s.pitch = -0.25;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 4000));
await captureScreenshot("fix_bus_forward_drive.jpg");

// 3. Stefánia út / Városliget lawn: organic non-radial grass colonies, broken pinwheels, distance stipple
console.log("3. Teleporting to Stefánia út / Városliget verge lawn...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.person.flying = false;
    s.person.firstPerson = false;
    s.person.x = 24350;
    s.person.n = 5380;
    s.person.y = 108.2;
    s.yaw = 2.4;
    s.pitch = -0.22;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 4000));
await captureScreenshot("fix_grass_organic_transition.jpg");

// 4. Grounded street trees with contact AO shadows on sidewalks/terrain
console.log("4. Teleporting to avenue street trees...");
await send("Runtime.evaluate", {
  expression: `(() => {
    const s = window.SIM.state;
    s.person.flying = false;
    s.person.firstPerson = false;
    s.person.x = 23720;
    s.person.n = 5620;
    s.person.y = 108.0;
    s.yaw = 0.25;
    s.pitch = -0.35;
    window.SIM.tick();
  })()`
});
await new Promise(r => setTimeout(r, 4000));
await captureScreenshot("fix_contact_ao_grounded.jpg");

console.log("=== ALL VERIFICATION SCREENSHOTS CAPTURED ===");
ws.close();
chrome.kill();
server.close();
process.exit(0);

