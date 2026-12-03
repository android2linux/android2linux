/**
 * @file The demo backend in the tab: the page globals the native backend's init script installs
 * (`__desktop`, `__desktopListen`, `__desktopUnlisten`, `__desktopEmit`), answered by the shared
 * demo handlers over the JSON and media in `public/demo/`. Nothing leaves the browser. The globals
 * exist as soon as `installDemoBridge` returns; each call waits for the data to load.
 */
import { appUrl } from "@lightstart/app";
import {
  createDemoHandlers,
  type DemoAlbumSeed,
  type DemoCatalogue,
  type DemoData,
  type DemoPhotoSet,
} from "./handlers.ts";

type Handler = (args: unknown[]) => Promise<unknown>;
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

const json = async (path: string): Promise<unknown> => {
  const response = await fetch(appUrl(path));
  if (!response.ok) throw new Error("could not load " + path + ": " + String(response.status));
  return response.json();
};

/** A look the page's build carries, from its folder: a lock screen under /locks/, a home under /homes/. */
const lookPackage = async (folder: "locks" | "homes", id: string): Promise<DemoData["locks"][number] | null> => {
  try {
    return (await json("/" + folder + "/" + id + "/app.json")) as DemoData["locks"][number];
  } catch {
    return null;
  }
};

const photoSet = async (): Promise<DemoPhotoSet | null> => {
  try {
    const manifest = await json("/demo/photos.json");
    if (!Array.isArray(manifest) || manifest.length === 0) return null;
    const entries = manifest.map((entry) => ({ ...(entry as DemoPhotoSet["entries"][number]) }));
    const urls = new Map(entries.map((entry) => [entry.name, appUrl("/demo/photos/" + entry.name)]));
    return { entries, thumbs: urls, views: urls };
  } catch {
    return null;
  }
};

/** Installs the demo backend's globals on the page, once. */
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

  const load = async (): Promise<Map<string, Handler>> => {
    const [tasks, conversations, contacts, calls, files, music, catalogue, mustache, glance, homeMustache] = await Promise.all([
      json("/demo/tasks.json"),
      json("/demo/conversations.json"),
      json("/demo/contacts.json"),
      json("/demo/calls.json"),
      json("/demo/files.json"),
      json("/demo/music.json"),
      json("/demo/catalogue.json"),
      lookPackage("locks", "lock-mustache"),
      lookPackage("locks", "lock-glance"),
      lookPackage("homes", "home-mustache"),
    ]);
    const locks = [mustache, glance].filter((entry): entry is DemoData["locks"][number] => entry !== null);
    const homes = [homeMustache].filter((entry): entry is DemoData["homes"][number] => entry !== null);
    const data = {
      tasks,
      conversations,
      contacts,
      calls,
      files,
      music: music as DemoAlbumSeed[] | null,
      catalogue: catalogue as DemoCatalogue,
      locks,
      homes,
    } as DemoData;
    const handlers = new Map<string, Handler>();
    createDemoHandlers(
      {
        handle: (name, fn) => handlers.set(name, fn),
        emit,
        ready: true,
        running: true,
        gpuInfo: () => ({ renderer: "Web demo", vendor: "Browser" }),
      },
      {
        data,
        mediaUrl: (file) => appUrl("/demo/" + file),
        profilePicture: appUrl("/media/profile.jpg"),
        photos: await photoSet(),
        system: { hostname: "carlos-demo", uptime: 0, kernel: "web demo" },
        freshPerson: options.freshPerson === true,
      },
    );
    // The demo has no PIN, camera, blocklist or keyboard injection; the shell only needs answers.
    handlers.set("pinRequired", () => Promise.resolve(false));
    handlers.set("cameraUrl", () => Promise.resolve(""));
    handlers.set("blocklist", () => Promise.resolve([]));
    handlers.set("setNotifyHosts", () => Promise.resolve(true));
    handlers.set("insertText", () => Promise.resolve(undefined));
    handlers.set("pressKey", () => Promise.resolve(undefined));
    return handlers;
  };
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
