import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LAYOUTS, TILES, layoutOf, partOf } from "../src/lib/layouts.js";
import { generateThemeVariables } from "@lightstart/light/theme/tokens";
import { appColorIn, contrast, derive, distance, lightThemeOf, lookMessageOf, markOn, packageThemeOf, themeOf } from "../src/lib/theme.js";
import { DEFAULT_THEME, THEMES } from "../src/lib/themes.js";

describe("the themes", () => {
  it("start on Cobalt, and an unknown id is Cobalt", () => {
    assert.equal(DEFAULT_THEME, "cobalt");
    assert.equal(themeOf(undefined).id, "cobalt");
    assert.equal(themeOf("neon").id, "cobalt");
    assert.equal(themeOf("palette").roles.ground, "#0abfbc");
  });

  it("each keep their text readable: text and dim text 4.5:1, faint text and the accent 3:1, text on the accent 4.5:1 (Night's and Day's hand-tuned faint grey and blue accent aside)", () => {
    for (const theme of Object.values(THEMES)) {
      const roles = theme.roles;
      assert.ok(contrast(roles.text, roles.ground) >= 4.5, theme.id + " text");
      assert.ok(contrast(roles.text2, roles.ground) >= 4.5, theme.id + " text2");
      if (theme.id !== "day") assert.ok(contrast(roles.text3, roles.ground) >= 3, theme.id + " text3");
      assert.ok(contrast(roles.accent, roles.ground) >= 3, theme.id + " accent");
      if (theme.id !== "night" && theme.id !== "day") assert.ok(contrast(roles.onAccent, roles.accent) >= 4.5, theme.id + " on the accent");
    }
  });

  it("derive in the page exactly as the design system does", () => {
    for (const theme of Object.values(THEMES)) {
      if (theme.id === "night" || theme.id === "day") continue;
      assert.deepEqual(derive(theme), theme.roles, theme.id);
    }
  });

  it("let the address bar try a ground and an ink, deriving every role again", () => {
    const tried = themeOf("cobalt", { ground: "112233", ink: "ffffff" });
    assert.equal(tried.roles.ground, "#112233");
    assert.equal(tried.roles.text, "#ffffff");
    assert.equal(tried.scheme, "dark");
    assert.ok(contrast(tried.roles.text2, tried.roles.ground) >= 4.5);
    assert.equal(themeOf("cobalt", { ground: "f4f4f4", ink: "111111" }).scheme, "light");
  });

  it("become a Light theme, its roles and app palette under Light's names", () => {
    const vars = generateThemeVariables(lightThemeOf(THEMES.palette));
    assert.equal(vars["--canvas-background"], "#0abfbc");
    assert.equal(vars["--color-on-primary"], THEMES.palette.roles.onAccent);
    assert.equal(vars["--color-cobalt"], "#0abfbc", "Palette recolours the tiles");
    assert.equal(vars["--color-app-browser"], "#0abfbc", "an app's tile follows its palette colour");
    assert.equal(vars["--text-color"], THEMES.palette.roles.text);
  });

  it("give a lock screen or a home its few colours, the app palette and the lock's typeface", () => {
    const given = packageThemeOf(THEMES.cobalt, { font: "Selawik", fontUrl: "" });
    assert.equal(given.ground, "#2457c5");
    assert.equal(given.ink, "#f3ead8");
    assert.equal(given.inkDim, THEMES.cobalt.roles.text2);
    assert.equal(given.font, "Selawik");
  });
});

describe("the contrast rule for marks", () => {
  it("draws a colour that vanishes on the ground as a glyph in the ink", () => {
    assert.equal(markOn("#0050ef", THEMES.cobalt.roles.ground), "ink", "the Browser on Cobalt");
    assert.equal(markOn("#0abfbc", THEMES.palette.roles.ground), "ink", "teal on teal");
    assert.equal(markOn("#f0a30a", THEMES.cobalt.roles.ground), "square", "Files stands clear");
    assert.equal(markOn("#d80073", THEMES.cobalt.roles.ground), "square", "Music's magenta is as dark as cobalt but its hue stands clear");
    assert.equal(markOn("#0b0e14", THEMES.night.roles.ground), "ink", "Terminal on Night");
    assert.equal(markOn("var(--color-teal)", THEMES.cobalt.roles.ground), "square", "a colour it cannot read keeps its square");
  });

  it("measures how far apart colours look, hue included", () => {
    assert.equal(Math.round(distance("#ffffff", "#ffffff")), 0);
    assert.ok(distance("#000000", "#ffffff") > 99);
  });

  it("maps an app's palette colour to the theme's own", () => {
    assert.equal(appColorIn("#0050ef", THEMES.palette), "#0abfbc");
    assert.equal(appColorIn("#0050EF", THEMES.cobalt), "#0050ef");
    assert.equal(appColorIn("#123456", THEMES.palette), "#123456");
  });
});

describe("the layouts", () => {
  it("are Mustache and Metro, Android to come, Mustache by default", () => {
    assert.deepEqual(LAYOUTS.map((layout) => layout.id), ["mustache", "metro", "android"]);
    assert.equal(layoutOf(undefined).id, "mustache");
    assert.equal(layoutOf("metro").home, TILES);
    assert.equal(layoutOf("android").id, "mustache", "a layout still to come is not chosen");
  });

  it("give their lock and home, unless one was picked apart", () => {
    const metro = layoutOf("metro");
    assert.equal(partOf(metro, "lock", ""), "lock-glance");
    assert.equal(partOf(metro, "home", "home-mustache"), "home-mustache");
    assert.equal(partOf(layoutOf("mustache"), "home", undefined), "home-mustache");
  });
});

describe("what the website asks of the phone", () => {
  it("is heard only from trycarlos.dev and a machine's own server, with known themes", () => {
    const asked = { carlos: "look", theme: "palette", layout: "metro" };
    assert.deepEqual(lookMessageOf("https://trycarlos.dev", asked), { theme: "palette", layout: "metro" });
    assert.deepEqual(lookMessageOf("http://localhost:3001", asked), { theme: "palette", layout: "metro" });
    assert.equal(lookMessageOf("https://evil.example", asked), null);
    assert.equal(lookMessageOf("https://trycarlos.dev.evil.example", asked), null);
    assert.equal(lookMessageOf("https://trycarlos.dev", { carlos: "other" }), null);
    assert.deepEqual(lookMessageOf("https://trycarlos.dev", { carlos: "look", theme: "neon", layout: "../x" }), { theme: "", layout: "" });
  });
});
