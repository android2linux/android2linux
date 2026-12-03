import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inkOn, luminance, markOf, MARK_FALLBACK } from "../src/lib/mark.js";

/** @import { App } from "../../contract.ts" */

/**
 * @param {Partial<App>} changes
 * @returns {App}
 */
const app = (changes) => ({
  id: "app",
  kind: "site",
  name: "App",
  description: "",
  icon: { name: "", url: "", file: "", text: "", ink: false },
  color: "#128c4a",
  categories: [],
  layouts: ["phone", "desktop"],
  entry: "https://example.com/",
  window: null,
  adapter: null,
  uses: [],
  version: "",
  lock: null,
  home: null,
  source: "catalogue",
  tested: [],
  ...changes,
});

describe("an app's mark", () => {
  it("takes the picture before the glyph, the glyph before the letters, the letters before the name", () => {
    assert.equal(markOf(app({ icon: { name: "app-whatsapp", url: "https://example.com/i.png", file: "", text: "W", ink: false } })).image, "https://example.com/i.png");
    assert.equal(markOf(app({ icon: { name: "app-whatsapp", url: "", file: "", text: "W", ink: false } })).glyph, "app-whatsapp");
    assert.equal(markOf(app({ icon: { name: "", url: "", file: "", text: "W", ink: false } })).text, "W");
    assert.equal(markOf(app({ name: "element" })).text, "E");
  });

  it("draws on the record's colour, and the fallback when it names none", () => {
    assert.equal(markOf(app({ color: "#d97757" })).color, "#d97757");
    assert.equal(markOf(app({ color: "" })).color, MARK_FALLBACK);
  });

  it("makes text dark when the record says so or the colour is light", () => {
    assert.equal(markOf(app({ color: "#128c4a" })).ink, false);
    assert.equal(markOf(app({ color: "#128c4a", icon: { name: "", url: "", file: "", text: "W", ink: true } })).ink, true);
    assert.equal(markOf(app({ color: "#f4f4f2" })).ink, true);
    assert.equal(markOf(app({ color: "#000000" })).ink, false);
  });
});

describe("colour light and ink", () => {
  it("reads white as light and black as dark, and anything else as dark", () => {
    assert.ok(luminance("#ffffff") > 0.9);
    assert.equal(luminance("#000000"), 0);
    assert.equal(luminance("not a colour"), 0);
    assert.equal(inkOn("#ffffff"), true);
    assert.equal(inkOn("#000000"), false);
    assert.equal(inkOn("#000000", true), true);
  });
});
