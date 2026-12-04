/**
 * @file What the page's models connect to: on carlOS, the backend's store, over the rpc port its
 * bridge gives the page (`__desktopPortSend` and `__desktopPortListen`, installed with the bridge at
 * document start); anywhere else (a browser tab, a test, `?backend=demo`), the demo's worker the
 * generation spawns, its stores in the tab.
 */
import { backendKeepsModels } from "./lib/backend/index.js";

/**
 * @typedef {{ __desktopPortSend?: (frame: unknown) => void, __desktopPortListen?: (listener: (frame: unknown) => void) => () => void }} PortGlobals
 */

/** The backend's end of the page's channel, as an rpc `Port`. @param {PortGlobals} globals */
const bridgePort = (globals) => {
  /** @type {Map<(event: { data: unknown }) => void, () => void>} */
  const stops = new Map();
  return {
    /** @param {unknown} frame */
    postMessage: (frame) => globals.__desktopPortSend?.(frame),
    /** @param {string} name @param {(event: { data: unknown }) => void} listener */
    addEventListener: (name, listener) => {
      if (name !== "message" || globals.__desktopPortListen === undefined) return;
      stops.set(listener, globals.__desktopPortListen((frame) => listener({ data: frame })));
    },
    /** @param {string} name @param {(event: { data: unknown }) => void} listener */
    removeEventListener: (name, listener) => {
      if (name !== "message") return;
      stops.get(listener)?.();
      stops.delete(listener);
    },
  };
};

/** @param {() => Worker} spawn */
export default (spawn) => {
  return backendKeepsModels() ? bridgePort(/** @type {PortGlobals} */ (globalThis)) : spawn();
};
