/**
 * @file The shell's one way to the backend: the models' channel (src/connect.js), which carries
 * carlOS's models, the device's readings and actions, and the contract's calls and events too. On
 * the phone the backend answers on it; anywhere else (a browser tab, a test) the demo's worker
 * answers the same contract from `public/demo/`. A call is a request named for the method, its
 * arguments the payload; the events are relayed both ways (lib/backend/events.js). Only `ready`
 * still goes over the native bridge, which is the bridge's own.
 */
import { worker } from "@lightstart/app/web/worker";
import { event } from "@lightstart/light/signals";
import { BACKEND_EVENTS, PAGE_EVENTS, PAGE_NOW } from "./events.js";

/** @import { Desktop } from "@lightstart/light/native/desktop/types.ts" */
/** @import { Emitter } from "@lightstart/light/signals" */
/** @import { Api, Events, PageEvents } from "../../../../contract.ts" */

/** @typedef {Desktop<Api, Events, PageEvents>} Backend */

/** @typedef {{ __desktop?: (method: string, args: unknown[]) => Promise<unknown>, __carlosDemo?: unknown, __desktopPortSend?: unknown }} BridgeGlobals */

/**
 * Whether this page has the native backend's bridge.
 * @returns {boolean}
 */
export const isNative = () => typeof (/** @type {BridgeGlobals} */ (globalThis)).__desktop === "function" && (/** @type {BridgeGlobals} */ (globalThis)).__carlosDemo !== true;

/** Whether the backend keeps the models: on carlOS, with the bridge's rpc port (src/connect.js). */
export const backendKeepsModels = () => isNative() && typeof (/** @type {BridgeGlobals} */ (globalThis)).__desktopPortSend === "function";

/** @type {Map<string, Emitter<unknown>>} */
const emitters = new Map();
for (const name of [...BACKEND_EVENTS, ...PAGE_EVENTS]) emitters.set(name, event());
/** @type {Record<string, Emitter<unknown>>} */
const relayed = {};
for (const [name, emitter] of emitters) relayed[name] = emitter;
worker.relay(relayed);
worker.serve({ [PAGE_NOW]: () => Date.now() });

/** @param {string} name @returns {Emitter<unknown>} */
const emitterOf = (name) => {
  const emitter = emitters.get(name);
  if (emitter === undefined) throw new Error("no event " + name + " on the backend's channel");
  return emitter;
};

/** @type {Map<string, Map<(value: never) => void, () => void>>} */
const stops = new Map();

/** @param {string} name @param {(value: never) => void} fn @returns {() => void} */
const on = (name, fn) => {
  const stop = emitterOf(name).on(/** @type {(value: unknown) => void} */ (fn));
  const named = stops.get(name) ?? new Map();
  stops.set(name, named);
  named.set(fn, stop);
  return () => {
    stop();
    named.delete(fn);
  };
};

/** @param {string} name @param {(value: never) => void} fn */
const off = (name, fn) => {
  stops.get(name)?.get(fn)?.();
  stops.get(name)?.delete(fn);
};

/** @type {Backend} */
const connected = {
  call: /** @type {Backend["call"]} */ (
    new Proxy(
      {},
      {
        get:
          (_target, property) =>
          (/** @type {unknown[]} */ ...args) =>
            worker.request(String(property), args),
      },
    )
  ),
  on: /** @type {Backend["on"]} */ (on),
  once: /** @type {Backend["once"]} */ (
    (/** @type {string} */ name, /** @type {(value: never) => void} */ fn) => {
      const stop = on(name, (value) => {
        stop();
        fn(value);
      });
      return stop;
    }
  ),
  off: /** @type {Backend["off"]} */ (off),
  emit: async (name, value) => {
    emitterOf(name).emit(value);
  },
  log: async (level, text) => {
    await worker.request("$log", [level, text]);
  },
  ready: async () => {
    const bridge = /** @type {BridgeGlobals} */ (globalThis).__desktop;
    if (isNative() && bridge !== undefined) await bridge("$ready", []);
  },
};

/**
 * The backend.
 * @returns {Backend}
 */
export const backend = () => connected;
