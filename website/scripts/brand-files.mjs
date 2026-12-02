/**
 * @file carlOS's brand as files, for the repository's README and anywhere a picture is needed: the
 * mustache (symbol), the mustache with the wordmark (lockup) for light and dark grounds and in one
 * colour, the avatars (the mustache on the teal square, and cream on cobalt, the icon's Azulejo
 * colours), the icon (the header's tile: the teal mustache on espresso, the site's favicon), each
 * also as a 512 px PNG (rendered by Chromium), and the social card (public/social.png),
 * all drawn from the identity's geometry (src/lib/brand.js).
 * Run from the website folder: `node scripts/brand-files.mjs DIR`.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { MUSTACHE, WORDMARK } from "../src/lib/brand.js";

if (process.argv[2] === undefined) throw new Error("usage: node scripts/brand-files.mjs DIR");
const out = resolve(process.argv[2]);
mkdirSync(out, { recursive: true });

const here = new URL("..", import.meta.url).pathname;
const colours = { teal: "#0abfbc", espresso: "#29221f", pale: "#fcf7c5", cobalt: "#2457c5", cream: "#f3ead8", black: "#000", white: "#fff" };
const mark = { x: 6, y: 76, width: 244, height: 102 };
const letters = WORDMARK.letters.map((letter) => `<path transform="${letter.transform}" d="${letter.d}"/>`).join("");

const symbol = (fill) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${mark.x} ${mark.y} ${mark.width} ${mark.height}"><path fill="${fill}" d="${MUSTACHE}"/></svg>\n`;

const lockup = (fill) => {
  const height = 64;
  const markWidth = height * mark.width / mark.height;
  const wordHeight = height * 0.62;
  const scale = wordHeight / WORDMARK.height;
  const gap = height * 0.32;
  const width = markWidth + gap + WORDMARK.width * scale;
  const wordTop = (height - wordHeight) / 2 + 72 * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(1)} ${height}" width="${Math.round(width)}" height="${height}" fill="${fill}">`
    + `<svg x="0" y="0" width="${markWidth.toFixed(1)}" height="${height}" viewBox="${mark.x} ${mark.y} ${mark.width} ${mark.height}"><path d="${MUSTACHE}"/></svg>`
    + `<g transform="translate(${(markWidth + gap).toFixed(1)} ${wordTop.toFixed(1)}) scale(${scale.toFixed(4)})">${letters}</g></svg>\n`;
};

const avatarOn = (ground, ink) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${ground}"/>`
  + `<svg x="76" y="181" width="360" height="150" viewBox="${mark.x} ${mark.y} ${mark.width} ${mark.height}"><path fill="${ink}" d="${MUSTACHE}"/></svg></svg>\n`;
const avatar = avatarOn(colours.teal, colours.espresso);

const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="${colours.espresso}"/>`
  + `<svg x="28" y="86" width="200" height="84" viewBox="${mark.x} ${mark.y} ${mark.width} ${mark.height}"><path fill="${colours.teal}" d="${MUSTACHE}"/></svg></svg>\n`;

const files = {
  "symbol.svg": symbol(colours.espresso),
  "symbol-white.svg": symbol(colours.white),
  "symbol-black.svg": symbol(colours.black),
  "lockup-light.svg": lockup(colours.espresso),
  "lockup-dark.svg": lockup(colours.pale),
  "lockup-black.svg": lockup(colours.black),
  "lockup-white.svg": lockup(colours.white),
  "avatar.svg": avatar,
  "avatar-cobalt.svg": avatarOn(colours.cobalt, colours.cream),
  "icon.svg": icon,
};
for (const [name, body] of Object.entries(files)) writeFileSync(join(out, name), body);
copyFileSync(join(here, "public", "social.png"), join(out, "social-preview.png"));

const pngs = ["avatar", "avatar-cobalt", "icon"];
const work = mkdtempSync(join(tmpdir(), "carlos-brand-"));
try {
  for (const name of pngs) {
    const shot = spawnSync("chromium", ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", `--user-data-dir=${join(work, "profile")}`, "--window-size=512,512", `--screenshot=${join(out, name + ".png")}`, `file://${join(out, name + ".svg")}`], { encoding: "utf8" });
    if (shot.status !== 0) throw new Error(`could not render ${name}.png: ${shot.stderr}`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log("wrote", Object.keys(files).length + pngs.length + 1, "files to", out);
