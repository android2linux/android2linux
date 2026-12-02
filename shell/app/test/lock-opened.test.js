import assert from "node:assert/strict";
import { describe, it } from "node:test";
import lock from "../src/controllers/lock.js";

describe("lock.opened", () => {
  it("unlocks nothing that the shell did not open", () => {
    lock.locked.value = true;
    assert.equal(lock.opened(), false);
    assert.equal(lock.locked.value, true, "a package cannot unlock by saying it has left");
  });
});
