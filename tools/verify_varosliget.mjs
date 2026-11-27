import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING VÁROSLIGET, LANDMARKS, PROPS & TRAFFIC ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/f0573b1a-23ef-4926-8f0c-6981f841bd7a";
const HTTP_PORT = 8102;
const CDP_PORT = 9238;
const userDataDir = `/tmp/chrome-test-varosliget-${Date.now()}`;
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
  fs.writeFileSync(path.join(ARTIFACT_DIR, filename), buf);
  fs.writeFileSync(path.join(process.cwd(), filename), buf);
  console.log(`Saved screenshot: ${filename} (${buf.length} bytes)`);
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

// Dismiss menus and set crisp summer daylight
await send("Runtime.evaluate", {
  expression: `(() => {
    if (window.__toggleMenu) window.__toggleMenu(false);
    const m = document.getElementById("menu");
    if (m) m.style.display = "none";
    const p = document.getElementById("panel");
    if (p) p.style.display = "none";
    const s = window.SIM.state;
    s.menu = false;
    s.paused = false;
    s.tour = null; s.fly = null; s.follow = false; s.followIdx = -1;
    s.cab = false; s.passenger = null;
    if (s.car) s.car.active = false;
    if (s.plane) s.plane.active = false;
    if (s.drone) s.drone.active = false;
    s.tram = null;
    s.hour = 14.5;
    s.day = 165;
    s.wxChanging = false;
    if (window.__setWeather) window.__setWeather("derult");
    s.fog = 1.0;
    s.danube = 0;
    s.messages = [];
    window.SIM.tick(performance.now());
  })()`
});

// Check sculpted Királydomb, Mimóza-domb elevations & Olof Palme Ház flatness quantitatively
const hillCheck = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    const kPeak = window.SIM.demAt(23745, 6122);
    const kBase = window.SIM.demAt(23630, 6122);
    const mPeak = window.SIM.demAt(23553, 6706);
    const mBase = window.SIM.demAt(23470, 6706);
    const olofA = window.SIM.demAt(23642, 6199);
    const olofB = window.SIM.demAt(23698, 6186);
    return {
      kPeak: Number(kPeak.toFixed(2)),
      kBase: Number(kBase.toFixed(2)),
      kProminence: Number((kPeak - kBase).toFixed(2)),
      mPeak: Number(mPeak.toFixed(2)),
      mBase: Number(mBase.toFixed(2)),
      mProminence: Number((mPeak - mBase).toFixed(2)),
      olofDiff: Number(Math.abs(olofA - olofB).toFixed(3)),
    };
  })()`
});
console.log("Hill elevation check:", JSON.stringify(hillCheck?.result?.value));
const hv = hillCheck?.result?.value;
if (!hv || hv.kProminence < 10.0 || hv.mProminence < 3.5 || hv.olofDiff >= 0.8) {
  console.error("Királydomb/Mimóza-domb prominence or Olof Palme flatness check failed!", hv);
  ws.close(); chrome.kill(); server.close(); process.exit(1);
}

async function moveToShot({ name, x, n, yOffset, flying, firstPerson, yaw, pitch, file }) {
  console.log(`Capturing ${name} at (${x}, ${n})...`);
  await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const gyRaw = window.SIM.demAt(${x}, ${n});
      const gy = Number.isFinite(gyRaw) ? gyRaw : 108.0;
      s.menu = false; s.paused = false;
      s.cab = false; s.follow = false; s.followIdx = -1; s.tour = null; s.fly = null; s.tram = null; s.passenger = null;
      s.car = null; s.plane = null; if (s.drone) s.drone.active = false;
      s.person = s.person || { charIdx: 0, height: 1.82, tintScale: 1.0, heroAbilities: true, walkDist: 0, phase: -1.0 };
      s.person.active = true;
      s.person.ride = null;
      s.person.flying = ${Boolean(flying)};
      s.person.onGround = ${!flying};
      s.person.firstPerson = ${Boolean(firstPerson)};
      s.person.charIdx = 0;
      s.person.height = 1.82;
      s.person.tintScale = 1.0;
      s.person.heroAbilities = true;
      s.person.x = ${x};
      s.person.n = ${n};
      s.person.y = gy + ${yOffset};
      s.person.v = [0, 0, 0];
      s.yaw = ${yaw};
      s.pitch = ${pitch};
      s.person.yaw = ${yaw};
      s.person.pitch = ${pitch};
      window.SIM.step(12, 50);
      return { gy, y: s.person.y };
    })()`
  });
  await new Promise(r => setTimeout(r, 4200));
  const settle = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      const gyRaw = window.SIM.demAt(${x}, ${n});
      const gy = Number.isFinite(gyRaw) ? gyRaw : 108.0;
      s.menu = false; s.paused = false;
      s.person.x = ${x}; s.person.n = ${n};
      if (${Boolean(flying)} || s.person.y < gy - 0.1 || s.person.y > gy + 1.5) {
        s.person.y = gy + ${yOffset};
        s.person.v = [0, 0, 0];
      }
      s.yaw = ${yaw}; s.pitch = ${pitch};
      s.person.yaw = ${yaw}; s.person.pitch = ${pitch};
      window.SIM.step(12, 50);
      return { gy, y: s.person.y, yaw: s.yaw, pitch: s.pitch };
    })()`
  });
  console.log("  settled:", JSON.stringify(settle?.result?.value));
  await new Promise(r => setTimeout(r, 300));
  await captureScreenshot(file);
}

// Move to central Városliget so surrounding city tiles load, then assert quantitative fixes
console.log("Moving to central Városliget (23200, 6250) to load tiles and verify fixes...");
await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    const s = window.SIM.state;
    const gy = window.SIM.demAt(23200, 6250);
    s.menu = false; s.paused = false;
    s.cab = false; s.follow = false; s.followIdx = -1; s.tour = null; s.fly = null; s.tram = null; s.passenger = null;
    s.car = null; s.plane = null; if (s.drone) s.drone.active = false;
    s.person = s.person || { charIdx: 0, height: 1.82, tintScale: 1.0, heroAbilities: true, walkDist: 0, phase: -1.0 };
    s.person.active = true; s.person.ride = null; s.person.flying = true; s.person.onGround = false;
    s.person.x = 23200; s.person.n = 6250; s.person.y = (Number.isFinite(gy) ? gy : 108) + 30;
    s.person.v = [0, 0, 0];
    window.SIM.step(8, 50);
  })()`
});
for (let i = 0; i < 24; i++) {
  await new Promise(r => setTimeout(r, 500));
  const ready = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      window.SIM.state.paused = false;
      window.SIM.step(8, 50);
      const ct = typeof window.SIM.cityTiles === "function" ? window.SIM.cityTiles() : window.SIM.cityTiles;
      const loaded = ct && ct.loaded ? [...ct.loaded.keys()] : [];
      return { has13_11: loaded.includes("t_13_11.json"), has12_11: loaded.includes("t_12_11.json"), loadedCount: loaded.length };
    })()`
  });
  const rv = ready?.result?.value;
  if (rv?.has13_11 && rv?.has12_11 && i >= 6) break;
}

await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    window.SIM.state.paused = false;
    window.SIM.step(40, 50);
  })()`
});

