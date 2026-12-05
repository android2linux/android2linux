/**
 * @file carlos-os/css-no-colour-literal: a colour in the shell's stylesheets, @carlos/ui's or a
 * carlOS app's is a name, never a literal. A hex value or an `rgb()`/`rgba()`/`hsl()`/`hsla()` call is allowed only
 * as the value of a custom property declaration (`--carlos-*`, `--lc-*`, `--color-*`, …), where it
 * is declared once; a property such as `color`, `background` or `box-shadow` reads the token. In
 * `@carlos/ui` a `var(--x, #fff)` fallback is allowed too, because its tags must work outside the
 * shell. `tokens.css` (generated), `fonts.css`, a vendored stylesheet (an `@license` header) and a
 * file outside these two places are left alone.
 */
import { defineRule } from "@lightstart/light/check";
import { stripCssComments } from "@lightstart/light/check/strip-comments.js";

const CARLOS_UI = "../../packages/carlos-ui";
const APPS = ["notes", "lock-mustache", "lock-glance", "home-mustache"].map((app) => "../../apps/" + app + "/src");
const COLOUR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-fA-F])|\b(?:rgba?|hsla?)\(/g;
const DECLARATION = /(^|[;{])\s*(--[\w-]+|[A-Za-z-][\w-]*)\s*:\s*([^;{}]*)/g;

/**
 * The same text with every `var(…)` call's characters blanked (newlines kept), so a fallback colour
 * inside one is not read as a property's own.
 * @param {string} text
 * @returns {string}
 */
const blankVarCalls = (text) => {
  const out = text.split("");
  for (let i = 0; i < text.length; i++) {
    if (!text.startsWith("var(", i)) continue;
    let depth = 0;
    let end = text.length;
    for (let j = i + 3; j < text.length; j++)
      if (text[j] === "(") depth++;
      else if (text[j] === ")" && --depth === 0) {
        end = j + 1;
        break;
      }
    for (let k = i; k < end; k++) if (out[k] !== "\n") out[k] = " ";
    i = end - 1;
  }
  return out.join("");
};

/**
 * The stylesheets this rule reads: the shell's own (but the generated tokens, the fonts and a
 * vendored sheet), @carlos/ui's and the carlOS apps' own (`apps/<app>/src`).
 * @param {import("@lightstart/light/check/types.ts").ProjectContext} ctx
 * @returns {string[]}
 */
const stylesheets = (ctx) => {
  const own = ctx.files().filter((file) => /^src\/styles\/[^/]+\.css$/.test(file) && !/(?:^|\/)(?:tokens|fonts|xterm)\.css$/.test(file));
  const shared = [CARLOS_UI, ...APPS].flatMap((dir) => ctx.assetFiles(dir)).filter((file) => file.endsWith(".css"));
  return [...new Set([...own, ...shared])];
};

export default defineRule({
  severity: "error",
  description: "A colour is a named custom property, never a literal in a property",
  why: "one name per colour is what lets a theme or a scheme change it everywhere at once; a literal on a property is invisible to the theme and a second source of truth beside the token. A custom property declaration is the one place a fixed colour belongs, and @carlos/ui keeps a var fallback so its tags work outside the shell",
  check(ctx) {
    for (const file of stylesheets(ctx)) {
      const raw = ctx.read(file) || "";
      if (/^\s*\/\*[\s\S]*?@license[\s\S]*?\*\//.test(raw)) continue;
      const css = stripCssComments(raw);
      const shared = file.startsWith(`${CARLOS_UI}/`);
      DECLARATION.lastIndex = 0;
      /** @type {RegExpExecArray | null} */
      let d;
      while ((d = DECLARATION.exec(css)) !== null) {
        const property = /** @type {string} */ (d[2]);
        if (property.startsWith("--")) continue;
        const value = /** @type {string} */ (d[3]);
        const start = d.index + d[0].length - value.length;
        const scanned = shared ? blankVarCalls(value) : value;
        COLOUR.lastIndex = 0;
        /** @type {RegExpExecArray | null} */
        let m;
        while ((m = COLOUR.exec(scanned)) !== null)
          ctx.report({
            file,
            offset: start + m.index,
            message: `${m[0]} is a colour literal on "${property}": declare it once as a --carlos-*/--color-* custom property and read that`,
          });
      }
    }
  },
});
