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
 * The source with every string's text blanked (quotes kept, offsets unchanged), so code a page is
 * sent as a string (a probe run in a frame) is not read as the controller's own.
 * @param {string} source
 * @returns {string}
 */
const blankStrings = (source) => {
  let out = "";
  /** @type {string | null} */
  let quote = null;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quote === null) {
      if (c === "\"" || c === "'" || c === "`") quote = c;
      out += c;
    } else if (c === "\\") {
      out += "  ";
      i++;
    } else if (c === quote) {
      quote = null;
      out += c;
    } else out += c === "\n" ? c : " ";
  }
  return out;
};

/**
 * @param {string} file
 * @returns {boolean}
 */
const inScope = (file) => file.endsWith(".js") && (file.startsWith("src/controllers/") || (file.startsWith("src/lib/") && !file.startsWith("src/lib/backend/demo/")));

export default defineRule({
  severity: "error",
  description: "A controller or a lib module reaches no document, window or element",
  why: "a controller holds state and the methods that change it, and a lib module is pure logic tested under node; what touches the page belongs to the view that draws it, a mixin, or an attach*(host) helper the view owns",
  check(ctx) {
    for (const file of ctx.files()) {
      if (!inScope(file)) continue;
      const source = stripComments(ctx.read(file) || "");
      const code = blankStrings(source);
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
        while ((m = pattern.exec(code)) !== null)
          ctx.report({ file, offset: m.index, message: `${m[0].replace(/^\./, "")} in a controller or lib: move the DOM work to the view, a mixin or an attach*(host) helper` });

      }
    }
  },
});
