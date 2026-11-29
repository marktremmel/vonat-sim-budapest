import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

console.log("=== VERIFYING RUN 10: BKK TIMETABLE MISSIONS, BUBI & SCOOTER STUNT RUNS, HUD & SCORECARDS ===");

const DIST_DIR = path.resolve(process.cwd(), "dist");
const DOCS_DIR = path.resolve(process.cwd(), "docs");
const ARTIFACT_DIR = "/Users/marktremmel/.gemini/antigravity/brain/1e8447ef-ccdc-439f-a31e-f558178ed8e1";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
const HTTP_PORT = 18775;
const CDP_PORT = 9275;
const userDataDir = `/tmp/chrome-test-run10-${Date.now()}`;
fs.mkdirSync(userDataDir, { recursive: true });

const server = http.createServer((req, res) => {
  const rawPath = decodeURIComponent(req.url.split("?")[0]);
  const reqPath = rawPath === "/" ? "/szob-fele.html" : rawPath;
  if (reqPath === "/favicon.ico") { res.writeHead(204); res.end(); return; }
  let filePath = null;
  if (reqPath.startsWith("/docs/")) {
    const candidate = path.resolve(DOCS_DIR, reqPath.slice("/docs/".length));
    if (candidate.startsWith(DOCS_DIR + path.sep)) filePath = candidate;
  } else {
    const candidate = path.resolve(DIST_DIR, reqPath.replace(/^\/+/, ""));
    if (candidate === DIST_DIR || candidate.startsWith(DIST_DIR + path.sep)) filePath = candidate;
  }
  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404); res.end("Not found: " + reqPath); return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    ".html": "text/html", ".js": "application/javascript", ".json": "application/json",
    ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp",
    ".bin": "audio/octet-stream", ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".css": "text/css"
  };
  res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(filePath).pipe(res);
});

