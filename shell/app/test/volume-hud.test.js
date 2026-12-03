import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hudOf } from "../src/lib/volume-hud.js";

describe("the volume keys' level", () => {
  it("reads the backend's volume, clamped, silent when muted or at zero", () => {
    assert.deepEqual(hudOf({ present: true, level: 45, muted: false }), { level: 45, muted: false });
    assert.deepEqual(hudOf({ present: true, level: 140.4, muted: false }), { level: 100, muted: false });
    assert.deepEqual(hudOf({ present: true, level: 0, muted: false }), { level: 0, muted: true });
    assert.deepEqual(hudOf({ present: true, level: 60, muted: true }), { level: 60, muted: true });
  });

  it("shows nothing without a sink or a level", () => {
    assert.equal(hudOf({ present: false, level: 50, muted: false }), null);
    assert.equal(hudOf({ present: true }), null);
    assert.equal(hudOf(null), null);
  });
});
