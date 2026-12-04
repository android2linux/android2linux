import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { songAt, timeLeft } from "../look/music.js";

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
});
