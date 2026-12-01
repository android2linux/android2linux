/**
 * @file The Node wrapper around the demo handlers: reads `data/` (JSON, music, photos, the profile
 * picture) and hands the handlers prepared objects. The handler logic lives in `handlers.ts`, which
 * the browser bridge also imports, so this file is the only part that touches the filesystem.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { hostname, release, uptime } from "node:os";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ChromiumApp } from "../../src/app.ts";
import type { PhotoEntry } from "../../contract.ts";
import { createDemoHandlers, type DemoData, type DemoPhotoSet, type FakeBackend } from "./handlers.ts";

export type { FakeBackend } from "./handlers.ts";

const here = dirname(fileURLToPath(import.meta.url));

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

const mimeOf = (extension: string): string => {
  switch (extension) {
    case ".png":
      return "image/png";
    case ".wav":
      return "audio/wav";
    case ".mp3":
      return "audio/mpeg";
    case ".m4a":
      return "audio/mp4";
    case ".ogg":
      return "audio/ogg";
    default:
      return "image/jpeg";
  }
};

const imageSize = (data: Buffer, extension: string): { width: number; height: number } => {
  if (extension === ".png") {
    if (data.length >= 24 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) {
      return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
    }
    return { width: 0, height: 0 };
  }
  if (data.length >= 4 && data[0] === 0xff && data[1] === 0xd8) {
    let at = 2;
    while (at + 9 < data.length) {
      if (data[at] !== 0xff) {
        at += 1;
        continue;
      }
      const marker = data[at + 1] ?? 0;
      if (marker === 0xff) {
        at += 1;
        continue;
      }
      const isFrame =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isFrame) return { width: data.readUInt16BE(at + 7), height: data.readUInt16BE(at + 5) };
      const length = data.readUInt16BE(at + 2);
      if (length < 2) return { width: 0, height: 0 };
      at += 2 + length;
    }
  }
  return { width: 0, height: 0 };
};

/** The photos in `data/photos/`, or null so the shared gradient set is used. */
const loadPhotos = (dataDir: string, now: () => number): DemoPhotoSet | null => {
  const folder = join(dataDir, "photos");
  const names = existsSync(folder)
    ? readdirSync(folder).filter((name) => /\.(jpe?g|png)$/i.test(name)).sort((left, right) => left.localeCompare(right))
    : [];
  if (names.length === 0) return null;
  const entries: PhotoEntry[] = [];
  const thumbs = new Map<string, string>();
  const views = new Map<string, string>();
  names.forEach((name, index) => {
    const path = join(folder, name);
    const data = readFileSync(path);
    const extension = extname(name).toLowerCase();
    const size = imageSize(data, extension);
    const match = /^IMG_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})/.exec(name);
    // A camera's own name keeps its time; any other file is spread over the last few days so the
    // grid fills rather than stacking on one day.
    const takenAt = match !== null
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]), Number(match[6])).getTime()
      : now() - Math.floor(index / 4) * 86400000 - (index % 4) * 3 * 3600000 - 1800000;
    const url = "data:" + mimeOf(extension) + ";base64," + data.toString("base64");
    entries.push({ name, takenAt, width: size.width, height: size.height, camera: "", bytes: data.length });
    thumbs.set(name, url);
    views.set(name, url);
  });
  entries.sort((left, right) => right.takenAt - left.takenAt);
  return { entries, thumbs, views };
};

/**
 * Register every demo handler on `app`, reading the JSON in `options.data` (or the `data/` folder
 * beside this module) and using `options.now` for every relative time.
 * @param app
 * @param options
 */
export const installFakeBackend = (app: ChromiumApp, options: { data?: string; now?: () => number; homeTopics?: boolean; freshPerson?: boolean } = {}): FakeBackend => {
  const now = options.now ?? Date.now;
  const dataDir = options.data ?? join(here, "data");
  const repoRoot = join(here, "..", "..", "..");
  const musicFile = join(dataDir, "music.json");
  const data: DemoData = {
    tasks: readJson(join(dataDir, "tasks.json")),
    conversations: readJson(join(dataDir, "conversations.json")),
    contacts: readJson(join(dataDir, "contacts.json")),
    calls: readJson(join(dataDir, "calls.json")),
    files: readJson(join(dataDir, "files.json")),
    music: existsSync(musicFile) ? readJson(musicFile) : [],
  };
  const profilePath = join(repoRoot, "design", "assets", "profile.jpg");
  const profilePicture = existsSync(profilePath) ? "data:image/jpeg;base64," + readFileSync(profilePath).toString("base64") : null;
  const mediaUrl = (file: string): string => {
    const path = join(dataDir, file);
    if (!existsSync(path)) return "";
    return "data:" + mimeOf(extname(file).toLowerCase()) + ";base64," + readFileSync(path).toString("base64");
  };
  return createDemoHandlers(app, {
    data,
    mediaUrl,
    profilePicture,
    photos: loadPhotos(dataDir, now),
    system: { hostname: hostname(), uptime: uptime(), kernel: release() },
    now,
    homeTopics: options.homeTopics,
    freshPerson: options.freshPerson,
  });
};
