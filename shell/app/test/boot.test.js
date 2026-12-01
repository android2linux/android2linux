import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bootCaption, bootFirstRun, bootIsFast, bootIsReplay } from "../src/controllers/boot.js";

describe("boot", () => {
  it("plays fast only when asked", () => {
    assert.equal(bootIsFast("fast"), true);
    assert.equal(bootIsFast("normal"), false);
    assert.equal(bootIsFast("replay"), false);
  });

  it("replays without using up the first run", () => {
    assert.equal(bootIsReplay("replay"), true);
    assert.equal(bootIsReplay("fast"), false);
  });

  it("says Hello until the install has booted once", () => {
    assert.equal(bootFirstRun(undefined), true);
    assert.equal(bootFirstRun(false), true);
    assert.equal(bootFirstRun(true), false);
    assert.equal(bootCaption(undefined, 9), "Hello");
    assert.equal(bootCaption(true, 9), "Good morning");
    assert.equal(bootCaption(true, 19), "Good evening");
  });
});
