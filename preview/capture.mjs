#!/usr/bin/env node
/**
 * Capture preview and in-game screenshots via a local static server.
 * Usage: node preview/capture.mjs
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(fileURLToPath(import.meta.url), "..", "..");
const outDir = "/opt/cursor/artifacts";
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};

function serve(req, res) {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  let path = normalize(join(root, url.pathname));
  if (!path.startsWith(root)) {
    res.writeHead(403);
    res.end();
    return;
  }
  readFile(path)
    .then((buf) => {
      res.writeHead(200, { "Content-Type": mime[extname(path)] || "application/octet-stream" });
      res.end(buf);
    })
    .catch(() => {
      res.writeHead(404);
      res.end("Not found");
    });
}

const server = createServer(serve);
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

const browser = await chromium.launch({
  headless: !!process.env.CI,
  args: ["--disable-dev-shm-usage", "--enable-unsafe-swiftshader", "--use-angle=swiftshader-webgl"],
  env: { ...process.env, DISPLAY: process.env.DISPLAY || ":1" },
});
const page = await browser.newPage();

async function shot(url, file, selector) {
  if (!selector) selector = url.includes("full3d") ? "#frame" : "#view";
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => window.__FPV_PREVIEW_READY, null, { timeout: 120000 });
  await page.waitForTimeout(400);
  const el = await page.$(selector);
  await el.screenshot({ path: join(outDir, file) });
}

const shots = ["dogfight", "wide", "pilot"];
for (const s of shots) {
  await shot(`${base}/preview/retro.html?shot=${s}`, `RETRO-${s}.png`);
  await shot(`${base}/preview/full3d.html?shot=${s}`, `FULL3D-${s}.png`);
}

// In-game close enemy frame via debug hook
await page.goto(`${base}/index.html?debug=1`, { waitUntil: "load", timeout: 60000 });
await page.waitForFunction(() => window.__FPV_READY, null, { timeout: 60000 });
await page.evaluate(() => {
  const g = window.__fpv;
  g.setMode("play");
  g.freezeAi = true;
  const p = g.player;
  p.pos.set(210, 196, -310);
  p.quat.identity();
  p.speed = 168;
  p.throttle = 0.82;
  p.airborne = true;
  p.clearOfGround = true;
  p.alive = true;
  p.health = 88;
  const e = g.enemies[0];
  e.alive = true;
  e.hp = 200;
  e.pos.set(248, 208, -418);
  e.quat.identity();
  e.mesh.position.copy(e.pos);
  e.mesh.visible = true;
  g.syncJet();
  g.updateCamera(0);
  g.followWorld();
});
await page.waitForTimeout(500);
await page.screenshot({ path: join(outDir, "INGAME-close-enemy.png") });

await page.evaluate(() => {
  const g = window.__fpv;
  g.setMode("play");
  g.freezeAi = true;
  g.deathT = 0;
  g.deathReason = "";
  const p = g.player;
  p.pos.set(1594, 238, -268);
  p.quat.identity();
  p.speed = 182;
  p.throttle = 0.85;
  p.airborne = true;
  p.clearOfGround = true;
  p.alive = true;
  p.health = 100;
  p.invuln = 30;
  g.syncJet();
  g.updateCamera(0);
  g.followWorld();
});
await page.waitForTimeout(350);
await page.screenshot({ path: join(outDir, "INGAME-wrap-crossing.png") });

await browser.close();
server.close();
console.log("Wrote screenshots to", outDir);