/**
 * @file The demo's data and handlers, loaded from `public/demo/` (and the look packages the page's
 * build carries): the page's demo bridge answers the shell's calls with them, and the demo's worker
 * seeds its rows from them. Nothing leaves the browser.
 */
import { appUrl } from "@lightstart/app";
import {
  createDemoHandlers,
  type DemoAlbumSeed,
  type DemoCatalogue,
  type DemoData,
  type DemoPhotoSet,
  type DemoRows,
  type FakeBackend,
} from "./handlers.ts";

export type Handler = (args: unknown[]) => Promise<unknown>;

export interface DemoLoadOptions {
  /** Start as a person with no name and no picture, so the first-use steps run from empty. */
  freshPerson?: boolean;
  /** Where an event a handler sends goes (the page's listeners; nowhere in the worker). */
  emit?: (name: string, value: unknown) => void;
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

/** The demo's handlers by their method's name, and the demo itself, over the demo's data. */
const loadDemo = async (options: DemoLoadOptions = {}): Promise<{ handlers: Map<string, Handler>; demo: FakeBackend }> => {
  const emit = options.emit ?? ((): void => undefined);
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
  const demo = createDemoHandlers(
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
  return { handlers, demo };
};

/** Every demo handler by its method's name, over the demo's data. */
export const loadDemoHandlers = async (options: DemoLoadOptions = {}): Promise<Map<string, Handler>> => (await loadDemo(options)).handlers;

/** The demo's rows, as the stores are seeded with them. */
export const loadDemoRows = async (): Promise<DemoRows> => (await loadDemo()).demo.rows();
