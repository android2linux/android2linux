/**
 * @file The device: what the system reports, each reading a `resource()` other controllers and
 * views share (CONVENTIONS.md, "Data"): the battery, the modem, the network, the Wi-Fi radio, mobile
 * data, airplane mode, the volume, the brightness and the privacy choices. A write puts the
 * backend's answer in with `mutate`. The status bar's shapes are computed from them (lib/device.js);
 * the battery, the modem and the network are read again every 30 seconds. `native` says whether the
 * page runs on the phone's own backend; `tap()` is a navigation button's short vibration there. Once
 * at the start it tells the backend the page shows and on what system (the journal's "shown").
 */
import { Controller } from "@lightstart/light/controller/class";
import { resource } from "@lightstart/light/controller/resource";
import { computed } from "@lightstart/light/signals";
import { backend, isNative } from "../lib/backend/index.js";
import { batteryShown, cellShown, wifiUp } from "../lib/device.js";
import { shownLine } from "../lib/settings.js";

const POLL = 30000;

/** @type {{ ready: false }} */
const NOW = { ready: false };

class Device extends Controller {
  batteryInfo = resource(() => backend().call.battery(), { ...NOW, name: "device.battery" });
  modemInfo = resource(() => backend().call.modem(), { ...NOW, name: "device.modem" });
  networkInfo = resource(() => backend().call.network(), { ...NOW, name: "device.network" });
  wifiRadio = resource(() => backend().call.wifi(), { ...NOW, name: "device.wifi" });
  mobileData = resource(() => backend().call.mobileData(), { ...NOW, name: "device.mobile" });
  airplaneMode = resource(() => backend().call.airplane(), { ...NOW, name: "device.airplane" });
  volumeLevel = resource(() => backend().call.volume(), { ...NOW, name: "device.volume" });
  brightnessLevel = resource(() => backend().call.brightness(), { ...NOW, name: "device.brightness" });
  privacyInfo = resource(() => backend().call.privacy(), { ...NOW, name: "device.privacy" });

  /** @type {boolean} */
  native = isNative();
  battery = computed(() => batteryShown(this.batteryInfo.value.value));
  cell = computed(() => cellShown(this.modemInfo.value.value));
  wifi = computed(() => wifiUp(this.networkInfo.value.value));
  online = computed(() => this.networkInfo.value.value?.online === true);

  constructor() {
    super("device");
  }

  connected() {
    const timer = setInterval(() => void this.poll(), POLL);
    this.$own(() => clearInterval(timer));
    void this.announce();
    return this.poll();
  }

  async announce() {
    try {
      const info = await backend().call.systemInfo();
      await backend().emit("shown", shownLine(info));
    } catch {}
  }

  /** @returns {void} */
  tap() {
    if (isNative()) void Promise.resolve(backend().call.haptic()).catch(() => false);
  }

  /** @returns {Promise<void>} */
  async poll() {
    await Promise.all([this.batteryInfo, this.modemInfo, this.networkInfo].map((reading) => reading.refresh().catch(() => undefined)));
  }
}

export default new Device();
