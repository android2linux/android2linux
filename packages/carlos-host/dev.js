/**
 * @file A stand-in for carlOS, for working on a look outside the shell: `installDevCarlos` puts a
 * fake `window.carlos` on the page only when it is opened on its own (top level, nothing injected);
 * inside the shell the real client is there, and it does nothing. Each answer is a function of the
 * request's arguments; `emit` sends an event the way carlOS would, and `__dev.emit(name, value)` in
 * the console does the same.
 */

/** @import { Carlos } from "./index.js" */

/**
 * @param {{ id: string, name: string, answers: Record<string, (...args: unknown[]) => unknown> }} options
 * @returns {{ emit: (name: string, value: unknown) => void } | null} the stand-in, or null inside carlOS
 */
export const installDevCarlos = ({ id, name, answers }) => {
  const host = /** @type {{ carlos?: Carlos }} */ (/** @type {unknown} */ (globalThis));
  if (host.carlos !== undefined || globalThis.top !== globalThis.self) return null;
  /** @type {Map<string, Set<(value: unknown) => void>>} */
  const listeners = new Map();
  const info = { id, name, version: "dev", capabilities: [] };
  /** @param {string} event @param {unknown} value */
  const emit = (event, value) => {
    for (const fn of listeners.get(event) ?? []) fn(value);
  };
  host.carlos = {
    present: true,
    ready: Promise.resolve(info),
    can: () => true,
    request: (method, args = []) => {
      console.info("carlos (dev):", method);
      if (method === "app.info") return Promise.resolve(info);
      const answer = answers[method];
      return answer === undefined ? Promise.reject(new Error("no " + method + " in the dev stand-in")) : Promise.resolve(answer(...args));
    },
    on: (event, fn) => {
      const set = listeners.get(event) ?? new Set();
      set.add(fn);
      listeners.set(event, set);
      return () => set.delete(fn);
    },
  };
  Reflect.set(globalThis, "__dev", { emit });
  return { emit };
};
