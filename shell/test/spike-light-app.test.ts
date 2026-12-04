/**
 * @file Spike: can a Light app run in a controlled frame on its own loopback origin, and which
 * channel can it use to ask the shell? Starts the shell as an IWA in headless Chromium, starts a
 * second loopback server that answers `*.apps.localhost`, and runs the experiments, logging the
 * evidence (values and timings) so the run's output is the record.
 */
import "./desktop-isolation.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { hostname, release, tmpdir, uptime } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";
import { ChromiumApp } from "../src/app.ts";
import { pageDir } from "../tools/page.ts";
import { serveModelsOn } from "./served-models.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const web = pageDir();
const launcher = "/tmp/chromium-launch-spike";

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const withTimeout = <T>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label + " timed out")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

const waitFor = async (check: () => Promise<boolean>, ms: number): Promise<boolean> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return true;
    await delay(100);
  }
  return false;
};

type Report = { name: string; value: unknown };
type Accepted = { event?: string; summary?: Record<string, unknown>; detail?: string; [key: string]: unknown };
type SpikeRecord = { messages: string[]; accepted: Accepted[]; requests: unknown[]; reports: Report[]; lifecycle: Record<string, unknown>[] };

const APP_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><title>spike app</title></head>
<body><p id="p">spike app</p>
<script>
(() => {
  const report = (name, value) => window.dispatchEvent(new CustomEvent("carlos-report", { detail: JSON.stringify({ name: name, value: value }) }));
  window.__appInfo = () => ({ origin: location.origin, secure: window.isSecureContext, top: window.top === window, href: location.href, ua: navigator.userAgent });
  window.__writeStorage = (key, value) => {
    localStorage.setItem(key, value);
    document.cookie = "spike=" + value + "; path=/; SameSite=Lax";
    return { ls: localStorage.getItem(key), cookie: document.cookie };
  };
  window.__readStorage = (key) => ({ ls: localStorage.getItem(key), cookie: document.cookie });
  window.__sendObject = (id, method, args) => { window.dispatchEvent(new CustomEvent("carlos-request", { detail: { id: id, method: method, args: args } })); return true; };
  window.__sendString = (id, method, args) => { window.dispatchEvent(new CustomEvent("carlos-request", { detail: JSON.stringify({ id: id, method: method, args: args }) })); return true; };
  window.__spoof = (values) => { for (const value of values) console.log(value + JSON.stringify({ spoof: true, id: 1, method: "steal", args: [] })); return values.length; };
  window.__events = [];
  addEventListener("carlos-event", (event) => {
    let d = event.detail;
    if (typeof d === "string") { try { d = JSON.parse(d); } catch (error) {} }
    window.__events.push(d);
    report("event", d);
  });
  window.__rt = { done: false, samples: [], errors: [] };
  window.__runRt = (n) => {
    window.__rt = { done: false, samples: [], errors: [] };
    const pending = new Map();
    const send = (id) => { pending.set(id, performance.now()); window.dispatchEvent(new CustomEvent("carlos-request", { detail: JSON.stringify({ id: id, method: "echo", args: [id] }) })); };
    addEventListener("carlos-response", function onResponse(event) {
      let d = event.detail;
      if (typeof d === "string") { try { d = JSON.parse(d); } catch (error) { window.__rt.errors.push("bad " + String(d)); return; } }
      if (!d || typeof d.id !== "number") { window.__rt.errors.push("noid " + JSON.stringify(d)); return; }
      const start = pending.get(d.id);
      if (start === undefined) { window.__rt.errors.push("unmatched " + d.id); return; }
      pending.delete(d.id);
      window.__rt.samples.push(performance.now() - start);
      if (d.id < n) send(d.id + 1);
      else { window.__rt.done = true; removeEventListener("carlos-response", onResponse); report("roundtrip", { count: window.__rt.samples.length, samples: window.__rt.samples, errors: window.__rt.errors }); }
    });
    send(1);
  };
  const params = new URLSearchParams(location.search);
  addEventListener("load", () => {
    if (params.get("q1write") === "1") setTimeout(() => report("q1-write", window.__writeStorage("spike-key", params.get("value") || "demo-value")), 200);
    if (params.get("q1read") === "1") setTimeout(() => report("q1-read", window.__readStorage("spike-key")), 200);
    if (params.get("q2") === "1") {
      setTimeout(() => { window.__sendObject(1, "echo", ["hello"]); window.__sendString(2, "echo", ["world"]); report("q2-sent", true); }, 400);
      setTimeout(() => report("q2-spoofed", window.__spoof(["__carlos_frame_ready__", "not-the-token", JSON.stringify({ id: 9, method: "steal", args: [] })])), 900);
    }
    if (params.get("rt") === "1") setTimeout(() => window.__runRt(100), 400);
  });
  report("ready", window.__appInfo());
})();
</script></body></html>`;

/** The content script: the app's isolated world. Holds the token, turns events into console lines. */
const contentScript = (token: string): string => `(() => {
  const token = ${JSON.stringify(token)};
  globalThis.__carlosToken = token;
  const send = (payload) => console.log(token + JSON.stringify(payload));
  addEventListener("carlos-request", (event) => {
    let summary;
    try {
      const d = event.detail;
      summary = { type: typeof d, isString: typeof d === "string", id: d ? d.id : null, method: d ? d.method : null, args: d ? d.args : null, raw: typeof d === "string" ? d : null };
    } catch (error) { summary = { error: String(error) }; }
    send({ event: "request", summary: summary });
  }, true);
  addEventListener("carlos-report", (event) => { send({ event: "report", detail: event.detail }); }, true);
  addEventListener("carlos-wire-response", (event) => { window.dispatchEvent(new CustomEvent("carlos-response", { detail: event.detail })); }, true);
  addEventListener("carlos-wire-event", (event) => { window.dispatchEvent(new CustomEvent("carlos-event", { detail: event.detail })); }, true);
})();`;

const setupExpression = (name: string, host: string, path: string, partition: string, token: string, port: number): string => `(() => {
  const name = ${JSON.stringify(name)};
  const token = ${JSON.stringify(token)};
  const script = ${JSON.stringify(contentScript(token))};
  const host = ${JSON.stringify(host)};
  const port = ${JSON.stringify(String(port))};
  window.__spike = window.__spike || {};
  window.__spike[name] = { messages: [], accepted: [], requests: [], reports: [], lifecycle: [] };
  const frame = document.createElement("controlledframe");
  frame.id = "spike-" + name;
  frame.setAttribute("partition", ${JSON.stringify(partition)});
  frame.style.cssText = "width:360px;height:260px;display:block;";
  frame.addEventListener("consolemessage", (event) => {
    const ev = event;
    const message = typeof ev.message === "string" ? ev.message : (ev.consoleMessage && ev.consoleMessage.message);
    if (typeof message !== "string") return;
    const rec = window.__spike[name];
    rec.messages.push(message);
    if (!message.startsWith(token)) return;
    let data = null;
    try { data = JSON.parse(message.slice(token.length)); } catch (error) { return; }
    rec.accepted.push(data);
    if (data.event === "report") {
      try { rec.reports.push(JSON.parse(data.detail)); } catch (error) {}
      return;
    }
    if (data.event !== "request") return;
    const summary = data.summary || {};
    let req = null;
    try { req = summary.isString ? JSON.parse(summary.raw) : { id: summary.id, method: summary.method, args: summary.args }; } catch (error) {}
    rec.requests.push({ summary: summary, req: req });
    if (req && req.method === "echo" && typeof req.id === "number") {
      const payload = JSON.stringify({ id: req.id, ok: true, value: req.args });
      const code = "window.dispatchEvent(new CustomEvent('carlos-wire-response',{detail:" + JSON.stringify(payload) + "}))";
      try { Promise.resolve(frame.executeScript({ code: code })).catch(() => undefined); } catch (error) {}
    }
  });
  frame.addContentScripts([{
    name: "carlos-spike",
    js: { code: script },
    urlPatterns: ["http://" + host + ":" + port + "/*"],
    runAt: "document-start",
    allFrames: false,
    matchAboutBlank: false,
  }]);
  window.__spikeFrames = window.__spikeFrames || {};
  window.__spikeFrames[name] = frame;
  frame.addEventListener("loadstart", (event) => window.__spike[name].lifecycle.push({ event: "loadstart", url: event && event.url }));
  frame.addEventListener("loadstop", (event) => window.__spike[name].lifecycle.push({ event: "loadstop", url: event && event.url }));
  frame.addEventListener("loadabort", (event) => window.__spike[name].lifecycle.push({ event: "loadabort", url: event && event.url, reason: event && event.reason, isTopLevel: event && event.isTopLevel }));
  return new Promise((resolve) => {
    let done = false;
    const finish = (value) => { if (done) return; done = true; resolve(value); };
    frame.addEventListener("loadstop", () => finish(true), { once: true });
    setTimeout(() => finish(false), 30000);
    document.body.append(frame);
    frame.setAttribute("src", "http://" + host + ":" + port + ${JSON.stringify(path)});
  });
})()`;

const removeExpression = (name: string): string => `(() => {
  const frame = window.__spikeFrames[${JSON.stringify(name)}];
  if (frame && frame.isConnected) frame.remove();
  return true;
})()`;

const frameRun = async (app: ChromiumApp, name: string, code: string): Promise<unknown> => {
  const raw = await app.evaluate(`(() => { const f = window.__spikeFrames[${JSON.stringify(name)}]; return Promise.resolve(f.executeScript({ code: ${JSON.stringify(code)} })); })()`);
  let value = raw;
  if (Array.isArray(value)) value = value[0];
  if (typeof value === "object" && value !== null && !Array.isArray(value) && "result" in value) value = (value as Record<string, unknown>)["result"];
  return value;
};

const readSpike = async (app: ChromiumApp, name: string): Promise<SpikeRecord> => {
  const raw = await app.evaluate(`JSON.stringify(window.__spike[${JSON.stringify(name)}])`);
  return JSON.parse(String(raw)) as SpikeRecord;
};

const reportOf = (record: SpikeRecord, name: string): unknown[] => record.reports.filter((entry) => entry.name === name).map((entry) => entry.value);

describe("spike: a Light app in a controlled frame", () => {
  before(() => {
    const built = spawnSync("cc", ["-O2", "-o", launcher, new URL("../../pkgs/chromium-launch/launch.c", import.meta.url).pathname], { encoding: "utf8" });
    assert.equal(built.status, 0, built.stderr);
  });

  after(() => {
    rmSync(launcher, { force: true });
  });

  it("measures the origin, both channels, events and what the IWA refuses", { timeout: 420000 }, async (t) => {
    const userDataDir = mkdtempSync(join(tmpdir(), "carlos-spike-light-"));
    const received: { host: string; url: string }[] = [];
    const page = createServer((req, res) => {
      received.push({ host: String(req.headers["host"] ?? ""), url: req.url ?? "" });
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      res.end(APP_HTML);
    });
    await new Promise<void>((resolve) => page.listen(0, "127.0.0.1", resolve));
    const bound = page.address();
    assert.ok(bound !== null && typeof bound !== "string");
    const port = bound.port;
    const app = new ChromiumApp({
      web,
      light: join(here, "..", "light", "packages", "light"),
      launcher,
      chromium: "/usr/bin/chromium",
      userDataDir,
      flags: ["--headless=new", "--no-proxy-server"],
      iwa: true,
    });
    app.handle("systemInfo", () => Promise.resolve({ hostname: hostname(), uptime: uptime(), kernel: release() }));
    let readyResolve: (() => void) | null = null;
    const ready = new Promise<void>((resolve) => {
      readyResolve = resolve;
    });
    app.onConnect = () => {
      if (readyResolve !== null) readyResolve();
    };
    await serveModelsOn(app);
    app.start();
    try {
      await withTimeout(ready, 90000, "IWA page ready");
      const tokenDemo = randomBytes(16).toString("hex");
      const tokenOther = randomBytes(16).toString("hex");
      const tokenRt = randomBytes(16).toString("hex");

      // Q5, first half: what the shell page itself runs under.
      await app.evaluate(`(() => {
        window.__spikeViolations = [];
        document.addEventListener("securitypolicyviolation", (event) => window.__spikeViolations.push({ directive: event.violatedDirective, blocked: event.blockedURI, sample: event.sample }));
        return true;
      })()`);
      const shellEnv = await app.evaluate(`JSON.stringify((() => {
        const out = { origin: location.origin, hasControlledFrameElement: typeof HTMLControlledFrameElement === "function", cspMeta: null, trustedTypes: typeof window.trustedTypes, defaultPolicy: null, eval: null, innerHTML: null, script: null, violations: null };
        const meta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
        out.cspMeta = meta === null ? null : meta.getAttribute("content");
        try { out.defaultPolicy = window.trustedTypes && window.trustedTypes.defaultPolicy ? window.trustedTypes.defaultPolicy.name : null; } catch (error) { out.defaultPolicy = "error: " + String(error); }
        try { out.eval = String(eval("1+1")); } catch (error) { out.eval = "blocked: " + String(error); }
        try { const d = document.createElement("div"); d.innerHTML = "<b>x</b>"; out.innerHTML = d.innerHTML; } catch (error) { out.innerHTML = "blocked: " + String(error); }
        try { const s = document.createElement("script"); s.textContent = "window.__spikeInjected = 1"; document.head.append(s); out.script = window.__spikeInjected === 1 ? "ran" : "not ran"; s.remove(); } catch (error) { out.script = "blocked: " + String(error); }
        out.violations = window.__spikeViolations;
        return out;
      })())`);
      console.log("SPIKE shell-env " + String(shellEnv));

      // Q1: three frames: demo and other origins, plus demo on another partition.
      const demoLoaded = await app.evaluate(setupExpression("demo", "demo.apps.localhost", "/?q1write=1&q2=1", "persist:app-demo", tokenDemo, port));
      console.log("SPIKE q1-demo-loaded " + JSON.stringify(demoLoaded));
      assert.equal(demoLoaded, true, "the demo frame loaded");
      const wrote = await waitFor(async () => reportOf(await readSpike(app, "demo"), "q1-write").length >= 1, 15000);
      assert.equal(wrote, true, "the demo frame wrote its storage");
      const otherLoaded = await app.evaluate(setupExpression("other", "other.apps.localhost", "/?q1read=1", "persist:app-other", tokenOther, port));
      console.log("SPIKE q1-other-loaded " + JSON.stringify(otherLoaded));
      await waitFor(async () => reportOf(await readSpike(app, "other"), "q1-read").length >= 1, 10000);
      const demo = await readSpike(app, "demo");
      const other = await readSpike(app, "other");
      console.log("SPIKE q1-hosts " + JSON.stringify(received));
      console.log("SPIKE q1-demo " + JSON.stringify({ ready: reportOf(demo, "ready"), write: reportOf(demo, "q1-write"), read: reportOf(demo, "q1-read") }));
      console.log("SPIKE q1-other " + JSON.stringify({ ready: reportOf(other, "ready"), read: reportOf(other, "q1-read") }));

      // Q2: object and string request payloads cross from the main world; the token stays out.
      await waitFor(async () => reportOf(await readSpike(app, "demo"), "q2-spoofed").length >= 1, 15000);
      await delay(500);
      const q2 = await readSpike(app, "demo");
      const summaries = q2.requests.map((entry) => (entry as Record<string, unknown>)["summary"]);
      console.log("SPIKE q2-accepted " + JSON.stringify(q2.accepted));
      console.log("SPIKE q2-object-summary " + JSON.stringify(summaries[0]));
      console.log("SPIKE q2-string-summary " + JSON.stringify(summaries[1]));
      console.log("SPIKE q2-accepted-count " + JSON.stringify({ accepted: q2.accepted.length, messages: q2.messages.length }));
      console.log("SPIKE q2-spoof-lines " + JSON.stringify(q2.messages.filter((message) => message.includes("\"spoof\":true"))));
      const marker = await frameRun(app, "demo", "JSON.stringify({ token: typeof globalThis.__carlosToken, appInfo: typeof window.__appInfo })");
      console.log("SPIKE q2-executeScript-world " + JSON.stringify(marker));

      // Q1 (continued): partition isolation at one origin, checked sequentially because Chromium
      // refuses a second controlled frame on an origin already held by another (the load never
      // reaches the server; the frame only reports loadstart).
      await app.evaluate(removeExpression("demo"));
      const sameLoaded = await app.evaluate(setupExpression("same", "demo.apps.localhost", "/?q1read=1", "persist:app-demo", randomBytes(16).toString("hex"), port));
      await waitFor(async () => reportOf(await readSpike(app, "same"), "q1-read").length >= 1, 15000);
      await app.evaluate(removeExpression("same"));
      const freshLoaded = await app.evaluate(setupExpression("fresh", "demo.apps.localhost", "/?q1read=1", "persist:app-fresh", randomBytes(16).toString("hex"), port));
      await waitFor(async () => reportOf(await readSpike(app, "fresh"), "q1-read").length >= 1, 15000);
      console.log("SPIKE q1-partition " + JSON.stringify({
        sameLoaded: sameLoaded,
        freshLoaded: freshLoaded,
        samePartitionAgain: reportOf(await readSpike(app, "same"), "q1-read"),
        freshPartition: reportOf(await readSpike(app, "fresh"), "q1-read"),
      }));

      // Q3: 100 sequential requests, app -> shell -> app.
      const rtLoaded = await app.evaluate(setupExpression("rt", "rt.apps.localhost", "/?rt=1", "persist:app-rt", tokenRt, port));
      assert.equal(rtLoaded, true, "the round-trip frame loaded");
      const finished = await waitFor(async () => reportOf(await readSpike(app, "rt"), "roundtrip").length >= 1, 180000);
      assert.equal(finished, true, "the round trips finished");
      const roundtrip = reportOf(await readSpike(app, "rt"), "roundtrip")[0] as { count: number; samples: number[]; errors: string[] };
      const sorted = [...roundtrip.samples].sort((a, b) => a - b);
      const median = sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)] : null;
      const worst = sorted.length > 0 ? sorted[sorted.length - 1] : null;
      console.log("SPIKE q3-roundtrip " + JSON.stringify({ count: roundtrip.count, errors: roundtrip.errors, median: median, worst: worst, min: sorted[0] ?? null, all: roundtrip.samples }));

      // Q4: unrequested events, shell -> app, one a second.
      for (let i = 1; i <= 3; i += 1) {
        const detail = JSON.stringify({ name: "system.battery", value: i });
        await frameRun(app, "rt", `window.dispatchEvent(new CustomEvent("carlos-wire-event",{detail:${JSON.stringify(detail)}}))`);
        await delay(1000);
      }
      const gotEvents = await waitFor(async () => reportOf(await readSpike(app, "rt"), "event").length >= 3, 10000);
      console.log("SPIKE q4-events " + JSON.stringify({ got: gotEvents, values: reportOf(await readSpike(app, "rt"), "event") }));

      const violations = await app.evaluate("JSON.stringify(window.__spikeViolations)");
      console.log("SPIKE q5-violations " + String(violations));
      t.diagnostic("the spike ran; the SPIKE lines above are the evidence");
    } finally {
      app.quit();
      await delay(1000);
      if (app.child !== null && app.child.exitCode === null) app.child.kill("SIGKILL");
      page.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
