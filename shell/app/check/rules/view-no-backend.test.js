import assert from "node:assert/strict";
import test from "node:test";
import { runRuleOn } from "@lightstart/light/check/test-utils.js";
import rule from "./view-no-backend.js";

test("fires on a view importing or calling the backend", async () => {
  const findings = await runRuleOn(rule, {
    "src/views/carlos-x.js": "import { backend } from \"../lib/backend/index.js\";\nvoid backend().call.me();\n",
  });
  assert.equal(findings.length, 2);
});

test("silent in a controller", async () => {
  const findings = await runRuleOn(rule, { "src/controllers/x.js": "import { backend } from \"../lib/backend/index.js\";\nbackend();\n" });
  assert.equal(findings.length, 0);
});
