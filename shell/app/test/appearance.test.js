import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BACKGROUNDS,
  DEFAULT_BACKGROUND,
  DEFAULT_FONT,
  DEFAULT_TILES,
  FONTS,
  TILE_STYLES,
  backgroundFile,
  backgroundOf,
  fontOf,
  fontStack,
  tileStyleOf,
} from "../src/lib/appearance.js";

describe("appearance", () => {
  it("starts solid, on Dunes in mist and Selawik", () => {
    assert.equal(DEFAULT_TILES, "solid");
    assert.equal(DEFAULT_BACKGROUND, "dunes-mist");
    assert.equal(DEFAULT_FONT, "selawik");
    assert.equal(tileStyleOf(undefined), "solid");
    assert.equal(backgroundOf(undefined), "dunes-mist");
    assert.equal(fontOf(undefined), "selawik");
  });

  it("keeps a known tile style, background and font", () => {
    for (const style of TILE_STYLES) assert.equal(tileStyleOf(style.id), style.id);
    for (const background of BACKGROUNDS) assert.equal(backgroundOf(background.id), background.id);
    for (const font of FONTS) assert.equal(fontOf(font.id), font.id);
  });

  it("falls back to the defaults for an unknown choice, chosen or saved", () => {
    assert.equal(tileStyleOf("neon"), "solid");
    assert.equal(backgroundOf("neon"), "dunes-mist");
    assert.equal(fontOf("comic"), "selawik");
    assert.equal(tileStyleOf(null), "solid");
    assert.equal(backgroundOf(42), "dunes-mist");
    assert.equal(fontOf({}), "selawik");
  });

  it("names the wallpaper's file and a font stack with a fallback", () => {
    assert.equal(backgroundFile("veil-nebula"), "veil-nebula.jpg");
    assert.equal(backgroundFile("neon"), "dunes-mist.jpg");
    assert.match(fontStack("geist"), /^"Geist"/);
    assert.match(fontStack("selawik"), /^"Selawik"/);
    assert.match(fontStack("selawik"), /"Noto Sans"/);
    assert.match(fontStack("comic"), /^"Selawik"/);
  });
});
