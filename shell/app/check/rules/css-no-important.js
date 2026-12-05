/**
 * @file carlos-os/css-no-important: the shell's stylesheets declare no `!important` except on a
 * line that says why in a trailing `important:` comment. A vendored stylesheet
 * (one whose header carries an `@license`) is left alone.
 */
import { defineRule } from "@lightstart/light/check";

const IMPORTANT = /!important\b/g;
const REASON = /\/\*\s*important:\s*\S/;

export default defineRule({
  severity: "error",
  description: "A stylesheet uses !important only on a line whose trailing comment gives the reason",
  why: "an !important beats the cascade blindly, including a component's own rules and a person's theme; it is for the few places where a selector or the order cannot win (an inline style, a vendored rule). The trailing comment keeps that exception visible, so nobody adds another silently",
  check(ctx) {
    for (const file of ctx.files()) {
      if (!/^src\/styles\/[^/]+\.css$/.test(file)) continue;
      const raw = ctx.read(file) || "";
      if (/^\s*\/\*[\s\S]*?@license[\s\S]*?\*\//.test(raw)) continue;
      let lineStart = 0;
      for (const line of raw.split("\n")) {
        IMPORTANT.lastIndex = 0;
        /** @type {RegExpExecArray | null} */
        let m;
        while ((m = IMPORTANT.exec(line)) !== null) {
          const comment = line.indexOf("/*", m.index);
          const trail = comment === -1 ? "" : line.slice(comment);
          if (REASON.test(trail)) continue;
          ctx.report({
            file,
            offset: lineStart + m.index,
            message: "!important with no reason: let a selector or the order win, or end the line with /* important: <reason> */",
          });
        }
        lineStart += line.length + 1;
      }
    }
  },
});
