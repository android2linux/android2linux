/**
 * @file The demo's worker part: in a browser tab (or a test) the page's models live in a web worker
 * the generation spawns (src/connect.js), and the demo's keeper (lib/backend/demo/keeper.js) keeps
 * them there over the demo's data (`public/demo/`, through the demo's handlers, loaded when the
 * stores are first seeded) and owns the device. It never runs on carlOS: there the backend keeps
 * the models and owns the device.
 */
import { defineWorker } from "@lightstart/app/web/worker-entry";
import { loadDemoHandlers } from "./lib/backend/demo/data.ts";
import { demoKeeper } from "./lib/backend/demo/keeper.js";

/** @type {ReturnType<typeof loadDemoHandlers> | null} */
let handlers = null;

/** @param {string} name @param {unknown[]} [args] @returns {Promise<unknown>} */
const ask = async (name, args = []) => {
  handlers ??= loadDemoHandlers();
  const handler = (await handlers).get(name);
  return handler === undefined ? null : handler(args);
};

export default defineWorker(demoKeeper(ask));
