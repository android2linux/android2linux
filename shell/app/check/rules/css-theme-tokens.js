/**
 * @file carlos-os/css-theme-tokens: the shell's stylesheets read colours and shapes through Light's
 * theme names (`--canvas-*`, `--text-*`, `--color-*`, `--font-*`, `--border-*`, `--radius-*`,
 * `--shadow-*`, `--spacing-*`, `--motion-*`, `--control-*`, `--lc-*`, and the `--layout-*` group
 * carlOS's tokens add the same way) or a view's own `--carlos-*` variable. A vendored stylesheet
 * (one whose header carries an `@license`) is left alone.
 */
import { defineRule } from "@lightstart/light/check";
import { stripCssComments } from "@lightstart/light/check/strip-comments.js";

const READ = /var\(\s*(--[\w-]+)/g;
const ALLOWED = /^--(?:canvas|text|color|font|border|radius|shadow|spacing|motion|control|layout|lc|carlos)-/;

export default defineRule({
  severity: "error",
  description: "A stylesheet reads the theme's names or a view's own --carlos-* variables",
  why: "one name per concept is what lets a theme dress the whole page, Light's components included; a token of carlOS's own beside Light's is a second vocabulary the components never read",
  check(ctx) {
    for (const file of ctx.files()) {
      if (!file.startsWith("src/") || !file.endsWith(".css")) continue;
      const raw = ctx.read(file) || "";
      if (/^\s*\/\*[\s\S]*?@license[\s\S]*?\*\//.test(raw)) continue;
      const css = stripCssComments(raw);
      READ.lastIndex = 0;
      /** @type {RegExpExecArray | null} */
      let m;
      while ((m = READ.exec(css)) !== null) {
        const name = /** @type {string} */ (m[1]);
        if (ALLOWED.test(name)) continue;
        ctx.report({ file, offset: m.index, message: `${name} is not a theme name: read Light's (--text-color, --color-primary, …) or a view's own --carlos-<tag>-*` });
      }
    }
  },
});
