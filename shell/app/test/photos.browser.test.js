import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import { demoStores } from "./fixtures/demo-worker.js";
import manifest from "../.light/app.js";
import photos from "../src/controllers/photos.js";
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
const until = async (check, timeout = 4000) => {
  const end = Date.now() + timeout;
  for (;;) {
    if (check()) return;
    if (Date.now() >= end) throw new Error("timed out waiting");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

/**
 * @param {EventTarget} target
 * @param {string} type
 * @param {{ x?: number, y?: number, id?: number }} [init]
 */
const point = (target, type, { x = 0, y = 0, id = 1 } = {}) =>
  target.dispatchEvent(new PointerEvent(type, {
    pointerId: id, clientX: x, clientY: y, button: 0, pointerType: "touch",
    bubbles: true, composed: true, cancelable: true,
  }));

/** @param {Element} element */
const capture = (element) => {
  for (let at = /** @type {Element | null} */ (element); at !== null; at = at.parentElement)
    Object.assign(at, {
      setPointerCapture() {},
      releasePointerCapture() {},
      hasPointerCapture() { return true; },
    });
};

describe("Photos, on the demo backend", () => {
  before(async () => {
    page = await openPage(manifest, { args: { backend: "demo", setup: "skip", boot: "fast" }, stores: demoStores() });
  });

  after(async () => {
    await page?.stop();
  });

  it("opens a photo, swipes to the next, shows its info and deletes it", async () => {
    windows.open("photos");
    await opened().find("carlos-app-photos");
    await photos.refresh();
    await until(() => photos.photos.value.length > 1);
    await opened().settle();

    const first = photos.photos.value[0];
    const second = photos.photos.value[1];
    assert.ok(first !== undefined && second !== undefined);

    const cell = await opened().find("carlos-app-photos .photos-cell");
    cell.click();
    await until(() => photos.viewerOpen.value && photos.viewIndex.value === 0);
    await opened().settle();
    assert.equal(photos.currentPhoto.value?.name, first.name);

    const stage = await opened().find("carlos-app-photos .pv-stage");
    capture(stage);
    point(stage, "pointerdown", { x: 300, y: 400 });
    point(stage, "pointermove", { x: 200, y: 400 });
    point(stage, "pointerup", { x: 200, y: 400 });
    await until(() => photos.viewIndex.value === 1);
    await opened().settle();
    assert.equal(photos.currentPhoto.value?.name, second.name);

    const info = await opened().find('carlos-app-photos carlos-command-bar [part~=carlos-command-bar-item][aria-label="Info"]');
    info.click();
    await until(() => photos.sheet.value?.kind === "info");
    await opened().find("carlos-app-photos carlos-sheet");
    await opened().shows("Taken");
    const done = await opened().find("carlos-app-photos .pv-actions .pv-btn");
    done.click();
    await until(() => photos.sheet.value === null);

    const remove = await opened().find('carlos-app-photos carlos-command-bar [part~=carlos-command-bar-item][aria-label="Delete"]');
    remove.click();
    await until(() => photos.sheet.value?.kind === "delete");
    await opened().settle();
    const count = photos.photos.value.length;
    const confirm = await opened().find("carlos-app-photos .pv-actions .pv-btn.primary");
    confirm.click();
    await until(() => photos.photos.value.length === count - 1 && !photos.photos.value.some((photo) => photo.name === second.name));
    assert.equal(photos.photos.value.some((photo) => photo.name === second.name), false);
  });
});
