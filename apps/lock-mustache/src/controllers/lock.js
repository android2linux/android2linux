/**
 * @file The Mustache lock's state: the theme and the lines carlOS gives it, the time, and where the
 * lock is in its life (entering, the face, the PIN over it, leaving). It talks to carlOS only
 * through `window.carlos`, which may arrive after this starts (the shell's iframe injects it on
 * load), so it waits for it. It tells carlOS the first frame is drawn (lock.shown) only once it is
 * drawn in the person's theme, so the boot layer never fades into another ground; carlOS answers
 * once the lock can be seen, which settles `revealed`.
 */
import { Controller } from "@lightstart/light/controller/class";
import { signal } from "@lightstart/light/signals";

/** @import { Carlos } from "../dev-carlos.js" */

/**
 * @typedef {{ id: string, name: string, ground: string, ink: string, inkDim: string, accent: string, font: string, fontUrl: string }} Theme
 * @typedef {{ kind: string, label: string, text: string, detail: string }} Line
 * @typedef {"entering" | "face" | "pin" | "leaving"} Phase
 * @typedef {{ title: string, artist: string, playing: boolean, position: number, duration: number, at: number }} Music
 */

/** @type {Theme} */
export const COBALT = Object.freeze({ id: "cobalt", name: "Cobalt", ground: "#2457c5", ink: "#f3ead8", inkDim: "#e3dcd4", accent: "#f3ead8", font: "Selawik, sans-serif", fontUrl: "" });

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

/**
 * @param {unknown} value
 * @returns {value is Music}
 */
const isMusic = (value) => typeof value === "object" && value !== null && typeof Reflect.get(value, "title") === "string" && typeof Reflect.get(value, "position") === "number";

/**
 * @param {unknown} value
 * @returns {value is Line[]}
 */
const isLines = (value) => Array.isArray(value) && value.every((line) => typeof line === "object" && line !== null && typeof Reflect.get(line, "label") === "string");

class Lock extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<Theme>} */
  theme = signal(COBALT);
  /** @type {import("@lightstart/light/signals").Signal<Line[]>} */
  lines = signal(/** @type {Line[]} */ ([]));
  /** @type {import("@lightstart/light/signals").Signal<Date>} */
  now = signal(new Date());
  /** @type {import("@lightstart/light/signals").Signal<Phase>} */
  phase = signal(/** @type {Phase} */ ("entering"));
  wakes = signal(0);
  /** @type {import("@lightstart/light/signals").Signal<Music | null>} */
  music = signal(/** @type {Music | null} */ (null));

  /** @type {Carlos | null} */
  _carlos = null;
  _drawn = false;
  /** @type {() => void} */
  _reveal = () => {};
  /**
   * Settles once carlOS shows the lock (its boot layer gone), or at once without carlOS.
   * @type {Promise<void>}
   */
  revealed = new Promise((resolve) => {
    this._reveal = resolve;
  });

  constructor() {
    super("lock");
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

  async _start() {
    const carlos = await whenCarlos();
    if (carlos === null) {
      this._reveal();
      return;
    }
    await carlos.ready;
    const info = /** @type {{ theme?: Theme } | null} */ (await carlos.request("lock.info").catch(() => null));
    if (info !== null && info.theme !== undefined) this.theme.value = info.theme;
    this._carlos = carlos;
    if (this._drawn) requestAnimationFrame(() => this._tellShown(carlos));
    const lines = await carlos.request("lock.lines").catch(() => []);
    if (isLines(lines)) this.lines.value = lines;
    this.$own(carlos.on("lock.lines", (/** @type {unknown} */ value) => {
      if (isLines(value)) this.lines.value = value;
    }));
    const music = await carlos.request("lock.music").catch(() => null);
    this.music.value = isMusic(music) ? music : null;
    this.$own(carlos.on("lock.music", (/** @type {unknown} */ value) => {
      this.music.value = isMusic(value) ? value : null;
    }));
    this.$own(carlos.on("lock.theme", (/** @type {unknown} */ value) => {
      if (typeof value === "object" && value !== null) this.theme.value = /** @type {Theme} */ (value);
    }));
    this.$own(carlos.on("lock.wake", () => {
      this.now.value = new Date();
      this.wakes.value += 1;
    }));
    this.$own(carlos.on("lock.pin", (/** @type {unknown} */ value) => {
      const state = typeof value === "object" && value !== null ? Reflect.get(value, "state") : "";
      if (state === "shown") this.phase.value = "pin";
      else if (state === "cancelled") this.phase.value = "face";
    }));
  }

  shown() {
    this._drawn = true;
    if (this._carlos !== null) this._tellShown(this._carlos);
  }

  /** @param {Carlos} carlos */
  _tellShown(carlos) {
    void carlos.request("lock.shown").catch(() => null).then(() => this._reveal());
  }

  entered() {
    if (this.phase.value === "entering") this.phase.value = "face";
  }

  /**
   * @returns {Promise<"open" | "pin">}
   */
  async unlock() {
    const carlos = this._carlos;
    if (carlos === null) return "pin";
    const answer = await carlos.request("lock.unlock").catch(() => "pin");
    if (answer === "open") {
      this.phase.value = "leaving";
      return "open";
    }
    this.phase.value = "pin";
    return "pin";
  }

  /** @param {"toggle" | "next" | "previous"} control */
  async control(control) {
    const carlos = this._carlos;
    if (carlos === null) return;
    const value = await carlos.request("lock.music." + control).catch(() => null);
    if (isMusic(value)) this.music.value = value;
  }

  opened() {
    void this._carlos?.request("lock.opened").catch(() => null);
  }
}

export default new Lock();