let chrome = null, ws = null;
try {
  await new Promise(r => server.listen(HTTP_PORT, r));
  console.log(`HTTP server on http://127.0.0.1:${HTTP_PORT}`);

  const chromeArgs = [
    "--headless=new", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${userDataDir}`,
    "--use-gl=angle", "--use-angle=metal", "--window-size=1280,800", "about:blank"
  ];
  chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", chromeArgs);

  const startUrl = `http://127.0.0.1:${HTTP_PORT}/szob-fele.html?line=line70`;
  let tab = null;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 250));
    try {
      const listRes = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      if (listRes.ok) {
        const list = await listRes.json();
        tab = list.find(t => t.type === "page" && t.webSocketDebuggerUrl);
        if (tab) break;
      }
      const tabRes = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, { method: "PUT" });
      if (tabRes.ok) { tab = await tabRes.json(); break; }
    } catch {}
  }
  if (!tab || !tab.webSocketDebuggerUrl) throw new Error("Failed to connect to Chrome tab CDP");

  ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

  let msgId = 1;
  const callbacks = new Map(), errors = [], warnings = [];
  ws.onmessage = (evt) => {
    const msg = JSON.parse(evt.data);
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params?.exceptionDetails;
      errors.push(`Exception: ${d?.text || ""} ${d?.exception?.description || ""}`);
    } else if (msg.method === "Runtime.consoleAPICalled") {
      const type = msg.params?.type;
      const text = (msg.params?.args || []).map(a => a.value ?? a.description ?? "").join(" ");
      if (type === "error" || /GL_INVALID|shader|COMPILE|OUT_OF_MEMORY/i.test(text)) errors.push(`Console[${type}]: ${text}`);
      else if (type === "warning" && /GL_|WebGL|shader/i.test(text)) warnings.push(`Warn: ${text}`);
    } else if (msg.method === "Log.entryAdded") {
      const e = msg.params?.entry;
      if (e && (e.level === "error" || /GL_INVALID|WebGL|shader/i.test(e.text || ""))) errors.push(`Log[${e.level}]: ${e.text}`);
    }
    if (callbacks.has(msg.id)) {
      const cb = callbacks.get(msg.id); callbacks.delete(msg.id);
      if (msg.error) cb.reject(msg.error); else cb.resolve(msg.result);
    }
  };
  function send(method, params = {}) {
    const id = msgId++;
    return new Promise((resolve, reject) => { callbacks.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  }
  async function waitBoot() {
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, 500));
      const res = await send("Runtime.evaluate", { expression: "Boolean(window.SIM && window.SIM.state && window.SIM.solids && window.__BKK_MISSIONS)" });
      if (res?.result?.value) {
        await new Promise(r => setTimeout(r, 1500));
        console.log("Booted line70");
        return;
      }
    }
    throw new Error("Game failed to boot");
  }
  async function waitCityTiles() {
    const t0 = Date.now();
    while (Date.now() - t0 < 8000) {
      await new Promise(r => setTimeout(r, 250));
      const st = await send("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => {
          window.SIM.tick(performance.now());
          const c = window.SIM.city ? window.SIM.city() : null;
          return { pending: c ? c.pending.size : 0, queue: c ? c.queue.length : 0 };
        })()`
      });
      const v = st?.result?.value;
      if (Date.now() - t0 >= 1400 && v && v.pending === 0 && v.queue === 0) break;
    }
    await new Promise(r => setTimeout(r, 300));
  }
  async function capture(name) {
    const res = await send("Page.captureScreenshot", { format: "jpeg", quality: 92 });
    const out = path.join(ARTIFACT_DIR, name);
    fs.writeFileSync(out, Buffer.from(res.data, "base64"));
    console.log(`Saved ${out}`);
  }

  await send("Page.enable"); await send("Runtime.enable"); await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: startUrl });
  await waitBoot();

  // 1. Missions overlay showing Budapest BKK & City Challenges
  const mModalRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const btn = document.getElementById("mMission");
      if (btn) btn.click();
      const el = document.getElementById("missions");
      const hdr = document.getElementById("bkkChallengesHdr");
      if (hdr) hdr.scrollIntoView({ block: "start" });
      const cards = [...el.querySelectorAll("button.mc")].map(b => b.dataset.id);
      const bkkCards = window.__BKK_MISSIONS.filter(m => cards.includes(m.id)).map(m => m.id);
      window.SIM.tick(performance.now());
      return { on: el.classList.contains("on"), totalCards: cards.length, bkkCards };
    })()`
  });
  console.log("Shot 1 Missions modal:", JSON.stringify(mModalRes?.result?.value));
  if (!mModalRes?.result?.value?.on || mModalRes.result.value.bkkCards.length < 5) {
    throw new Error("BKK & City Challenges did not render all 5 cards in Missions modal!");
  }
  await new Promise(r => setTimeout(r, 350));
  await capture("run10_1_missions_modal_bkk.jpg");

  // 2. BKK Tram 2 Timetable Shift approaching stop with alignment bar HUD + next-stop chime/toast
  const tramRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      document.getElementById("missions").classList.remove("on");
      const m = window.__BKK_MISSIONS.find(x => x.id === "bkk-tram2-danube");
      window.__startMission(m);
      const s = window.SIM.state;
      s.sharp = 1.0; s.dynRes = 1.0; s.resT = -999;
      if (window.__setBare) window.__setBare(0);
      const st = s.bkkRun.currentStop();
      s.tram.s = st.s - 26;
      s.tram.v = 6.2;
      s.tram.out = true;
      s.yaw = 0.42; s.pitch = -0.10;
      window.SIM.step(4, 50);
      window.SIM.tick(performance.now());
      return {
        ref: window.__trams.routes[s.tram.ri].ref,
        stop: st.name,
        dist: Math.round(s.tram.nextStop?.dist ?? 999),
        chimePlayed: st.chimePlayed,
        hasBkkRun: !!s.bkkRun
      };
    })()`
  });
  console.log("Shot 2 BKK Tram 2 shift:", JSON.stringify(tramRes?.result?.value));
  await waitCityTiles();
  await capture("run10_2_bkk_tram2_shift_hud.jpg");

  // 3. BKK M3 Panda Dwelling at Station + Complete shift to verify star saving
  const m3Res = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const m = window.__BKK_MISSIONS.find(x => x.id === "bkk-m3-panda");
      window.__startMission(m);
      const s = window.SIM.state;
      s.sharp = 1.0; s.dynRes = 1.0; s.resT = -999;
      const st = s.bkkRun.currentStop();
      s.tram.s = st.s + 1.1;
      s.tram.v = 0;
      s.tram.doors = true;
      s.tram.out = true;
      window.SIM.step(48, 50); // ~2.4 s dwell
      window.SIM.tick(performance.now());
      return {
        ref: window.__trams.routes[s.tram.ri].ref,
        stop: st.name,
        dwellSec: Number((st.dwellSec || 0).toFixed(2)),
        doors: s.tram.doors
      };
    })()`
  });
  console.log("Shot 3 BKK M3 Panda dwell:", JSON.stringify(m3Res?.result?.value));
  await waitCityTiles();
  await capture("run10_3_bkk_m3_dwell_score.jpg");

  // Verify M3 shift completion saves stars into localStorage prefs
  const m3FinishCheck = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const s = window.SIM.state;
      while (s.bkkRun && !s.bkkRun.finished) {
        const st = s.bkkRun.currentStop();
        if (!st) break;
        s.tram.s = st.s + 0.8;
        s.tram.v = 0;
        s.tram.doors = true;
        window.SIM.step(90, 50); // 4.5s
        s.tram.doors = false;
        window.SIM.step(2, 50);
      }
      window.SIM.tick(performance.now());
      const prefs = JSON.parse(localStorage.getItem("szob_prefs_v1") || localStorage.getItem("prefs") || "{}");
      const allKeys = Object.keys(localStorage);
      let savedM3 = null;
      for (const k of allKeys) {
        try {
          const v = JSON.parse(localStorage.getItem(k));
          if (v && v.missions && v.missions["bkk-m3-panda"]) savedM3 = v.missions["bkk-m3-panda"];
        } catch {}
      }
      return {
        finished: s.finished,
        modalOpen: document.getElementById("endModal").style.display === "block",
        endTitle: document.getElementById("endTitle").textContent,
        savedM3
      };
    })()`
  });
  console.log("M3 completion check:", JSON.stringify(m3FinishCheck?.result?.value));
  if (!m3FinishCheck?.result?.value?.modalOpen || !m3FinishCheck.result.value.savedM3) {
    throw new Error("BKK M3 completion did not open scorecard modal or save stars!");
  }

  // 4. MOL Bubi Downtown Checkpoint & Bunny-Hop Stunt Run
  const bubiRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const m = window.__BKK_MISSIONS.find(x => x.id === "stunt-bubi-belvaros");
      window.__startMission(m);
      const s = window.SIM.state;
      s.sharp = 1.0; s.dynRes = 1.0; s.resT = -999;
      const wp = s.stuntRun.currentWaypoint();
      // Place Bubi ~24 m east of Deák / Erzsébet tér checkpoint facing straight into the glowing 3D gate arch
      const dx = wp.x - s.car.x, dn = wp.n - s.car.n;
      const L = Math.hypot(dx, dn) || 1;
      s.car.x = wp.x - (dx / L) * 24;
      s.car.n = wp.n - (dn / L) * 24;
      s.car.yaw = Math.atan2(dx, dn);
      s.car.camYaw = s.car.yaw;
      s.car.v = 0.0;
      s.yaw = 0; s.pitch = 0.06; s.zoom = 1.05;
      // Record one clean jump so stunt counter & points render
      s.stuntRun.recordStep(0.35, { x: s.car.x, n: s.car.n, airY: 0.45, bail: null });
      s.stuntRun.recordStep(0.15, { x: s.car.x, n: s.car.n, airY: 0.0, bail: null });
      window.SIM.step(2, 16);
      window.SIM.tick(performance.now());
      return {
        vehId: s.car.vehIdx,
        wp: wp.name,
        idx: s.stuntRun.idx,
        jumps: s.stuntRun.jumps,
        stuntPts: s.stuntRun.stuntPts,
        dist: Math.round(Math.hypot(wp.x - s.car.x, wp.n - s.car.n))
      };
    })()`
  });
  console.log("Shot 4 MOL Bubi Stunt:", JSON.stringify(bubiRes?.result?.value));
  await waitCityTiles();
  await capture("run10_4_bubi_stunt_checkpoints.jpg");

  // 5. E-Scooter South Danube Checkpoint Run Finish Scorecard
  const scootRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const m = window.__BKK_MISSIONS.find(x => x.id === "stunt-scooter-danube");
      window.__startMission(m);
      const s = window.SIM.state;
      s.sharp = 1.0; s.dynRes = 1.0; s.resT = -999;
      // Two clean hops before crossing final Danube checkpoint
      for (let j = 0; j < 2; j++) {
        s.stuntRun.recordStep(0.35, { x: s.car.x, n: s.car.n, airY: 0.42, bail: null });
        s.stuntRun.recordStep(0.1, { x: s.car.x, n: s.car.n, airY: 0.0, bail: null });
      }
      while (s.stuntRun && !s.stuntRun.finished) {
        const wp = s.stuntRun.currentWaypoint();
        if (!wp) break;
        s.car.x = wp.x; s.car.n = wp.n;
        s.car.yaw = Math.atan2(wp.x - 21450, wp.n - 3359);
        s.car.camYaw = s.car.yaw;
        window.SIM.step(2, 16);
      }
      window.SIM.tick(performance.now());
      return {
        finished: s.finished,
        modalOpen: document.getElementById("endModal").style.display === "block",
        endTitle: document.getElementById("endTitle").textContent,
        starsHtml: document.getElementById("endStars").innerHTML
      };
    })()`
  });
  console.log("Shot 5 E-Scooter Danube finish:", JSON.stringify(scootRes?.result?.value));
  if (!scootRes?.result?.value?.modalOpen) {
    throw new Error("E-Scooter Danube finish did not open scorecard modal!");
  }
  await waitCityTiles();
  await capture("run10_5_scooter_danube_finish.jpg");

  // 6. Nighttime AI bus (bLen crash fix), hinged player artic bus & moving M3 Panda check
  const nightRes = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      document.getElementById("endModal").style.display = "none";
      const s = window.SIM.state;
      s.hour = 22.0; s.paused = false; s.finished = false;
      s.stuntRun = null;
      if (s.car) {
        s.car.active = true;
        s.car.vehIdx = 7; // bus_artic (18m hinged Citaro G)
        s.car.x = 22359; s.car.n = 4415; // Blaha Lujza ter (Rakoczi ut buses)
        s.car.yaw = 1.2; s.car.trailerYaw = 0.95; s.car.v = 6.0;
        s.car.cockpit = false;
      }
      window.SIM.step(12, 50);
      window.SIM.tick(performance.now());
      const nightVal = Number((s.night || 0).toFixed(2));
      // Board M3 at speed to trigger rear-car mirror, gangways & curve flange check
      window.__tram("M3");
      s.tram.manual = true; s.tram.doors = false; s.tram.v = 14.0;
      window.SIM.step(10, 50);
      window.SIM.tick(performance.now());
      return { night: nightVal, carVeh: s.car?.vehIdx, m3Ref: window.__trams?.routes[s.tram?.ri]?.ref, m3V: Number((s.tram?.v || 0).toFixed(1)) };
    })()`
  });
  console.log("Check 6 Night + Artic Bus + M3:", JSON.stringify(nightRes?.result?.value));

  const glCheck = await send("Runtime.evaluate", { returnByValue: true, expression: "window.SIM.glError ? window.SIM.glError() : -1" });
  console.log(`Errors (${errors.length}):`, errors);
  console.log(`Warnings (${warnings.length}):`, warnings);
  console.log("Final glError:", glCheck?.result?.value);
  if (errors.length || warnings.length || glCheck?.result?.value !== 0) process.exitCode = 1;
} finally {
  if (ws) try { ws.close(); } catch {}
  if (chrome) try { chrome.kill("SIGKILL"); } catch {}
  server.close();
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}
