import assert from "node:assert/strict";
import test from "node:test";
import { runRuleOn } from "@lightstart/light/check/test-utils.js";
import rule from "./css-no-important.js";

test("fires on !important with no reason, and when the reason is not trailing", async () => {
  const findings = await runRuleOn(rule, {
    "src/styles/a.css": "carlos-x { color: red !important; }\ncarlos-y { /* important: before */ color: red !important; }\n",
  });
  assert.equal(findings.length, 2);
});

test("silent on a trailing reason comment", async () => {
  const findings = await runRuleOn(rule, {
    "src/styles/a.css": "carlos-x { color: red !important; /* important: beats an inline colour */ }\n",
  });
  assert.equal(findings.length, 0);
});

test("silent in a vendored sheet and outside the stylesheets", async () => {
  const findings = await runRuleOn(rule, {
    "src/styles/xterm.css": "/** @license MIT */\ncarlos-x { color: red !important; }\n",
    "src/other/a.css": "carlos-x { color: red !important; }\n",
  });
  assert.equal(findings.length, 0);
});
