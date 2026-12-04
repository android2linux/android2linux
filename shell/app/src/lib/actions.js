/**
 * @file carlOS's actions on its rows (`@carlos/models/actions.ts`), asked of whoever keeps the
 * models: the backend on the phone, the demo's worker in a tab. Both answer on the models' channel,
 * so the page asks the same way everywhere; what changes in the rows reaches it as the models' changes.
 */
import { worker } from "@lightstart/app/web/worker";

/** @import { ActionName, CarlosActions } from "@carlos/models/actions.ts" */

/**
 * @template {ActionName} N
 * @param {N} name
 * @param {CarlosActions[N]["payload"]} payload
 * @returns {Promise<CarlosActions[N]["result"]>}
 */
export const act = (name, payload) => /** @type {Promise<CarlosActions[N]["result"]>} */ (worker.request(name, payload));
