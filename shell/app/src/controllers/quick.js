/**
 * @file The quick controller: the panel's state; its readings are the device's (controllers/device.js).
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
  brightness = computed(() => device.brightnessLevel.value.value ?? { present: false, level: 0 });
  /** @type {import("@lightstart/light/signals").Computed<Volume>} */
  volume = computed(() => device.volumeLevel.value.value ?? { present: false, level: 0, muted: false });
  /** @type {import("@lightstart/light/signals").Computed<Radio>} */
  wifi = computed(() => /** @type {Radio} */ (device.wifiRadio.value.value ?? { present: false, on: false, connected: false }));
  /** @type {import("@lightstart/light/signals").Computed<Radio>} */
  mobile = computed(() => /** @type {Radio} */ (device.mobileData.value.value ?? { present: false, on: false }));
  /** @type {import("@lightstart/light/signals").Computed<Radio>} */
  airplane = computed(() => /** @type {Radio} */ (device.airplaneMode.value.value ?? { present: false, on: false }));
  blocking = computed(() => device.privacyInfo.value.value?.blocking !== false);
  battery = computed(() => {
    const info = device.batteryInfo.value.value;
    return info !== undefined && info.present === true ? String(info.level) + "%" : "";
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
    await Promise.all([device.brightnessLevel, device.volumeLevel, device.wifiRadio, device.mobileData, device.airplaneMode, device.privacyInfo, device.batteryInfo].map((reading) => reading.refresh().catch((error) => {
      void backend().log("warn", "quick settings: " + String(error));
    })));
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
    await this._attempt(() => backend().call.setBrightness(level), (value) => device.brightnessLevel.mutate(() => value));
  }

  /** @param {number} level */
  async setVolume(level) {
    await this._attempt(() => backend().call.setVolume(level), (value) => device.volumeLevel.mutate(() => value));
  }

  async toggleMute() {
    if (!this.volume.value.present) return;
    await this._attempt(() => backend().call.setMuted(!this.volume.value.muted), (value) => device.volumeLevel.mutate(() => value));
  }

  async toggleWifi() {
    if (!this.wifi.value.present) return;
    await this._attempt(() => backend().call.setWifi(!this.wifi.value.on), (value) => device.wifiRadio.mutate(() => value));
  }

  async toggleMobile() {
    if (!this.mobile.value.present) return;
    await this._attempt(() => backend().call.setMobileData(!this.mobile.value.on), (value) => device.mobileData.mutate(() => value));
  }

  async toggleAirplane() {
    if (!this.airplane.value.present) return;
    await this._attempt(() => backend().call.setAirplane(!this.airplane.value.on), (value) => device.airplaneMode.mutate(() => value));
    await Promise.all([device.wifiRadio.refresh(), device.mobileData.refresh()]).catch(() => undefined);
  }

  async toggleBlocking() {
    await this._attempt(() => backend().call.setBlocking(!this.blocking.value), (value) => device.privacyInfo.mutate(() => value));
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
