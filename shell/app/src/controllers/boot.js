/**
 * @file The boot's handover: from the first paint the shell shows what the boot splash showed, the
 * mustache centred on the lock look's ground, and holds it until the lock screen has drawn its first
 * frame (a look such as Mustache starts on that same picture), then fades away. A look whose first
 * frame matches the splash takes over without a seam; the shell answers its `lock.shown` once the
 * layer is gone, so the look starts moving only when it can be seen.
 */
import { Controller } from "@lightstart/light/controller/class";
import { effect, signal } from "@lightstart/light/signals";
import app from "../app.js";
import lock from "./lock.js";
import system from "./system.js";
import { animate, reducedMotion, wait } from "../attach/motion.js";

/** The longest the layer waits for the lock screen. */
export const CAP_MS = 8000;
/** How long the layer takes to fade once the lock screen is drawn. */
export const FADE_MS = 220;

/**
 * Whether the boot hands over at once.
 * @param {string} boot
 * @returns {boolean}
 */
export const bootIsFast = (boot) => boot === "fast";

/**
 * Whether what the boot waits for is on the screen: no lock at the start (a desktop), the lock
 * look's first frame, or the shell's own lock in its place.
 * @param {{ compact: boolean, locked: boolean, packageShown: boolean, fellBack: boolean }} state
 * @returns {boolean}
 */
export const lockDrawn = (state) => !state.compact || (state.locked && (state.packageShown || state.fellBack));

/** @returns {Promise<void>} */
const afterFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

class Boot extends Controller {
  /** True once the boot has handed over to the shell. @type {import("@lightstart/light/signals").Signal<boolean>} */
  done = signal(false);

  /** @type {Animation | null} */
  _fade = null;
  /** @type {Array<() => void>} */
  _waiting = [];
  _generation = 0;

  constructor() {
    super("boot");
  }

  disconnected() {
    this._fade?.cancel();
    this._fade = null;
    return null;
  }

  /**
   * Hold the layer until the lock screen is drawn, then fade it out.
   * @param {HTMLElement} layer
   * @returns {Promise<void>}
   */
  async play(layer) {
    const token = ++this._generation;
    const cap = wait(CAP_MS);
    await Promise.race([this._lockDrawn(), cap.done]);
    cap.cancel();
    if (token !== this._generation) return;
    if (!bootIsFast(app.args.string("boot") ?? "") && !reducedMotion()) {
      this._fade = animate(layer, [{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: "ease", fill: "both" });
      await this._fade.finished.catch(() => undefined);
      if (token !== this._generation) return;
    }
    document.body.style.removeProperty("background");
    this.done.value = true;
    for (const resolve of this._waiting.splice(0)) resolve();
  }

  /**
   * Settles once the boot has handed over (at once when it has).
   * @returns {Promise<void>}
   */
  whenDone() {
    if (this.done.value) return Promise.resolve();
    return new Promise((resolve) => this._waiting.push(resolve));
  }

  /** @returns {Promise<void>} */
  _lockDrawn() {
    return new Promise((resolve) => {
      /** @type {{ dispose(): void } | null} */
      let stop = null;
      let finished = false;
      stop = effect(() => {
        const drawn = lockDrawn({ compact: system.size.value === "compact", locked: lock.locked.value, packageShown: lock.packageShown.value, fellBack: lock.fellBack.value });
        if (!drawn || finished) return;
        finished = true;
        queueMicrotask(() => stop?.dispose());
        const fonts = document.fonts?.ready ?? Promise.resolve();
        fonts.then(() => afterFrame().then(() => resolve()), () => resolve());
      });
    });
  }
}

export default new Boot();
