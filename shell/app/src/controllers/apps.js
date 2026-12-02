/**
 * @file The apps this machine has: the shell's own and the installed ones, kept from the backend
 * and its `installed` event. Windows for installed apps are named `app:<id>`; this controller opens
 * them, finds their record, and builds the list All apps and Start show.
 */
import { Controller } from "@lightstart/light/controller/class";
import { computed, signal } from "@lightstart/light/signals";
import { backend } from "../lib/backend/index.js";
import { appList, appOfWindow, windowEntry, windowId } from "../lib/installed.js";
import { apps as appsSlot } from "../slots.js";
import windows from "./windows.js";

/** @import { Installed } from "../../../contract.ts" */
/** @import { ShellApp } from "../slots.js" */

class Apps extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<Installed[]>} */
  installed = signal(/** @type {Installed[]} */ ([]));
  /** The shell's own apps, in the slot's order. @type {import("@lightstart/light/signals").Computed<readonly ShellApp[]>} */
  shell = computed(() => appsSlot.items.value);
  /** @type {import("@lightstart/light/signals").Computed<import("../lib/installed.js").AppListEntry[]>} */
  list = computed(() => appList(this.shell.value, this.installed.value));

  constructor() {
    super("apps");
  }

  connected() {
    this.$own(backend().on("installed", (value) => this.apply(value)));
    return this.load();
  }

  /** @returns {Promise<void>} */
  async load() {
    try {
      this.apply(await backend().call.installedApps());
    } catch {}
  }

  /** @param {unknown} value */
  apply(value) {
    if (!Array.isArray(value)) return;
    const next = /** @type {Installed[]} */ (value);
    this.installed.value = next;
    const live = new Set(next.map((record) => windowId(record.id)));
    for (const win of windows.list.value) if (win.id.startsWith("app:") && !live.has(win.id)) windows.close(win.id);
  }

  /** @param {string} id @returns {Installed | null} */
  byId(id) {
    return this.installed.value.find((record) => record.id === id) ?? null;
  }

  /** @param {string} id @returns {string} */
  windowId(id) {
    return windowId(id);
  }

  /** @param {string} id @returns {Installed | null} */
  appOfWindow(id) {
    return appOfWindow(id, this.installed.value);
  }

  /**
   * Opens an installed app's window, or brings it to the front when it is open.
   * @param {string} id
   * @returns {boolean} whether there is such an app
   */
  open(id) {
    const record = this.byId(id);
    if (record === null) return false;
    return windows.open(windowId(id), windowEntry(record));
  }
}

export default new Apps();
