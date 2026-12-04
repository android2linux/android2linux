/**
 * @file The level a volume key just set, shown for a moment beside the keys (carlos-volume-hud):
 * the session's volume-key script steps the sink and has the backend send `volumeKey`.
 */
import { Controller } from "@lightstart/light/controller/class";
import { signal } from "@lightstart/light/signals";
import { backend } from "../lib/backend/index.js";
import { hudOf } from "../lib/volume-hud.js";

/** How long the level stays after the last press, in milliseconds. */
export const HUD_MS = 1600;

class VolumeHud extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<{ level: number, muted: boolean } | null>} */
  shown = signal(/** @type {{ level: number, muted: boolean } | null} */ (null));
  /** @type {ReturnType<typeof setTimeout> | null} */
  _timer = null;

  constructor() {
    super("volume-hud");
  }

  connected() {
    const listen = /** @type {(name: string, fn: (value: unknown) => void) => () => void} */ (/** @type {unknown} */ (backend().on));
    this.$own(listen("volumeKey", (value) => this.show(value)));
    this.$own(() => {
      if (this._timer !== null) clearTimeout(this._timer);
    });
    return null;
  }

  hide() {
    if (this._timer !== null) clearTimeout(this._timer);
    this._timer = null;
    this.shown.value = null;
  }

  /** @param {unknown} value the backend's Volume */
  show(value) {
    const hud = hudOf(value);
    if (hud === null) return;
    this.shown.value = hud;
    if (this._timer !== null) clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      this._timer = null;
      this.shown.value = null;
    }, HUD_MS);
  }
}

export default new VolumeHud();
