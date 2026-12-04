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
import { TILE_STYLES, backgroundFile, backgroundOf, fontOf, fontStack, tileStyleOf } from "../lib/appearance.js";
import { navButtonsOf } from "../lib/navbar.js";

/** @import { Setting } from "../models/setting.js" */

const SETTINGS_ID = "device";

/**
 * Before themes, `theme` in the address named the tile style: an old link still gets its tiles.
 * @param {string | undefined} value
 * @returns {string | undefined}
 */
const oldTiles = (value) => (value !== undefined && TILE_STYLES.some((style) => style.id === value) ? value : undefined);

class Appearance extends Controller {
  /** @type {import("@lightstart/light/model/binder").LiveRows<Setting>} */
  rows = liveRows(this, setting, () => ({ where: { id: SETTINGS_ID } }));

  saved = computed(() => this.rows.value[0] ?? null);

  /** Metro's tile style. @type {import("@lightstart/light/signals").Computed<string>} */
  tiles = computed(() => tileStyleOf(app.args.string("tiles") ?? oldTiles(app.args.string("theme")) ?? this.saved.value?.tiles));
  background = computed(() => backgroundOf(app.args.string("background") ?? this.saved.value?.background));
  font = computed(() => fontOf(this.saved.value?.font));
  /** Developer: Chromium's long-press menu (Inspect) in the shell, apps and sites on a phone. @type {import("@lightstart/light/signals").Computed<boolean>} */
  devMenu = computed(() => this.saved.value?.devMenu === true);
  /** The phone's text size (lib/size.js TEXT_SIZES). @type {import("@lightstart/light/signals").Computed<string>} */
  textSize = computed(() => this.saved.value?.textSize ?? "default");
  /** How the navigation bar's buttons sit (lib/navbar.js NAV_BUTTONS). @type {import("@lightstart/light/signals").Computed<"spread" | "centred">} */
  navButtons = computed(() => navButtonsOf(this.saved.value?.navButtons));

  constructor() {
    super("appearance");
  }

  connected() {
    if (typeof document === "undefined") return null;
    const applied = effect(() => {
      const root = document.documentElement;
      root.dataset.tiles = this.tiles.value;
      root.style.setProperty("--wallpaper", 'url("' + appUrl("/assets/wallpapers/" + backgroundFile(this.background.value)) + '")');
      root.style.setProperty("--font", fontStack(this.font.value));
      root.dataset.navbuttons = this.navButtons.value;
      if (this.devMenu.value) root.dataset.devmenu = "on";
      else delete root.dataset.devmenu;
    });
    this.$own(() => applied.dispose());
    return null;
  }

  /**
   * @param {Partial<Pick<Setting, "theme" | "layout" | "tiles" | "background" | "font" | "onboarded" | "booted" | "quiet" | "lockLook" | "homeLook" | "devMenu" | "textSize" | "navButtons">>} changes
   * @returns {Promise<void>}
   */
  async save(changes) {
    if (this.saved.value === null) await setting.add({ id: SETTINGS_ID, ...changes });
    else await setting.edit(SETTINGS_ID, changes);
  }

  /** @param {string} id */
  setTiles(id) {
    return this.save({ tiles: tileStyleOf(id) });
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
