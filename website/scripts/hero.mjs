/**
 * @file The site's opening view as a picture (the README's hero): this site's newest build and the
 * carlOS app's newest build, each served here on a free port, the site pointed at the local OS, and
 * the first screen photographed at 1280 x 850, twice the pixels, once the phone has unlocked.
 * Run from the website folder: `node scripts/hero.mjs OUT.webp` (Chromium as `chromium`, PIL for WebP).
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";

const out = process.argv[2];
if (out === undefined) throw new Error("usage: node scripts/hero.mjs OUT.webp");
const here = new URL("..", import.meta.url).pathname;
const site = realpathSync(join(here, ".deployed", "current"));
const builds = join(here, "..", "shell", "app", ".deployed", "builds");
const os = join(builds, readdirSync(builds).sort().at(-1) ?? "");
const work = mkdtempSync(join(tmpdir(), "carlos-hero-"));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const freePort = () => new Promise((resolve) => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});

const [sitePort, osPort, debugPort] = [await freePort(), await freePort(), await freePort()];
const serve = (port, dir) => spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1", "--directory", dir], { stdio: "ignore" });
const servers = [serve(sitePort, site), serve(osPort, os)];
const chrome = spawn("chromium", ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", `--remote-debugging-port=${debugPort}`, `--user-data-dir=${join(work, "profile")}`, "about:blank"], { stdio: "ignore" });
try {
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    try {
      target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find((entry) => entry.type === "page");
    } catch {}
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => ws.addEventListener("open", resolve));
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  });
  const send = (method, params = {}) => new Promise((resolve) => {
    const n = ++id;
    pending.set(n, resolve);
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 850, deviceScaleFactor: 2, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:${sitePort}/?os=${encodeURIComponent(`http://127.0.0.1:${osPort}/`)}` });
  await sleep(14000);
  const reply = await send("Page.captureScreenshot", { format: "png" });
  const png = join(work, "hero.png");
  writeFileSync(png, Buffer.from(reply.result.data, "base64"));
  const converted = spawnSync("python3", ["-c", "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2], quality=84, method=6)", png, out]);
  if (converted.status !== 0) throw new Error(String(converted.stderr));
  console.log("wrote", out);
} finally {
  chrome.kill();
  for (const server of servers) server.kill();
  rmSync(work, { recursive: true, force: true });
}
