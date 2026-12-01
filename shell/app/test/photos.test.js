import { test } from "node:test";
import assert from "node:assert/strict";
import { clamp, dayLabel, dayStart, fullDate, groupByDay, megabytes, photoCaption, sizeText, timeLabel } from "../src/lib/photos.js";

/** @typedef {import("../../contract.ts").PhotoEntry} PhotoEntry */

/**
 * @param {number} takenAt
 * @param {string} [name]
 * @param {string} [camera]
 * @returns {PhotoEntry}
 */
const photo = (takenAt, name = "IMG.jpg", camera = "Wide · 12 MP") => ({ name, takenAt, width: 4032, height: 3024, camera, bytes: 2400000 });

const now = new Date(2026, 0, 15, 12, 0, 0).getTime();
const today = new Date(2026, 0, 15, 14, 32, 0).getTime();
const yesterday = new Date(2026, 0, 14, 18, 8, 0).getTime();
const older = new Date(2026, 0, 12, 11, 42, 0).getTime();

test("dayStart is midnight of the day the time falls in", () => {
  assert.equal(dayStart(today), new Date(2026, 0, 15).getTime());
});

test("dayLabel names today and yesterday, then the weekday and date", () => {
  assert.equal(dayLabel(today, now), "Today");
  assert.equal(dayLabel(yesterday, now), "Yesterday");
  assert.equal(dayLabel(older, now), "Monday 12 January");
});

test("timeLabel writes the local hour and minute", () => {
  assert.equal(timeLabel(today), "14:32");
  assert.equal(timeLabel(Number.NaN), "");
});

test("fullDate writes the weekday, date and time", () => {
  assert.equal(fullDate(today), "Thursday 15 January 2026, 14:32");
  assert.equal(fullDate(Number.NaN), "");
});

test("megabytes keeps one decimal", () => {
  assert.equal(megabytes(2400000), "2.3");
  assert.equal(megabytes(0), "0.0");
  assert.equal(megabytes(undefined), "0.0");
});

test("sizeText and photoCaption name the pixels and the camera", () => {
  assert.equal(sizeText(photo(today)), "4032 × 3024");
  assert.equal(photoCaption(photo(today)), "Wide · 12 MP · 4032 × 3024");
  assert.equal(photoCaption(photo(today, "IMG.jpg", "")), "4032 × 3024");
});

test("clamp keeps a value between its ends", () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(clamp(2, 0, 3), 2);
});

test("groupByDay gathers consecutive photos of one day under its label", () => {
  const groups = groupByDay([photo(today, "a"), photo(today - 60000, "b"), photo(yesterday, "c"), photo(older, "d")], now);
  assert.deepEqual(groups.map((group) => group.label), ["Today", "Yesterday", "Monday 12 January"]);
  assert.deepEqual(groups.map((group) => group.photos.map((entry) => entry.name)), [["a", "b"], ["c"], ["d"]]);
});
