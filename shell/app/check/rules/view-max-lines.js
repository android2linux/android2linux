/**
 * @file carlos-os/view-max-lines: a view stays under 251 lines. A view that grows past that is
 * doing more than drawing its own piece; its parts become views of their own, as Light's
 * components do.
 */
import { defineRule } from "@lightstart/light/check";

const LIMIT = 250;

/** @param {string} source */
const lineCount = (source) => (source.endsWith("\n") ? source.split("\n").length - 1 : source.split("\n").length);

export default defineRule({
  severity: "error",
  description: "A view file is at most 250 lines",
  why: "a long view holds too many pieces to see at once and grows without a boundary; splitting it into parts with tags of their own keeps each concern visible and lets a part be tested and reused",
  check(ctx) {
    for (const file of ctx.files()) {
      if (!/^src\/views\/[^/]+\.[jt]s$/.test(file)) continue;
      const lines = lineCount(ctx.read(file) || "");
      if (lines <= LIMIT) continue;
      ctx.report({ file, line: LIMIT + 1, col: 1, message: `this view is ${lines} lines; keep it to ${LIMIT} by moving its parts into views of their own` });
    }
  },
});
