import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { barsOf } from "../src/attach/bars.js";
import { luminance, textFor } from "../src/lib/bars.js";

describe("bars", () => {
  it("reads a colour as hex, short hex or rgb()", () => {
    assert.equal(luminance("#ffffff"), luminance("rgb(255, 255, 255)"));
    assert.equal(luminance("#fff"), luminance("#ffffff"));
    assert.equal(luminance("#000000"), 0);
    assert.equal(luminance("var(--canvas-background)"), 0);
  });

  it("writes dark text on a light colour and white on a dark one", () => {
    assert.equal(textFor("#f6f6ef"), "#14161c");
    assert.equal(textFor("#2457c5"), "#ffffff");
    assert.equal(textFor("#ff6600"), "#14161c");
    assert.equal(textFor("rgb(36, 41, 47)"), "#ffffff");
  });

  it("leaves the bars alone with no app in front", () => {
    assert.deepEqual(barsOf(null), { front: "", top: "", end: "" });
  });
});
