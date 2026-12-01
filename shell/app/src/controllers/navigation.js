/**
 * @file The navigation controller.
 *
 * - `back`: one step back: the highest layer that takes it. Answers whether one did.
 * - `home`: home: every layer that closes on Home closes, then the windows go and Start shows.
 */
import { Controller } from "@lightstart/light/controller/class";

/**
 * A layer that answers Back or Home while it is up: the first-use steps, a sheet, search, the
 * keyboard, quick settings, the switcher, the app in front, Start's list. The highest priority that
 * answers `true` takes the press.
 * @typedef {{ priority: number, back?: () => boolean, home?: () => void }} Layer
 */

/** The priorities the shell's layers use, highest first. */
export const LAYER = Object.freeze({
  onboarding: 90,
  sheet: 80,
  search: 70,
  keyboard: 60,
  quick: 50,
  switcher: 40,
  app: 30,
  start: 20,
});

class Navigation extends Controller {
  /** @type {Set<Layer>} */
  layers = new Set();
  /** @type {Set<() => void>} */
  homeListeners = new Set();

  constructor() {
    super("navigation");
  }

  /**
   * Puts a layer up; answers the function that takes it down.
   * @param {Layer} layer
   * @returns {() => void}
   */
  layer(layer) {
    this.layers.add(layer);
    return () => {
      this.layers.delete(layer);
    };
  }

  /**
   * What Home does after the layers that close on it: the windows go and Start shows.
   * @param {() => void} fn
   * @returns {() => void}
   */
  onHome(fn) {
    this.homeListeners.add(fn);
    return () => {
      this.homeListeners.delete(fn);
    };
  }

  /** @returns {Layer[]} */
  ordered() {
    return [...this.layers].sort((a, b) => b.priority - a.priority);
  }

  back() {
    for (const layer of this.ordered()) if (layer.back !== undefined && layer.back()) return true;
    this.home();
    return false;
  }

  home() {
    for (const layer of this.ordered()) if (layer.home !== undefined) layer.home();
    for (const fn of [...this.homeListeners]) fn();
  }
}

export default new Navigation();
