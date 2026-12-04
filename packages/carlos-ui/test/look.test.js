import assert from "node:assert/strict";
import test from "node:test";
import { lookThemeOf } from "../theme/look.js";

test("a look's theme becomes a Light theme object", () => {
  const theme = lookThemeOf({ id: "cobalt", name: "Cobalt", ground: "#2457c5", ink: "#f3ead8", inkDim: "#dad8d6", accent: "#f3ead8", font: "Selawik", fontUrl: "" });
  const colours = { canvas: { background: "#2457c5" }, text: { color: "#f3ead8", secondary: "#dad8d6" }, color: { primary: "#f3ead8" } };
  assert.deepEqual(theme, { name: "carlos-cobalt", ...colours, dark: colours });
});
