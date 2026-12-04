import assert from "node:assert/strict";
import test from "node:test";
import { runRuleOn } from "@lightstart/light/check/test-utils.js";
import rule from "./controller-no-dom.js";

test("fires on the document and elements in a controller", async () => {
  const findings = await runRuleOn(rule, {
    "src/controllers/x.js": "if (typeof document === \"undefined\") {}\ndocument.body.classList.toggle(\"a\", true);\nel.addEventListener(\"k\", f);\n",
  });
  assert.equal(findings.length, 4);
});

test("fires in lib, not in the demo backend or a view", async () => {
  const findings = await runRuleOn(rule, {
    "src/lib/a.js": "const w = window.innerWidth;\n",
    "src/lib/backend/demo/b.js": "window.x = 1;\n",
    "src/views/c.js": "document.title = \"\";\n",
  });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].file, "src/lib/a.js");
});

test("silent on look-alike names and comments", async () => {
  const findings = await runRuleOn(rule, {
    "src/controllers/y.js": "/** the window opens */\nconst windows = 1;\nconst o = { location: 1 };\nconst s = \"window\";\nthis.locationName = o.location;\n",
  });
  assert.equal(findings.length, 0);
});

test("fires on a controller importing a DOM helper from attach/", async () => {
  const findings = await runRuleOn(rule, { "src/controllers/z.js": "import { animate } from \"../attach/motion.js\";\n" });
  assert.equal(findings.length, 1);
});

test("silent on code sent as a string", async () => {
  const findings = await runRuleOn(rule, { "src/controllers/w.js": "const probe = \"JSON.stringify(navigator.userAgent)\";\n" });
  assert.equal(findings.length, 0);
});
