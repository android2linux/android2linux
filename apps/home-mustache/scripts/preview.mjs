/**
 * @file Makes the look's preview for Settings: serves the built bundle (, the shell's fonts at
 * /assets/fonts, as a tab would), opens it at a phone's size with the dev stand-in answering, waits
 * for the entry, and writes preview.png at half size (195 × 422) into the bundle.
 *
 *   node scripts/preview.mjs BUNDLE
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright";

const bundle = resolve(process.argv[2] ?? "bundle");
const fonts = resolve(new URL("../../../shell/app/public/assets/fonts", import.meta.url).pathname);
const icons = resolve(new URL("../../../shell/app/icons", import.meta.url).pathname);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".ttf": "font/ttf", ".json": "application/json" };

const server = createServer(async (request, response) => {
  const path = normalize(decodeURIComponent((request.url ?? "/").split("?")[0]));
  const file = path.startsWith("/assets/fonts/")
    ? join(fonts, path.slice("/assets/fonts/".length))
    : path.startsWith("/.carlos/icons/")
      ? join(icons, path.slice("/.carlos/icons/".length))
      : join(bundle, path === "/" ? "index.html" : path);
  try {
    const body = await readFile(file);
    response.writeHead(200, { "content-type": types[/** @type {keyof typeof types} */ (extname(file))] ?? "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", () => done(null)));
const address = server.address();
const port = typeof address === "object" && address !== null ? address.port : 0;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 0.5 });
await page.goto("http://127.0.0.1:" + String(port) + "/?music=0");
await page.waitForSelector(".mh.ready", { timeout: 10000 });
await page.waitForTimeout(600);
await page.screenshot({ path: join(bundle, "preview.png") });
await browser.close();
server.close();
console.log("preview: " + join(bundle, "preview.png"));
