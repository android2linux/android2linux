/**
 * @file The demo's worker part: in a browser tab (or a test) the page's models live in a web worker
 * the generation spawns (src/connect.js), and the demo's keeper (lib/backend/demo/keeper.js) keeps
 * them there, seeded with the demo's rows (`public/demo/`, loaded when the stores are first seeded),
 * and owns the device. It never runs on carlOS: there the backend keeps the models and owns the
 * device.
 */
import { defineWorker } from "@lightstart/app/web/worker-entry";
import { loadDemoRows } from "./lib/backend/demo/data.ts";
import { demoKeeper } from "./lib/backend/demo/keeper.js";

export default defineWorker(demoKeeper(loadDemoRows));
