import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import { worker } from "@lightstart/app/web/worker";
import { demoStores } from "./fixtures/demo-worker.js";
import manifest from "../.light/app.js";
import keyboard from "../src/controllers/keyboard.js";
import lock from "../src/controllers/lock.js";
import system from "../src/controllers/system.js";
import { REPEAT_DELAY, VARIANT_DELAY } from "../src/lib/keyboard.js";

/** @type {Awaited<ReturnType<typeof openPage>> | null} */
let page = null;
/** @type {HTMLInputElement | null} */
let field = null;
/** @type {Array<[string, unknown]>} */
let calls = [];
let originalRequest = worker.request.bind(worker);

const opened = () => {
  if (page === null) throw new Error("the page is not open");
  return page;
};

const input = () => {
  if (field === null) throw new Error("the field is not there");
  return field;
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

/** @param {number} ms */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @returns {HTMLElement} */
const keyboardElement = () => {
  const found = document.querySelector("carlos-keyboard");
  if (!(found instanceof HTMLElement)) throw new Error("no keyboard");
  return found;
};

/** @param {Element} element */
const captureless = (element) => {
  if (element instanceof HTMLElement) {
    element.setPointerCapture = () => undefined;
    element.releasePointerCapture = () => undefined;
    element.hasPointerCapture = () => false;
  }
};

/** @param {string} text */
const applyText = (text) => {
  const active = document.activeElement;
  if (!(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement)) return;
  const start = active.selectionStart ?? active.value.length;
  const end = active.selectionEnd ?? start;
  active.value = active.value.slice(0, start) + text + active.value.slice(end);
  active.setSelectionRange(start + text.length, start + text.length);
  setTimeout(() => active.dispatchEvent(new Event("input", { bubbles: true })), 0);
};

/** @param {string} key */
const applyKey = (key) => {
  const active = document.activeElement;
  if (!(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement)) return;
  const start = active.selectionStart ?? active.value.length;
  const end = active.selectionEnd ?? start;
  if (key === "Backspace") {
    const at = start === end ? Math.max(0, start - 1) : start;
    active.value = active.value.slice(0, at) + active.value.slice(end);
    active.setSelectionRange(at, at);
  } else if (key === "Enter") {
    active.value = active.value.slice(0, start) + "\n" + active.value.slice(end);
    active.setSelectionRange(start + 1, start + 1);
  } else return;
  setTimeout(() => active.dispatchEvent(new Event("input", { bubbles: true })), 0);
};

/**
 * @param {EventTarget} target
 * @param {string} type
 * @param {{ x?: number, y?: number, id?: number }} [init]
 */
const point = (target, type, { x = 0, y = 0, id = 1 } = {}) =>
  target.dispatchEvent(new PointerEvent(type, {
    pointerId: id,
    clientX: x,
    clientY: y,
    button: 0,
    pointerType: "touch",
    bubbles: true,
    composed: true,
    cancelable: true,
  }));

/**
 * @param {Element} element
 * @param {number} [id]
 */
const down = (element, id = 1) => {
  const rect = element.getBoundingClientRect();
  const at = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, id };
  point(element, "pointerdown", at);
  return at;
};

/**
 * @param {Element} element
 * @param {number} [id]
 */
const tap = async (element, id = 1) => {
  const at = down(element, id);
  point(keyboardElement(), "pointerup", at);
  await opened().settle();
};

/** @param {string} key @returns {Element} */
const keyOf = (key) => {
  const found = keyboardElement().querySelector('[data-key="' + key + '"]');
  if (!(found instanceof Element)) throw new Error("no key " + key);
  return found;
};

/** @param {string} value */
const focusField = async (value) => {
  input().blur();
  await opened().settle();
  input().value = value;
  input().setSelectionRange(value.length, value.length);
  input().focus();
  input().dispatchEvent(new Event("input", { bubbles: true }));
  await opened().settle();
  await until(() => keyboard.shown.value && !keyboardElement().hidden);
  captureless(keyboardElement());
};

/** @param {string} name @returns {unknown[]} */
const recorded = (name) =>
  calls
    .filter(([called]) => called === name)
    .map(([, payload]) => (Array.isArray(payload) ? payload[0] : payload));

