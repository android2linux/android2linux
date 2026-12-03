import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contrastRatio, fontFileOf, lockFontOf, lookIdOf, lookOf } from "../src/lib/lock-look.js";

/** @import { App } from "../../contract.ts" */

/** @type {App} */
const mustache = {
  id: "lock-mustache",
  kind: "lockscreen",
  name: "Mustache",
  description: "The boot splash's cobalt and cream.",
  icon: { name: "", url: "", file: "", text: "", ink: false },
  color: "",
  categories: [],
  layouts: ["phone"],
  entry: "",
  window: null,
  adapter: null,
  uses: [],
  version: "1.0.0",
  home: null,
  lock: { theme: "cobalt", mark: "mark.svg", preview: "preview.png" },
  source: "catalogue",
  tested: [],
};

/** @type {App} */
const glance = { ...mustache, id: "lock-glance", name: "Glance", lock: { theme: "night", mark: "mark.svg", preview: "preview.png" } };

describe("the lock's look", () => {
  it("chooses the saved look, else Mustache, else the first, else none", () => {
    assert.equal(lookOf([mustache, glance], "lock-glance")?.id, "lock-glance");
    assert.equal(lookOf([mustache, glance], "missing")?.id, "lock-mustache");
    assert.equal(lookOf([glance, mustache], undefined)?.id, "lock-mustache", "a phone whose settings predate the lock's look starts on Mustache, whatever the folder's order");
    assert.equal(lookOf([glance], undefined)?.id, "lock-glance");
    assert.equal(lookOf([], "lock-glance"), null);
    assert.equal(lookIdOf([mustache, glance], "lock-glance"), "lock-glance");
    assert.equal(lookIdOf([], "lock-glance"), "");
  });

  it("names WCAG's contrast", () => {
    assert.equal(contrastRatio("#000000", "#ffffff"), 21);
    assert.equal(contrastRatio("#ffffff", "#000000"), 21);
    assert.equal(contrastRatio("#777777", "#777777"), 1);
  });

  it("resolves the font and its file", () => {
    assert.equal(lockFontOf("geist", "sora"), "sora");
    assert.equal(lockFontOf("geist", "missing"), "geist");
    assert.equal(lockFontOf("comic", ""), "selawik");
    assert.equal(fontFileOf("sora"), "sora.ttf");
    assert.equal(fontFileOf("selawik"), "");
  });
});
