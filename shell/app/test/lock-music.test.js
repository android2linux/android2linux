import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CAPABILITIES } from "../src/lib/host-api.js";
import { SEEK_SLACK, expectedPosition, lockMusic, musicChanged, timeLeft } from "../src/lib/lock-music.js";

const song = { hasTrack: true, title: "Águas de Março", artist: "Elis & Tom", playing: true, position: 60, duration: 221 };

describe("what a lock screen knows of the music", () => {
  it("is the song while one is loaded, playing or paused", () => {
    assert.deepEqual(lockMusic(song, true, 1000), { title: "Águas de Março", artist: "Elis & Tom", playing: true, position: 60, duration: 221, at: 1000 });
    assert.equal(lockMusic({ ...song, playing: false }, true, 1000)?.playing, false);
  });

  it("is nothing when Settings keeps music off the lock, or nothing is loaded", () => {
    assert.equal(lockMusic(song, false, 1000), null);
    assert.equal(lockMusic({ ...song, hasTrack: false }, true, 1000), null);
    assert.equal(lockMusic({ ...song, title: "" }, true, 1000), null);
  });

  it("keeps the position inside the song", () => {
    assert.equal(lockMusic({ ...song, position: -5 }, true, 0)?.position, 0);
    assert.equal(lockMusic({ ...song, position: 999 }, true, 0)?.position, 221);
    assert.equal(lockMusic({ ...song, duration: Number.NaN }, true, 0)?.duration, 0);
  });
});

describe("when a lock is told again", () => {
  const sent = { title: "A", artist: "B", playing: true, position: 10, duration: 200, at: 0 };

  it("follows a playing song by the clock, a paused one stays", () => {
    assert.equal(expectedPosition(sent, 5000), 15);
    assert.equal(expectedPosition({ ...sent, playing: false }, 5000), 10);
  });

  it("not while the song plays on as the clock says", () => {
    assert.equal(musicChanged(sent, { ...sent, position: 15, at: 5000 }), false);
    assert.equal(musicChanged(sent, { ...sent, position: 15 + SEEK_SLACK - 0.5, at: 5000 }), false);
  });

  it("on another song, play or pause, a seek, or the music coming or going", () => {
    assert.equal(musicChanged(sent, { ...sent, title: "C" }), true);
    assert.equal(musicChanged(sent, { ...sent, playing: false }), true);
    assert.equal(musicChanged(sent, { ...sent, position: 120, at: 5000 }), true);
    assert.equal(musicChanged(sent, null), true);
    assert.equal(musicChanged(null, sent), true);
    assert.equal(musicChanged(null, null), false);
  });
});

describe("the time left", () => {
  it("counts down as the lock writes it", () => {
    assert.equal(timeLeft(60, 221), "-2:41");
    assert.equal(timeLeft(221, 221), "-0:00");
    assert.equal(timeLeft(300, 221), "-0:00");
  });
});

describe("the lock's music methods", () => {
  it("are lock methods with no capability of their own (a lock screen's alone)", () => {
    for (const method of ["lock.music", "lock.music.toggle", "lock.music.next", "lock.music.previous"]) assert.equal(Object.hasOwn(CAPABILITIES, method) && CAPABILITIES[/** @type {keyof typeof CAPABILITIES} */ (method)] === null, true, method);
  });
});
