/**
 * @file The screen: its size class and the phone's zoom (lib/size.js), from the viewport Light's
 * `env` reports; whether the person asked for less motion, and whether the page has controlled
 * frames (an isolated web app's), which carlos-root reads from the page. `carlos-root` puts the size
 * and the zoom on the page (`data-size`, the zoom) and holds back a phone's long-press menu.
 */
import { Controller } from "@lightstart/light/controller/class";
import { env } from "@lightstart/light/env";
import { computed, signal } from "@lightstart/light/signals";
import appearance from "./appearance.js";
import { layoutWidthOf, sizeOf, zoomFor } from "../lib/size.js";

class System extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<number>} */
  width = signal(env.width);
  /** @type {import("@lightstart/light/signals").Computed<"compact" | "medium" | "expanded">} */
  size = computed(() => sizeOf(this.width.value));
  /** @type {import("@lightstart/light/signals").Signal<boolean>} */
  reducedMotion = signal(false);
  /** @type {import("@lightstart/light/signals").Signal<boolean>} */
  controlledFrames = signal(false);
  zoom = computed(() => zoomFor(this.size.value, this.width.value, layoutWidthOf(appearance.textSize.value)));

  constructor() {
    super("system");
  }

  connected() {
    this.$own(env.subscribe((snapshot) => {
      this.width.value = snapshot.width;
    }));
    return null;
  }

  /**
   * The viewport in the page's own CSS pixels: on the phone the window is 1.5 times the layout.
   * @returns {{ width: number, height: number, zoom: number }}
   */
  viewport() {
    const zoom = this.zoom.value;
    return { width: env.width / zoom, height: env.height / zoom, zoom };
  }
}

export default new System();
