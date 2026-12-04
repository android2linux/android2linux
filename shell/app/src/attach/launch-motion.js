/**
 * @file An app opens out of what was pressed to open it and goes back into it on Home (MOTION.md,
 * transition 1, phone only). The press is remembered as it happens (a tile, a dock square, the icon
 * of an app's row); when the app's window takes the screen it grows from that box by a clip on the
 * smooth spring under a veil of the tile's colour, Start leaning back behind it. On Home it shrinks
 * into the same box, or, with none on screen, falls back a little and fades.
 */
import { animate, cascadeIn, spring } from "./motion.js";

const ORIGIN_MAX_AGE = 1500;

/** @typedef {{ element: Element, rect: DOMRect, colour: string }} Origin */

/** @param {EventTarget | null} target */
const originOf = (target) => {
  if (!(target instanceof Element)) return null;
  const tile = target.closest(".tile, .dock-app, .dock4 .sq");
  if (tile !== null) return tile;
  const row = target.closest(".menu .app, .search-cell");
  if (row !== null) return row.querySelector(".app-icon") ?? row;
  return null;
};

/** @param {Element} element */
const colourOf = (element) => {
  for (let node = /** @type {Element | null} */ (element); node instanceof Element; node = node.firstElementChild) {
    const colour = getComputedStyle(node).backgroundColor;
    if (colour && colour !== "transparent" && colour !== "rgba(0, 0, 0, 0)") return colour;
  }
  return "var(--color-surface)";
};

/**
 * @param {DOMRect} rect
 * @param {DOMRect} frame
 */
const insetFor = (rect, frame) =>
  "inset(" + [rect.top - frame.top, frame.right - rect.right, frame.bottom - rect.bottom, rect.left - frame.left].map((value) => Math.max(0, Math.round(value)) + "px").join(" ") + ")";

/** @param {Element} element */
const visible = (element) => {
  if (!element.isConnected) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return null;
  if (rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) return null;
  return rect;
};

/**
 * @param {{ startElement: () => Element | null, compact: () => boolean }} options
 * @returns {{ opened: (appId: string, windowElement: HTMLElement) => void, closing: (appId: string, windowElement: HTMLElement, then: () => void) => void, finish: () => void, dispose: () => void }}
 */
export const attachLaunchMotion = ({ startElement, compact }) => {
  /** @type {(Origin & { at: number }) | null} */
  let pressed = null;
  /** @type {Map<string, Origin>} */
  const origins = new Map();
  /** @type {{ animations: Animation[], done: () => void } | null} */
  let running = null;

  /** @param {PointerEvent} event */
  const onPress = (event) => {
    const element = originOf(event.target);
    const rect = element === null ? null : visible(element);
    pressed = element === null || rect === null ? null : { element, rect, colour: colourOf(element), at: performance.now() };
  };
  document.addEventListener("pointerdown", onPress, { capture: true });

  /** @param {boolean} on */
  const holdStart = (on) => document.body.classList.toggle("motion-hold-start", on);

  const finish = () => {
    if (running === null) return;
    const current = running;
    running = null;
    for (const animation of current.animations) animation.finish();
    current.done();
  };

  /**
   * @param {Animation[]} animations
   * @param {() => void} done
   */
  const run = (animations, done) => {
    running = { animations, done };
    Promise.all(animations.map((animation) => animation.finished)).then(() => {
      if (running !== null && running.animations === animations) {
        running = null;
        done();
      }
    }, () => {});
  };

  /**
   * @param {string} appId
   * @param {HTMLElement} windowElement
   */
  const opened = (appId, windowElement) => {
    finish();
    const press = pressed;
    pressed = null;
    const back = startElement();
    if (!compact() || press === null || back === null || performance.now() - press.at > ORIGIN_MAX_AGE) return;
    origins.set(appId, { element: press.element, rect: press.rect, colour: press.colour });
    const frame = windowElement.getBoundingClientRect();
    const veil = document.createElement("div");
    veil.className = "launch-veil";
    veil.style.background = press.colour;
    windowElement.append(veil);
    press.element.classList.add("launch-source");
    holdStart(true);
    const grow = spring("smooth");
    const animations = [
      animate(windowElement, [{ clipPath: insetFor(press.rect, frame) }, { clipPath: "inset(0px)" }], { easing: "spring:smooth" }),
      animate(veil, [{ opacity: 1 }, { opacity: 1, offset: 0.3, easing: "ease-out" }, { opacity: 0 }], { duration: grow.ms, easing: "linear" }),
      animate(back, [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(0.94)", opacity: 0.6 }], { duration: "move", easing: "ease" }),
    ];
    queueMicrotask(() => cascadeIn(windowElement, { delay: grow.ms * 0.25 }));
    run(animations, () => {
      veil.remove();
      press.element.classList.remove("launch-source");
      for (const animation of animations) animation.cancel();
      holdStart(false);
    });
  };

  /**
   * @param {string} appId
   * @param {HTMLElement} windowElement
   * @param {() => void} then
   */
  const closing = (appId, windowElement, then) => {
    finish();
    const back = startElement();
    if (!compact() || back === null) {
      then();
      return;
    }
    const origin = origins.get(appId);
    const to = origin === undefined ? null : visible(origin.element) ?? origin.rect;
    const frame = windowElement.getBoundingClientRect();
    holdStart(true);
    /** @type {Animation[]} */
    let animations;
    /** @type {HTMLElement | null} */
    let veil = null;
    if (origin !== undefined && to !== null) {
      veil = document.createElement("div");
      veil.className = "launch-veil";
      veil.style.background = origin.colour;
      windowElement.append(veil);
      origin.element.classList.add("launch-source");
      animations = [
        animate(windowElement, [{ clipPath: "inset(0px)" }, { clipPath: insetFor(to, frame) }], { duration: "move", easing: "ease-in-out" }),
        animate(veil, [{ opacity: 0, easing: "ease-in" }, { opacity: 1, offset: 0.6 }, { opacity: 1 }], { duration: "move", easing: "linear" }),
      ];
    } else
      animations = [animate(windowElement, [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(0.9)", opacity: 0 }], { duration: "leave", easing: "ease-in" })];

    animations.push(animate(back, [{ transform: "scale(0.94)", opacity: 0.6 }, { transform: "scale(1)", opacity: 1 }], { duration: "move", easing: "ease" }));
    const left = veil;
    run(animations, () => {
      then();
      left?.remove();
      origin?.element.classList.remove("launch-source");
      for (const animation of animations) animation.cancel();
      holdStart(false);
    });
  };

  return { opened, closing, finish, dispose: () => document.removeEventListener("pointerdown", onPress, { capture: true }) };
};
