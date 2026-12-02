import { Controller } from "@lightstart/light/controller/class";
import { computed, signal } from "@lightstart/light/signals";
import navigation, { LAYER } from "./navigation.js";
import windows from "./windows.js";
import apps from "./apps.js";
import { backend } from "../lib/backend/index.js";
import { APPS_AND_SITES } from "../lib/catalog.js";
import { HOME } from "../lib/home.js";
import { installedTiles } from "../lib/installed.js";

/** @import { CatalogEntry } from "../lib/catalog.js" */
/** @import { Installed } from "../../../contract.ts" */
/** @import { AppListEntry } from "../lib/installed.js" */

/**
 * What the backend tells Start's live tiles beside the apps' own controllers: the suggestion, the
 * week's running, the Workshop's state and the missed calls.
 * @typedef {{ offer: string, from?: string, why?: string } | null} Suggested
 * @typedef {{ distance: number, unit?: string, period?: string } | null} Runs
 */

/** An entry in All apps: an app, an installed app, or a site kept off the tiles. @typedef {{ name: string, app?: string, installed?: Installed, site?: CatalogEntry }} ListEntry */

class Start extends Controller {
  listShown = signal(false);
  /** @type {import("@lightstart/light/signals").Signal<Suggested>} */
  suggested = signal(/** @type {Suggested} */ (null));
  /** @type {import("@lightstart/light/signals").Signal<Runs>} */
  runs = signal(/** @type {Runs} */ (null));
  /** @type {import("@lightstart/light/signals").Signal<unknown>} */
  workshop = signal(/** @type {unknown} */ (null));
  missedCalls = signal(0);
  latestPhoto = signal("");
  /** @type {import("@lightstart/light/signals").Signal<{ unit: number, step: number, out: number }>} */
  grid = signal({ unit: 0, step: 0, out: 0 });
  tiles = computed(() => [...HOME, ...installedTiles(apps.installed.value)]);

  constructor() {
    super("start");
  }

  connected() {
    const listen = /** @type {(name: string, fn: (value: unknown) => void) => () => void} */ (/** @type {unknown} */ (backend().on));
    this.$own(listen("suggested", (value) => {
      const v = /** @type {{ offer?: unknown, from?: unknown, why?: unknown } | null} */ (value);
      this.suggested.value = v !== null && typeof v === "object" && typeof v.offer === "string"
        ? { offer: v.offer, from: typeof v.from === "string" ? v.from : undefined, why: typeof v.why === "string" ? v.why : undefined }
        : null;
    }));
    this.$own(listen("runs", (value) => {
      const v = /** @type {{ distance?: unknown, unit?: unknown, period?: unknown } | null} */ (value);
      this.runs.value = v !== null && typeof v === "object" && typeof v.distance === "number"
        ? { distance: v.distance, unit: typeof v.unit === "string" ? v.unit : undefined, period: typeof v.period === "string" ? v.period : undefined }
        : null;
    }));
    this.$own(listen("workshop", (value) => {
      this.workshop.value = value;
    }));
    this.$own(listen("calls", (value) => {
      const missed = /** @type {{ missed?: unknown } | null} */ (value)?.missed;
      this.missedCalls.value = typeof missed === "number" && missed > 0 ? Math.floor(missed) : 0;
    }));
    this.$own(navigation.layer({
      priority: LAYER.start,
      back: () => {
        if (!this.listShown.value) return false;
        this.listShown.value = false;
        return true;
      },
      home: () => {
        this.listShown.value = false;
      },
    }));
    void this.loadLatestPhoto();
    return null;
  }

  async loadLatestPhoto() {
    try {
      const call = backend().call;
      const list = await call.photos();
      const newest = [...list].sort((a, b) => (b.takenAt ?? 0) - (a.takenAt ?? 0))[0];
      if (newest === undefined) return;
      const [thumb] = await call.photoThumbs([newest.name]);
      this.latestPhoto.value = thumb !== undefined && typeof thumb.data === "string" ? thumb.data : "";
    } catch {
      this.latestPhoto.value = "";
    }
  }

  listEntries() {
    /** @type {ListEntry[]} */
    const entries = [
      .../** @type {AppListEntry[]} */ (apps.list.value),
      ...APPS_AND_SITES.filter((entry) => entry.url !== undefined && entry.start === false).map((entry) => ({ name: entry.name, site: entry })),
    ];
    return entries.sort((a, b) => a.name.localeCompare(b.name));
  }

  showList() {
    this.listShown.value = true;
  }

  showTiles() {
    this.listShown.value = false;
  }

  /** @param {string} id */
  launch(id) {
    windows.open(id);
  }

  /** @param {string} url */
  async openUrl(url) {
    windows.open("browser");
    const { default: browser } = await import("./browser.js");
    browser.openUrl(url);
  }

  async search() {
    const { default: search } = await import("./search.js");
    search.open();
  }
}

export default new Start();
