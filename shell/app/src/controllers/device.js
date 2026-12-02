/**
 * @file The device: what the system reports (the battery, the cell signal and whether Wi-Fi is up;
 * each part that fails hides), polled, and once at the start the line telling the backend the page
 * shows and on what system (the journal's "shown").
 */
import { Controller } from "@lightstart/light/controller/class";
import { signal } from "@lightstart/light/signals";
import { backend } from "../lib/backend/index.js";
import { shownLine } from "../lib/settings.js";

const POLL = 30000;

/**
 * @typedef {{ level: number, charging: boolean, low: boolean } | null} Battery
 * @typedef {{ bars: number, tech: string, data: boolean } | null} Signal
 */

class Device extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<Battery>} */
  battery = signal(/** @type {Battery} */ (null));
  /** @type {import("@lightstart/light/signals").Signal<Signal>} */
  cell = signal(/** @type {Signal} */ (null));
  wifi = signal(false);
  online = signal(false);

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

  async poll() {
    const call = backend().call;
    try {
      const info = await call.battery();
      this.battery.value = info.present === true
        ? { level: info.level, charging: info.charging === "yes", low: info.level <= 15 && info.charging !== "yes" }
        : null;
    } catch {
      this.battery.value = null;
    }
    try {
      const info = await call.modem();
      if (info.present !== true) this.cell.value = null;
      else {
        const level = Number.isFinite(info.signal) ? Math.max(0, Math.min(100, Math.round(info.signal))) : 0;
        this.cell.value = { bars: level < 25 ? 1 : level < 50 ? 2 : level < 75 ? 3 : 4, tech: typeof info.tech === "string" ? info.tech : "", data: info.data === true };
      }
    } catch {
      this.cell.value = null;
    }
    try {
      const network = await call.network();
      const links = Array.isArray(network.interfaces) ? network.interfaces : [];
      this.online.value = network.online === true;
      this.wifi.value = links.some((link) => link.kind === "wireless" && ["routable", "carrier", "up"].includes(link.state));
    } catch {
      this.online.value = false;
      this.wifi.value = false;
    }
  }
}

export default new Device();
