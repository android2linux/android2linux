import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dateText } from "../look/words.js";

describe("the date words", () => {
  it("write the date as an eyebrow and, with a separator, as a sentence", () => {
    const date = new Date(2026, 11, 2, 9, 5);
    assert.equal(dateText(date), "Wednesday · 2 December");
    assert.equal(dateText(date, ", "), "Wednesday, 2 December");
  });
});
