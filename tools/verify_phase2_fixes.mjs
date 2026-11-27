import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING PHASE 2.5 FIXES ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 8110;
const CDP_PORT = 9246;
const userDataDir = `/tmp/chrome-test-phase2-fixes-${Date.now()}`;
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

async function shootCam({ name, camX, camY, camZ, lookX, lookY, lookZ, file, steps = 40, checkTraffic = false }) {
  const dx = lookX - camX;
  const dn = lookY - camY;
  const dz = lookZ - camZ;
  const horiz = Math.hypot(dx, dn) || 1;
  const yaw = Math.atan2(dx, dn);
  const pitch = dz / horiz;

  console.log(`Capturing ${name} from (${camX}, ${camY}, ${camZ}) -> (${lookX}, ${lookY}, ${lookZ}) [yaw=${yaw.toFixed(3)}, pitch=${pitch.toFixed(3)}, steps=${steps}]...`);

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
      window.SIM.tick(performance.now());
      return { dem: window.SIM.demAt(${camX}, ${camY}) };
    })()`
  });

  // Poll until city tiles around camera finish fetching & building, with a minimum settle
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
    if (Date.now() - tStart >= 4000 && v && v.pending === 0 && v.queue === 0 && v.loaded > 0) {
      break;
    }
  }

  // Run simulation steps so streetBits chunks, grass mask, road traffic, buses, and trams populate cleanly
  const settle = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      s.paused = false;
      s.sharp = 3.0;
      s.dynRes = 1.0;
      s.resT = -999;
      window.dispatchEvent(new Event("resize"));
      s.fly = { p: [${camX}, ${camZ}, ${-camY}], speed: 0 };
      s.yaw = ${yaw};
      s.pitch = ${pitch};
      window.SIM.step(${steps}, 50);
      // Force one final tick so grass mask & rendered framebuffer are up-to-date
      window.SIM.tick(performance.now());
      const c = window.SIM.city ? window.SIM.city() : null;
      const sb = window.SIM.streetBits ? window.SIM.streetBits() : null;
      let trafficStats = null;
      if (${checkTraffic} && window.SIM.roadTraffic) {
        const rt = window.SIM.roadTraffic;
        const pts = [];
        let busesNear = 0, carsNear = 0, overlaps = 0;
        for (const v of rt.vehicles) {
          if (v.blast) continue;
          const p = rt.place(v);
          const wx = p.x, wy = p.z;
          if (Math.hypot(wx - ${lookX}, wy - ${lookY}) < 180) {
            if (v.type && v.type.kind === "bus") busesNear++;
            else carsNear++;
            pts.push({ wx, wy, len: v.type?.len || 4.2, wid: v.type?.wid || 1.8 });
          }
        }
        for (let i = 0; i < pts.length; i++) {
          for (let j = i + 1; j < pts.length; j++) {
            const d = Math.hypot(pts[i].wx - pts[j].wx, pts[i].wy - pts[j].wy);
            if (d < (pts[i].len + pts[j].len) * 0.35) overlaps++;
          }
        }
        trafficStats = { nearCount: pts.length, busesNear, carsNear, overlaps };
      }
      return {
        res: window.SIM.res,
        eye: s.lastCam ? s.lastCam.eye : null,
        loadedTiles: c ? c.loaded.size : 0,
        streetBitChunks: sb && sb.built ? sb.built.size : 0,
        dyn: window.SIM.dyn(),
        trafficStats
      };
    })()`
  });
  console.log("  settled:", JSON.stringify(settle?.result?.value));
  await new Promise(r => setTimeout(r, 300));
  await captureScreenshot(file);
}

await shootCam({
  name: "1 - Margit hid eye-level unified deck & ornate railing",
  camX: 20512, camY: 6369, camZ: 109.6,
  lookX: 20330, lookY: 6468, lookZ: 105.5,
  file: "verify_fix1_margithid_deck_railing.jpg"
});

await shootCam({
  name: "2 - Nagykorut at Oktogon street-level",
  camX: 21772, camY: 5380, camZ: 112.5,
  lookX: 21835, lookY: 5440, lookZ: 110.5,
  file: "verify_fix2_nagykorut_oktogon_streetlevel.jpg"
});

await shootCam({
  name: "3 - Baross ter sunken concourse, Baross statue & Keleti portal",
  camX: 23132, camY: 4868, camZ: 123.5,
  lookX: 23285, lookY: 4886, lookZ: 117.5,
  file: "verify_fix3_baross_sunken_statue_portal.jpg"
});

await shootCam({
  name: "4 - Keleti trainshed & eastern rail throat (no grass)",
  camX: 23520, camY: 4892, camZ: 132.0,
  lookX: 23310, lookY: 4886, lookZ: 116.0,
  file: "verify_fix4_keleti_throat_nograss.jpg"
});

await shootCam({
  name: "5 - Nyugati rail throat & WestEnd Tetokert/Parkolo over rails",
  camX: 21395, camY: 6165, camZ: 134.0,
  lookX: 21535, lookY: 6320, lookZ: 114.0,
  file: "verify_fix5_westend_over_rails.jpg"
});

await shootCam({
  name: "6 - Street-level traffic junction & BKK buses",
  camX: 23128, camY: 4880, camZ: 115.2,
  lookX: 23205, lookY: 4888, lookZ: 111.5,
  file: "verify_fix6_traffic_junction_buses.jpg",
  steps: 80,
  checkTraffic: true
});

console.log(`Errors recorded: ${errors.length}, Warnings: ${warnings.length}`);
if (errors.length) console.error(errors.join("\n"));
if (warnings.length) console.warn(warnings.join("\n"));

ws.close();
chrome.kill();
server.close();
process.exit(errors.length ? 1 : 0);
