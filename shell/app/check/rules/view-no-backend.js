/**
 * @file carlos-os/view-no-backend: a view reads its controller, and the controller talks to the
 * backend.
 */
import { defineRule } from "@lightstart/light/check";
import { stripComments } from "@lightstart/light/check/strip-comments.js";

const BACKEND = /from\s+["'][^"']*lib\/backend\/[^"']*["']|\bbackend\(\)/g;

export default defineRule({
  severity: "error",
  description: "A view does not reach the backend",
  why: "the backend's data and actions belong to a controller (or a model over the device store), so every view of the same data shares one copy and one place handles its errors",
  check(ctx) {
    for (const file of ctx.files()) {
      if (!file.startsWith("src/views/") || !file.endsWith(".js")) continue;
      const source = stripComments(ctx.read(file) || "");
      BACKEND.lastIndex = 0;
      /** @type {RegExpExecArray | null} */
      let m;
      while ((m = BACKEND.exec(source)) !== null)
        ctx.report({ file, offset: m.index, message: "a view reaches the backend: call the controller, which talks to it" });

    }
  },
});
