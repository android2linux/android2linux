/**
 * @file The quick controller.
 *
 * - `pulled`: how far a pull from the status bar has come, in px, or null when no pull is under way.
 * - `pullBegin`: a pull from the status bar begins; answers whether quick settings follows it.
 * - `visible`: the panel is there at all, open or following a pull; it does not read the pull's
 *   distance, so the panel is not drawn again as the finger moves.
 */
import { Controller } from "@lightstart/light/controller/class";
import { computed, signal } from "@lightstart/light/signals";
import navigation, { LAYER } from "./navigation.js";
import system from "./system.js";
import windows from "./windows.js";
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
  /** @type {import("@lightstart/light/signals").Signal<Level>} */
  brightness = signal(/** @type {Level} */ ({ present: false, level: 0 }));
  /** @type {import("@lightstart/light/signals").Signal<Volume>} */
  volume = signal(/** @type {Volume} */ ({ present: false, level: 0, muted: false }));
  /** @type {import("@lightstart/light/signals").Signal<Radio>} */
  wifi = signal(/** @type {Radio} */ ({ present: false, on: false, connected: false }));
  /** @type {import("@lightstart/light/signals").Signal<Radio>} */
  mobile = signal(/** @type {Radio} */ ({ present: false, on: false }));
  /** @type {import("@lightstart/light/signals").Signal<Radio>} */
  airplane = signal(/** @type {Radio} */ ({ present: false, on: false }));
  blocking = signal(true);
  battery = signal("");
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

  /**
   * @template T
   * @param {() => Promise<T>} call
   * @param {(value: T) => void} apply
   */
  async _attempt(call, apply) {
    try {
      apply(await call());
    } catch (error) {
      void backend().log("warn", "quick settings: " + String(error));
    }
  }

  async refresh() {
    const call = backend().call;
    await Promise.all([
      this._attempt(() => call.brightness(), (value) => { this.brightness.value = value; }),
      this._attempt(() => call.volume(), (value) => { this.volume.value = value; }),
      this._attempt(() => call.wifi(), (value) => { this.wifi.value = value; }),
      this._attempt(() => call.mobileData(), (value) => { this.mobile.value = value; }),
      this._attempt(() => call.airplane(), (value) => { this.airplane.value = value; }),
      this._attempt(() => call.privacy(), (value) => { this.blocking.value = value.blocking === true; }),
      this._attempt(() => call.battery(), (info) => { this.battery.value = info.present === true ? String(info.level) + "%" : ""; }),
    ]);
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
    await this._attempt(() => backend().call.setBrightness(level), (value) => { this.brightness.value = value; });
  }

  /** @param {number} level */
  async setVolume(level) {
    await this._attempt(() => backend().call.setVolume(level), (value) => { this.volume.value = value; });
  }

  async toggleMute() {
    if (!this.volume.value.present) return;
    await this._attempt(() => backend().call.setMuted(!this.volume.value.muted), (value) => { this.volume.value = value; });
  }

  async toggleWifi() {
    if (!this.wifi.value.present) return;
    await this._attempt(() => backend().call.setWifi(!this.wifi.value.on), (value) => { this.wifi.value = value; });
  }

  async toggleMobile() {
    if (!this.mobile.value.present) return;
    await this._attempt(() => backend().call.setMobileData(!this.mobile.value.on), (value) => { this.mobile.value = value; });
  }

  async toggleAirplane() {
    if (!this.airplane.value.present) return;
    const call = backend().call;
    await this._attempt(() => call.setAirplane(!this.airplane.value.on), (value) => { this.airplane.value = value; });
    await this._attempt(() => call.wifi(), (value) => { this.wifi.value = value; });
    await this._attempt(() => call.mobileData(), (value) => { this.mobile.value = value; });
  }

  async toggleBlocking() {
    await this._attempt(() => backend().call.setBlocking(!this.blocking.value), (value) => { this.blocking.value = value.blocking === true; });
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