describe("the on-screen keyboard, on the demo backend", () => {
  before(async () => {
    originalRequest = worker.request.bind(worker);
    worker.request = (name, payload) => {
      if (name === "insertText") {
        calls.push([name, payload]);
        applyText(String(payload));
        return Promise.resolve(true);
      }
      if (name === "pressKey") {
        calls.push([name, payload]);
        applyKey(String(payload));
        return Promise.resolve(true);
      }
      return originalRequest(name, payload);
    };
    page = await openPage(manifest, { args: { backend: "demo", setup: "skip", boot: "fast", tiles: "dark" }, stores: demoStores() });
    system.width.value = 390;
    lock.unlock();
    field = document.createElement("input");
    field.id = "keyboard-test-field";
    document.body.append(field);
    await opened().settle();
  });

  after(async () => {
    worker.request = originalRequest;
    field?.remove();
    await page?.stop();
  });

  beforeEach(async () => {
    calls = [];
    keyboard.offers.value = ["", "", ""];
    await focusField("m");
  });

  it("types a letter into the focused field", async () => {
    await tap(keyOf("char:a"));
    await until(() => recorded("insertText").includes("a"));
    await until(() => input().value === "ma");
    assert.equal(document.activeElement, input());
  });

  it("types a capital after shift", async () => {
    await tap(keyOf("action:shift"));
    assert.equal(keyboard.shift.value, "once");
    await tap(keyOf("char:b"));
    await until(() => recorded("insertText").includes("B"));
    await until(() => input().value === "mB");
    assert.equal(document.activeElement, input());
  });

  it("deletes with Backspace, and repeats while it is held", async () => {
    await focusField("ma");
    await tap(keyOf("action:backspace"));
    await until(() => input().value === "m");
    assert.deepEqual(recorded("pressKey"), ["Backspace"]);
    calls = [];
    const at = down(keyOf("action:backspace"), 2);
    try {
      await wait(REPEAT_DELAY + 220);
      assert.ok(recorded("pressKey").length >= 3, "the key kept repeating");
    } finally {
      point(keyboardElement(), "pointerup", at);
    }
    await opened().settle();
    assert.equal(document.activeElement, input());
  });

  it("shows the accents of a held letter and types the one chosen", async () => {
    const at = down(keyOf("char:a"), 3);
    await until(() => keyboardElement().querySelector('.variants .variant[data-char="á"]') !== null, VARIANT_DELAY + 3000);
    const variant = keyboardElement().querySelector('.variants .variant[data-char="á"]');
    assert.ok(variant instanceof Element);
    const rect = variant.getBoundingClientRect();
    const over = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, id: at.id };
    point(keyboardElement(), "pointermove", over);
    await opened().settle();
    point(keyboardElement(), "pointerup", over);
    await until(() => recorded("insertText").includes("á"));
    await until(() => input().value === "má");
    assert.equal(document.activeElement, input());
  });

  it("takes a long-press choice from where the finger lifts, with no move before it", async () => {
    const at = down(keyOf("char:a"), 5);
    await until(() => keyboardElement().querySelector('.variants .variant[data-char="á"]') !== null, VARIANT_DELAY + 3000);
    const variant = keyboardElement().querySelector('.variants .variant[data-char="á"]');
    assert.ok(variant instanceof Element);
    const rect = variant.getBoundingClientRect();
    const release = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, id: at.id };
    point(keyboardElement(), "pointerup", release);
    await until(() => recorded("insertText").includes("á"));
    await until(() => input().value === "má");
    assert.equal(document.activeElement, input());
  });

  it("keeps two fingers' presses apart", async () => {
    const first = down(keyOf("char:a"), 6);
    const second = down(keyOf("char:b"), 7);
    await until(() => recorded("insertText").includes("a"));
    await until(() => input().value === "ma");
    point(keyboardElement(), "pointerup", second);
    await until(() => recorded("insertText").includes("b"));
    await until(() => input().value === "mab");
    point(keyboardElement(), "pointerup", first);
    await opened().settle();
    assert.deepEqual(recorded("insertText"), ["a", "b"]);
    assert.equal(input().value, "mab");
    assert.equal(document.activeElement, input());
  });

  it("switches to the numbers and symbols layer and back", async () => {
    await tap(keyOf("action:layer"));
    assert.equal(keyboard.layer.value, "symbols");
    await opened().settle();
    assert.ok(keyboardElement().querySelector('[data-key="char:1"]') !== null);
    await tap(keyOf("action:layer"));
    assert.equal(keyboard.layer.value, "letters");
    await opened().settle();
    assert.ok(keyboardElement().querySelector('[data-key="char:a"]') !== null);
  });

  it("types a suggestion tapped in the strip", async () => {
    await focusField("");
    await tap(keyOf("char:h"));
    await tap(keyOf("char:e"));
    await tap(keyOf("char:l"));
    await until(() => input().value === "Hel");
    keyboard.offers.value = ["held", "hello", "help"];
    await opened().settle();
    const offer = [...keyboardElement().querySelectorAll(".sugg button")].find((button) => button.textContent === "hello");
    assert.ok(offer instanceof Element);
    const at = down(offer, 4);
    point(keyboardElement(), "pointerup", at);
    await until(() => recorded("insertText").includes("hello "));
    assert.equal(recorded("pressKey").length, 3);
    assert.equal(document.activeElement, input());
  });
});
