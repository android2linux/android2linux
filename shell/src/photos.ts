/**
 * @file The photos the camera takes and the ones already in Pictures: a JPEG becomes a file in
 * the home's Pictures folder, under its own name, and the page gets them back as small JPEG data
 * URLs (an Isolated Web App cannot load a file). Nothing here reaches outside the folder, and an
 * existing photo is never overwritten. Deleted photos go to the freedesktop Trash.
 */
import { spawn, type ChildProcess } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import type { Stats } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import type { PhotoEntry, PhotoThumb } from "../contract.ts";

const MAX_BYTES = 30 * 1024 * 1024;

const pad = (value: number): string => String(value).padStart(2, "0");

/** A timestamp the way cameras name photos: IMG_YYYYMMDD_HHMMSS. */
const stamp = (now: Date): string =>
  String(now.getFullYear()) +
  pad(now.getMonth() + 1) +
  pad(now.getDate()) +
  "_" +
  pad(now.getHours()) +
  pad(now.getMinutes()) +
  pad(now.getSeconds());

/** A timestamp the way a Trash entry names its deletion: YYYY-MM-DDTHH:MM:SS. */
const deletionDate = (now: Date): string =>
  String(now.getFullYear()) +
  "-" +
  pad(now.getMonth() + 1) +
  "-" +
  pad(now.getDate()) +
  "T" +
  pad(now.getHours()) +
  ":" +
  pad(now.getMinutes()) +
  ":" +
  pad(now.getSeconds());

const isPhoto = (name: string): boolean => {
  const extension = extname(name).toLowerCase();
  return extension === ".jpg" || extension === ".jpeg" || extension === ".png";
};

const takenAt = (name: string, mtime: number): number => {
  const match = /^IMG_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})/.exec(name);
  if (match === null) return mtime;
  const when = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6]),
  ).getTime();
  return Number.isNaN(when) ? mtime : when;
};

const readHead = (path: string, size: number): Uint8Array => {
  const length = Math.min(size, 1024 * 1024);
  if (length <= 0) return new Uint8Array(0);
  return readFileSync(path).subarray(0, length);
};

interface Size {
  width: number;
  height: number;
}

const jpegSize = (bytes: Uint8Array): Size | null => {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let at = 2;
  while (at + 1 < bytes.length) {
    if (bytes[at] !== 0xff) {
      at++;
      continue;
    }
    const marker = bytes[at + 1];
    if (marker === 0xff) {
      at++;
      continue;
    }
    // Markers without a length: SOI, EOI, TEM and the restart markers.
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      at += 2;
      continue;
    }
    if (at + 3 >= bytes.length) return null;
    const length = ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0);
    if (length < 2) return null;
    // SOF0 (baseline) and SOF2 (progressive): precision, then height and width, big-endian.
    if (marker === 0xc0 || marker === 0xc2) {
      if (at + 9 > bytes.length) return null;
      const height = ((bytes[at + 5] ?? 0) << 8) | (bytes[at + 6] ?? 0);
      const width = ((bytes[at + 7] ?? 0) << 8) | (bytes[at + 8] ?? 0);
      return { width, height };
    }
    at += 2 + length;
  }
  return null;
};

const pngSize = (bytes: Uint8Array): Size | null => {
  if (bytes.length < 24) return null;
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < signature.length; i++) if (bytes[i] !== signature[i]) return null;
  if (bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) return null;
  const width =
    (bytes[16] ?? 0) * 0x1000000 + (bytes[17] ?? 0) * 0x10000 + (bytes[18] ?? 0) * 0x100 + (bytes[19] ?? 0);
  const height =
    (bytes[20] ?? 0) * 0x1000000 + (bytes[21] ?? 0) * 0x10000 + (bytes[22] ?? 0) * 0x100 + (bytes[23] ?? 0);
  return { width, height };
};

const sizeOf = (name: string, bytes: Uint8Array): Size | null =>
  extname(name).toLowerCase() === ".png" ? pngSize(bytes) : jpegSize(bytes);

const scaled = (size: Size | null, longSide: number): Size => {
  if (size === null || size.width <= 0 || size.height <= 0) return { width: longSide, height: longSide };
  const factor = Math.min(1, longSide / Math.max(size.width, size.height));
  return {
    width: Math.max(1, Math.round(size.width * factor)),
    height: Math.max(1, Math.round(size.height * factor)),
  };
};

export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

export type Run = (command: string, args: string[]) => Promise<RunResult>;

