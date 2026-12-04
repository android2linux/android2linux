/**
 * @file The appearance: the tiles' style, the background, the typeface, the text size, the
 * navigation buttons and the developer menu, read from the person's choices (controllers/preferences.js).
 */
import { Controller } from "@lightstart/light/controller/class";
import { computed } from "@lightstart/light/signals";
import { appUrl } from "@lightstart/app";
import app from "../app.js";
import preferences from "./preferences.js";
import { TILE_STYLES, backgroundFile, backgroundOf, fontOf, fontStack, tileStyleOf } from "../lib/appearance.js";
import { navButtonsOf } from "../lib/navbar.js";

/**
 * Before themes, `theme` in the address named the tile style: an old link still gets its tiles.
 * @param {string | undefined} value
 * @returns {string | undefined}
 */
const oldTiles = (value) => (value !== undefined && TILE_STYLES.some((style) => style.id === value) ? value : undefined);

class Appearance extends Controller {
  /** Metro's tile style. @type {import("@lightstart/light/signals").Computed<string>} */
  tiles = computed(() => tileStyleOf(app.args.string("tiles") ?? oldTiles(app.args.string("theme")) ?? preferences.saved.value?.tiles));
  background = computed(() => backgroundOf(app.args.string("background") ?? preferences.saved.value?.background));
  font = computed(() => fontOf(preferences.saved.value?.font));
  /** Developer: Chromium's long-press menu (Inspect) in the shell, apps and sites on a phone. @type {import("@lightstart/light/signals").Computed<boolean>} */
  devMenu = computed(() => preferences.saved.value?.devMenu === true);
  /** The phone's text size (lib/size.js TEXT_SIZES). @type {import("@lightstart/light/signals").Computed<string>} */
  textSize = computed(() => preferences.saved.value?.textSize ?? "default");
  /** How the navigation bar's buttons sit (lib/navbar.js NAV_BUTTONS). @type {import("@lightstart/light/signals").Computed<"spread" | "centred">} */
  navButtons = computed(() => navButtonsOf(preferences.saved.value?.navButtons));

  constructor() {
    super("appearance");
  }

  /** The wallpaper's address, for the page's `--carlos-wallpaper`. @type {import("@lightstart/light/signals").Computed<string>} */
  wallpaperUrl = computed(() => appUrl("/assets/wallpapers/" + backgroundFile(this.background.value)));
  /** The typeface's CSS stack, for the page's `--font-family-base`. @type {import("@lightstart/light/signals").Computed<string>} */
  fontFamily = computed(() => fontStack(this.font.value));

  /** @param {string} id */
  setTiles(id) {
    return preferences.save({ tiles: tileStyleOf(id) });
  }

  /** @param {string} id */
  setBackground(id) {
    return preferences.save({ background: backgroundOf(id) });
  }

  /** @param {string} id */
  setFont(id) {
    return preferences.save({ font: fontOf(id) });
  }

  /** @param {string} id one of lib/size.js TEXT_SIZES */
  setTextSize(id) {
    return preferences.save({ textSize: id });
  }

  /** @param {"spread" | "centred"} id */
  setNavButtons(id) {
    return preferences.save({ navButtons: navButtonsOf(id) });
  }

  /** @param {boolean} on */
  setDevMenu(on) {
    return preferences.save({ devMenu: on });
  }
}

export default new Appearance();
