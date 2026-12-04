import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LAYOUTS, TILES, layoutOf, partOf } from "../src/lib/layouts.js";
import { lookMessageOf } from "../src/lib/theme.js";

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
