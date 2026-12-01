import { test } from "node:test";
import assert from "node:assert/strict";
import { PLACES, randomIndex, stepIndex, timeText, yearText } from "../src/lib/music.js";

test("timeText formats a length as minutes and seconds", () => {
  assert.equal(timeText(0), "0:00");
  assert.equal(timeText(5), "0:05");
  assert.equal(timeText(65), "1:05");
  assert.equal(timeText(3599), "59:59");
  assert.equal(timeText(3600), "60:00");
  assert.equal(timeText(12.9), "0:12");
});

test("timeText reads a missing or impossible length as 0:00", () => {
  assert.equal(timeText(-1), "0:00");
  assert.equal(timeText(Number.NaN), "0:00");
  assert.equal(timeText(Number.POSITIVE_INFINITY), "0:00");
  assert.equal(timeText("30"), "0:00");
  assert.equal(timeText(undefined), "0:00");
});

test("yearText keeps a positive year and hides anything else", () => {
  assert.equal(yearText(2021), "2021");
  assert.equal(yearText(0), "");
  assert.equal(yearText(-4), "");
  assert.equal(yearText("1999"), "");
});

test("stepIndex wraps at either end", () => {
  assert.equal(stepIndex(0, 3, 1), 1);
  assert.equal(stepIndex(2, 3, 1), 0);
  assert.equal(stepIndex(0, 3, -1), 2);
  assert.equal(stepIndex(1, 0, 1), -1);
});

test("randomIndex never stays on the track it starts from", () => {
  assert.equal(randomIndex(0, 0), -1);
  assert.equal(randomIndex(0, 1), 0);
  const values = [0.5, 0.1];
  let at = 0;
  assert.equal(randomIndex(2, 4, () => values[at++] ?? 0.1), 0);
  assert.equal(randomIndex(2, 4, () => 0.1), 0);
});

test("the two places are now playing and the collection", () => {
  assert.deepEqual(PLACES.map((place) => place.id), ["now", "collection"]);
});
