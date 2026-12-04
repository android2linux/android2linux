import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fontFace } from "../look/face.js";

describe("the theme's font", () => {
  it("adds a face for a font file and none for the look's own", () => {
    assert.equal(fontFace("Selawik, sans-serif", ""), "");
    const rule = fontFace("\"Sora\", \"Segoe UI\", sans-serif", "/.carlos/fonts/sora.ttf");
    assert.match(rule, /font-family: "Sora"/);
    assert.match(rule, /url\("\/\.carlos\/fonts\/sora\.ttf"\), url\("\/assets\/fonts\/sora\.ttf"\)/);
  });
});
