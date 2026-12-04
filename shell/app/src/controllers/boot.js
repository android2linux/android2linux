/**
 * @file The boot's handover: from the first paint the shell shows what the boot splash showed, the
 * mustache centred on the lock look's ground, and holds it until the lock screen has drawn its first
 * frame (a look such as Mustache starts on that same picture), then fades away. A look whose first
 * frame matches the splash takes over without a seam; the shell answers its `lock.shown` once the
 * layer is gone, so the look starts moving only when it can be seen. The boot layer's view
 * (carlos-boot) runs the fade; this holds whether the handover is done and whether it fades.
 */
import { Controller } from "@lightstart/light/controller/class";
import { effect, signal } from "@lightstart/light/signals";
import app from "../app.js";
import lock from "./lock.js";
import system from "./system.js";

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

class Boot extends Controller {
  /** True once the boot has handed over to the shell. @type {import("@lightstart/light/signals").Signal<boolean>} */
  done = signal(false);

  /** @type {Array<() => void>} */
  _waiting = [];

  constructor() {
    super("boot");
  }

  /** @returns {boolean} whether the layer fades (not on a fast boot) */
  fades() {
    return !bootIsFast(app.args.string("boot") ?? "") && !system.reducedMotion.peek();
  }

  /** The layer is gone: the shell has the screen. @returns {void} */
  handedOver() {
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

  /** @returns {Promise<void>} settles once what the boot waits for is on the screen */
  lockDrawn() {
    return new Promise((resolve) => {
      /** @type {{ dispose(): void } | null} */
      let stop = null;
      let finished = false;
      stop = effect(() => {
        const drawn = lockDrawn({ compact: system.size.value === "compact", locked: lock.locked.value, packageShown: lock.packageShown.value, fellBack: lock.fellBack.value });
        if (!drawn || finished) return;
        finished = true;
        queueMicrotask(() => stop?.dispose());
        resolve();
      });
    });
  }
}

export default new Boot();
