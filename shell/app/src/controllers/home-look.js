/**
 * @file The phone's home: the home packages there are, the chosen one (or the shell's own tiles),
 * its colour preset and font (the lock's typeface) and its own settings. URL arguments try a home,
 * a colour or a setting without saving it (`home`, `homeColor`, `homeInk`, `homeOptions`).
 */
import { Controller } from "@lightstart/light/controller/class";
import { computed, effect, signal } from "@lightstart/light/signals";
import app from "../app.js";
import lockLook from "./lock-look.js";
import { backend } from "../lib/backend/index.js";
import { TILES, argOptionsOf, homeOf, homeOptionsOf, homeThemeOf, savedOptionsOf } from "../lib/home-look.js";

/** @import { App } from "../../../contract.ts" */
/** @import { Setting } from "../models/setting.js" */

class HomeLook extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<App[]>} */
  homes = signal(/** @type {App[]} */ ([]));
  /** The home package whose first frame is drawn ("" until one says so). */
  shownId = signal("");
  /** The home package that did not draw in time: the tiles stand in for it until another is chosen. */
  failedId = signal("");

  /** The chosen home package, or null for the tiles. */
  home = computed(() => homeOf(this.homes.value, app.args.string("home") ?? lockLook.saved.value?.homeLook ?? ""));

  /** The home Start shows: the chosen package, unless it failed to draw; null for the tiles. */
  shown = computed(() => {
    const home = this.home.value;
    return home !== null && home.id !== this.failedId.value ? home : null;
  });

  /** The chosen home's id, "tiles" for the shell's own. */
  chosenId = computed(() => this.home.value?.id ?? TILES);

  theme = computed(() => {
    const theme = homeThemeOf(this.home.value, lockLook.saved.value?.homeTheme ?? "", lockLook.theme.value.id, {
      ground: app.args.string("homeColor"),
      ink: app.args.string("homeInk"),
    });
    const lock = lockLook.theme.value;
    return { ...theme, font: lock.font, fontUrl: lock.fontUrl };
  });

  options = computed(() => homeOptionsOf(this.home.value, savedOptionsOf(lockLook.saved.value?.homeOptions), argOptionsOf(app.args.string("homeOptions"))));

  constructor() {
    super("home-look");
  }

  connected() {
    this.$own(backend().on("installed", () => void this.load()));
    if (typeof document !== "undefined") {
      // The tiles' Mustache style draws in the home's preset (themes.css).
      const paint = effect(() => {
        const theme = this.theme.value;
        document.documentElement.style.setProperty("--mustache-ground", theme.ground);
        document.documentElement.style.setProperty("--mustache-ink", theme.ink);
      });
      this.$own(() => paint.dispose());
    }
    return this.load();
  }

  async load() {
    try {
      const list = await backend().call.homeLooks();
      if (Array.isArray(list)) this.homes.value = list;
    } catch {}
  }

  /** @param {Partial<Pick<Setting, "homeLook" | "homeTheme" | "homeOptions">>} changes */
  save(changes) {
    return lockLook.save(changes);
  }

  /** A home package drew its first frame. @param {string} id */
  drawn(id) {
    this.shownId.value = id;
  }

  /** A home package did not draw in time. @param {string} id */
  failed(id) {
    if (this.shownId.value !== id) this.failedId.value = id;
  }

  /** @param {string} id a home package's id, or "tiles" */
  setHome(id) {
    return this.save({ homeLook: id });
  }

  /** @param {string} id */
  setTheme(id) {
    return this.save({ homeTheme: id });
  }

  /** @param {string} option @param {string} choice */
  setOption(option, choice) {
    return this.save({ homeOptions: JSON.stringify({ ...savedOptionsOf(lockLook.saved.value?.homeOptions), [option]: choice }) });
  }
}

export default new HomeLook();
