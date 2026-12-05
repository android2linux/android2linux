import assert from "node:assert/strict";
import test from "node:test";
import { runRuleOn } from "@lightstart/light/check/test-utils.js";
import rule from "./view-max-lines.js";

test("fires on a view over 250 lines", async () => {
  const findings = await runRuleOn(rule, { "src/views/x.js": "x\n".repeat(251) });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].line, 251);
});

test("silent on exactly 250 lines and on a file outside views/", async () => {
  const findings = await runRuleOn(rule, {
    "src/views/y.js": "x\n".repeat(250),
    "src/lib/z.js": "x\n".repeat(300),
  });
  assert.equal(findings.length, 0);
});
