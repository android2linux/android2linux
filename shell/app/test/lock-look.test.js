import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FALLBACK_THEME,
  contrastRatio,
  fontFileOf,
  lockFontOf,
  lockThemeOf,
  lookIdOf,
  lookOf,
  mixHex,
  packageThemeOf,
} from "../src/lib/lock-look.js";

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
  lock: {
    themes: [
      { id: "cobalt", name: "Cobalt", ground: "#2457c5", ink: "#f4ecd8", inkDim: "#dccdb6", accent: "#f4ecd8" },
      { id: "mono", name: "Mono", ground: "#111111", ink: "#eeeeee", inkDim: "#d6d6d6", accent: "#eeeeee" },
    ],
    defaultTheme: "cobalt",
    mark: "mark.svg",
    preview: "preview.png",
  },
  source: "catalogue",
  tested: [],
};

/** @type {App} */
const glance = { ...mustache, id: "lock-glance", name: "Glance", lock: { .../** @type {import("../../contract.ts").LockLook} */ (mustache.lock), defaultTheme: "mono" } };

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

  it("resolves the saved preset, else the look's default, else the first", () => {
    assert.equal(lockThemeOf(mustache, "mono").ground, "#111111");
    assert.equal(lockThemeOf(mustache, "missing").ground, "#2457c5");
    assert.equal(lockThemeOf({ ...mustache, lock: { .../** @type {import("../../contract.ts").LockLook} */ (mustache.lock), defaultTheme: "missing" } }, "").ground, "#2457c5");
    assert.equal(lockThemeOf(null, "").id, FALLBACK_THEME.id);
  });

  it("lets URL colours try any ground and ink, mixing inkDim 90% toward the ground", () => {
    const theme = lockThemeOf(mustache, "cobalt", { ground: "112233", ink: "ffffff" });
    assert.equal(theme.ground, "#112233");
    assert.equal(theme.ink, "#ffffff");
    assert.equal(theme.inkDim, mixHex("#ffffff", "#112233", 0.9));
    assert.equal(theme.inkDim, "#e7e9eb");
    assert.equal(theme.id, "cobalt");
  });

  it("allows an override whatever its contrast, while presets stay checked elsewhere", () => {
    const flat = lockThemeOf(mustache, "cobalt", { ground: "ffffff", ink: "ffffff" });
    assert.equal(contrastRatio(flat.ground, flat.ink), 1);
    assert.equal(flat.inkDim, mixHex("#ffffff", "#ffffff", 0.9));
    assert.equal(contrastRatio(FALLBACK_THEME.ground, FALLBACK_THEME.ink) >= 4.5, true);
  });

  it("names WCAG's contrast", () => {
    assert.equal(contrastRatio("#000000", "#ffffff"), 21);
    assert.equal(contrastRatio("#ffffff", "#000000"), 21);
    assert.equal(contrastRatio("#777777", "#777777"), 1);
  });

  it("resolves the font and its file, and gives a package theme", () => {
    assert.equal(lockFontOf("geist", "sora"), "sora");
    assert.equal(lockFontOf("geist", "missing"), "geist");
    assert.equal(lockFontOf("comic", ""), "selawik");
    assert.equal(fontFileOf("sora"), "sora.ttf");
    assert.equal(fontFileOf("selawik"), "");
    const chosen = packageThemeOf(mustache, "mono", "geist", {});
    assert.equal(chosen.font.startsWith('"Geist"'), true);
    assert.equal(chosen.fontUrl, "/.carlos/fonts/geist.ttf");
    const overridden = packageThemeOf(mustache, "mono", "geist", { font: "sora" });
    assert.equal(overridden.fontUrl, "/.carlos/fonts/sora.ttf");
    const def = packageThemeOf(mustache, "mono", "", {});
    assert.equal(def.fontUrl, "");
    assert.equal(def.font.startsWith('"Selawik"'), true);
  });
});