export interface PhotosOptions {
  /** How GStreamer is run; tests replace it with a fake that writes the output. */
  run?: Run;
}

/** A missing tool or a timeout is a failed run, not an exception; the child is killed. */
const defaultRun: Run = (command, args) =>
  new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let done = false;
    let child: ChildProcess;
    try {
      child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    } catch {
      resolve({ status: null, stdout: "", stderr: "" });
      return;
    }
    const finish = (status: number | null, out: string, err: string): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ status, stdout: out, stderr: err });
    };
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // Already gone.
      }
      finish(null, "", "");
    }, 20000);
    const out = child.stdout;
    if (out !== null) out.on("data", (chunk: Uint8Array) => (stdout += Buffer.from(chunk).toString("utf8")));
    const err = child.stderr;
    if (err !== null) err.on("data", (chunk: Uint8Array) => (stderr += Buffer.from(chunk).toString("utf8")));
    child.on("error", () => finish(null, stdout, stderr));
    child.on("close", (status: number | null) => finish(status, stdout, stderr));
  });

const command = (input: string, output: string, size: Size, quality: number): string[] => [
  "gst-launch-1.0",
  "-q",
  "filesrc",
  // Quoted, as gst-launch parses the joined arguments: a name may hold spaces.
  'location="' + input + '"',
  "!",
  "decodebin",
  "!",
  "videoconvert",
  "!",
  "videoscale",
  "!",
  "video/x-raw,width=" + String(size.width) + ",height=" + String(size.height),
  "!",
  "jpegenc",
  "quality=" + String(quality),
  "!",
  "filesink",
  'location="' + output + '"',
];

const dataUrl = (bytes: Uint8Array): string =>
  "data:image/jpeg;base64," + Buffer.from(bytes).toString("base64");

export class Photos {
  home: string;
  run: Run;

  constructor(home: string, options: PhotosOptions = {}) {
    this.home = home;
    this.run = options.run ?? defaultRun;
  }

