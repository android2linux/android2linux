/**
 * @file The Start tour's screens (public/screens/*.webp): the carlOS app's newest build, served here
 * on a free port, opened in headless Chromium at a phone's 390 x 844 (twice the pixels) on the demo
 * backend in Dark glass with the site's accent, and photographed in the states the tour talks about.
 * Run from the website folder: `node scripts/screens.mjs` (Chromium as `chromium`, PIL for WebP).
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";

const here = new URL("..", import.meta.url).pathname;
const builds = join(here, "..", "shell", "app", ".deployed", "builds");
const build = join(builds, readdirSync(builds).sort().at(-1) ?? "");
const out = join(here, "public", "screens");
const work = mkdtempSync(join(tmpdir(), "carlos-screens-"));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const freePort = () => new Promise((resolve) => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});

const webPort = await freePort();
const debugPort = await freePort();
const web = spawn("python3", ["-m", "http.server", String(webPort), "--bind", "127.0.0.1", "--directory", build], { stdio: "ignore" });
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
  const run = (expression) => send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  const shot = async (name) => {
    const reply = await send("Page.captureScreenshot", { format: "png" });
    const png = join(work, name + ".png");
    writeFileSync(png, Buffer.from(reply.result.data, "base64"));
    const converted = spawnSync("python3", ["-c", "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2], quality=82, method=6)", png, join(out, name + ".webp")]);
    if (converted.status !== 0) throw new Error(String(converted.stderr));
    console.log("wrote", name + ".webp");
  };

  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Page.navigate", { url: `http://127.0.0.1:${webPort}/?backend=demo&setup=skip&boot=fast&theme=dark&background=aurora-hills&accent=0abfbc` });
  await sleep(6000);
  await run("window.__shell.unlock(); window.__shell.home(); true");
  await sleep(1800);
  await shot("start");
  await run("window.__shell.search(); true");
  await sleep(1200);
  await shot("ask");
  await run("window.__shell.home(); true");
  await sleep(800);
  await run(`window.__shell.open("music"); true`);
  await sleep(1800);
  await shot("music");
  await run("window.__shell.home(); true");
  await sleep(800);
  await run(`window.__shell.open("messages"); true`);
  await sleep(1800);
  await shot("messages");
  await run("window.__shell.home(); true");
  await sleep(1000);
  for (const theme of ["solid", "tinted", "glass"]) {
    await run(`document.documentElement.dataset.theme = "${theme}"; true`);
    await sleep(900);
    await shot("theme-" + theme);
  }
} finally {
  chrome.kill();
  web.kill();
  rmSync(work, { recursive: true, force: true });
}
