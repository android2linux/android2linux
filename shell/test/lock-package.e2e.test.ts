/**
 * @file End to end: the Mustache lock screen as carlOS ships it, a system package served on its own
 * origin, hosted by the shell's lock in a controlled frame and talking over the content script's
 * channel. The shell locks; the package must be the one shown (it called lock.shown, so the shell's
 * fallback never appears), and its controlled frame must be on its origin. Read from the shell page
 * and Target.getTargets only, never by evaluating code inside the package.
 */
import { defineApp } from "@lightstart/app";
import { openServedStore } from "@lightstart/app/serve";
import { models } from "@carlos/models/index.ts";
import { stores } from "@carlos/models/stores.ts";
import "./desktop-isolation.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";
import { ChromiumApp } from "../src/app.ts";
import { setLightApps } from "../src/iwa.ts";
import { Store, storeService } from "../src/store.ts";
import { ServiceHost } from "../host/host.ts";
import { pageDir } from "../tools/page.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const web = pageDir();
const launcher = "/tmp/chromium-launch-lock-package";
const mustache = join(here, "..", "..", "apps", "lock-mustache");

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const waitFor = async (check: () => Promise<boolean>, ms: number): Promise<boolean> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return true;
    await delay(100);
  }
  return false;
};

/** The system folder as the carlos package lays it out: the record, `current`, and the version's files. */
const systemFolder = (root: string): string => {
  const record = JSON.parse(readFileSync(join(mustache, "app.json"), "utf8")) as Record<string, unknown>;
  const version = String(record["version"]);
  const folder = join(root, "system", "lock-mustache");
  mkdirSync(join(folder, version), { recursive: true });
  cpSync(join(mustache, "bundle"), join(folder, version), { recursive: true });
  writeFileSync(join(folder, "current"), version + "\n");
  writeFileSync(join(folder, "app.json"), JSON.stringify(record));
  return join(root, "system");
};

const lockTarget = async (app: ChromiumApp, origin: string): Promise<string | null> => {
  const cdp = app.cdp;
  if (cdp === null) return null;
  const listed = await cdp.send("Target.getTargets");
  const infos = Array.isArray(listed["targetInfos"]) ? (listed["targetInfos"] as unknown[]) : [];
  for (const entry of infos) {
    if (typeof entry !== "object" || entry === null) continue;
    const url = Reflect.get(entry, "url");
    if (typeof url === "string" && url.startsWith(origin)) return url;
  }
  return null;
};

describe("a lock screen package end to end", () => {
  before(() => {
    const built = spawnSync("cc", ["-O2", "-o", launcher, new URL("../../pkgs/chromium-launch/launch.c", import.meta.url).pathname], { encoding: "utf8" });
    assert.equal(built.status, 0, built.stderr);
  });

  after(() => {
    rmSync(launcher, { force: true });
  });

  it("shows Mustache from the system folder on its own origin, not the fallback", { timeout: 180000 }, async (t) => {
    const root = mkdtempSync(join(tmpdir(), "carlos-lock-package-"));
    const system = systemFolder(root);
    const app = new ChromiumApp({
      web,
      light: join(here, "..", "light", "packages", "light"),
      launcher,
      chromium: "/usr/bin/chromium",
      userDataDir: join(root, "profile"),
      flags: ["--headless=new", "--no-proxy-server"],
      iwa: true,
    });
    const logs: string[] = [];
    app.onLog = (level, text) => logs.push(level + " " + text);
    app.handle("systemInfo", () => Promise.resolve({ hostname: "lock-package", uptime: 0, kernel: "test" }));
    await openServedStore({ app: defineApp({ name: "lock-package-test", host: "web", stores }), models, memoryOnly: true });
    const store = new Store({ dir: join(root, "state"), cache: join(root, "catalogue.json"), systemDir: system });
    await store.open();
    new ServiceHost([storeService(store)]).register(app);
    setLightApps({ dir: join(root, "state"), systemDir: system, installed: (id) => store.isLightApp(id) });
    let ready: () => void = () => undefined;
    const connected = new Promise<void>((resolve) => {
      ready = resolve;
    });
    app.onConnect = () => ready();
    app.start();
    try {
      await connected;
      const port = await (async () => {
        for (let i = 0; i < 300; i += 1) {
          const server = app.iwaServer;
          if (server !== null && server.port > 0) return server.port;
          await delay(50);
        }
        return 0;
      })();
      assert.ok(port > 0, "the loopback server listens");
      store.port = port;
      const origin = "http://lock-mustache.apps.localhost:" + String(port) + "/";
      assert.equal(store.appOrigin("lock-mustache"), origin, "the system package is served on its origin");
      assert.deepEqual(store.lockLooks().map((look) => look.id), ["lock-mustache"], "the lock screens are the system one");

      const hooks = await waitFor(async () => (await app.evaluate("typeof window.__shell === 'object'")) === true, 20000);
      assert.equal(hooks, true, "the automation hooks are up");
      await app.evaluate("window.__shell.lock()");
      const framed = await waitFor(async () => (await lockTarget(app, origin)) !== null, 20000);
      assert.equal(framed, true, "the lock's controlled frame is on " + origin);
      await delay(4000);
      const state = await app.evaluate(`(() => ({
        locked: document.body.classList.contains("locked"),
        frame: document.querySelector("#lock controlledframe") !== null,
        fallback: document.querySelector("#lock carlos-lock-fallback") !== null,
      }))()`);
      t.diagnostic("lock state: " + JSON.stringify(state));
      t.diagnostic("page logs: " + (logs.length > 0 ? logs.slice(-12).join("; ") : "none"));
      assert.deepEqual(state, { locked: true, frame: true, fallback: false }, "the package is shown, past the 3 s the fallback waits");
    } finally {
      setLightApps(null);
      app.quit();
      await delay(1000);
      if (app.child !== null && app.child.exitCode === null) app.child.kill("SIGKILL");
      rmSync(root, { recursive: true, force: true });
    }
  });
});
