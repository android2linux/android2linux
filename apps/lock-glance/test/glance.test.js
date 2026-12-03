import assert from "node:assert/strict";
import { describe, it } from "node:test";
import lock, { EMPTY } from "../src/controllers/lock.js";
import { clockText, dateText, donePercent, releaseDecision, shellImage } from "../src/lib/glance.js";

describe("the tiles' words", () => {
  it("writes the time and the date as the old lock did", () => {
    const date = new Date(2026, 11, 2, 20, 2);
    assert.equal(clockText(date), "20:02");
    assert.equal(dateText(date), "Wednesday, 2 December");
  });

  it("fills Today's bar by what is done", () => {
    assert.equal(donePercent(3, 7), 43);
    assert.equal(donePercent(0, 0), 0);
    assert.equal(donePercent(9, 7), 100);
  });
});

describe("the swipe", () => {
  it("opens past half the way or when flicked up, and stays when flicked back", () => {
    assert.equal(releaseDecision(0.6, 0), true);
    assert.equal(releaseDecision(0.3, 0), false);
    assert.equal(releaseDecision(0.1, 2), true);
    assert.equal(releaseDecision(0.9, -2), false);
  });
});

describe("the shell's files", () => {
  it("names carlOS's path first and the tab's after it", () => {
    assert.equal(shellImage("/.carlos/wallpapers/dunes-mist.jpg"), "url(\"/.carlos/wallpapers/dunes-mist.jpg\"), url(\"/assets/wallpapers/dunes-mist.jpg\")");
    assert.equal(shellImage("/.carlos/icons/os-sun.svg"), "url(\"/.carlos/icons/os-sun.svg\"), url(\"/icons/os-sun.svg\")");
    assert.equal(shellImage("data:image/png;base64,AA"), "url(\"data:image/png;base64,AA\")");
    assert.equal(shellImage(""), "none");
  });
});

describe("the lock controller", () => {
  it("starts on the face with nothing to show until carlOS answers", () => {
    assert.equal(lock.phase.value, "face");
    assert.deepEqual(lock.glance.value, EMPTY);
  });
});
