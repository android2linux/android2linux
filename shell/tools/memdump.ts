/**
 * @file Render the shell page to PNGs for a local visual check. It starts the real backend
 * headless, exactly as test/app.test.ts does, with fake Files data so it does not depend on the
 * Files implementation, then drives window.__shell over CDP and captures 1920x1200 screenshots.
 * Run from shell/: `node tools/shot.ts`.
 */
import "../test/desktop-isolation.ts";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { hostname, release, tmpdir, uptime } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ChromiumApp, str } from "../src/app.ts";
import type { Entry, Listing, Place, Storage } from "../contract.ts";
import { pageDir } from "./page.ts";
import { recordHandlers, serveDemoModels } from "./demo/serve-models.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const shell = join(here, "..");
const launcher = "/tmp/chromium-launch";
const outDir = "/tmp/flat-shots";

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const waitFor = async (check: () => Promise<boolean>, ms: number): Promise<boolean> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return true;
    await delay(100);
  }
  return false;
};

const parentOf = (path: string): string => {
  const at = path.lastIndexOf("/");
  return at < 0 ? "" : path.slice(0, at);
};

const childOf = (path: string): string => {
  const at = path.lastIndexOf("/");
  return at < 0 ? path : path.slice(at + 1);
};

const minutesAgo = (minutes: number): number => Date.now() - minutes * 60000;

const file = (name: string, size: number, type: string, minutes: number): Entry => ({
  name,
  kind: "file",
  size,
  modified: minutesAgo(minutes),
  type,
});

const folder = (name: string, minutes: number): Entry => ({
  name,
  kind: "folder",
  size: 0,
  modified: minutesAgo(minutes),
  type: "Folder",
});

const buildFakeFiles = (): {
  places: Place[];
  listings: Map<string, Listing>;
  storage: Storage;
  makeDir: (path: string) => Listing;
  rename: (path: string, name: string) => Listing;
  remove: (path: string) => Listing;
  listDir: (path: string) => Listing;
} => {
  const places: Place[] = [
    { id: "home", name: "Home", path: "" },
    { id: "downloads", name: "Downloads", path: "Downloads" },
    { id: "documents", name: "Documents", path: "Documents" },
    { id: "music", name: "Music", path: "Music" },
    { id: "pictures", name: "Pictures", path: "Pictures" },
  ];
  const downloads: Entry[] = [
    folder("images", 18 * 60 + 40),
    folder("papers", 10 * 1440 + 120),
    file("os-sealed-20261121.qcow2", 604 * 1024 * 1024, "Disk image", 42),
    file("nixpkgs-master.zip", 101 * 1024 * 1024, "ZIP archive", 56),
    file("light-0.3.0.tgz", 2.1 * 1024 * 1024, "Tar archive", 228),
    file("Invoice 2026-11.pdf", 184 * 1024, "PDF document", 1200),
    file("Screenshot 2026-11-21 at 10.44.png", 1.7 * 1024 * 1024, "PNG image", 236),
    file("Weightless.flac", 48 * 1024 * 1024, "FLAC audio", 2 * 1440 + 260),
    file("notes.md", 6 * 1024, "Markdown", 3 * 1440 + 300),
    file("chromium-policies.json", 2 * 1024, "JSON", 4 * 1440 + 420),
    file("ubuntu-26.04-desktop-arm64.iso", 5.8 * 1024 * 1024 * 1024, "Disk image", 6 * 1440 + 600),
    file("talk-slides.pdf", 3.2 * 1024 * 1024, "PDF document", 8 * 1440 + 660),
  ];
  const listings = new Map<string, Listing>();
  listings.set("Downloads", { path: "Downloads", entries: downloads });
  listings.set("", {
    path: "",
    entries: [
      folder("Downloads", 42),
      folder("Documents", 900),
      folder("Music", 1400),
      folder("Pictures", 1600),
      file("notes.md", 6 * 1024, "Markdown", 3 * 1440),
    ],
  });
  listings.set("Documents", {
    path: "Documents",
    entries: [
      file("Invoice 2026-11.pdf", 184 * 1024, "PDF document", 1200),
      file("talk-slides.pdf", 3.2 * 1024 * 1024, "PDF document", 8 * 1440),
    ],
  });
  listings.set("Music", { path: "Music", entries: [file("Weightless.flac", 48 * 1024 * 1024, "FLAC audio", 2 * 1440)] });
  listings.set("Pictures", { path: "Pictures", entries: [file("Screenshot 2026-11-21 at 10.44.png", 1.7 * 1024 * 1024, "PNG image", 236)] });

  const listDir = (path: string): Listing => {
    const listing = listings.get(path);
    if (listing === undefined) throw new Error("no such folder");
    return listing;
  };
  const makeDir = (path: string): Listing => {
    const parent = parentOf(path);
    const listing = listDir(parent);
    if (!listing.entries.some((entry) => entry.name === childOf(path))) listing.entries.push(folder(childOf(path), 0));
    listings.set(path, { path, entries: [] });
    return listing;
  };
  const rename = (path: string, name: string): Listing => {
    const parent = parentOf(path);
    const listing = listDir(parent);
    const entry = listing.entries.find((item) => item.name === childOf(path));
    if (entry !== undefined) entry.name = name;
    return listing;
  };
  const remove = (path: string): Listing => {
    const parent = parentOf(path);
    const listing = listDir(parent);
    listing.entries = listing.entries.filter((item) => item.name !== childOf(path));
    listings.delete(path);
    return listing;
  };

  return { places, listings, storage: { total: 30 * 1024 * 1024 * 1024, free: 22.6 * 1024 * 1024 * 1024 }, makeDir, rename, remove, listDir };
};

const pageHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>NixOS/nixpkgs</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #ffffff; color: #1f2328; font: 14px/1.5 "Noto Sans", sans-serif; }
  .top { display: flex; align-items: center; gap: 22px; height: 60px; padding: 0 30px; background: #24292f; color: #fff; font-size: 14px; }
  .top .mark { width: 30px; height: 30px; border-radius: 50%; background: #fff; color: #24292f; display: grid; place-items: center; font-weight: 700; }
  .repo { display: flex; align-items: center; gap: 10px; padding: 22px 34px; font-size: 20px; }
  .repo .owner { color: #0969da; }
  .repo .slash { color: #8c959f; }
  .repo .name { font-weight: 600; }
  .repo .tag { margin-left: 8px; padding: 1px 8px; border-radius: 20px; border: 1px solid #d0d7de; color: #57606a; font-size: 12px; font-weight: 400; }
  .tabs { display: flex; gap: 28px; padding: 0 34px; border-bottom: 1px solid #d0d7de; color: #57606a; }
  .tabs .on { padding: 10px 0; color: #24292f; border-bottom: 2px solid #fd8c73; font-weight: 600; }
  .tabs span { padding: 10px 0; }
  .main { display: grid; grid-template-columns: 1fr 290px; gap: 34px; padding: 24px 34px 60px; }
  .bar { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; }
  .btn { padding: 5px 12px; border: 1px solid #d0d7de; border-radius: 6px; background: #f6f8fa; font-size: 13px; }
  .btn.green { background: #2da44e; border-color: #2da44e; color: #fff; }
  .commit { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border: 1px solid #d0d7de; border-radius: 6px; background: #f6f8fa; margin-bottom: 16px; font-size: 13px; color: #57606a; }
  .files { border: 1px solid #d0d7de; border-radius: 6px; overflow: hidden; }
  .frow { display: grid; grid-template-columns: 1fr 260px 110px; gap: 12px; padding: 10px 16px; font-size: 13px; border-top: 1px solid #eaeef2; }
  .frow:first-child { border-top: 0; }
  .frow .n { color: #0969da; }
  .frow .m { color: #57606a; }
  .side h3 { margin: 0 0 10px; font-size: 15px; }
  .side p { margin: 0 0 14px; color: #57606a; font-size: 13px; }
  .pill { display: inline-block; margin: 0 6px 6px 0; padding: 2px 9px; border-radius: 20px; background: #ddf4ff; color: #0969da; font-size: 12px; }
</style></head>
<body>
  <div class="top"><span class="mark">N</span><span>Products</span><span>Developers</span><span>Businesses</span><span>Resources</span><span>Pricing</span></div>
  <div class="repo"><span class="owner">NixOS</span><span class="slash">/</span><span class="name">nixpkgs</span><span class="tag">Public</span></div>
  <div class="tabs"><span class="on">Code</span><span>Issues 5k+</span><span>Pull requests 5k+</span><span>Actions</span><span>Projects</span><span>Wiki</span><span>Security</span><span>Insights</span></div>
  <div class="main">
    <div>
      <div class="bar"><span class="btn">master</span><span class="btn">303 Branches</span><span class="btn">81 Tags</span><span style="flex:1"></span><span class="btn green">Code</span></div>
      <div class="commit"><b>adamcstephens</b> squeuezlite: 2.0.0.1612 -&gt; 2.0.0.1613 (#591052) &nbsp;·&nbsp; 43dc5dc · 18 minutes ago &nbsp;·&nbsp; 1,125,833 Commits</div>
      <div class="files">
        <div class="frow"><span class="n">.devcontainer</span><span class="m">.devcontainer: update devcontainer image version to 5-li...</span><span class="m">8 months ago</span></div>
        <div class="frow"><span class="n">.github</span><span class="m">.github: Bump korthout/backport-action from 4.7.1 to 5.0...</span><span class="m">2 hours ago</span></div>
        <div class="frow"><span class="n">ci</span><span class="m">ci/OWNERS: add Brave browser maintainers to Brave pac...</span><span class="m">yesterday</span></div>
        <div class="frow"><span class="n">doc</span><span class="m">doc: correct Swift documentation on using macro plugins...</span><span class="m">13 hours ago</span></div>
        <div class="frow"><span class="n">lib</span><span class="m">lib.licenses: add typ0</span><span class="m">2 days ago</span></div>
        <div class="frow"><span class="n">maintainers</span><span class="m">never-idle: init at 0.2.4 (#590786)</span><span class="m">3 hours ago</span></div>
        <div class="frow"><span class="n">modules</span><span class="m">lib/services: make the portable service module self-contai...</span><span class="m">3 months ago</span></div>
        <div class="frow"><span class="n">nixos</span><span class="m">wyoming-piper: 2.5.2 -&gt; 2.5.4; wyoming-faster-whisper: 3....</span><span class="m">1 hour ago</span></div>
        <div class="frow"><span class="n">pkgs</span><span class="m">squeuezlite: 2.0.0.1612 -&gt; 2.0.0.1613 (#591052)</span><span class="m">18 minutes ago</span></div>
        <div class="frow"><span class="n">.editorconfig</span><span class="m">fetchGit: fix single-file torrents (#497402)</span><span class="m">3 months ago</span></div>
      </div>
    </div>
    <aside class="side">
      <h3>About</h3>
      <p>Nix Packages collection &amp; NixOS</p>
      <div><span class="pill">hacktoberfest</span><span class="pill">linux</span><span class="pill">nix</span><span class="pill">nixos</span></div>
      <h3 style="margin-top:22px">Releases</h3>
      <p>81 tags</p>
      <h3>Contributors</h3>
      <p>11,007</p>
    </aside>
  </div>
</body></html>`;

const main = async (): Promise<void> => {
  mkdirSync(outDir, { recursive: true });
  const built = spawnSync("cc", ["-O2", "-o", launcher, new URL("../../pkgs/chromium-launch/launch.c", import.meta.url).pathname], { encoding: "utf8" });
  if (built.status !== 0) throw new Error("could not build chromium-launch: " + built.stderr);

  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(pageHtml);
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("the page server did not bind");
  const pageUrl = "http://127.0.0.1:" + String(address.port) + "/page";

  const root = mkdtempSync(join(tmpdir(), "carlos-shell-shot-"));
  const userDataDir = join(root, "profile");
  const fake = buildFakeFiles();
  const app = new ChromiumApp({
    web: pageDir(),
    light: join(shell, "light", "packages", "light"),
    launcher,
    chromium: "/usr/bin/chromium",
    userDataDir,
    flags: ["--headless=new", "--window-size=1920,1200"],
    iwa: true,
  });
  const handlers = recordHandlers(app);
  app.handle("systemInfo", () => Promise.resolve({ hostname: hostname(), uptime: uptime(), kernel: release() }));
  app.handle("gpuInfo", () => app.gpuInfo());
  app.handle("places", () => Promise.resolve(fake.places));
  app.handle("listDir", (args: unknown[]) => {
    try {
      return Promise.resolve(fake.listDir(str(args, 0)));
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
  app.handle("makeDir", (args: unknown[]) => {
    try {
      return Promise.resolve(fake.makeDir(str(args, 0)));
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
  app.handle("rename", (args: unknown[]) => {
    try {
      return Promise.resolve(fake.rename(str(args, 0), str(args, 1)));
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
  app.handle("remove", (args: unknown[]) => {
    try {
      return Promise.resolve(fake.remove(str(args, 0)));
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
  app.handle("storage", () => Promise.resolve(fake.storage));

  let resolveReady: (() => void) | null = null;
  const ready = new Promise<void>((resolve) => {
    resolveReady = resolve;
  });
  app.onConnect = () => {
    if (resolveReady !== null) resolveReady();
  };
  await serveDemoModels(app, handlers);
  app.start();

  try {
    await Promise.race([ready, delay(120000).then(() => Promise.reject(new Error("the shell page never became ready")))]);
    const cdp = app.cdp;
    const sessionId = app.sessionId;
    if (cdp === null || sessionId === null) throw new Error("the page is not attached");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1200, deviceScaleFactor: 1, mobile: false }, sessionId);

    const browserUp = await waitFor(async () => (await app.evaluate("typeof window.__browser")) === "object", 30000);
    if (!browserUp) throw new Error("the browser app never came up");
    await app.evaluate("window.__browser.openTab(" + JSON.stringify(pageUrl + "?tab=0") + ")");
    await delay(8000);
    // The compositor's layers, with their size and why each is its own layer.
    let layers: Record<string, unknown>[] = [];
    cdp.on("LayerTree.layerTreeDidChange", (params, sid) => {
      if (sid === sessionId && Array.isArray(params["layers"])) layers = params["layers"] as Record<string, unknown>[];
    });
    await cdp.send("LayerTree.enable", {}, sessionId);
    await delay(1500);
    if (layers.length === 0) {
      // No event yet: a snapshot of the tree comes with the next frame; force one.
      await app.evaluate("document.body.style.outlineColor = 'transparent'");
      await delay(1500);
    }
    process.stdout.write("layers " + String(layers.length) + "\n");
    for (const layer of layers) {
      const w = Number(layer["width"]), h = Number(layer["height"]);
      if (w * h < 20000) continue;
      let reasons = "";
      try {
        const r = await cdp.send("LayerTree.compositingReasons", { layerId: layer["layerId"] }, sessionId);
        reasons = JSON.stringify(r["compositingReasonIds"] ?? r["compositingReasons"] ?? []);
      } catch (error) { reasons = String(error); }
      process.stdout.write("layer " + String(w) + "x" + String(h) + " node " + String(layer["backendNodeId"] ?? "-") + " " + reasons + "\n");
      if (typeof layer["backendNodeId"] === "number") {
        try {
          const d = await cdp.send("DOM.describeNode", { backendNodeId: layer["backendNodeId"] }, sessionId);
          const n = (d["node"] ?? {}) as Record<string, unknown>;
          process.stdout.write("      = <" + String(n["localName"]) + "> " + JSON.stringify(n["attributes"] ?? []).slice(0, 120) + "\n");
        } catch { /* not a node */ }
      }
    }
    const events: Record<string, unknown>[] = [];
    let complete: (() => void) | null = null;
    const done = new Promise<void>((resolve) => { complete = resolve; });
    cdp.on("Tracing.dataCollected", (params) => {
      const value = params["value"];
      if (Array.isArray(value)) for (const e of value) events.push(e as Record<string, unknown>);
    });
    cdp.on("Tracing.tracingComplete", () => { if (complete !== null) complete(); });
    await cdp.send("Tracing.start", { traceConfig: { includedCategories: ["disabled-by-default-memory-infra"], recordMode: "recordAsMuchAsPossible", memoryDumpConfig: { triggers: [] } }, transferMode: "ReportEvents" });
    await cdp.send("Tracing.requestMemoryDump", { deterministic: true, levelOfDetail: "detailed" });
    await cdp.send("Tracing.end", {});
    await Promise.race([done, delay(20000)]);
    // Names and labels per process, then each process's top-level allocators.
    const names = new Map<number, string>();
    for (const e of events) {
      if (e["ph"] !== "M") continue;
      const pid = Number(e["pid"]);
      const args = (e["args"] ?? {}) as Record<string, unknown>;
      if (e["name"] === "process_name") names.set(pid, String(args["name"] ?? "") + (names.get(pid) ?? ""));
      if (e["name"] === "process_labels") names.set(pid, (names.get(pid) ?? "") + " [" + String(args["labels"] ?? "") + "]");
    }
    const mib = (attr: unknown): number => {
      const a = attr as Record<string, unknown> | undefined;
      if (!a || typeof a["value"] !== "string") return 0;
      return parseInt(a["value"] as string, 16) / 1048576;
    };
    for (const e of events) {
      if (e["ph"] !== "v") continue;
      const pid = Number(e["pid"]);
      const dumps = (((e["args"] ?? {}) as Record<string, unknown>)["dumps"] ?? {}) as Record<string, unknown>;
      const allocators = (dumps["allocators"] ?? {}) as Record<string, Record<string, unknown>>;
      const top: [string, number][] = [];
      for (const [name, entry] of Object.entries(allocators)) {
        if (name.includes("/")) continue;
        const attrs = (entry["attrs"] ?? {}) as Record<string, unknown>;
        const size = mib(attrs["size"]);
        if (size >= 0.5) top.push([name, Math.round(size * 10) / 10]);
      }
      top.sort((a, b) => b[1] - a[1]);
      const totals = (dumps["process_totals"] ?? {}) as Record<string, unknown>;
      process.stdout.write("pid " + String(pid) + " " + (names.get(pid) ?? "?") + " resident " + mib(totals["resident_set_bytes"]).toFixed(0) + " MiB\n   " + top.slice(0, 10).map(([n, v]) => n + " " + String(v)).join(", ") + "\n");
    }
  } finally {
    app.quit();
    await delay(1200);
    if (app.child !== null && app.child.exitCode === null) app.child.kill("SIGKILL");
    server.close();
    rmSync(root, { recursive: true, force: true });
  }
};

main().catch((error: unknown) => {
  process.stderr.write("memdump: " + (error instanceof Error ? error.stack ?? error.message : String(error)) + "\n");
  process.exitCode = 1;
});