  /**
   * Write a JPEG to Pictures, answering the photo's path relative to the home. A name already
   * taken gets _1, _2, ... before the extension.
   * @param data
   * @param camera
   */
  save(data: Uint8Array, camera = ""): string {
    // A JPEG starts with its SOI marker, FF D8.
    if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) throw new Error("not a JPEG");
    if (data.length > MAX_BYTES) throw new Error("photo too large");
    const folder = join(this.home, "Pictures");
    mkdirSync(folder, { recursive: true });
    const base = "IMG_" + stamp(new Date());
    let name = base + ".jpg";
    for (let n = 1; existsSync(join(folder, name)); n++) name = base + "_" + String(n) + ".jpg";
    writeFileSync(join(folder, name), data);
    if (camera.length > 0) {
      const index = this.index();
      index[name] = camera;
      this.writeIndex(index);
    }
    return "Pictures/" + name;
  }

  /** Every photo in Pictures, newest first. */
  photos(): PhotoEntry[] {
    const folder = join(this.home, "Pictures");
    let names: string[];
    try {
      names = readdirSync(folder);
    } catch {
      return [];
    }
    const index = this.index();
    const entries: PhotoEntry[] = [];
    for (const name of names) {
      if (!isPhoto(name)) continue;
      const path = join(folder, name);
      let info: Stats;
      try {
        info = statSync(path);
      } catch {
        continue;
      }
      if (!info.isFile()) continue;
      let size: Size | null = null;
      try {
        size = sizeOf(name, readHead(path, info.size));
      } catch {
        size = null;
      }
      entries.push({
        name,
        takenAt: takenAt(name, info.mtimeMs),
        width: size !== null ? size.width : 0,
        height: size !== null ? size.height : 0,
        camera: index[name] ?? "",
        bytes: info.size,
      });
    }
    entries.sort((a, b) => {
      if (a.takenAt !== b.takenAt) return b.takenAt - a.takenAt;
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    });
    return entries;
  }

  /** Small thumbnails (long side 256 px) as JPEG data URLs, for these names. */
  async photoThumbs(names: string[]): Promise<PhotoThumb[]> {
    const thumbs: PhotoThumb[] = [];
    for (let i = 0; i < names.length; i += 2) {
      const made = await Promise.all(names.slice(i, i + 2).map((name) => this.thumb(name)));
      for (const thumb of made) thumbs.push(thumb);
    }
    return thumbs;
  }

  /** A photo at screen size (long side 1600 px at most) as a JPEG data URL. */
  async photoView(name: string): Promise<string> {
    const path = this.check(name);
    const info = statSync(path);
    const target = scaled(this.dimensions(name, path, info.size), 1600);
    const cache = this.cachePath(name, info.mtimeMs, 1600);
    return this.picture(path, cache, target, 88);
  }

  /** Move a photo to the Trash; answers the photos left. */
  deletePhoto(name: string): PhotoEntry[] {
    const path = this.check(name);
    const files = join(this.home, ".local/share/Trash/files");
    const infoDir = join(this.home, ".local/share/Trash/info");
    mkdirSync(files, { recursive: true });
    mkdirSync(infoDir, { recursive: true });
    const target = this.freeName(files, name);
    renameSync(path, join(files, target));
    const entry =
      "[Trash Info]\nPath=" +
      encodeURI(resolve(path)) +
      "\nDeletionDate=" +
      deletionDate(new Date()) +
      "\n";
    writeFileSync(join(infoDir, target + ".trashinfo"), entry);
    this.dropCache(name);
    const index = this.index();
    if (typeof index[name] === "string") {
      delete index[name];
      this.writeIndex(index);
    }
    return this.photos();
  }

  private thumb(name: string): Promise<PhotoThumb> {
    const path = this.check(name);
    const info = statSync(path);
    const target = scaled(this.dimensions(name, path, info.size), 256);
    const cache = this.cachePath(name, info.mtimeMs, 256);
    return this.picture(path, cache, target, 80).then((data) => ({ name, data }));
  }

  private async picture(path: string, cache: string, size: Size, quality: number): Promise<string> {
    if (!existsSync(cache)) {
      mkdirSync(dirname(cache), { recursive: true });
      const result = await this.run("gst-launch-1.0", command(path, cache, size, quality).slice(1));
      if (result.status !== 0 || !existsSync(cache)) {
        try {
          rmSync(cache, { force: true });
        } catch {
          // Nothing to clean up.
        }
        throw new Error("could not make the picture");
      }
    }
    return dataUrl(readFileSync(cache));
  }

  private dimensions(name: string, path: string, bytes: number): Size | null {
    try {
      return sizeOf(name, readHead(path, bytes));
    } catch {
      return null;
    }
  }

  private cachePath(name: string, mtime: number, longSide: number): string {
    return join(this.home, ".cache/carlos/thumbs", String(longSide), name + "-" + String(mtime) + ".jpg");
  }

  private dropCache(name: string): void {
    for (const longSide of [256, 1600]) {
      const folder = join(this.home, ".cache/carlos/thumbs", String(longSide));
      let names: string[];
      try {
        names = readdirSync(folder);
      } catch {
        continue;
      }
      for (const cached of names) {
        if (!cached.startsWith(name + "-")) continue;
        try {
          rmSync(join(folder, cached), { force: true });
        } catch {
          // Another one may have gone already.
        }
      }
    }
  }

  private freeName(folder: string, name: string): string {
    if (!existsSync(join(folder, name))) return name;
    const extension = extname(name);
    const base = extension.length > 0 ? name.slice(0, name.length - extension.length) : name;
    for (let n = 2; ; n++) {
      const candidate = base + " (" + String(n) + ")" + extension;
      if (!existsSync(join(folder, candidate))) return candidate;
    }
  }

  private check(name: string): string {
    // gst-launch reads its arguments as one pipeline description: a name with a quote, a
    // backslash, a "!" or a control character could change the pipeline, so it is refused.
    if (name.length === 0 || name.startsWith(".") || /[/\\"!\u0000-\u001f]/.test(name)) {
      throw new Error("invalid photo name");
    }
    const path = join(this.home, "Pictures", name);
    let info: Stats;
    try {
      info = statSync(path);
    } catch {
      throw new Error("no such photo");
    }
    if (!info.isFile()) throw new Error("no such photo");
    return path;
  }

  private indexFile(): string {
    return join(this.home, ".local/share/carlos/photos.json");
  }

  private index(): Record<string, string> {
    const index: Record<string, string> = {};
    let raw: string;
    try {
      raw = readFileSync(this.indexFile(), "utf8");
    } catch {
      return index;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return index;
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return index;
    const record = parsed as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const value = record[key];
      if (typeof value === "string") index[key] = value;
    }
    return index;
  }

  private writeIndex(index: Record<string, string>): void {
    const file = this.indexFile();
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(index, null, 2) + "\n");
  }
}
