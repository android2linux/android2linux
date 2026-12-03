import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bootIsFast, lockDrawn } from "../src/controllers/boot.js";

describe("boot", () => {
  it("hands over at once only when asked", () => {
    assert.equal(bootIsFast("fast"), true);
    assert.equal(bootIsFast("normal"), false);
  });

  it("waits on a phone for the lock look's first frame, or the shell's own lock", () => {
    const phone = { compact: true, locked: true, packageShown: false, fellBack: false };
    assert.equal(lockDrawn(phone), false);
    assert.equal(lockDrawn({ ...phone, locked: false }), false);
    assert.equal(lockDrawn({ ...phone, packageShown: true }), true);
    assert.equal(lockDrawn({ ...phone, fellBack: true }), true);
  });

  it("waits for no lock on a larger screen", () => {
    assert.equal(lockDrawn({ compact: false, locked: false, packageShown: false, fellBack: false }), true);
  });
});
