import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { BLOCK, blocksOf, contrast, dateText, greeting, lineApp, lineWord, songAt, timeLeft } from "../src/lib/look.js";

const record = JSON.parse(readFileSync(new URL("../app.json", import.meta.url), "utf8"));

describe("the face's words", () => {
  it("writes the date as the lock does and greets by the hour, to the first name", () => {
    const afternoon = new Date(2026, 11, 2, 14, 32);
    assert.equal(dateText(afternoon), "Wednesday · 2 December");
    assert.equal(greeting(afternoon, "Alan Meira"), "Good afternoon, Alan");
    assert.equal(greeting(new Date(2026, 11, 2, 8, 0), ""), "Good morning");
    assert.equal(greeting(new Date(2026, 11, 2, 21, 0), "Ana"), "Good evening, Ana");
  });
});

describe("the apps in blocks", () => {
  it("keeps the person's own block first and cuts the rest in blocks of ten", () => {
    const pinned = Array.from({ length: 4 }, (_, i) => "p" + String(i));
    const others = Array.from({ length: 13 }, (_, i) => "o" + String(i));
    const blocks = blocksOf(pinned, others, BLOCK);
    assert.deepEqual(blocks.map((block) => block.length), [4, 10, 3]);
    assert.deepEqual(blocks[0], pinned);
    assert.equal(blocks[1]?.[0], "o0");
  });

  it("moves a first block too long for one into the next, and has none for nothing", () => {
    assert.deepEqual(blocksOf([1, 2, 3], [4], 2), [[1, 2], [3, 4]]);
    assert.deepEqual(blocksOf([], [], 10), []);
  });
});

describe("the lines as doors", () => {
  it("open their app, and the weather opens none", () => {
    assert.equal(lineApp("messages"), "messages");
    assert.equal(lineApp("next"), "tasks");
    assert.equal(lineApp("playing"), "music");
    assert.equal(lineApp("weather"), "");
  });

  it("become words with their line as the caption", () => {
    assert.deepEqual(lineWord({ kind: "next", label: "Next", text: "Book the flat", detail: "14:00" }), { word: "Today", caption: "Book the flat · 14:00", app: "tasks" });
  });
});

describe("the music", () => {
  it("follows a playing song by the clock and counts the time left down", () => {
    const playing = { playing: true, position: 60, duration: 221, at: 0 };
    assert.equal(songAt(playing, 5000), 65);
    assert.equal(songAt({ ...playing, playing: false }, 5000), 60);
    assert.equal(timeLeft(60, 221), "-2:41");
  });
});

describe("the record", () => {
  it("is a home with the lock's presets, each readable (4.5:1), starting on Cobalt", () => {
    assert.equal(record.kind, "home");
    assert.equal(record.home.defaultTheme, "cobalt");
    for (const theme of record.home.themes) {
      assert.ok(contrast(theme.ink, theme.ground) >= 4.5, theme.id);
      assert.ok(contrast(theme.inkDim, theme.ground) >= 4.5, theme.id);
    }
  });

  it("offers its layouts and its marks, each with a known default", () => {
    const options = Object.fromEntries(record.home.options.map((/** @type {{ id: string, choices: { id: string }[], default: string }} */ option) => [option.id, option]));
    assert.deepEqual(options.layout.choices.map((/** @type {{ id: string }} */ c) => c.id), ["lines", "words"]);
    assert.deepEqual(options.marks.choices.map((/** @type {{ id: string }} */ c) => c.id), ["square", "glyph", "plain"]);
    assert.equal(options.layout.default, "lines");
    assert.equal(options.marks.default, "square");
  });
});
