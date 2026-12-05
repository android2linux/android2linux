import assert from "node:assert/strict";
import test from "node:test";
import { runRuleOn } from "@lightstart/light/check/test-utils.js";
import rule from "./js-no-size-selector.js";

test("fires on [data-size] in a matches() and a querySelector()", async () => {
  const findings = await runRuleOn(rule, {
    "src/views/x.js": "el.matches(\"[data-size=compact]\");\nroot.querySelector('[data-size=\"compact\"] .row');\n",
  });
  assert.equal(findings.length, 2);
});

test("silent on system.size, the dataset and a comment", async () => {
  const findings = await runRuleOn(rule, {
    "src/views/y.js": "if (system.size.value === \"compact\") return;\nif (el.dataset.size === \"compact\") return;\n// [data-size=\"compact\"] is a stylesheet's\n",
  });
  assert.equal(findings.length, 0);
});

test("silent outside src/", async () => {
  const findings = await runRuleOn(rule, { "test/z.test.js": "el.matches(\"[data-size=compact]\");\n" });
  assert.equal(findings.length, 0);
});
