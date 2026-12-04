/**
 * @file The Mustache home's state: the theme, the settings and the room the bars take, which carlOS
 * gives in home.info; the lines of what waits; the apps; what is playing; the time. It talks to
 * carlOS only through its host API (`@carlos/host`): it waits for the client, then follows each
 * value carlOS sends.
 */
import { Controller } from "@lightstart/light/controller/class";
import { signal } from "@lightstart/light/signals";
import { follow, isLines, isMusic, whenCarlos } from "@carlos/host";

/** @import { Carlos, Line, Music } from "@carlos/host" */

/**
 * @typedef {{ id: string, name: string, ground: string, ink: string, inkDim: string, accent: string, font: string, fontUrl: string }} Theme
 * @typedef {{ image: string, glyph: string, text: string, color: string, ink: boolean, on?: "square" | "ink" }} Mark
 * @typedef {{ id: string, name: string, mark: Mark, live: string }} HomeApp
 * @typedef {{ pinned: HomeApp[], others: HomeApp[], dock: HomeApp[] }} Apps
 * @typedef {{ theme: Theme, options: Record<string, string>, insets: { top: number, bottom: number }, person?: { name: string } }} Info
 */

/** @type {Theme} */
export const COBALT = Object.freeze({ id: "cobalt", name: "Cobalt", ground: "#2457c5", ink: "#f3ead8", inkDim: "#dad8d6", accent: "#f3ead8", font: "Selawik, sans-serif", fontUrl: "" });

/** @param {unknown} value @returns {value is Apps} */
const isApps = (value) => typeof value === "object" && value !== null && Array.isArray(Reflect.get(value, "pinned")) && Array.isArray(Reflect.get(value, "others")) && Array.isArray(Reflect.get(value, "dock"));

/** @param {unknown} value @returns {value is Info} */
const isInfo = (value) => typeof value === "object" && value !== null && typeof Reflect.get(value, "theme") === "object";

class Home extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<Theme>} */
  theme = signal(COBALT);
  /** @type {import("@lightstart/light/signals").Signal<Record<string, string>>} */
  options = signal(/** @type {Record<string, string>} */ ({ layout: "lines", marks: "square" }));
  insets = signal({ top: 44, bottom: 62 });
  name = signal("");
  /** @type {import("@lightstart/light/signals").Signal<Line[]>} */
  lines = signal(/** @type {Line[]} */ ([]));
  /** @type {import("@lightstart/light/signals").Signal<Apps>} */
  apps = signal(/** @type {Apps} */ ({ pinned: [], others: [], dock: [] }));
  /** @type {import("@lightstart/light/signals").Signal<Music | null>} */
  music = signal(/** @type {Music | null} */ (null));
  now = signal(new Date());
  ready = signal(false);

  /** @type {Carlos | null} */
  _carlos = null;

  constructor() {
    super("home");
  }

  connected() {
    if (typeof window === "undefined") return null;
    const tick = setInterval(() => {
      const now = new Date();
      if (this.music.value?.playing === true || now.getMinutes() !== this.now.value.getMinutes()) this.now.value = now;
    }, 1000);
    this.$own(() => clearInterval(tick));
    void this._start();
    return null;
  }

  /** @param {Info} info */
  _info(info) {
    this.theme.value = info.theme;
    if (typeof info.options === "object" && info.options !== null) this.options.value = { ...this.options.value, ...info.options };
    if (typeof info.insets === "object" && info.insets !== null) this.insets.value = info.insets;
    if (typeof info.person?.name === "string") this.name.value = info.person.name;
  }

  async _start() {
    const carlos = await whenCarlos();
    if (carlos === null) {
      this.ready.value = true;
      return;
    }
    this._carlos = carlos;
    await carlos.ready;
    const stops = await Promise.all([
      follow(carlos, { method: "home.info", event: "home.info", take: (value) => {
        if (isInfo(value)) this._info(value);
      } }),
      follow(carlos, { method: "home.lines", event: "home.lines", take: (value) => {
        if (isLines(value)) this.lines.value = value;
      } }),
      follow(carlos, { method: "home.apps", event: "home.apps", take: (value) => {
        if (isApps(value)) this.apps.value = value;
      } }),
      follow(carlos, { method: "home.music", event: "home.music", take: (value) => {
        this.music.value = isMusic(value) ? value : null;
      } }),
    ]);
    for (const stop of stops) this.$own(stop);
    this.ready.value = true;
  }

  shown() {
    void this._carlos?.request("home.shown").catch(() => null);
  }

  /** @param {string} id */
  open(id) {
    if (id.length === 0) return;
    void this._carlos?.request("home.open", [id]).catch(() => null);
  }

  search() {
    void this._carlos?.request("home.search").catch(() => null);
  }

  /** @param {"toggle" | "next" | "previous"} control */
  async control(control) {
    const carlos = this._carlos;
    if (carlos === null) return;
    const value = await carlos.request("home.music." + control).catch(() => null);
    this.music.value = isMusic(value) ? value : null;
  }
}

export default new Home();
