/**
 * @file carlOS's actions, asked of whoever keeps the models and owns the device's state: the
 * backend on the phone, the demo's worker in a tab. The actions on the rows are
 * `@carlos/models/actions.ts`'s, the device's `@carlos/models/device.ts`'s. Both answer on the
 * models' channel, so the page asks the same way everywhere; what changes reaches it as the models'
 * changes and the mirrored readings.
 */
import { worker } from "@lightstart/app/web/worker";

/** @import { CarlosActions } from "@carlos/models/actions.ts" */
/** @import { DeviceActions } from "@carlos/models/device.ts" */
/** @typedef {CarlosActions & DeviceActions} Actions */

/**
 * @template {keyof Actions} N
 * @param {N} name
 * @param {Actions[N]["payload"]} payload
 * @returns {Promise<Actions[N]["result"]>}
 */
export const act = (name, payload) => /** @type {Promise<Actions[N]["result"]>} */ (worker.request(name, payload));
