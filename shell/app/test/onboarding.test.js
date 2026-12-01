import test from "node:test";
import assert from "node:assert/strict";
import {
  HINTS,
  PROJECT_COLORS,
  STEP_COUNT,
  SUGGESTIONS,
  canAddProject,
  firstNameOf,
  initialOf,
  primaryLabel,
  projectColor,
  shouldStart,
} from "../src/lib/onboarding.js";

test("the steps and their words are the old shell's", () => {
  assert.equal(STEP_COUNT, 5);
  assert.equal(HINTS.length, 3);
  assert.ok(SUGGESTIONS.includes("A trip"));
  assert.equal(PROJECT_COLORS.length, 8);
  assert.equal(primaryLabel(0), "Start");
  assert.equal(primaryLabel(4), "Start");
  assert.equal(primaryLabel(2), "Continue");
});

test("a name's initial and first word are trimmed", () => {
  assert.equal(initialOf("  ana maria "), "A");
  assert.equal(initialOf(""), "");
  assert.equal(firstNameOf("  Ana Maria "), "Ana");
  assert.equal(firstNameOf("   "), "");
});

test("a project joins once, and only while there is room", () => {
  assert.equal(canAddProject("Taxes", []), true);
  assert.equal(canAddProject("   ", []), false);
  assert.equal(canAddProject("Taxes", ["Taxes"]), false);
  assert.equal(canAddProject("Taxes", ["A trip", "Moving house", "Taxes"]), false);
  assert.equal(canAddProject("A trip", ["Moving house"]), true);
});

test("the project colours follow the backend's palette and wrap", () => {
  assert.equal(projectColor(0), PROJECT_COLORS[0]);
  assert.equal(projectColor(7), PROJECT_COLORS[7]);
  assert.equal(projectColor(8), PROJECT_COLORS[0]);
  assert.equal(projectColor(-1), PROJECT_COLORS[7]);
});

test("setup=skip never starts the steps, the flag always does, else the first run alone", () => {
  assert.equal(shouldStart({ setup: "skip", onboarding: true, onboarded: false }), false);
  assert.equal(shouldStart({ onboarding: true, onboarded: true }), true);
  assert.equal(shouldStart({ onboarded: false }), true);
  assert.equal(shouldStart({ onboarded: true }), false);
  assert.equal(shouldStart({}), false);
});
