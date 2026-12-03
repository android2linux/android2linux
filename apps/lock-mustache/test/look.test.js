import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import lock, { COBALT } from "../src/controllers/lock.js";
import { PULL, clockParts, contrast, dateText, fontFace, linesBeside, progressOf, pulled, songAt, tiltOf, timeLeft } from "../src/lib/look.js";

const record = JSON.parse(readFileSync(new URL("../app.json", import.meta.url), "utf8"));

describe("the face's words", () => {
  it("writes the date as an eyebrow and the clock stacked", () => {
    const date = new Date(2026, 11, 2, 9, 5);
    assert.equal(dateText(date), "Wednesday · 2 December");
    assert.deepEqual(clockParts(date), ["09", "05"]);
  });
});

describe("the slide", () => {
  it("follows the finger from home to the lock", () => {
    assert.equal(progressOf(-30, 258), 0);
    assert.equal(progressOf(129, 258), 0.5);
    assert.equal(progressOf(400, 258), 1);
    assert.equal(progressOf(10, 0), 0);
  });

  it("lets the lock pull the mustache in over the last stretch only", () => {
    assert.equal(pulled(258 - PULL - 1, 258), false);
    assert.equal(pulled(258 - PULL, 258), true);
    assert.equal(pulled(500, 258), true);
  });

  it("tilts into the slide and not at rest", () => {
    assert.equal(tiltOf(0), 0);
    assert.equal(tiltOf(20), -3.5);
    assert.equal(tiltOf(200), -7);
  });
});

describe("the presets", () => {
  it("each have their ink and their labels readable on their ground (4.5:1)", () => {
    for (const theme of record.lock.themes) {
      assert.ok(contrast(theme.ink, theme.ground) >= 4.5, theme.id + " ink " + contrast(theme.ink, theme.ground).toFixed(2));
      assert.ok(contrast(theme.inkDim, theme.ground) >= 4.5, theme.id + " labels " + contrast(theme.inkDim, theme.ground).toFixed(2));
    }
  });

  it("start with Cobalt, the board's ground and cream", () => {
    assert.equal(record.lock.defaultTheme, "cobalt");
    const cobalt = record.lock.themes.find((/** @type {{ id: string }} */ theme) => theme.id === "cobalt");
    assert.equal(cobalt.ground, COBALT.ground);
    assert.equal(cobalt.ink, COBALT.ink);
  });
});

describe("the theme's font", () => {
  it("adds a face for a font file and none for the look's own", () => {
    assert.equal(fontFace("Selawik, sans-serif", ""), "");
    const rule = fontFace("\"Sora\", \"Segoe UI\", sans-serif", "/.carlos/fonts/sora.ttf");
    assert.match(rule, /font-family: "Sora"/);
    assert.match(rule, /url\("\/\.carlos\/fonts\/sora\.ttf"\), url\("\/assets\/fonts\/sora\.ttf"\)/);
  });
});

describe("the lock controller", () => {
  it("enters before it shows the face, and the face comes after the entry", () => {
    assert.equal(lock.phase.value, "entering");
    lock.entered();
    assert.equal(lock.phase.value, "face");
  });
});

describe("the music block", () => {
  const playing = { playing: true, position: 60, duration: 221, at: 0 };

  it("follows a playing song by the clock and holds a paused one, inside the song", () => {
    assert.equal(songAt(playing, 5000), 65);
    assert.equal(songAt({ ...playing, playing: false }, 5000), 60);
    assert.equal(songAt(playing, 999000), 221);
  });

  it("writes the time left counting down", () => {
    assert.equal(timeLeft(60, 221), "-2:41");
    assert.equal(timeLeft(221, 221), "-0:00");
  });

  it("makes the plain Playing line and the weather give way while it shows", () => {
    const lines = [{ kind: "messages" }, { kind: "next" }, { kind: "weather" }, { kind: "playing" }];
    assert.deepEqual(linesBeside(lines, true).map((line) => line.kind), ["messages", "next"]);
    assert.deepEqual(linesBeside(lines, false).map((line) => line.kind), ["messages", "next", "weather", "playing"]);
  });
});
