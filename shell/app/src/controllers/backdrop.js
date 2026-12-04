/**
 * @file Dark glass's tiles as windows onto the background (lib/backdrop.js): `watch(element)` keeps
 * the element's tiles on their slices of the chosen background while the theme is dark at a
 * phone's size, measuring again when the theme, the background or the size changes, and answers
 * the function that stops it. Start and the lock screen call it when they connect.
 */
import { Controller } from "@lightstart/light/controller/class";
import { effect } from "@lightstart/light/signals";
import { appUrl } from "@lightstart/app";
import { watchBackdrop } from "../attach/backdrop.js";
import { backgroundFile } from "../lib/appearance.js";
import appearance from "./appearance.js";
import system from "./system.js";

class Backdrop extends Controller {
  constructor() {
    super("backdrop");
  }

  /**
   * @param {HTMLElement} element
   * @returns {() => void}
   */
  watch(element) {
    const watcher = watchBackdrop(element, {
      active: () => appearance.tiles.value === "dark" && system.size.value === "compact",
      imageUrl: () => appUrl("/assets/wallpapers/" + backgroundFile(appearance.background.value)),
      viewport: () => system.viewport(),
    });
    const follow = effect(() => {
      void appearance.tiles.value;
      void appearance.background.value;
      void system.size.value;
      watcher.schedule();
    });
    return () => {
      follow.dispose();
      watcher.stop();
    };
  }
}

export default new Backdrop();
