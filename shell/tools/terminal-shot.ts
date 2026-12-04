/**
 * @file The Terminal against a real agent, without an image: builds pkgs/devvm-agent with cc, runs
 * it on a temporary Unix socket (a shell of this machine), starts the shell page headless with the
 * real Terminals relay pointed at it, opens Terminal, types a command and checks what the
 * terminal shows. Writes /tmp/terminal-shot.png. Run from shell/: `node tools/terminal-shot.ts`.
 */
import "../test/desktop-isolation.ts";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { hostname, release, tmpdir, uptime } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ChromiumApp } from "../src/app.ts";
import { Terminals } from "../src/terminal.ts";
import { pageDir } from "./page.ts";
import { recordHandlers, serveDemoModels } from "./demo/serve-models.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const shell = join(here, "..");
const root = mkdtempSync(join(tmpdir(), "carlos-terminal-shot-"));
const launcher = join(root, "chromium-launch");
const agentBin = join(root, "agent");
const socket = join(root, "agent.sock");

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const waitFor = async (check: () => Promise<boolean>, ms: number): Promise<boolean> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return true;
    await delay(100);
  }
  return false;
};

const build = (out: string, source: string, extra: string[]): void => {
  const built = spawnSync("cc", ["-O2", "-o", out, new URL(source, import.meta.url).pathname, ...extra], { encoding: "utf8" });
  if (built.status !== 0) throw new Error("could not build " + source + ": " + built.stderr);
};

const main = async (): Promise<void> => {
  build(launcher, "../../pkgs/chromium-launch/launch.c", []);
  build(agentBin, "../../pkgs/devvm-agent/agent.c", ["-lutil"]);
  const agent = spawn(agentBin, ["--unix", socket, "--shell", "/bin/sh"], { stdio: "inherit" });
  await waitFor(() => Promise.resolve(existsSync(socket)), 5000);

  const app = new ChromiumApp({
    web: pageDir(),
    light: join(shell, "light", "packages", "light"),
    launcher,
    chromium: "/usr/bin/chromium",
    userDataDir: join(root, "profile"),
    flags: ["--headless=new", "--window-size=1920,1200"],
    iwa: true,
  });
  const terminals = new Terminals({ vsockPath: join(root, "none"), unixPath: socket, emit: (value) => app.emit("terminal", value) });
  const num = (list: unknown[], i: number): number => Number(list[i]);
  const text = (list: unknown[], i: number): string => String(list[i]);
  const handlers = recordHandlers(app);
  app.handle("systemInfo", () => Promise.resolve({ hostname: hostname(), uptime: uptime(), kernel: release() }));
  app.handle("gpuInfo", () => app.gpuInfo());
  app.handle("terminalStatus", () => Promise.resolve().then(() => terminals.status()));
  app.handle("terminalOpen", (list) => terminals.open(num(list, 0), num(list, 1)));
  app.handle("terminalWrite", (list) => Promise.resolve().then(() => terminals.write(text(list, 0), text(list, 1))));
  app.handle("terminalResize", (list) => Promise.resolve().then(() => terminals.resize(text(list, 0), num(list, 1), num(list, 2))));
  app.handle("terminalClose", (list) => Promise.resolve().then(() => terminals.close(text(list, 0))));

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
    await app.evaluate("window.__shell.minimize('browser')");
    await app.evaluate("window.__shell.open('terminal')");
    const rows = "(() => { const r = document.querySelector('.terminal-app .xterm-rows'); return r ? r.innerText : ''; })()";
    const prompt = await waitFor(async () => String(await app.evaluate(rows)).trim().length > 0, 10000);
    if (!prompt) throw new Error("the terminal showed nothing: " + String(await app.evaluate("document.querySelector('.terminal-app')?.innerText ?? 'no window'")));
    await cdp.send("Input.insertText", { text: "echo carlos-$((40+2)); stty size" }, sessionId);
    await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" }, sessionId);
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }, sessionId);
    const shown = await waitFor(async () => String(await app.evaluate(rows)).includes("carlos-42"), 10000);
    await delay(300);
    const result = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true }, sessionId);
    const data = result["data"];
    if (typeof data === "string") writeFileSync("/tmp/terminal-shot.png", Buffer.from(data, "base64"));
    const screen = String(await app.evaluate(rows));
    process.stdout.write(screen.split("\n").filter((line) => line.trim().length > 0).slice(-4).join("\n") + "\n");
    process.stdout.write((shown ? "pass" : "fail") + ": the command's output " + (shown ? "shows" : "never showed") + "; /tmp/terminal-shot.png\n");
    failed = !shown;
  } catch (error) {
    process.stdout.write("fail: " + (error instanceof Error ? error.message : String(error)) + "\n");
    failed = true;
  } finally {
    await app.quit();
    agent.kill();
    rmSync(root, { recursive: true, force: true });
  }
  process.exit(failed ? 1 : 0);
};

void main();
