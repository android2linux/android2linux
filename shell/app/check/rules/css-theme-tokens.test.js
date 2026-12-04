import assert from "node:assert/strict";
import test from "node:test";
import { runRuleOn } from "@lightstart/light/check/test-utils.js";
import rule from "./css-theme-tokens.js";

test("fires on a token of carlOS's own", async () => {
  const findings = await runRuleOn(rule, { "src/styles/a.css": "carlos-x { color: var(--text2); background: var(--ground, #000); }\n" });
  assert.equal(findings.length, 2);
});

test("silent on the theme's names and a view's own variables", async () => {
  const findings = await runRuleOn(rule, {
    "src/styles/b.css": "carlos-x { color: var(--text-color); background: var(--canvas-background); border-radius: var(--lc-switch-border-radius, var(--radius-field, 0)); padding: var(--carlos-x-padding, 4px); }\n",
  });
  assert.equal(findings.length, 0);
});
