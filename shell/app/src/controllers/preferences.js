/**
 * @file The person's choices: the one `setting` row kept on the device (models/setting.js), read
 * as `saved` (null until it is written the first time; each field's default stands in) and written
 * through `save`. The appearance, the look, the lock screen, the home, onboarding and notifications
 * read their choices here and keep the meaning of each. On carlOS the backend keeps the row, and the
 * choices the page kept itself before are carried into it once (lib/carry-over.js) before any is read.
 */
import { Controller } from "@lightstart/light/controller/class";
import { liveRows } from "@lightstart/light/model/binder";
import { computed, signal } from "@lightstart/light/signals";
import { backendKeepsModels } from "../lib/backend/index.js";
import { carryOver } from "../lib/carry-over.js";
import setting from "../models/setting.js";

/** @import { Setting } from "../models/setting.js" */

/** The row's id: there is one, the device's. */
export const SETTINGS_ID = "device";

class Preferences extends Controller {
  /** @type {import("@lightstart/light/model/binder").LiveRows<Setting>} */
  rows = liveRows(this, setting, () => ({ where: { id: SETTINGS_ID } }));

  /** @type {import("@lightstart/light/signals").Signal<boolean>} */
  carried = signal(!backendKeepsModels());

  /** @type {import("@lightstart/light/signals").Computed<Setting | null>} */
  saved = computed(() => (this.carried.value && this.rows.value.length > 0 ? this.rows.value[0] : null));

  constructor() {
    super("preferences");
  }

  /**
   * Carry the page's old choices into the backend's row once (carlos-root hands the page's storage);
   * the row is read only after. Nothing to do where the backend does not keep it.
   * @param {import("../lib/carry-over.js").CarryStorage | null} storage
   * @param {IDBFactory | null} databases
   */
  carryFrom(storage, databases) {
    if (this.carried.peek()) return;
    void carryOver({ databases, storage, id: SETTINGS_ID, write: (fields) => this.save(fields) })
      .catch(() => undefined)
      .finally(() => {
        this.carried.value = true;
      });
  }

  /**
   * @param {Partial<Omit<Setting, "id">>} changes
   * @returns {Promise<void>}
   */
  async save(changes) {
    if (!(await setting.exists({ id: SETTINGS_ID }))) await setting.add({ id: SETTINGS_ID, ...changes });
    else await setting.edit(SETTINGS_ID, changes);
  }
}

export default new Preferences();
