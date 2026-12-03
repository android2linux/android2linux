/**
 * @file The Mustache home's state: the theme, the settings and the room the bars take, which carlOS
 * gives in home.info; the lines of what waits; the apps; what is playing; the time. It talks to
 * carlOS only through `window.carlos`, which may arrive after this starts (the shell's iframe injects
 * it on load), so it waits for it.
 */
import { Controller } from "@lightstart/light/controller/class";
import { signal } from "@lightstart/light/signals";

/** @import { Carlos } from "../dev-carlos.js" */

/**
 * @typedef {{ id: string, name: string, ground: string, ink: string, inkDim: string, accent: string, font: string, fontUrl: string }} Theme
 * @typedef {{ kind: string, label: string, text: string, detail: string }} Line
 * @typedef {{ image: string, glyph: string, text: string, color: string, ink: boolean, on?: "square" | "ink" }} Mark
 * @typedef {{ id: string, name: string, mark: Mark, live: string }} HomeApp
 * @typedef {{ pinned: HomeApp[], others: HomeApp[], dock: HomeApp[] }} Apps
 * @typedef {{ title: string, artist: string, playing: boolean, position: number, duration: number, at: number }} Music
 * @typedef {{ theme: Theme, options: Record<string, string>, insets: { top: number, bottom: number }, person?: { name: string } }} Info
 */

/** @type {Theme} */
export const COBALT = Object.freeze({ id: "cobalt", name: "Cobalt", ground: "#2457c5", ink: "#f3ead8", inkDim: "#dad8d6", accent: "#f3ead8", font: "Selawik, sans-serif", fontUrl: "" });

/**
 * carlOS's client, once it is there: at once on carlOS, after the iframe's load in a tab.
 * @param {number} [waitMs]
 * @returns {Promise<Carlos | null>}
 */
const whenCarlos = (waitMs = 3000) => new Promise((resolve) => {
  const started = Date.now();
  const look = () => {
    const found = /** @type {{ carlos?: Carlos }} */ (/** @type {unknown} */ (window)).carlos;
    if (found !== undefined) resolve(found);
    else if (Date.now() - started > waitMs) resolve(null);
    else setTimeout(look, 20);
  };
  look();
});

/** @param {unknown} value @returns {value is Line[]} */
const isLines = (value) => Array.isArray(value) && value.every((line) => typeof line === "object" && line !== null && typeof Reflect.get(line, "label") === "string");

/** @param {unknown} value @returns {value is Apps} */
const isApps = (value) => typeof value === "object" && value !== null && Array.isArray(Reflect.get(value, "pinned")) && Array.isArray(Reflect.get(value, "others")) && Array.isArray(Reflect.get(value, "dock"));

/** @param {unknown} value @returns {value is Music} */
const isMusic = (value) => typeof value === "object" && value !== null && typeof Reflect.get(value, "title") === "string" && typeof Reflect.get(value, "position") === "number";

/** @param {unknown} value @returns {value is Info} */
const isInfo = (value) => typeof value === "object" && value !== null && typeof Reflect.get(value, "theme") === "object";

class Home extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<Theme>} */
  theme = signal(COBALT);
  /** @type {import("@lightstart/light/signals").Signal<Record<string, string>>} */
  options = signal(/** @type {Record<string, string>} */ ({ layout: "lines", marks: "square" }));
  insets = signal({ top: 44, bottom: 76 });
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
    const [info, lines, apps, music] = await Promise.all([
      carlos.request("home.info").catch(() => null),
      carlos.request("home.lines").catch(() => []),
      carlos.request("home.apps").catch(() => null),
      carlos.request("home.music").catch(() => null),
    ]);
    if (isInfo(info)) this._info(info);
    if (isLines(lines)) this.lines.value = lines;
    if (isApps(apps)) this.apps.value = apps;
    this.music.value = isMusic(music) ? music : null;
    this.$own(carlos.on("home.info", (/** @type {unknown} */ value) => {
      if (isInfo(value)) this._info(value);
    }));
    this.$own(carlos.on("home.lines", (/** @type {unknown} */ value) => {
      if (isLines(value)) this.lines.value = value;
    }));
    this.$own(carlos.on("home.apps", (/** @type {unknown} */ value) => {
      if (isApps(value)) this.apps.value = value;
    }));
    this.$own(carlos.on("home.music", (/** @type {unknown} */ value) => {
      this.music.value = isMusic(value) ? value : null;
    }));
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
