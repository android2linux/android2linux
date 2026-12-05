import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import { demoStores } from "./fixtures/demo-worker.js";
import manifest from "../.light/app.js";
import music from "../src/controllers/music.js";
import system from "../src/controllers/system.js";
import windows from "../src/controllers/windows.js";

/** @type {Awaited<ReturnType<typeof openPage>> | null} */
let page = null;

const opened = () => {
  if (page === null) throw new Error("the page is not open");
  return page;
};

/**
 * @param {() => boolean} check
 * @param {number} [timeout]
 * @returns {Promise<void>}
 */
const until = async (check, timeout = 6000) => {
  const end = Date.now() + timeout;
  for (;;) {
    if (check()) return;
    if (Date.now() >= end) throw new Error("timed out waiting");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

/** @param {string} label @returns {HTMLElement | null} */
const control = (label) => document.querySelector('carlos-app-music .music-control[aria-label="' + label + '"]');

const fakeAudio = () => {
  let paused = true;
  let currentTime = 0;
  const audio = {
    get paused() { return paused; },
    get currentTime() { return currentTime; },
    set currentTime(value) { currentTime = value; },
    get duration() { return 30; },
    src: "",
    pause() { paused = true; music.audioPlaying(false); },
    play() { paused = false; music.audioPlaying(true); return Promise.resolve(); },
    load() {},
    removeAttribute() { audio.src = ""; },
  };
  return /** @type {HTMLAudioElement} */ (/** @type {unknown} */ (audio));
};

describe("Music, on the demo backend", () => {
  before(async () => {
    page = await openPage(manifest, { args: { backend: "demo", setup: "skip", boot: "fast" }, stores: demoStores() });
    system.width.value = 390;
    windows.open("music");
    await until(() => music.albums.value.length > 0 && music.hasTrack.value);
    await opened().settle();
  });

  after(async () => {
    await page?.stop();
  });

  it("plays and pauses from the player's button", async () => {
    music.useAudio(fakeAudio());
    music.playing.value = false;
    await opened().settle();
    const play = control("Play");
    assert.ok(play instanceof HTMLElement, "the player offers Play");
    play.click();
    await until(() => music.playing.value);
    await until(() => control("Pause") !== null);
    const pause = control("Pause");
    assert.ok(pause instanceof HTMLElement);
    pause.click();
    await until(() => !music.playing.value);
  });

  it("opens an album from the collection and plays its first track", async () => {
    music.setPlace("collection");
    await until(() => document.querySelector('carlos-app-music .music-album[data-album="exotica"]') !== null);
    const album = document.querySelector('carlos-app-music .music-album[data-album="exotica"]');
    assert.ok(album instanceof HTMLElement);
    album.click();
    await until(() => music.place.value === "now");
    await until(() => music.title.value === "Exotica" && music.hasTrack.value);
    assert.equal(music.album.value, "Exotica");
  });

  it("plays the next track when Next is pressed", async () => {
    music.selectAlbum("jazz-hop", false);
    await opened().settle();
    await until(() => music.title.value === "Pacing");
    const next = control("Next");
    assert.ok(next instanceof HTMLElement);
    next.click();
    await until(() => music.title.value === "Make It Good");
    assert.equal(music.title.value, "Make It Good");
  });
});
