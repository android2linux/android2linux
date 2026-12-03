/**
 * @file The screen: its size class and the phone's zoom (lib/size.js), and on a phone the long
 * press's context menu held back outside fields (Chromium's Back, Reload and Inspect, which a phone's
 * shell never shows; a field keeps it for cut, copy and paste, and the pages in tabs keep theirs).
 */
import { Controller } from "@lightstart/light/controller/class";
import { effect, signal } from "@lightstart/light/signals";
import appearance from "./appearance.js";
import { layoutWidthOf, sizeOf, zoomFor } from "../lib/size.js";

class System extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<"compact" | "medium" | "expanded">} */
  size = signal(/** @type {"compact" | "medium" | "expanded"} */ ("compact"));
  zoom = signal(1);

  constructor() {
    super("system");
  }

  connected() {
    if (typeof window === "undefined") return null;
    const measure = () => {
      const size = sizeOf(window.innerWidth);
      const zoom = zoomFor(size, window.innerWidth, layoutWidthOf(appearance.textSize.peek()));
      this.size.value = size;
      this.zoom.value = zoom;
      document.documentElement.dataset.size = size;
      document.documentElement.style.zoom = zoom === 1 ? "" : String(zoom);
    };
    /** @type {string | null} */
    let measuredFor = null;
    const textSize = effect(() => {
      const chosen = appearance.textSize.value;
      if (chosen === measuredFor) return;
      measuredFor = chosen;
      measure();
    });
    this.$own(() => textSize.dispose());
    window.addEventListener("resize", measure);
    this.$own(() => window.removeEventListener("resize", measure));
    /** @param {Event} event */
    const holdMenu = (event) => {
      if (this.size.value !== "compact" || document.documentElement.dataset.devmenu === "on") return;
      const target = event.target;
      if (target instanceof Element && target.closest("input, textarea, [contenteditable]") !== null) return;
      event.preventDefault();
    };
    document.addEventListener("contextmenu", holdMenu, true);
    this.$own(() => document.removeEventListener("contextmenu", holdMenu, true));
    return null;
  }

  /**
   * The viewport in the page's own CSS pixels: on the phone the window is 1.5 times the layout.
   * @returns {{ width: number, height: number, zoom: number }}
   */
  viewport() {
    const zoom = this.zoom.value;
    return { width: window.innerWidth / zoom, height: window.innerHeight / zoom, zoom };
  }
}

export default new System();
