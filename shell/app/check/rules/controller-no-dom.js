/**
 * @file carlos-os/controller-no-dom: controllers hold state and `src/lib/` is pure, so neither
 * reaches the document. The demo backend (`src/lib/backend/demo/`) stands in for the phone and is
 * exempt.
 */
import { defineRule } from "@lightstart/light/check";
import { stripComments } from "@lightstart/light/check/strip-comments.js";

const GLOBALS = /(?<![.\w$"'`-])(?:document|window|navigator|location|localStorage|sessionStorage|requestAnimationFrame|cancelAnimationFrame|matchMedia|getComputedStyle)(?![\w$"'`-]|\s*:)/g;
const ATTACH = /from\s+["']\.\.\/attach\/[^"']+["']/g;
const MEMBERS = /\.(?:querySelector|querySelectorAll|getElementById|addEventListener|removeEventListener|classList|dataset|style\.)/g;

/**
 * @param {string} file
 * @returns {boolean}
 */
const inScope = (file) => file.endsWith(".js") && (file.startsWith("src/controllers/") || (file.startsWith("src/lib/") && !file.startsWith("src/lib/backend/demo/")));

export default defineRule({
  severity: "warn",
  description: "A controller or a lib module reaches no document, window or element",
  why: "a controller holds state and the methods that change it, and a lib module is pure logic tested under node; what touches the page belongs to the view that draws it, a mixin, or an attach*(host) helper the view owns",
  check(ctx) {
    for (const file of ctx.files()) {
      if (!inScope(file)) continue;
      const source = stripComments(ctx.read(file) || "");
      if (file.startsWith("src/controllers/")) {
        ATTACH.lastIndex = 0;
        /** @type {RegExpExecArray | null} */
        let found;
        while ((found = ATTACH.exec(source)) !== null) ctx.report({ file, offset: found.index, message: "a controller imports a view's DOM helper: the view that owns it calls it" });
      }
      for (const pattern of [GLOBALS, MEMBERS]) {
        pattern.lastIndex = 0;
        /** @type {RegExpExecArray | null} */
        let m;
        while ((m = pattern.exec(source)) !== null)
          ctx.report({ file, offset: m.index, message: `${m[0].replace(/^\./, "")} in a controller or lib: move the DOM work to the view, a mixin or an attach*(host) helper` });

      }
    }
  },
});
