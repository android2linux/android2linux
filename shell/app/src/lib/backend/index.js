/**
 * @file The shell's one way to the backend. On the phone the native backend's init script puts its
 * bridge on the page before anything runs, and `backend()` connects to it; anywhere else (a
 * browser tab, a test) the demo backend is installed in the tab first, answering the same contract
 * from `public/demo/`. `?backend=demo` asks for the demo even where the native bridge exists.
 */
import { connect } from "@lightstart/light/native/desktop/client.js";
import { installDemoBridge } from "./demo/bridge.ts";

/** @import { Desktop } from "@lightstart/light/native/desktop/types.ts" */
/** @import { Api, Events, PageEvents } from "../../../../contract.ts" */

/** @typedef {Desktop<Api, Events, PageEvents>} Backend */

/** @type {Backend | null} */
let connected = null;

/**
 * Whether this page has the native backend's bridge.
 * @returns {boolean}
 */
export const isNative = () => typeof (/** @type {{ __desktop?: unknown }} */ (globalThis)).__desktop === "function" && (/** @type {{ __carlosDemo?: unknown }} */ (globalThis)).__carlosDemo !== true;

/** Whether the backend keeps the models: on carlOS, with the bridge's rpc port (src/connect.js). */
export const backendKeepsModels = () => isNative() && typeof (/** @type {{ __desktopPortSend?: unknown }} */ (globalThis)).__desktopPortSend === "function";

/**
 * The backend, connected on first use.
 * @param {{ demo?: boolean, freshPerson?: boolean }} [options]
 * @returns {Backend}
 */
export const backend = (options = {}) => {
  if (connected !== null) return connected;
  if (options.demo === true || !isNative()) {
    installDemoBridge({ freshPerson: options.freshPerson === true });
    /** @type {{ __carlosDemo?: boolean }} */ (globalThis).__carlosDemo = true;
  }
  connected = /** @type {Backend} */ (connect());
  return connected;
};
