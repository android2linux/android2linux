// Renders every mockup to renders/<name>.png at the screen's size, with Playwright's Chromium
// (light's dependency). `node render.mjs` renders them all; `node render.mjs files music` some.
const { chromium } = await import(new URL("../../light/node_modules/playwright/index.mjs", import.meta.url).href);
import { readdirSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const wanted = process.argv.slice(2);
const pages = readdirSync(here)
  .filter((name) => name.endsWith(".html") && name !== "index.html")
  .map((name) => name.slice(0, -5))
  .filter((name) => wanted.length === 0 || wanted.includes(name))
  // Wallpapers first: the other screens use them, from assets/.
  .sort((a, b) => Number(b.startsWith("wallpaper")) - Number(a.startsWith("wallpaper")));
mkdirSync(join(here, "renders"), { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1200 }, deviceScaleFactor: 1 });
for (const name of pages) {
  // A page may name its own size (the phone's wallpaper is portrait): <body data-w data-h>.
  await page.setViewportSize({ width: 1920, height: 1200 });
  await page.goto("file://" + join(here, name + ".html"), { waitUntil: "load" });
  const size = await page.evaluate(() => ({ w: Number(document.body.dataset.w), h: Number(document.body.dataset.h) }));
  if (size.w && size.h) await page.setViewportSize({ width: size.w, height: size.h });
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(here, "renders", name + ".png") });
  if (name.startsWith("wallpaper")) await page.screenshot({ path: join(here, "assets", name + ".png") });
  console.log("renders/" + name + ".png");
}
await browser.close();
