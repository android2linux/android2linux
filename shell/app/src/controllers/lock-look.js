/**
 * @file The lock's look: the installed lockscreen packages, the chosen one, its theme and font, and
 * the person's privacy choices. URL arguments try a look, colour or typeface without saving it.
 */
import { Controller } from "@lightstart/light/controller/class";
import { liveRows } from "@lightstart/light/model/binder";
import { computed, signal } from "@lightstart/light/signals";
import app from "../app.js";
import setting from "../models/setting.js";
import { backend } from "../lib/backend/index.js";
import { lookOf, packageThemeOf } from "../lib/lock-look.js";

/** @import { App } from "../../../contract.ts" */
/** @import { LockPrivacy } from "../lib/lock-lines.js" */
/** @import { Setting } from "../models/setting.js" */

const SETTINGS_ID = "device";

class LockLook extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<App[]>} */
  looks = signal(/** @type {App[]} */ ([]));
  /** @type {import("@lightstart/light/model/binder").LiveRows<Setting>} */
  rows = liveRows(this, setting, () => ({ where: { id: SETTINGS_ID } }));

  saved = computed(() => this.rows.value[0] ?? null);

  look = computed(() => lookOf(this.looks.value, app.args.string("lock") ?? this.saved.value?.lockLook ?? ""));

  theme = computed(() =>
    packageThemeOf(this.look.value, this.saved.value?.lockTheme ?? "", this.saved.value?.lockFont ?? "", {
      ground: app.args.string("lockColor"),
      ink: app.args.string("lockInk"),
      font: app.args.string("lockFont"),
    }),
  );

  /** @type {import("@lightstart/light/signals").Computed<LockPrivacy>} */
  privacy = computed(() => ({
    messages: this.saved.value?.lockMessages === "names" ? "names" : "count",
    task: this.saved.value?.lockTask === "count" ? "count" : "title",
    weather: this.saved.value?.lockWeather !== false,
    music: this.saved.value?.lockMusic !== false,
  }));

  constructor() {
    super("lock-look");
  }

  connected() {
    this.$own(backend().on("installed", () => void this.load()));
    return this.load();
  }

  async load() {
    try {
      const list = await backend().call.lockLooks();
      if (Array.isArray(list)) this.looks.value = list;
    } catch {}
  }

  /**
   * @param {Partial<Pick<Setting, "lockLook" | "lockTheme" | "lockFont" | "lockMessages" | "lockTask" | "lockWeather" | "lockMusic" | "homeLook" | "homeTheme" | "homeOptions">>} changes
   * @returns {Promise<void>}
   */
  async save(changes) {
    if (this.saved.value === null) await setting.add({ id: SETTINGS_ID, ...changes });
    else await setting.edit(SETTINGS_ID, changes);
  }

  /** @param {string} id */
  setLook(id) {
    return this.save({ lockLook: id });
  }

  /** @param {string} id */
  setTheme(id) {
    return this.save({ lockTheme: id });
  }

  /** @param {string} id */
  setFont(id) {
    return this.save({ lockFont: id });
  }

  /** @param {Partial<LockPrivacy>} patch */
  setPrivacy(patch) {
    /** @type {Partial<Pick<Setting, "lockMessages" | "lockTask" | "lockWeather" | "lockMusic">>} */
    const changes = {};
    if (patch.messages === "count" || patch.messages === "names") changes.lockMessages = patch.messages;
    if (patch.task === "title" || patch.task === "count") changes.lockTask = patch.task;
    if (typeof patch.weather === "boolean") changes.lockWeather = patch.weather;
    if (typeof patch.music === "boolean") changes.lockMusic = patch.music;
    return this.save(changes);
  }
}

export default new LockLook();
