import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { request as httpRequest, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { createIwaServer, type IwaServer, type LightApps } from "../src/iwa.ts";

interface Answer {
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

const answer = (port: number, host: string, path: string, method = "GET"): Promise<Answer> =>
  new Promise((resolve, reject) => {
    const req = httpRequest({ host: "127.0.0.1", port, path, method, headers: { host } }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.end();
  });

const start = (web: string, light: string, apps: LightApps): Promise<IwaServer> =>
  new Promise((resolve) => {
    createIwaServer(web, light, 0, resolve, undefined, undefined, apps);
  });

describe("the loopback server's Light app origins", () => {
  let root: string;
  let web: string;
  let light: string;
  let state: string;
  let server: IwaServer;

  before(async () => {
    root = mkdtempSync(join(tmpdir(), "carlos-iwa-"));
    web = join(root, "web");
    light = join(root, "light");
    state = join(root, "state");
    mkdirSync(web, { recursive: true });
    mkdirSync(light, { recursive: true });
    writeFileSync(join(web, "index.html"), "<h1>the shell</h1>");

    const app = join(state, "apps", "demo");
    mkdirSync(join(app, "1.0.0", "assets"), { recursive: true });
    writeFileSync(join(app, "current"), "1.0.0");
    writeFileSync(join(app, "1.0.0", "index.html"), "<h1>demo</h1>");
    writeFileSync(join(app, "1.0.0", "assets", "app.js"), "console.log('demo');");
    writeFileSync(join(app, "1.0.0", "assets", "logo.png"), Buffer.from([0, 1, 2, 255]));

    const gone = join(state, "apps", "gone");
    mkdirSync(gone, { recursive: true });

    server = await start(web, light, {
      dir: state,
      installed: (id) => id === "demo",
    });
  });

  after(async () => {
    server.close();
    if (server.node !== null) await server.node.close();
    rmSync(root, { recursive: true, force: true });
  });

  it("serves index.html at / from the app's origin", async () => {
    const got = await answer(server.port, "demo.apps.localhost:" + String(server.port), "/");
    assert.equal(got.status, 200);
    assert.equal(got.body.toString("utf8"), "<h1>demo</h1>");
    assert.equal(got.headers["content-type"], "text/html; charset=utf-8");
    assert.equal(got.headers["cache-control"], "no-cache");
    assert.equal(got.headers["x-content-type-options"], "nosniff");
  });

  it("serves a nested file with its type", async () => {
    const script = await answer(server.port, "demo.apps.localhost:" + String(server.port), "/assets/app.js");
    assert.equal(script.status, 200);
    assert.equal(script.body.toString("utf8"), "console.log('demo');");
    assert.equal(script.headers["content-type"], "text/javascript; charset=utf-8");

    const logo = await answer(server.port, "demo.apps.localhost:" + String(server.port), "/assets/logo.png");
    assert.equal(logo.status, 200);
    assert.deepEqual(logo.body, Buffer.from([0, 1, 2, 255]));
    assert.equal(logo.headers["content-type"], "image/png");
  });

  it("answers index.html for a route with no file and no extension", async () => {
    const got = await answer(server.port, "demo.apps.localhost:" + String(server.port), "/notes/3");
    assert.equal(got.status, 200);
    assert.equal(got.body.toString("utf8"), "<h1>demo</h1>");
  });

  it("answers HEAD with the headers and no body", async () => {
    const got = await answer(server.port, "demo.apps.localhost:" + String(server.port), "/", "HEAD");
    assert.equal(got.status, 200);
    assert.equal(got.headers["content-type"], "text/html; charset=utf-8");
    assert.equal(got.body.length, 0);
  });

  it("answers 404 for a missing file with an extension", async () => {
    const got = await answer(server.port, "demo.apps.localhost:" + String(server.port), "/missing.png");
    assert.equal(got.status, 404);
  });

  it("refuses a parent path and its encoded form", async () => {
    const plain = await answer(server.port, "demo.apps.localhost:" + String(server.port), "/../../etc/passwd");
    assert.equal(plain.status, 404);
    const encoded = await answer(
      server.port,
      "demo.apps.localhost:" + String(server.port),
      "/%2e%2e/%2e%2e/etc/passwd",
    );
    assert.equal(encoded.status, 404);
  });

  it("refuses a symlink that leaves the app's folder", async () => {
    const link = join(state, "apps", "demo", "1.0.0", "escape.txt");
    symlinkSync("/etc/passwd", link);
    const got = await answer(server.port, "demo.apps.localhost:" + String(server.port), "/escape.txt");
    assert.equal(got.status, 404);
  });

  it("refuses an uninstalled id's host and a random host", async () => {
    const gone = await answer(server.port, "gone.apps.localhost:" + String(server.port), "/");
    assert.equal(gone.status, 404);
    const random = await answer(server.port, "random.example:" + String(server.port), "/");
    assert.equal(random.status, 404);
  });

  it("keeps the shell's own / on Host 127.0.0.1", async () => {
    const got = await answer(server.port, "127.0.0.1:" + String(server.port), "/");
    assert.equal(got.status, 200);
    assert.equal(got.body.toString("utf8"), "<h1>the shell</h1>");
  });

  it("keeps the shell's own routes off an app's host", async () => {
    const got = await answer(
      server.port,
      "demo.apps.localhost:" + String(server.port),
      "/.well-known/manifest.webmanifest",
    );
    assert.equal(got.status, 404);
  });

});
