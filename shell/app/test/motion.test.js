import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { flipTransform, releaseDecision, springCurve } from "../src/lib/motion-math.js";

/** @param {string} easing @returns {number[]} */
const pointsOf = (easing) => easing.slice("linear(".length, -1).split(", ").map(Number);

describe("motion", () => {
  it("draws a spring from 0 to 1 that rests, overshooting only when underdamped", () => {
    const smooth = springCurve({ stiffness: 220, damping: 28, mass: 1 });
    const points = pointsOf(smooth.easing);
    assert.equal(points[0], 0);
    assert.equal(points[points.length - 1], 1);
    assert.ok(Math.max(...points) <= 1.001, "a nearly critical spring does not overshoot");
    assert.ok(smooth.ms > 300 && smooth.ms < 900, String(smooth.ms));
    const bouncy = pointsOf(springCurve({ stiffness: 300, damping: 18, mass: 1 }).easing);
    assert.ok(Math.max(...bouncy) > 1.05, "an underdamped spring overshoots");
  });

  it("starts a spring at the finger's speed, so a flick arrives sooner", () => {
    const params = { stiffness: 220, damping: 28, mass: 1 };
    const still = pointsOf(springCurve(params, 0).easing);
    const flung = pointsOf(springCurve(params, 6).easing);
    assert.ok((flung[3] ?? 0) > (still[3] ?? 0), "further along after 50 ms");
  });

  it("puts a box back where it was with one translate and one scale", () => {
    const from = { left: 40, top: 600, width: 100, height: 100 };
    const to = { left: 0, top: 0, width: 400, height: 800 };
    assert.equal(flipTransform(from, to), "translate(40px, 600px) scale(0.25, 0.125)");
    assert.equal(flipTransform(to, to), "translate(0px, 0px) scale(1, 1)");
  });

  it("completes a released gesture past half way or flicked on, and returns one flicked back", () => {
    assert.equal(releaseDecision(0.6, 0), true);
    assert.equal(releaseDecision(0.4, 0), false);
    assert.equal(releaseDecision(0.2, 3), true);
    assert.equal(releaseDecision(0.9, -3), false);
  });
});
