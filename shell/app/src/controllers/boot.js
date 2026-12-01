import { Controller } from "@lightstart/light/controller/class";
import { signal } from "@lightstart/light/signals";
import app from "../app.js";
import appearance from "./appearance.js";
import { greetingFor } from "../lib/greeting.js";
import { animate, reducedMotion, wait } from "../lib/motion.js";

/** The moment reads deliberately, never shorter than this and never longer than the cap. */
export const MIN_MS = 2600;
export const CAP_MS = 8000;
const LETTER_STEP_MS = 40;

/**
 * Whether the boot plays at once.
 * @param {string} boot
 * @returns {boolean}
 */
export const bootIsFast = (boot) => boot === "fast";

/**
 * Whether this is a replay: it plays the sequence without using up the first run.
 * @param {string} boot
 * @returns {boolean}
 */
export const bootIsReplay = (boot) => boot === "replay";

/**
 * Whether the person has never booted this install.
 * @param {boolean | undefined} booted
 * @returns {boolean}
 */
export const bootFirstRun = (booted) => booted !== true;

/**
 * @param {boolean | undefined} booted
 * @param {number} hour
 * @returns {string}
 */
export const bootCaption = (booted, hour) => greetingFor(hour, bootFirstRun(booted));

/**
 * @typedef {{ layer: HTMLElement, picture: HTMLElement, glow: HTMLElement, stage: HTMLElement, rule: HTMLElement, caption: HTMLElement, letters: HTMLElement[] }} BootRefs
 */

/** @returns {Promise<void>} */
const afterFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

class Boot extends Controller {
  /** True once the boot has handed over to the shell. @type {import("@lightstart/light/signals").Signal<boolean>} */
  done = signal(false);
  /** @type {import("@lightstart/light/signals").Signal<string>} */
  caption = signal("");

  /** @type {Animation[]} */
  _animations = [];
  _boot = "normal";
  _generation = 0;

  constructor() {
    super("boot");
  }

  connected() {
    return (async () => {
      await appearance.$ready;
      const boot = app.args.string("boot") ?? "normal";
      this._boot = boot;
      this.caption.value = bootCaption(appearance.saved.value?.booted, new Date().getHours());
      if (bootIsReplay(boot)) return;
      try {
        await appearance.save({ booted: true });
      } catch {}
    })();
  }

  disconnected() {
    this._cancelAll();
    return null;
  }

  /**
   * Play the boot in, wait for the lock screen, then fade it out.
   * @param {HTMLElement} layer
   * @returns {Promise<void>}
   */
  async play(layer) {
    await this.$ready;
    const token = ++this._generation;
    this._cancelAll();
    const refs = this._refs(layer);
    if (refs === null) return;
    const started = performance.now();
    this._playIn(refs);
    const cap = wait(CAP_MS);
    await Promise.race([this._waitLockReady(), cap.done]);
    cap.cancel();
    if (token !== this._generation) return;
    const min = bootIsFast(this._boot) ? 0 : MIN_MS;
    const elapsed = performance.now() - started;
    if (elapsed < min) await wait(min - elapsed).done;
    if (token !== this._generation) return;
    await this._playOut(refs);
    if (token !== this._generation) return;
    this.done.value = true;
  }

  /**
   * @param {HTMLElement} layer
   * @returns {BootRefs | null}
   */
  _refs(layer) {
    const picture = layer.querySelector(".boot-picture");
    const glow = layer.querySelector(".boot-glow");
    const stage = layer.querySelector(".boot-stage");
    const rule = layer.querySelector(".boot-rule");
    const caption = layer.querySelector(".boot-caption");
    if (!(picture instanceof HTMLElement) || !(glow instanceof HTMLElement) || !(stage instanceof HTMLElement) || !(rule instanceof HTMLElement) || !(caption instanceof HTMLElement)) return null;
    const letters = [...layer.querySelectorAll(".boot-letter")].filter((letter) => letter instanceof HTMLElement);
    return { layer, picture, glow, stage, rule, caption, letters: /** @type {HTMLElement[]} */ (letters) };
  }

