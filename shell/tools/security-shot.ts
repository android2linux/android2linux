/**
 * @file Settings' Security page in the real shell page, headless, against a fake root runner:
 * it opens the page, sets a PIN, makes a recovery key and opens Powerwash's question, with a
 * screenshot after each in /tmp/security-shots. Run from shell/: `node tools/security-shot.ts`.
 */
import "../test/desktop-isolation.ts";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { hostname, release, tmpdir, uptime } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ChromiumApp } from "../src/app.ts";
import type { SecurityState } from "../contract.ts";
import { pageDir } from "./page.ts";
import { recordHandlers, serveDemoModels } from "./demo/serve-models.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const shell = join(here, "..");
const root = mkdtempSync(join(tmpdir(), "carlos-security-shot-"));
const launcher = join(root, "chromium-launch");
const outDir = "/tmp/security-shots";

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const waitFor = async (check: () => Promise<boolean>, ms: number): Promise<boolean> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return true;
    await delay(100);
  }
  return false;
};

// The runner, faked: a change is "working" for a second, then done.
let state: SecurityState = { encrypted: true, unlock: "tpm", recoveryKey: false, state: "idle", message: "" };
let key = "";
const work = (then: () => void): SecurityState => {
  state = { ...state, state: "working" };
  setTimeout(() => {
    then();
    state = { ...state, state: "idle" };
  }, 1000);
  return state;
};

const main = async (): Promise<void> => {
  mkdirSync(outDir, { recursive: true });
  const built = spawnSync("cc", ["-O2", "-o", launcher, new URL("../../pkgs/chromium-launch/launch.c", import.meta.url).pathname], { encoding: "utf8" });
  if (built.status !== 0) throw new Error("could not build chromium-launch: " + built.stderr);
  const app = new ChromiumApp({
    web: pageDir(),
    light: join(shell, "light", "packages", "light"),
    launcher,
    chromium: "/usr/bin/chromium",
    userDataDir: join(root, "profile"),
    flags: ["--headless=new", "--no-proxy-server", "--window-size=1920,1200"],
    iwa: true,
  });
  const text = (list: unknown[], i: number): string => String(list[i]);
  const handlers = recordHandlers(app);
  app.handle("systemInfo", () => Promise.resolve({ hostname: hostname(), uptime: uptime(), kernel: release() }));
  app.handle("gpuInfo", () => app.gpuInfo());
  app.handle("security", () => Promise.resolve(state));
  app.handle("setPin", (list) => Promise.resolve(work(() => {
    state = { ...state, unlock: text(list, 0).length > 0 ? "tpm+pin" : "tpm" };
  })));
  app.handle("createRecoveryKey", () => Promise.resolve(work(() => {
    key = "cbdefghi-jklnrtuv-cbdefghi-jklnrtuv-cbdefghi-jklnrtuv-cbdefghi-jklnrtuv";
    state = { ...state, recoveryKey: true };
  })));
  app.handle("takeRecoveryKey", () => {
    const taken = key;
    key = "";
    return Promise.resolve(taken);
  });
  app.handle("powerwash", () => Promise.resolve(true));

  let resolveReady: (() => void) | null = null;
  const ready = new Promise<void>((resolve) => {
    resolveReady = resolve;
  });
  app.onConnect = () => {
    if (resolveReady !== null) resolveReady();
  };
  await serveDemoModels(app, handlers);
  app.start();

  let failed = false;
  try {
    await Promise.race([ready, delay(120000).then(() => Promise.reject(new Error("the shell page never became ready")))]);
    const cdp = app.cdp;
    const sessionId = app.sessionId;
    if (cdp === null || sessionId === null) throw new Error("the page is not attached");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1200, deviceScaleFactor: 1, mobile: false }, sessionId);
    await waitFor(async () => (await app.evaluate("typeof window.__shell")) === "object", 30000);
    const capture = async (name: string): Promise<void> => {
      await delay(400);
      const result = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true }, sessionId);
      const data = result["data"];
      if (typeof data === "string") writeFileSync(join(outDir, name), Buffer.from(data, "base64"));
      process.stdout.write("wrote " + join(outDir, name) + "\n");
    };
    const click = (label: string): Promise<unknown> =>
      app.evaluate("(() => { const b = [...document.querySelectorAll('#windows button')].find((n) => n.textContent.trim() === " + JSON.stringify(label) + " || n.getAttribute('aria-label') === " + JSON.stringify(label) + "); if (!b) return false; b.click(); return true; })()");
    const shows = (words: string): Promise<boolean> =>
      waitFor(async () => String(await app.evaluate("document.querySelector('#windows').innerText")).includes(words), 8000);
    const type = (placeholder: string, value: string): Promise<unknown> =>
      app.evaluate("(() => { const i = document.querySelector('input[placeholder=" + JSON.stringify(placeholder) + "]'); i.value = " + JSON.stringify(value) + "; i.dispatchEvent(new Event('input')); })()");

    await app.evaluate("window.__shell.minimize('browser')");
    await app.evaluate("window.__shell.open('settings')");
    await delay(500);
    if (!(await click("Security"))) throw new Error("no Security page in the nav");
    if (!(await shows("This machine's TPM"))) throw new Error("the page never showed the TPM");
    await capture("1-security.png");

    await click("Set a PIN");
    await type("New PIN", "123456");
    await type("New PIN again", "123456");
    await capture("2-pin-form.png");
    await click("Save");
    if (!(await shows("your PIN"))) throw new Error("the PIN never showed as set");
    await capture("3-pin-set.png");

    await click("Make one");
    await type("Current PIN", "123456");
    await click("Make it");
    if (!(await shows("cbdefghi-jklnrtuv"))) throw new Error("the recovery key never showed");
    await capture("4-recovery-key.png");
    await click("Done");

    await click("Powerwash…");
    if (!(await shows("Erase everything and restart?"))) throw new Error("Powerwash never asked");
    await capture("5-powerwash.png");
    process.stdout.write("pass\n");
  } catch (error) {
    process.stdout.write("fail: " + (error instanceof Error ? error.message : String(error)) + "\n");
    failed = true;
  } finally {
    app.quit();
    rmSync(root, { recursive: true, force: true });
  }
  process.exit(failed ? 1 : 0);
};

void main();
