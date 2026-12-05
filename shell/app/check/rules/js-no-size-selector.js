/**
 * @file carlos-os/js-no-size-selector: the phone's size is drawn by the stylesheets, so no script
 * selects on it. `[data-size="compact"]` in a `matches()`, a `querySelector()` or any other
 * selector belongs in a stylesheet; a view or controller reading `system.size` is the way to know
 * the size in code.
 */
import { defineRule } from "@lightstart/light/check";
import { stripComments } from "@lightstart/light/check/strip-comments.js";

const SELECTOR = /\[\s*data-size\b/g;

export default defineRule({
  severity: "error",
  description: "No script selects on [data-size]",
  why: "the size is a CSS concern: a selector in code hides the phone's layout in a second place, where a theme or a stylesheet cannot see it. Code asks system.size; what a size looks like stays in the stylesheets",
  check(ctx) {
    for (const file of ctx.files()) {
      if (!file.startsWith("src/") || !/\.(?:js|ts)$/.test(file)) continue;
      const source = stripComments(ctx.read(file) || "");
      SELECTOR.lastIndex = 0;
      /** @type {RegExpExecArray | null} */
      let m;
      while ((m = SELECTOR.exec(source)) !== null)
        ctx.report({ file, offset: m.index, message: "[data-size] is a selector in code: draw the size in a stylesheet, and read system.size in a view or controller" });
    }
  },
});
