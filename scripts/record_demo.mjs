import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = path.resolve(process.cwd(), "dist");
const ARTIFACTS = path.resolve(process.cwd(), "artifacts");
const RAW_VIDEO_DIR = path.join(ARTIFACTS, "raw-video");
fs.mkdirSync(RAW_VIDEO_DIR, { recursive: true });

const BASE = "/absurd-vending-machine";
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png"
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      let rel = urlPath.startsWith(BASE) ? urlPath.slice(BASE.length) : urlPath;
      if (rel === "" || rel === "/") rel = "/index.html";
      const filePath = path.join(ROOT, rel);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath);
        res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404);
        res.end("Not found");
      }
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { server, port } = await startServer();
  const url = `http://127.0.0.1:${port}${BASE}/`;
  const consoleErrors = [];

  const browser = await chromium.launch({
    headless: true,
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--no-sandbox"
    ]
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: RAW_VIDEO_DIR, size: { width: 1280, height: 720 } }
  });

  const videoStartWall = Date.now();
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__ODDMAT__ && window.__ODDMAT__.ready === true, { timeout: 20000 });
  const bootOffsetMs = Date.now() - videoStartWall;

  // 1. Establishing shot of ODDMAT-77 cabinet
  await sleep(1600);
  await page.screenshot({ path: path.join(ARTIFACTS, "screenshot-cabinet.png") });
  await sleep(1200);

  // 2. Insert coins & smooth vend #1 (A3 Hexagonal Mystery Beans)
  await page.click("#btn-dollar");
  await sleep(400);
  await page.click('.key-btn[data-key="A"]');
  await sleep(320);
  await page.click('.key-btn[data-key="3"]');
  await sleep(320);
  await page.click("#btn-vend");

  // Wait for smooth vend #1 to land on the Prize Shelf
  try {
    await page.waitForFunction(() => window.__ODDMAT__.getState().prizes.length >= 1, { timeout: 10000 });
  } catch {}
  await sleep(900);

  // Tap collected prize #1 on Prize Shelf for reaction + sound
  const prize0 = page.locator('.prize-chip').first();
  if (await prize0.count() > 0) {
    await prize0.click();
    await sleep(1500);
  }

  // 3. Vend a notorious jammer (try C3 Overstuffed Accordion, then C1 Tiny Ladder until one genuinely jams!)
  const jamCandidates = ["C3", "C1", "C3", "C1", "C2"];
  let jammedCode = null;
  for (const code of jamCandidates) {
    await page.click("#btn-dollar");
    await sleep(320);
    await page.click("#btn-dollar");
    await sleep(320);
    await page.click(`.key-btn[data-key="${code[0]}"]`);
    await sleep(300);
    await page.click(`.key-btn[data-key="${code[1]}"]`);
    await sleep(300);
    await page.click("#btn-vend");

    // Wait up to 4.5s to see if it jams
    for (let i = 0; i < 18; i++) {
      await sleep(250);
      const st = await page.evaluate(() => window.__ODDMAT__.getState());
      const jammedItem = st.items.find((it) => it.state === "jammed");
      if (jammedItem) {
        jammedCode = jammedItem.code;
        break;
      }
    }
    if (jammedCode) break;
    // If it vended cleanly, check elapsed time so we don't overrun 30s
    if (Date.now() - videoStartWall > 24000) break;
  }

  console.log("JAMMED ITEM DURING DEMO:", jammedCode);

  // Pause briefly on jammed item, take screenshot
  await sleep(1000);
  await page.screenshot({ path: path.join(ARTIFACTS, "screenshot-jam-shake.png") });

  // 4. Shake rescue sequence: Nudge Left -> Hip-Check -> Tilt & Slam -> Trip Tilt Alarm!
  await page.click("#btn-nudge");
  await sleep(1200);
  await page.click("#btn-hip");
  await sleep(1300);
  await page.click("#btn-slam");
  await sleep(1300);

  // Check if alarm tripped yet; if not, hit Tilt & Slam again to showcase red strobe Tilt Alarm!
  const alarmNow = await page.evaluate(() => window.__ODDMAT__.getState().alarmActive);
  if (!alarmNow) {
    await page.click("#btn-slam");
    await sleep(1000);
  }
  await sleep(3500); // let red strobe alarm scold & reset + let rescued item finish dropping

  // 5. Tap collected prizes on Prize Shelf + final screenshot
  const prizeChips = page.locator(".prize-chip");
  const count = await prizeChips.count();
  for (let i = Math.max(0, count - 2); i < count; i++) {
    await prizeChips.nth(i).click();
    await sleep(1500);
  }
  await page.screenshot({ path: path.join(ARTIFACTS, "screenshot-prize-shelf.png") });

  // Pad cleanly to ~45 seconds total
  const elapsed = Date.now() - videoStartWall;
  const targetMs = 45000;
  if (elapsed < targetMs) {
    await sleep(targetMs - elapsed);
  }

  // Export audio event log with video-aligned timestamps
  const rawAudioLog = await page.evaluate(() => window.__ODDMAT_AUDIO_LOG__ || []);
  const alignedLog = rawAudioLog.map((e) => ({
    t_sec: Number(((e.t + bootOffsetMs) / 1000).toFixed(3)),
    event: e.event,
    detail: e.detail || ""
  }));
  const finalState = await page.evaluate(() => window.__ODDMAT__.getState());
  const totalSec = Number(((Date.now() - videoStartWall) / 1000).toFixed(2));

  fs.writeFileSync(
    path.join(ARTIFACTS, "audio-events.json"),
    JSON.stringify({ totalSec, events: alignedLog, finalState, consoleErrors }, null, 2)
  );

  const videoPath = await page.video().path();
  await context.close();
  await browser.close();
  server.close();

  console.log("RECORDED VIDEO:", videoPath);
  console.log("TOTAL SEC:", totalSec, "AUDIO EVENTS:", alignedLog.length, "PRIZES:", finalState.prizes, "TUNNEL VIOLATIONS:", finalState.tunnelViolations, "CONSOLE ERRORS:", consoleErrors.length);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
