/**
 * @file The person's choices: the one `setting` row kept on the device (models/setting.js), read
 * as `saved` (null until it is written the first time; each field's default stands in) and written
 * through `save`. The appearance, the look, the lock screen, the home, onboarding and notifications
 * read their choices here and keep the meaning of each.
 */
import { Controller } from "@lightstart/light/controller/class";
import { liveRows } from "@lightstart/light/model/binder";
import { computed } from "@lightstart/light/signals";
import setting from "../models/setting.js";

/** @import { Setting } from "../models/setting.js" */

/** The row's id: there is one, the device's. */
export const SETTINGS_ID = "device";

class Preferences extends Controller {
  /** @type {import("@lightstart/light/model/binder").LiveRows<Setting>} */
  rows = liveRows(this, setting, () => ({ where: { id: SETTINGS_ID } }));

  /** @type {import("@lightstart/light/signals").Computed<Setting | null>} */
  saved = computed(() => (this.rows.value.length > 0 ? this.rows.value[0] : null));

  constructor() {
    super("preferences");
  }

  /**
   * @param {Partial<Omit<Setting, "id">>} changes
   * @returns {Promise<void>}
   */
  async save(changes) {
    if (this.saved.peek() === null) await setting.add({ id: SETTINGS_ID, ...changes });
    else await setting.edit(SETTINGS_ID, changes);
  }
}

export default new Preferences();
