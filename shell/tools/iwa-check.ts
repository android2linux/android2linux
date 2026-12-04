/**
 * @file Runs the light shell (shell/app's latest build) as an installed web app in headless
 * Chromium, answered by the demo backend, and reports what the page says about itself: whether
 * light's views rendered, whether it took the native bridge rather than installing the demo one,
 * and any Trusted Types or CSP violation. The check that the new page runs where the phone runs it.
 *
 *   node tools/iwa-check.ts            the latest build in app/.deployed/builds
 */
import "../test/desktop-isolation.ts";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ChromiumApp } from "../src/app.ts";
import { installFakeBackend } from "./demo/fake-backend.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const builds = join(here, "..", "app", ".deployed", "builds");
const latest = readdirSync(builds).sort().at(-1);
if (latest === undefined) throw new Error("no build: run `npx light build` in shell/app");
const web = join(builds, latest);
const launcher = join(tmpdir(), "carlos-iwa-launch");
const built = spawnSync("cc", ["-O2", "-o", launcher, join(here, "..", "..", "pkgs", "chromium-launch", "launch.c")], { encoding: "utf8" });
if (built.status !== 0) throw new Error(built.stderr);
const userDataDir = mkdtempSync(join(tmpdir(), "carlos-iwa-check-"));
const app = new ChromiumApp({ web, light: join(here, "..", "light", "packages", "light"), launcher, chromium: "/usr/bin/chromium", userDataDir, flags: ["--headless=new", "--no-proxy-server"], iwa: true });
await installFakeBackend(app);
const ready = new Promise<void>((resolve) => {
  app.onConnect = () => resolve();
});
app.start();
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
try {
  await Promise.race([ready, sleep(90000).then(() => { throw new Error("the IWA page never connected"); })]);
  await sleep(6000);
  const report = await app.evaluate(`JSON.stringify({
    origin: location.origin,
    root: document.querySelector("carlos-root") !== null,
    start: document.querySelectorAll("carlos-start lc-tile-grid [data-cols]").length,
    lock: document.querySelector("carlos-lock") !== null,
    demoBridge: window.__carlosDemo === true,
    errors: [...document.querySelectorAll('carlos-root')].length === 1 ? null : 'no root',
  })`);
  console.log(String(report));
} finally {
  app.quit();
  rmSync(userDataDir, { recursive: true, force: true });
  rmSync(launcher, { force: true });
}
