import { Controller } from "@lightstart/light/controller/class";
import { signal } from "@lightstart/light/signals";
import { REFRESH, RETRY, forecastUrl, parseWeather } from "../lib/weather.js";

/** @import { Weather } from "../lib/weather.js" */

class WeatherController extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<Weather | null>} */
  current = signal(/** @type {Weather | null} */ (null));
  /** @type {ReturnType<typeof setTimeout> | null} */
  _timer = null;
  _hiddenAt = 0;

  constructor() {
    super("weather");
  }

  connected() {
    this.$own(() => {
      if (this._timer !== null) clearTimeout(this._timer);
    });
    if (typeof document !== "undefined") {
      const visibility = () => {
        if (document.visibilityState === "hidden") {
          this._hiddenAt = Date.now();
          return;
        }
        const away = this._hiddenAt === 0 ? 0 : Date.now() - this._hiddenAt;
        this._hiddenAt = 0;
        if (away >= REFRESH) void this.refresh();
      };
      document.addEventListener("visibilitychange", visibility);
      this.$own(() => document.removeEventListener("visibilitychange", visibility));
    }
    void this.refresh();
    return null;
  }

  /** @param {number} wait */
  _schedule(wait) {
    if (this._timer !== null) clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      this._timer = null;
      void this.refresh();
    }, wait);
  }

  async refresh() {
    if (typeof fetch !== "function") return;
    try {
      const response = await fetch(forecastUrl());
      if (!response.ok) throw new Error("HTTP " + String(response.status));
      const next = parseWeather(await response.json());
      if (next === null) throw new Error("no current weather in the answer");
      const now = this.current.value;
      if (now === null || now.temp !== next.temp || now.code !== next.code || now.place !== next.place) this.current.value = next;
      this._schedule(REFRESH);
    } catch (error) {
      console.warn("weather: could not reach Open-Meteo: " + String(error));
      this._schedule(RETRY);
    }
  }
}

export default new WeatherController();
