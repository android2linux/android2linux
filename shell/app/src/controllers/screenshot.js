/**
 * @file A screenshot taken with volume down and the power key (phone/session.sh): just before, the
 * shell's passing banner and volume level leave the screen; after, it flashes once, and a notice
 * says where it went and opens Photos.
 */
import { Controller } from "@lightstart/light/controller/class";
import { signal } from "@lightstart/light/signals";
import { backend } from "../lib/backend/index.js";
import notifications from "./notifications.js";
import volumeHud from "./volume-hud.js";
import windows from "./windows.js";

/** How long the flash lasts, in milliseconds. */
export const FLASH_MS = 420;

class Screenshot extends Controller {
  flash = signal(false);
  /** @type {ReturnType<typeof setTimeout> | null} */
  _timer = null;

  constructor() {
    super("screenshot");
  }

  connected() {
    const listen = /** @type {(name: string, fn: (value: unknown) => void) => () => void} */ (/** @type {unknown} */ (backend().on));
    this.$own(listen("screenshot", (value) => this.taken(typeof value === "string" ? value : "")));
    this.$own(listen("screenshotPrepare", () => this.prepare()));
    this.$own(() => {
      if (this._timer !== null) clearTimeout(this._timer);
    });
    return null;
  }

  /** The banner and the volume level come off the screen before the screenshot is taken. @returns {void} */
  prepare() {
    notifications.clearBanner();
    volumeHud.hide();
  }

  /** @param {string} path the screenshot's file */
  taken(path) {
    this.flash.value = true;
    if (this._timer !== null) clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      this._timer = null;
      this.flash.value = false;
    }, FLASH_MS);
    const name = path.split("/").pop() ?? "";
    notifications.notify({
      app: "photos",
      appName: "Photos",
      title: "Screenshot saved",
      text: name.length > 0 ? "Pictures · " + name : "In Pictures",
      onOpen: () => windows.open("photos"),
    });
  }
}

export default new Screenshot();
