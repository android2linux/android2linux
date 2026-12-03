import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DOUBLE_MS, HOLD_MS, SWIPE_UP, held, homeOpensSwitcher, secondTap, swipedUp } from "../src/lib/navbar.js";

describe("the bar's gestures", () => {
  it("counts Back held long enough as a hold", () => {
    assert.equal(held(1000, 1000 + HOLD_MS - 1), false);
    assert.equal(held(1000, 1000 + HOLD_MS), true);
  });

  it("counts a second tap on the mustache only when it follows closely", () => {
    assert.equal(secondTap(null, 500), false);
    assert.equal(secondTap(1000, 1000 + DOUBLE_MS), true);
    assert.equal(secondTap(1000, 1000 + DOUBLE_MS + 1), false);
  });

  it("takes a swipe up from the bar, not a sideways drag or a short move", () => {
    assert.equal(swipedUp(0, -SWIPE_UP), true);
    assert.equal(swipedUp(0, -(SWIPE_UP - 1)), false);
    assert.equal(swipedUp(60, -SWIPE_UP), false);
    assert.equal(swipedUp(0, SWIPE_UP), false);
  });

  it("opens the switcher with one tap on the mustache when the home is in front with nothing over it", () => {
    const home = { app: false, search: false, quick: false, switcher: false, list: false, locked: false };
    assert.equal(homeOpensSwitcher(home), true);
    for (const over of ["app", "search", "quick", "switcher", "list", "locked"]) assert.equal(homeOpensSwitcher({ ...home, [over]: true }), false, over);
  });
});
