import test from "node:test";
import assert from "node:assert/strict";
import { PREVIEW_DOCK, PREVIEW_HEIGHT, PREVIEW_TILES, PREVIEW_WIDTH, fit, measure, pack, previewLayout } from "../src/lib/settings-preview.js";

test("the phone's grid divides the width into four units", () => {
  const { u, s, N } = measure(PREVIEW_WIDTH, PREVIEW_HEIGHT);
  assert.ok(u > 0 && s > 0);
  assert.equal(N, 15);
  assert.ok(Math.abs(u * 4 + 18 + 32 - PREVIEW_WIDTH) < 0.001);
});

test("packing places every tile without overlap", () => {
  const placed = pack(PREVIEW_TILES);
  assert.equal(placed.length, PREVIEW_TILES.length);
  const used = new Set();
  for (const tile of placed) {
    const startRow = tile.row ?? 0;
    const startCol = tile.col ?? 0;
    for (let row = startRow; row < startRow + tile.steps; row += 1)
      for (let col = startCol; col < startCol + tile.cols; col += 1) {
        const key = row + ":" + col;
        assert.equal(used.has(key), false, "two tiles share " + key);
        used.add(key);
      }

  }
});

test("a short screen drops the least wanted tiles first", () => {
  const kept = fit(PREVIEW_TILES, 8);
  assert.ok(kept.length < PREVIEW_TILES.length);
  assert.equal(kept.some((tile) => tile.priority === 4), false);
});

test("the layout keeps the dock on the last step", () => {
  const { tiles, dock } = previewLayout();
  assert.equal(dock.length, PREVIEW_DOCK.length);
  for (const entry of dock) {
    assert.ok(entry.box.x >= 0);
    assert.ok(entry.box.x + entry.box.width <= PREVIEW_WIDTH);
    assert.ok(entry.box.y + entry.box.height <= PREVIEW_HEIGHT);
  }
  for (const tile of tiles) {
    assert.ok(tile.box.x >= 0 && tile.box.x + tile.box.width <= PREVIEW_WIDTH);
    assert.ok(tile.box.y >= 0 && tile.box.y + tile.box.height < dock[0].box.y);
  }
});

test("the new home's tiles and dock sit where the preview draws them", () => {
  const { u, s } = measure(PREVIEW_WIDTH, PREVIEW_HEIGHT);
  const { tiles, dock } = previewLayout();
  const today = tiles.find((tile) => tile.id === "today");
  assert.ok(today !== undefined, "Today is drawn");
  assert.equal(today.box.x, 16);
  assert.equal(today.box.y, 44 + 6 + 4 * s, "Today starts after Me and Messages");
  assert.equal(today.box.width, 4 * u + 3 * 6);
  assert.equal(today.box.height, 4 * s - 6);

  const field = dock.find((entry) => entry.id === "field");
  assert.ok(field !== undefined, "the dock's field is drawn");
  assert.equal(field.box.x, 16 + (u + 6), "the field spans the dock's middle columns");
  assert.equal(field.box.y, PREVIEW_HEIGHT - 76 - (s - 6), "the dock rests on the navigation bar's clear edge");
  assert.equal(field.box.width, 2 * u + 6);
  assert.equal(field.box.height, s - 6);
});
