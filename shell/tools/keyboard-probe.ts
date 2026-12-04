/**
 * @file Does a tap on a web page's field bring the keyboard up? Runs the shell (shell/app's latest
 * build) as an IWA at a phone's size, opens a page with a field, taps the field (a touch, then a
 * click, then a focus from a script) and reports what the frame and the keyboard say.
 *
 *   node tools/keyboard-probe.ts        in a Browser tab
 *   node tools/keyboard-probe.ts site   in a tab opened as a site
 *   node tools/keyboard-probe.ts app    in an installed site app's own window
 */
import "../test/desktop-isolation.ts";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ChromiumApp } from "../src/app.ts";
import { pageDir } from "./page.ts";
import { installFakeBackend } from "./demo/fake-backend.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const shell = join(here, "..");
const launcher = "/tmp/chromium-launch";
const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const waitFor = async (check: () => Promise<boolean>, ms: number): Promise<boolean> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return true;
    await delay(200);
  }
  return false;
};

const pageHtml = `<!doctype html><title>field</title><body style="margin:0">
<input id="q" style="position:fixed;left:10px;top:10px;width:300px;height:50px;font-size:20px">
</body>`;

const built = spawnSync("cc", ["-O2", "-o", launcher, join(shell, "..", "pkgs", "chromium-launch", "launch.c")], { encoding: "utf8" });
if (built.status !== 0) throw new Error(built.stderr);
const server = createServer((_request, response) => {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(pageHtml);
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
if (address === null || typeof address === "string") throw new Error("no port");
const pageUrl = "http://127.0.0.1:" + String(address.port) + "/page";
const root = mkdtempSync(join(tmpdir(), "carlos-keyboard-probe-"));
const app = new ChromiumApp({
  web: pageDir(),
  light: join(shell, "light", "packages", "light"),
  launcher,
  chromium: "/usr/bin/chromium",
  userDataDir: join(root, "profile"),
  flags: ["--headless=new", "--no-proxy-server", "--window-size=360,800"],
  iwa: true,
});
await installFakeBackend(app, {});
// One site app on the test page, opened in its own window as an installed site (Hacker News's way).
const site = {
  id: "probe-site", kind: "site", name: "Probe", description: "",
  icon: { name: "", url: "", file: "", text: "P", ink: false }, color: "", categories: [], layouts: ["phone", "desktop"],
  entry: pageUrl, window: null, adapter: null, uses: [], version: "", lock: null, home: null, source: "site", tested: [],
  granted: [], start: true, notifications: false, addedAt: 0, updatedAt: 0,
};
app.handle("installedApps", () => Promise.resolve(process.argv[2] === "app" ? [site] : []));
app.handle("appAdapter", () => Promise.resolve({ css: "", js: "", runAt: "document-idle" }));
const ready = new Promise<void>((resolve) => {
  app.onConnect = () => resolve();
});
app.start();
const log = (label: string, value: unknown): void => {
  process.stdout.write(label + ": " + (typeof value === "string" ? value : JSON.stringify(value)) + "\n");
};
try {
  await Promise.race([ready, delay(120000).then(() => Promise.reject(new Error("never ready")))]);
  const cdp = app.cdp;
  const sessionId = app.sessionId;
  if (cdp === null || sessionId === null) throw new Error("not attached");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 800, deviceScaleFactor: 3, mobile: false }, sessionId);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 10 }, sessionId);
  await waitFor(async () => (await app.evaluate("typeof window.__browser")) === "object", 30000);
  await waitFor(async () => (await app.evaluate("window.__shell.size()")) === "compact", 10000);
  log("size", await app.evaluate("window.__shell.size() + ' ' + innerWidth + 'x' + innerHeight + ' ' + location.href"));
  // The frames' console lines, as the shell's frames hear them.
  await app.evaluate(`(() => {
    window.__probe = [];
    document.addEventListener("consolemessage", (e) => window.__probe.push(String(e.message ?? e.consoleMessage?.message)), true);
  })()`);
  await delay(3000);
  await app.evaluate("(() => { const o = document.getElementById('onboarding'); if (o) o.style.display = 'none'; })()");
  await app.evaluate("window.__shell.unlock()");
  await delay(1500);
  if (process.argv[2] === "app") {
    log("open app", await app.evaluate("window.__shell.open('probe-site')"));
  } else {
    await app.evaluate("window.__shell.open('browser')");
    await delay(1500);
    await app.evaluate("window.__browser." + (process.argv[2] === "site" ? "openSite" : "openTab") + "(" + JSON.stringify(pageUrl) + ")");
  }
  const loaded = await waitFor(async () => {
    const src = await app.evaluate("(() => { const f = (window.__browser.active() || document.querySelector('.fwin.focused controlledframe')); return f ? f.src : ''; })()");
    return typeof src === "string" && src.includes("/page");
  }, 30000);
  log("loaded", loaded);
  log("tabs", await app.evaluate("JSON.stringify({ count: window.__browser.count(), frames: [...document.querySelectorAll('[data-tab]')].map((f) => f.tagName + ' ' + (f.getAttribute('src') || f.src)) })"));
  await delay(2500);
  log("frame", await app.evaluate("(() => { const f = (window.__browser.active() || document.querySelector('.fwin.focused controlledframe')); if (!f) return null; const r = f.getBoundingClientRect(); return { tag: f.tagName, x: r.x, y: r.y, w: r.width, h: r.height }; })()"));
  const rect = (await app.evaluate("(() => { const r = (window.__browser.active() || document.querySelector('.fwin.focused controlledframe')).getBoundingClientRect(); return JSON.stringify({ x: r.x, y: r.y }); })()")) as string;
  const { x, y } = JSON.parse(rect) as { x: number; y: number };
  const point = { x: x + 100, y: y + 35 };
  log("at point", await app.evaluate("(() => { const e = document.elementFromPoint(" + point.x + ", " + point.y + "); const path = []; for (let n = e; n; n = n.parentElement) path.push(n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.split(' ').join('.') : '')); return path.slice(0, 6).join(' < '); })()"));
  await app.evaluate("(() => { window.__probe2 = []; for (const t of ['pointerdown','touchstart','mousedown','click']) document.addEventListener(t, (e) => window.__probe2.push(t + ':' + (e.target && e.target.tagName)), true); })()");
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] }, sessionId);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }, sessionId);
  await delay(2000);
  log("events", await app.evaluate("JSON.stringify(window.__probe2)"));
  log("shell focus", await app.evaluate("document.activeElement ? document.activeElement.tagName : null"));
  log("frame focus", await app.evaluate("(async () => { const f = (window.__browser.active() || document.querySelector('.fwin.focused controlledframe')); try { const r = await f.executeScript({ code: 'document.activeElement && document.activeElement.id' }); return JSON.stringify(r); } catch (e) { return 'error ' + e; } })()"));
  log("console seen", await app.evaluate("JSON.stringify(window.__probe)"));
  log("keyboard open", await app.evaluate("document.body.classList.contains('keyboard-open')"));
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 }, sessionId);
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 }, sessionId);
  await delay(2000);
  log("after click: shell focus", await app.evaluate("document.activeElement ? document.activeElement.tagName : null"));
  log("after click: frame focus", await app.evaluate("(async () => { const f = (window.__browser.active() || document.querySelector('.fwin.focused controlledframe')); const r = await f.executeScript({ code: 'document.activeElement && document.activeElement.id' }); return JSON.stringify(r); })()"));
  log("after click: console seen", await app.evaluate("JSON.stringify(window.__probe)"));
  log("after click: keyboard open", await app.evaluate("document.body.classList.contains('keyboard-open')"));
  await app.evaluate("(async () => { const f = (window.__browser.active() || document.querySelector('.fwin.focused controlledframe')); f.focus(); await f.executeScript({ code: 'document.getElementById(\"q\").focus()' }); })()");
  await delay(2000);
  log("after script focus: frame focus", await app.evaluate("(async () => { const f = (window.__browser.active() || document.querySelector('.fwin.focused controlledframe')); const r = await f.executeScript({ code: 'document.activeElement && document.activeElement.id' }); return JSON.stringify(r); })()"));
  log("after script focus: console seen", await app.evaluate("JSON.stringify(window.__probe)"));
  log("after script focus: keyboard open", await app.evaluate("document.body.classList.contains('keyboard-open')"));
} finally {
  app.quit();
  server.close();
  rmSync(root, { recursive: true, force: true });
}