  /** @param {BootRefs} refs */
  _playIn(refs) {
    if (reducedMotion()) {
      for (const letter of refs.letters) {
        letter.style.opacity = "1";
        letter.style.transform = "none";
      }
      refs.rule.style.opacity = "1";
      refs.rule.style.transform = "none";
      refs.caption.style.opacity = "1";
      refs.caption.style.transform = "none";
      refs.glow.style.opacity = "0.8";
      refs.picture.style.opacity = "0.5";
      refs.picture.style.transform = "scale(1.04)";
      return;
    }
    this._animations.push(animate(refs.picture, [
      { opacity: 0, transform: "scale(1.14)" },
      { opacity: 0.5, transform: "scale(1.04)" },
    ], { duration: 2600, easing: "ease", fill: "both" }));
    this._animations.push(animate(refs.glow, [
      { opacity: 0, transform: "translateY(12%)" },
      { opacity: 0.9, transform: "translateY(0%)" },
    ], { duration: 1300, easing: "ease", fill: "both" }));
    refs.letters.forEach((letter, index) => {
      this._animations.push(animate(letter, [
        { opacity: 0, transform: "translateY(8px)" },
        { opacity: 1, transform: "none" },
      ], { duration: 420, delay: 400 + index * LETTER_STEP_MS, easing: "ease", fill: "both" }));
    });
    this._animations.push(animate(refs.rule, [
      { opacity: 0, transform: "scaleX(0)" },
      { opacity: 1, transform: "scaleX(1)" },
    ], { duration: 300, delay: 1000, easing: "ease", fill: "both" }));
    this._animations.push(animate(refs.caption, [
      { opacity: 0, transform: "translateY(4px)" },
      { opacity: 1, transform: "none" },
    ], { duration: 520, delay: 1450, easing: "ease", fill: "both" }));
  }

  /** @param {BootRefs} refs @returns {Promise<void>} */
  async _playOut(refs) {
    const reduced = reducedMotion();
    const drift = reduced
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [
          { opacity: 1, transform: "translateY(0)" },
          { opacity: 0, transform: "translateY(-12px)" },
        ];
    this._animations.push(animate(refs.stage, drift, { duration: 300, easing: "ease-in", fill: "both" }));
    const pictureFrom = Number(getComputedStyle(refs.picture).opacity) || 0;
    this._animations.push(animate(refs.picture, [{ opacity: pictureFrom, transform: "scale(1.04)" }, { opacity: 1, transform: "scale(1)" }], { duration: 520, easing: "ease", fill: "both" }));
    const glowFrom = Number(getComputedStyle(refs.glow).opacity) || 0;
    this._animations.push(animate(refs.glow, [{ opacity: glowFrom }, { opacity: 0 }], { duration: 300, easing: "ease-in", fill: "both" }));
    const fade = animate(refs.layer, [{ opacity: 1 }, { opacity: 0 }], { duration: 320, delay: 360, easing: "ease", fill: "both" });
    this._animations.push(fade);
    await fade.finished.catch(() => undefined);
  }

  /** @returns {Promise<void>} */
  _waitLockReady() {
    return new Promise((resolve) => {
      let finished = false;
      const settle = () => {
        if (finished) return;
        finished = true;
        const fonts = document.fonts !== undefined && document.fonts.ready !== undefined ? document.fonts.ready : Promise.resolve();
        fonts.then(() => afterFrame().then(() => resolve()), () => resolve());
      };
      const ready = () => document.querySelector("#lock.lockscreen") !== null;
      if (ready()) {
        settle();
        return;
      }
      const observer = new MutationObserver(() => {
        if (!ready()) return;
        observer.disconnect();
        settle();
      });
      observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });
    });
  }

  _cancelAll() {
    for (const animation of this._animations)
      try {
        animation.cancel();
      } catch {}
    this._animations = [];
  }
}

export default new Boot();
