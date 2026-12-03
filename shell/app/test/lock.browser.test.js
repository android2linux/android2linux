import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import manifest from "../.light/app.js";
import lock from "../src/controllers/lock.js";
import lockLook from "../src/controllers/lock-look.js";

/** @import { App } from "../../contract.ts" */

/** @type {App} */
const plain = {
  id: "lock-plain",
  kind: "lockscreen",
  name: "Plain",
  description: "A lock with one button.",
  icon: { name: "", url: "", file: "", text: "", ink: false },
  color: "",
  categories: [],
  layouts: ["phone"],
  entry: "/test/fixtures/lock-plain/index.html",
  window: null,
  adapter: null,
  uses: [],
  version: "1.0.0",
  home: null,
  lock: {
    themes: [{ id: "cobalt", name: "Cobalt", ground: "#123456", ink: "#ffffff", inkDim: "#dddddd", accent: "#ffffff" }],
    defaultTheme: "cobalt",
    mark: "",
    preview: "",
  },
  source: "catalogue",
  tested: [],
};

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
const until = async (check, timeout = 5000) => {
  const end = Date.now() + timeout;
  for (;;) {
    if (check()) return;
    if (Date.now() >= end) throw new Error("timed out waiting");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

/** @returns {HTMLIFrameElement} */
const frame = () => {
  const found = document.querySelector(".lockscreen iframe");
  if (!(found instanceof HTMLIFrameElement)) throw new Error("no lock iframe");
  return found;
};

/** @param {string} digit */
const press = (digit) => {
  const key = document.querySelector('.lock-pin [data-digit="' + digit + '"]');
  if (!(key instanceof HTMLElement)) throw new Error("no digit " + digit);
  key.click();
};

describe("the lock's host on the demo backend", () => {
  before(async () => {
    page = await openPage(manifest, { args: { backend: "demo", setup: "skip", boot: "fast", theme: "dark" } });
  });

  after(async () => {
    await page?.stop();
  });

  it("shows the plain package in a frame and unlocks with no PIN", async () => {
    lockLook.looks.value = [plain];
    await lockLook.setLook("lock-plain");
    await opened().settle();
    lock.lock();
    await until(() => document.querySelector(".lockscreen iframe") !== null);
    await until(() => lock.packageShown.value);
    const unlock = frame().contentDocument?.getElementById("unlock");
    assert.ok(unlock !== null && unlock !== undefined);
    unlock.click();
    await until(() => !lock.locked.value);
  });

  it("falls back after three seconds when the package's files are missing", async () => {
    lockLook.looks.value = [{ ...plain, id: "lock-missing", entry: "/test/fixtures/lock-missing/index.html" }];
    await opened().settle();
    lock.lock();
    await opened().settle();
    assert.equal(document.querySelector("carlos-lock-fallback"), null);
    await until(() => document.querySelector("carlos-lock-fallback") !== null, 6000);
    assert.equal(lock.packageShown.value, false);
    lock.unlock();
  });

  it("shows the keypad, marks a wrong PIN and unlocks with the right one", async () => {
    const original = /** @type {{ __desktop?: (method: string, args: unknown[]) => Promise<unknown> }} */ (globalThis).__desktop;
    assert.equal(typeof original, "function");
    /** @type {{ __desktop?: (method: string, args: unknown[]) => Promise<unknown> }} */ (globalThis).__desktop = async (method, args) =>
      method === "pinRequired" ? { ok: true, value: true } : await /** @type {(method: string, args: unknown[]) => Promise<unknown>} */ (original)(method, args);
    try {
      lockLook.looks.value = [plain];
      await opened().settle();
      lock.lock();
      await until(() => lock.packageShown.value);
      const unlock = frame().contentDocument?.getElementById("unlock");
      assert.ok(unlock !== null && unlock !== undefined);
      unlock.click();
      await until(() => lock.pinShown.value);
      await opened().find(".lock-pin");
      await opened().shows("Enter PIN");
      for (const digit of "1111") press(digit);
      await until(() => lock.pinError.value === "Wrong PIN", 2500);
      await until(() => !lock.pinWrong.value, 1000);
      for (const digit of "2468") press(digit);
      await until(() => !lock.locked.value, 3000);
    } finally {
      /** @type {{ __desktop?: (method: string, args: unknown[]) => Promise<unknown> }} */ (globalThis).__desktop = original;
    }
  });
});
