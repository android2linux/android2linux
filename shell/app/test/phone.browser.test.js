import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import { demoStores } from "./fixtures/demo-worker.js";
import manifest from "../.light/app.js";
import phone from "../src/controllers/phone.js";
import preferences from "../src/controllers/preferences.js";
import start from "../src/controllers/start.js";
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
 * @param {{ x?: number, y?: number, id?: number, pointerType?: string }} [init]
 */
const point = (target, type, { x = 0, y = 0, id = 1, pointerType = "touch" } = {}) =>
  target.dispatchEvent(new PointerEvent(type, {
    pointerId: id, clientX: x, clientY: y, button: 0, pointerType,
    bubbles: true, composed: true, cancelable: true,
  }));

describe("Phone, on the demo backend", () => {
  before(async () => {
    page = await openPage(manifest, { args: { backend: "demo", setup: "skip", boot: "fast" }, stores: demoStores() });
  });

  after(async () => {
    await page?.stop();
  });

  it("clears the missed-call badge on Start when it opens", async () => {
    await until(() => start.missedCalls.value > 0);
    windows.open("phone");
    const host = await opened().find("carlos-app-phone");
    assert.ok(host instanceof HTMLElement);
    await until(() => preferences.saved.value?.callsSeenAt !== undefined && start.missedCalls.value === 0);
  });

  it("steps to the next pivot on a swipe left at the phone size", async () => {
    system.width.value = 390;
    const host = /** @type {HTMLElement} */ (document.querySelector("carlos-app-phone"));
    await until(() => phone.view.value === "recents");
    point(host, "pointerdown", { x: 300, y: 400 });
    point(host, "pointerup", { x: 200, y: 400 });
    await until(() => phone.view.value === "people");
    assert.equal(phone.view.value, "people");
  });
});
