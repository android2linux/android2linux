/**
 * @file The quick controller: the panel's state; its readings are the device's (controllers/device.js),
 * read again as the panel opens, and its changes the device's actions.
 *
 * - `pulled`: how far a pull from the status bar has come, in px, or null when no pull is under way.
 * - `pullBegin`: a pull from the status bar begins; answers whether quick settings follows it.
 * - `visible`: the panel is there at all, open or following a pull; it does not read the pull's
 *   distance, so the panel is not drawn again as the finger moves.
 */
import { Controller } from "@lightstart/light/controller/class";
import { computed, signal } from "@lightstart/light/signals";
import device from "./device.js";
import navigation, { LAYER } from "./navigation.js";
import system from "./system.js";
import windows from "./windows.js";
import { act } from "../lib/actions.js";
import { backend } from "../lib/backend/index.js";

/**
 * Quick settings on a phone: pulled down from the status bar or opened by a tap, the radios, the
 * blocking list, Do not disturb, brightness and volume, power, and the notifications. Each control
 * shows only when the system reports it (a slider without its device hides).
 * @typedef {{ present: boolean, level: number }} Level
 * @typedef {{ present: boolean, level: number, muted: boolean }} Volume
 * @typedef {{ present: boolean, on: boolean, connected?: boolean }} Radio
 */

class Quick extends Controller {
  shown = signal(false);
  /** @type {import("@lightstart/light/signals").Signal<number | null>} */
  pulled = signal(/** @type {number | null} */ (null));
  visible = computed(() => this.shown.value || this.pulled.value !== null);
  /** @type {import("@lightstart/light/signals").Computed<Level>} */
  brightness = computed(() => device.now("brightness") ?? { present: false, level: 0 });
  /** @type {import("@lightstart/light/signals").Computed<Volume>} */
  volume = computed(() => device.now("volume") ?? { present: false, level: 0, muted: false });
  /** @type {import("@lightstart/light/signals").Computed<Radio>} */
  wifi = computed(/** @returns {Radio} */ () => device.now("wifi") ?? { present: false, on: false, connected: false });
  /** @type {import("@lightstart/light/signals").Computed<Radio>} */
  mobile = computed(/** @returns {Radio} */ () => device.now("mobileData") ?? { present: false, on: false });
  /** @type {import("@lightstart/light/signals").Computed<Radio>} */
  airplane = computed(/** @returns {Radio} */ () => device.now("airplane") ?? { present: false, on: false });
  blocking = computed(() => device.now("privacy")?.blocking !== false);
  battery = computed(() => {
    const info = device.now("battery");
    return info !== null && info.present ? String(info.level) + "%" : "";
  });
  /** @type {(() => void) | null} */
  _layer = null;

  constructor() {
    super("quick");
  }

  connected() {
    const first = setTimeout(() => void this.refresh(), 3000);
    this.$own(() => {
      clearTimeout(first);
      this._layer?.();
    });
    return null;
  }

  /** A change the panel asks of the device; a refusal goes to the journal, the reading stays as it was. @param {() => Promise<unknown>} change */
  async _attempt(change) {
    try {
      await change();
    } catch (error) {
      void backend().log("warn", "quick settings: " + String(error));
    }
  }

  async refresh() {
    await this._attempt(() => device.refresh());
  }

  _putLayer() {
    this._layer?.();
    this._layer = navigation.layer({
      priority: LAYER.quick,
      back: () => {
        if (!this.shown.value) return false;
        this.close();
        return true;
      },
      home: () => this.close(),
    });
  }

  open() {
    if (this.shown.value || system.size.value !== "compact") return;
    this.shown.value = true;
    this.pulled.value = null;
    this._putLayer();
    void this.refresh();
  }

  close() {
    if (!this.shown.value && this.pulled.value === null) return;
    this.shown.value = false;
    this.pulled.value = null;
    this._layer?.();
    this._layer = null;
  }

  toggle() {
    if (this.shown.value) this.close();
    else this.open();
  }

  pullBegin() {
    if (this.shown.value || system.size.value !== "compact") return false;
    this.pulled.value = 0;
    void this.refresh();
    return true;
  }

  /** @param {number} distance */
  pullMove(distance) {
    if (this.pulled.value !== null) this.pulled.value = Math.max(0, distance);
  }

  /**
   * The finger lifts: open when it came a fifth of the way or was flung, else close.
   * @param {number} distance
   * @param {number} velocity px per ms
   * @param {number} height the panel's height
   */
  pullEnd(distance, velocity, height) {
    this.pulled.value = null;
    if (distance > height * 0.2 || velocity > 0.5) {
      this.shown.value = true;
      this._putLayer();
    } else this.close();
  }

  /** @param {number} level */
  async setBrightness(level) {
    await this._attempt(() => act("device.setBrightness", { level }));
  }

  /** @param {number} level */
  async setVolume(level) {
    await this._attempt(() => act("device.setVolume", { level }));
  }

  async toggleMute() {
    if (!this.volume.value.present) return;
    await this._attempt(() => act("device.setMuted", { muted: !this.volume.value.muted }));
  }

  async toggleWifi() {
    if (!this.wifi.value.present) return;
    await this._attempt(() => act("device.setWifi", { on: !this.wifi.value.on }));
  }

  async toggleMobile() {
    if (!this.mobile.value.present) return;
    await this._attempt(() => act("device.setMobileData", { on: !this.mobile.value.on }));
  }

  async toggleAirplane() {
    if (!this.airplane.value.present) return;
    await this._attempt(() => act("device.setAirplane", { on: !this.airplane.value.on }));
  }

  async toggleBlocking() {
    await this._attempt(() => act("device.setBlocking", { on: !this.blocking.value }));
  }

  openSettings() {
    this.close();
    windows.open("settings");
  }

  async power() {
    this.close();
    const { default: power } = await import("./power.js");
    power.openSheet();
  }
}

export default new Quick();
