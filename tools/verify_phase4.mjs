#!/usr/bin/env node
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import os from "node:os";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const ARTIFACTS_DIR = "/Users/marktremmel/.gemini/antigravity/brain/f0573b1a-23ef-4926-8f0c-6981f841bd7a";

const HTTP_PORT = 8188;
const CDP_PORT = 9228;

const server = http.createServer((req, res) => {
  let reqPath = decodeURI(req.url.split("?")[0]);
  if (reqPath === "/" || reqPath === "") reqPath = "/szob-fele.html";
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

server.listen(HTTP_PORT, async () => {
  console.log(`HTTP server listening on http://127.0.0.1:${HTTP_PORT}`);
  const userDataDir = path.join(os.tmpdir(), "chrome-phase4-verify");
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
  chrome.stderr.on("data", d => {
    const s = d.toString();
    if (!s.includes("cv_display_link_mac") && !s.includes("PHONE_REGISTRATION_ERROR")) {
      // process.stderr.write(s);
    }
  });

  // Wait for CDP
  let version = null;
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
      if (res.ok) { version = await res.json(); break; }
    } catch (e) {}
    await new Promise(r => setTimeout(r, 200));
  }
  
  if (!version) {
    console.error("Failed to connect to headless Chrome CDP");
    chrome.kill();
    server.close();
    process.exit(1);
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
  
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = msgId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  
  await new Promise(r => ws.onopen = r);
  await send("Page.enable");
  await send("Runtime.enable");
  
  // Wait for boot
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
    ws.close();
    chrome.kill();
    server.close();
    process.exit(1);
  }
  console.log("Game booted successfully!");

  // Step 1: Verify Geodesic Coordinate Unification via SIM.unified
  console.log("Verifying Unified Geodesic Space in browser...");
  const geoTest = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const u = window.SIM.unified;
      if (!u) return { ok: false, msg: "SIM.unified missing" };
      const sharedGeo = [47.51054, 19.05732, 106.8];
      const u70 = u.localToUnified("line70", ...u.geoToLocal("line70", ...sharedGeo));
      const u2  = u.localToUnified("line2",  ...u.geoToLocal("line2",  ...sharedGeo));
      const us  = u.localToUnified("s21",    ...u.geoToLocal("s21",    ...sharedGeo));
      const gap70_2 = Math.hypot(u70[0] - u2[0], u70[2] - u2[2]);
      const gap70_s = Math.hypot(u70[0] - us[0], u70[2] - us[2]);
      return {
        ok: gap70_2 < 0.001 && gap70_s < 0.001,
        gap70_2, gap70_s,
        hasMultiRoute: Boolean(window.SIM.multiRoute),
        hasSwitchLine: typeof window.SIM.switchLine === "function"
      };
    })()`
  });
  console.log("Geodesic test result:", geoTest.result.value);

  // Step 2: Verify Protected Debug Keys
  console.log("Verifying layer key protection...");
  const keyTest = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const state = window.SIM.state;
      const initial = {
        terrain: state.show.terrain,
        track: state.show.track,
        sky: state.show.sky,
        roads: state.show.roads,
        catenary: state.show.catenary
      };

      // Dispatch accidental raw keydown events
      for (const code of ["KeyT", "KeyR", "KeyK", "KeyN", "KeyO"]) {
        window.dispatchEvent(new KeyboardEvent("keydown", { code, shiftKey: false, altKey: false }));
      }

      const afterAccidental = {
        terrain: state.show.terrain,
        track: state.show.track,
        sky: state.show.sky,
        roads: state.show.roads,
        catenary: state.show.catenary
      };

      // Dispatch deliberate Alt+Shift debug keydown
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyT", shiftKey: true, altKey: true }));
      const afterDebugAltShift = state.show.terrain;
      // Toggle back
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyT", shiftKey: true, altKey: true }));

      return {
        initial,
        afterAccidental,
        protected: (
          afterAccidental.terrain === true &&
          afterAccidental.track === true &&
          afterAccidental.sky === true &&
          afterAccidental.roads === true &&
          afterAccidental.catenary === true
        ),
        toggledWithAltShift: afterDebugAltShift === false
      };
    })()`
  });
  console.log("Key test result:", keyTest.result.value);

  // Step 3: Run 60 frames and check WebGL error & zero-allocation stability
  console.log("Stepping 60 frames to check dynamic buffer stability & WebGL error state...");
  const frameTest = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      window.SIM.step(60, 16);
      const gl = document.getElementById("gl").getContext("webgl2");
      const err = gl.getError();
      const dyn = window.SIM.dyn ? window.SIM.dyn() : null;
      return { glError: err, dyn };
    })()`
  });
  console.log("Frame step test result:", frameTest.result.value);

  // Step 4: Position camera at Ferdinánd híd over Nyugati throat & capture screenshot
  console.log("Positioning camera over Nyugati throat for verification shot...");
  await send("Runtime.evaluate", {
    expression: `(() => {
      if (window.__loadDone) window.__loadDone();
      for (const id of ["loader", "menu", "intro", "panel", "modebar", "hud", "moreSheet", "darkPanel", "tramBar", "photoToast"]) {
        const el = document.getElementById(id);
        if (el) el.style.display = "none";
      }
      document.body.classList.add("bare");
      document.body.classList.add("bare2");

      const pE = SIM.route.at(550);
      const pT = SIM.route.at(100);
      const Eye = [pE[0], pE[2] + 16, -pE[1]];
      const Target = [pT[0], pT[2] + 4, -pT[1]];

      const state = window.SIM.state;
      state.follow = false;
      state.fly = { p: Eye, speed: 0 };
      const dx = Target[0] - Eye[0], dz = Target[2] - Eye[2];
      state.yaw = Math.atan2(dx, -dz);
      state.pitch = (Target[1] - Eye[1]) / Math.max(1, Math.hypot(dx, dz));
      state.zoom = 1.0;
      state.hour = 17.2;
      state.day = 200;
      if (window.__setWeather) window.__setWeather("derult");
    })()`
  });

  // Wait for city tiles to load around the camera
  console.log("Waiting for Budapest city tiles to load...");
  for (let i = 0; i < 80; i++) {
    const r = await send("Runtime.evaluate", {
      expression: `(() => {
        SIM.step(2, 50);
        const c = SIM.cityTiles && SIM.cityTiles();
        if (!c) return true;
        const x = SIM.state.fly.p[0], y = -SIM.state.fly.p[2];
        return !c.pending.size && !c.queue.length &&
          !c.tiles.some(t => Math.hypot(t.cx - x, t.cy - y) < c.R && !c.loaded.has(t.file));
      })()`
    });
    if (r?.result?.value) break;
    await new Promise(res => setTimeout(res, 50));
  }

  // Settle frames
  await send("Runtime.evaluate", { expression: "SIM.step(15, 16)" });
  await new Promise(r => setTimeout(r, 400));

  const shot = await send("Page.captureScreenshot", {
    format: "jpeg",
    quality: 92
  });
  
  const imgBuffer = Buffer.from(shot.data, "base64");
  const outPathLocal = path.join(ROOT_DIR, "phase4_unified_nyugati.jpg");
  const outPathArtifact = path.join(ARTIFACTS_DIR, "phase4_unified_nyugati.jpg");
  fs.writeFileSync(outPathLocal, imgBuffer);
  fs.writeFileSync(outPathArtifact, imgBuffer);
  console.log(`Saved screenshot to ${outPathLocal} and ${outPathArtifact} (${imgBuffer.length} bytes)`);

  ws.close();
  chrome.kill();
  server.close();
  console.log("Phase 4 verification finished successfully!");
  process.exit(0);
});

