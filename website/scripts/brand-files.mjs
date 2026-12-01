/**
 * @file carlOS's brand as files, for the repository's README and anywhere a picture is needed: the
 * mustache (symbol), the mustache with the wordmark (lockup) for light and dark grounds and in one
 * colour, the avatar (the mustache on the teal square), the icon (the header's tile: the teal
 * mustache on espresso, the site's favicon) and the social card (public/social.png),
 * all drawn from the identity's geometry (src/lib/brand.js).
 * Run from the website folder: `node scripts/brand-files.mjs DIR`.
 */
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MUSTACHE, WORDMARK } from "../src/lib/brand.js";

const out = process.argv[2];
if (out === undefined) throw new Error("usage: node scripts/brand-files.mjs DIR");
mkdirSync(out, { recursive: true });

const here = new URL("..", import.meta.url).pathname;
const colours = { teal: "#0abfbc", espresso: "#29221f", pale: "#fcf7c5", black: "#000", white: "#fff" };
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

const avatar = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${colours.teal}"/>`
  + `<svg x="76" y="181" width="360" height="150" viewBox="${mark.x} ${mark.y} ${mark.width} ${mark.height}"><path fill="${colours.espresso}" d="${MUSTACHE}"/></svg></svg>\n`;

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
  "icon.svg": icon,
};
for (const [name, body] of Object.entries(files)) writeFileSync(join(out, name), body);
copyFileSync(join(here, "public", "social.png"), join(out, "social-preview.png"));
console.log("wrote", Object.keys(files).length + 1, "files to", out);