const varosCheck = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    const ct = typeof window.SIM.cityTiles === "function" ? window.SIM.cityTiles() : window.SIM.cityTiles;
    const loaded = ct?.loaded;
    const t13 = loaded?.get("t_13_11.json");
    const trN = t13?.meshes?.tr?.n ?? 0;
    const stInfo = {};
    if (loaded) {
      for (const [k, v] of loaded.entries()) {
        if (v?.meshes?.st) stInfo[k] = { n: v.meshes.st.n ?? v.meshes.st.count ?? null, keys: Object.keys(v.meshes.st) };
      }
    }
    const solidsInPark = (window.SIM.solids?.all || []).filter(s => {
      const x = s.x ?? s.cx ?? 0, y = s.y ?? s.n ?? s.cy ?? 0;
      return x >= 22850 && x <= 23900 && y >= 5950 && y <= 7050 && (s.kind === "struct" || s.isStruct);
    }).length;
    const rt = window.SIM.roadTraffic;
    const ax = 22847, ay = 6442, bx = 23500, by = 5585;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let dozsaVehicles = 0;
    if (rt && rt.vehicles) {
      for (const v of rt.vehicles) {
        const p = rt.place(v);
        if (!p) continue;
        const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - ay) * dy) / l2));
        const px = ax + t * dx, py = ay + t * dy;
        const d = Math.hypot(p.x - px, p.z - py);
        if (d < 25) dozsaVehicles++;
      }
    }
    return {
      trN,
      t13St: t13?.meshes?.st ? { n: t13.meshes.st.n ?? t13.meshes.st.count ?? null, keys: Object.keys(t13.meshes.st) } : null,
      stInfo,
      solidsInPark,
      totalVehicles: rt?.vehicles?.length ?? 0,
      dozsaVehicles,
    };
  })()`
});
console.log("Városliget quantitative check:", JSON.stringify(varosCheck?.result?.value));
const vc = varosCheck?.result?.value;
if (!vc || vc.trN < 2137 || vc.solidsInPark > 0 || vc.dozsaVehicles < 10) {
  console.error("Városliget quantitative check failed!", vc);
  ws.close(); chrome.kill(); server.close(); process.exit(1);
}

await moveToShot({
  name: "Körpanoráma: Városligeti-tó, Vajdahunyad vára, Műjégpálya & Zene Háza",
  x: 23050, n: 6365, yOffset: 24.0, flying: true, firstPerson: false,
  yaw: Math.atan2(23260 - 23050, 6480 - 6365), pitch: -0.16,
  file: "verify_varosliget_lake_vajdahunyad.jpg"
});

await moveToShot({
  name: "Olof Palme Ház / Millennium Háza, Királydomb & Nagyjátszótér",
  x: 23500, n: 6120, yOffset: 26.0, flying: true, firstPerson: false,
  yaw: Math.atan2(23640 - 23500, 6080 - 6120), pitch: -0.22,
  file: "verify_varosliget_olof_kiralydomb_playground.jpg"
});

await moveToShot({
  name: "Dózsa György út forgalom (Thököly út – Hősök tere) & Néprajzi Múzeum",
  x: 23260, n: 5880, yOffset: 28.0, flying: true, firstPerson: false,
  yaw: Math.atan2(22950 - 23260, 6310 - 5880), pitch: -0.18,
  file: "verify_varosliget_dozsa_traffic.jpg"
});

await moveToShot({
  name: "Hősök tere (Szépművészeti, Műcsarnok, Vajdahunyad & Városliget fák + forgalom)",
  x: 22745, n: 6395, yOffset: 38.0, flying: true, firstPerson: false,
  yaw: Math.atan2(22900 - 22745, 6494 - 6395), pitch: -0.24,
  file: "verify_varosliget_hosok_traffic.jpg"
});

console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
if (errors.length) console.error(errors.join("\n"));
if (warnings.length) console.warn(warnings.join("\n"));

ws.close();
chrome.kill();
server.close();
process.exit(errors.length ? 1 : 0);
