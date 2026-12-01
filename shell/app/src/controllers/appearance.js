/**
 * @file The appearance controller.
 *
 * - `saved`: the saved row, or the defaults until it has loaded.
 */
import { Controller } from "@lightstart/light/controller/class";
import { liveRows } from "@lightstart/light/model/binder";
import { computed, effect } from "@lightstart/light/signals";
import { appUrl } from "@lightstart/app";
import app from "../app.js";
import setting from "../models/setting.js";
import { accentOf, backgroundFile, backgroundOf, fontOf, fontStack, themeOf } from "../lib/appearance.js";

/** @import { Setting } from "../models/setting.js" */

const SETTINGS_ID = "device";

class Appearance extends Controller {
  /** @type {import("@lightstart/light/model/binder").LiveRows<Setting>} */
  rows = liveRows(this, setting, () => ({ where: { id: SETTINGS_ID } }));

  saved = computed(() => this.rows.value[0] ?? null);

  theme = computed(() => themeOf(app.args.string("theme") ?? this.saved.value?.theme));
  background = computed(() => backgroundOf(app.args.string("background") ?? this.saved.value?.background));
  font = computed(() => fontOf(this.saved.value?.font));
  accent = computed(() => accentOf(app.args.string("accent")));
  look = computed(() => app.args.string("look") ?? "");

  constructor() {
    super("appearance");
  }

  connected() {
    if (typeof document === "undefined") return null;
    const applied = effect(() => {
      const root = document.documentElement;
      root.dataset.theme = this.theme.value;
      root.style.setProperty("--wallpaper", 'url("' + appUrl("/assets/wallpapers/" + backgroundFile(this.background.value)) + '")');
      root.style.setProperty("--font", fontStack(this.font.value));
      const accent = this.accent.value;
      if (accent === null) root.style.removeProperty("--accent");
      else root.style.setProperty("--accent", accent);
      if (this.look.value === "") delete root.dataset.look;
      else root.dataset.look = this.look.value;
    });
    this.$own(() => applied.dispose());
    return null;
  }

  /**
   * @param {Partial<Pick<Setting, "theme" | "background" | "font" | "onboarded" | "booted" | "quiet">>} changes
   * @returns {Promise<void>}
   */
  async save(changes) {
    if (this.saved.value === null) await setting.add({ id: SETTINGS_ID, ...changes });
    else await setting.edit(SETTINGS_ID, changes);
  }

  /** @param {string} id */
  setTheme(id) {
    return this.save({ theme: themeOf(id) });
  }

  /** @param {string} id */
  setBackground(id) {
    return this.save({ background: backgroundOf(id) });
  }

  /** @param {string} id */
  setFont(id) {
    return this.save({ font: fontOf(id) });
  }
}

export default new Appearance();
