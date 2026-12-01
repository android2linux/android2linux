import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { backdropPlacement } from "../src/lib/backdrop.js";

/** @param {string} value @returns {number[]} */
const numbers = (value) => (value.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
/** @param {number | undefined} actual @param {number} expected */
const near = (actual, expected) => assert.ok(Math.abs((actual ?? NaN) - expected) < 0.01, String(actual) + " != " + String(expected));

describe("backdrop", () => {
  it("covers a 390 x 844 viewport with a 1170 x 2532 picture without cropping it", () => {
    const placed = backdropPlacement(1170, 2532, 390, 844, 0, 0);
    const [width, height] = numbers(placed.size);
    const [x, y] = numbers(placed.position);
    near(width, 390);
    near(height, 844);
    near(x, 0);
    near(y, 0);
  });

  it("crops the sides of a wider viewport and centres the picture", () => {
    const placed = backdropPlacement(1170, 2532, 1080, 2400, 0, 0);
    const [width, height] = numbers(placed.size);
    const [x, y] = numbers(placed.position);
    near(width, (1170 * 2400) / 2532);
    near(height, 2400);
    near(x, (1080 - (1170 * 2400) / 2532) / 2);
    near(y, 0);
  });

  it("shifts the picture by the tile's place, so the tile shows its own slice", () => {
    const placed = backdropPlacement(1170, 2532, 390, 844, 120, 300);
    const [x, y] = numbers(placed.position);
    near(x, -120);
    near(y, -300);
  });
});
