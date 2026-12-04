/**
 * @file The demo backend in the tab: the page globals the native backend's init script installs
 * (`__desktop`, `__desktopListen`, `__desktopUnlisten`, `__desktopEmit`), answered by the shared
 * demo handlers over the JSON and media in `public/demo/`. Nothing leaves the browser. The globals
 * exist as soon as `installDemoBridge` returns; each call waits for the data to load.
 */
import { loadDemoHandlers, type Handler } from "./data.ts";

type Listener = (value: unknown) => void;

interface DemoGlobals {
  __desktop?: (method: string, args: unknown[]) => Promise<unknown>;
  __desktopListen?: (name: string, fn: Listener) => void;
  __desktopUnlisten?: (name: string, fn: Listener) => void;
  __desktopEmit?: (name: string, value: unknown) => void;
}

export interface DemoOptions {
  /** Start as a person with no name and no picture, so the first-use steps run from empty. */
  freshPerson?: boolean;
}

export const installDemoBridge = (options: DemoOptions = {}): void => {
  const page = globalThis as unknown as DemoGlobals;
  if (typeof page.__desktop === "function") return;
  const listeners = new Map<string, Set<Listener>>();
  const queued: [string, unknown][] = [];

  const emit = (name: string, value: unknown): void => {
    const set = listeners.get(name);
    if (set === undefined || set.size === 0) {
      if (queued.length < 256) queued.push([name, value]);
      return;
    }
    for (const fn of [...set]) fn(value);
  };

  page.__desktopListen = (name, fn) => {
    const set = listeners.get(name) ?? new Set<Listener>();
    listeners.set(name, set);
    set.add(fn);
    for (const entry of [...queued]) {
      if (entry[0] !== name) continue;
      fn(entry[1]);
      queued.splice(queued.indexOf(entry), 1);
    }
  };
  page.__desktopUnlisten = (name, fn) => {
    listeners.get(name)?.delete(fn);
  };
  page.__desktopEmit = emit;

  const load = (): Promise<Map<string, Handler>> => loadDemoHandlers({ freshPerson: options.freshPerson === true, emit });
  const ready = load();

  page.__desktop = async (method, args) => {
    try {
      if (method === "$ready") return { ok: true, value: undefined };
      if (method === "$log") return { ok: true, value: undefined };
      if (method === "$emit") {
        emit(typeof args[0] === "string" ? args[0] : "", args[1]);
        return { ok: true, value: undefined };
      }
      const handler = (await ready).get(method);
      if (handler === undefined) return { ok: false, error: "the demo backend has no " + method };
      return { ok: true, value: await handler(args) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  };
};
