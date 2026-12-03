import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PHONE_WIDTH, TEXT_SIZES, layoutWidthOf, sizeOf, zoomFor } from "../src/lib/size.js";

describe("the phone's size and text size", () => {
  it("lays a phone out at 360 by default, narrower (larger) or wider (smaller) by the text size", () => {
    assert.equal(layoutWidthOf("default"), PHONE_WIDTH);
    assert.equal(layoutWidthOf("larger"), 300);
    assert.equal(layoutWidthOf("small"), 400);
    assert.equal(layoutWidthOf("huge"), PHONE_WIDTH);
    assert.deepEqual(TEXT_SIZES.map((size) => size.id), ["small", "default", "large", "larger"]);
  });

  it("zooms a phone's 540 px screen to its layout width, and nothing else", () => {
    assert.equal(zoomFor("compact", 540), 1.5);
    assert.equal(zoomFor("compact", 540, 300), 1.8);
    assert.equal(zoomFor("compact", 390), 1, "a phone-sized tab is not zoomed");
    assert.equal(zoomFor("expanded", 1920, 300), 1);
    assert.equal(sizeOf(540), "compact");
  });
});
