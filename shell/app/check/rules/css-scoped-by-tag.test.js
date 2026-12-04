import assert from "node:assert/strict";
import test from "node:test";
import { runRuleOn } from "@lightstart/light/check/test-utils.js";
import rule from "./css-scoped-by-tag.js";

test("fires on an unscoped class, also inside @media", async () => {
  const findings = await runRuleOn(rule, {
    "src/styles/a.css": ".row { color: red; }\n@media (min-width: 1px) { .row, carlos-x .y { color: blue; } }\n",
  });
  assert.equal(findings.length, 2);
});

test("silent on tags, :where(tag), the document and at-rules", async () => {
  const findings = await runRuleOn(rule, {
    "src/styles/b.css": "@import \"x.css\";\n:root { --a: 1px; }\nhtml, body { margin: 0; }\ncarlos-x { display: block; & .y { color: red; } }\n:where(carlos-x) .y, lc-switch { color: red; }\n@keyframes k { from { opacity: 0; } }\n@font-face { font-family: X; }\n@layer a { carlos-y { color: red; } }\n",
  });
  assert.equal(findings.length, 0);
});
