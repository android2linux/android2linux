/**
 * @file The social card (public/social.png, 1280 x 640): the picture a link to trycarlos.dev or to the
 * GitHub repository shows. The mustache, the wordmark with its Experimental label beside it and the
 * tagline on the site's teal, drawn from the identity's geometry (src/lib/brand.js) in the site's fonts,
 * photographed by headless Chromium.
 * Run from the website folder: `node scripts/social-card.mjs`.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MUSTACHE, WORDMARK } from "../src/lib/brand.js";

const here = new URL("..", import.meta.url).pathname;
const fonts = join(here, "public", "fonts");
const out = join(here, "public", "social.png");
const work = mkdtempSync(join(tmpdir(), "carlos-card-"));
const letters = WORDMARK.letters.map((letter) => `<path transform="${letter.transform}" d="${letter.d}"/>`).join("");
const wordHeight = 62;
const wordWidth = Math.round(WORDMARK.width * wordHeight / WORDMARK.height);

const page = `<!doctype html>
<html><head><meta charset="utf-8"><style>
@font-face { font-family: "Montserrat"; src: url("file://${fonts}/montserrat.ttf"); font-weight: 100 900; }
html, body { margin: 0; width: 1280px; height: 640px; overflow: hidden; }
body { background: #0abfbc; color: #29221f; display: flex; flex-direction: column; align-items: center; justify-content: center; font-family: Montserrat; -webkit-font-smoothing: antialiased; }
.mark { width: 330px; height: 138px; }
.name { position: relative; display: flex; align-items: center; margin: 30px 0 38px; }
.flag { position: absolute; left: 100%; margin-left: 18px; white-space: nowrap; padding: 6px 11px 5px; background: #fc354c; font: 600 15px/1.2 "DejaVu Sans Mono", monospace; letter-spacing: .12em; text-transform: uppercase; }
h1 { margin: 0; text-align: center; font-size: 50px; font-weight: 300; letter-spacing: -.035em; line-height: 1.02; }
h1 strong { font-weight: 800; }
.rule { position: absolute; left: 0; right: 0; bottom: 0; height: 14px; background: #29221f; }
</style></head><body>
<svg class="mark" viewBox="6 76 244 102" aria-hidden="true"><path d="${MUSTACHE}" fill="currentColor"/></svg>
<div class="name"><svg viewBox="${WORDMARK.viewBox}" width="${wordWidth}" height="${wordHeight}" fill="currentColor">${letters}</svg><span class="flag">Experimental</span></div>
<h1>Give your old Android<br><strong>a second life.</strong></h1>
<div class="rule"></div>
</body></html>`;

try {
  const html = join(work, "card.html");
  writeFileSync(html, page);
  const shot = spawnSync("chromium", ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", `--user-data-dir=${join(work, "profile")}`, "--window-size=1280,640", "--virtual-time-budget=2000", `--screenshot=${out}`, `file://${html}`], { encoding: "utf8" });
  if (shot.status !== 0) throw new Error(shot.stderr);
  console.log("wrote", out);
} finally {
  rmSync(work, { recursive: true, force: true });
}
