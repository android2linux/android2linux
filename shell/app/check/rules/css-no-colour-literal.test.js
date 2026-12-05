import assert from "node:assert/strict";
import test from "node:test";
import { runRuleOn } from "@lightstart/light/check/test-utils.js";
import rule from "./css-no-colour-literal.js";

test("fires on a literal on a property, and on @carlos/ui's too", async () => {
  const findings = await runRuleOn(rule, {
    "src/styles/a.css": "carlos-x { color: #fff; background: rgba(0, 0, 0, 0.5); }\n",
    "../../packages/carlos-ui/tile/tile.css": "carlos-x { border-color: hsl(0 0% 100%); }\n",
  });
  assert.equal(findings.length, 3);
});

test("silent on a custom property declaration and on a fallback in @carlos/ui", async () => {
  const findings = await runRuleOn(rule, {
    "src/styles/a.css": "carlos-x { --carlos-ink: #fff; color: var(--carlos-ink); }\n",
    "../../packages/carlos-ui/tile/tile.css": "carlos-x { color: var(--carlos-tile-ink, #15171c); }\n",
  });
  assert.equal(findings.length, 0);
});

test("silent in the generated tokens, the fonts and a vendored sheet", async () => {
  const findings = await runRuleOn(rule, {
    "src/styles/tokens.css": "carlos-x { color: #fff; }\n",
    "src/styles/fonts.css": "carlos-x { color: #fff; }\n",
    "src/styles/xterm.css": "/** @license MIT */\ncarlos-x { color: #fff; }\n",
  });
  assert.equal(findings.length, 0);
});
