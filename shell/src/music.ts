/**
 * @file The music in the home's Music folder: every audio file found under it, grouped into albums
 * by its tags, with each album's cover. GStreamer reads the tags and the length
 * (gst-discoverer-1.0) and extracts art embedded in a track (gst-launch-1.0); a cover.jpg or
 * folder.jpg beside the files wins. The page never learns a path: it gets an opaque id per track
 * and a keyed loopback URL, and only files whose real location is under Music are served.
 */
import { createHash, randomBytes } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import type { Dirent } from "node:fs";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import type { MusicAlbum, MusicCover, MusicTrack } from "../contract.ts";

/** How GStreamer is run; tests replace it with a fake that answers for their files. */
export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

export type Run = (command: string, args: string[]) => Promise<RunResult>;

export interface MusicOptions {
  run?: Run;
}

const AUDIO = new Set([".flac", ".mp3", ".ogg", ".opus", ".m4a", ".wav"]);
const COVERS = ["cover.jpg", "cover.jpeg", "cover.png", "folder.jpg", "folder.jpeg", "folder.png"];

const isAudio = (name: string): boolean => AUDIO.has(extname(name).toLowerCase());

const sha = (value: string): string => createHash("sha1").update(value).digest("hex").slice(0, 20);

const idOf = (value: string): string => sha(value);

const dataUrl = (bytes: Uint8Array): string =>
  "data:image/jpeg;base64," + Buffer.from(bytes).toString("base64");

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

const secondsOf = (text: string): number => {
  const match = /(\d+):(\d{1,2}):(\d{2})(?:\.(\d+))?/.exec(text);
  if (match === null) return 0;
  const fraction = match[4] === undefined ? 0 : Number("0." + match[4]);
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) + fraction;
};

interface Tags {
  [key: string]: string;
}

/** The tags and duration in `gst-discoverer-1.0 -v`'s output; the first value of a key wins. */
export const parseDiscoverer = (stdout: string): { duration: number; tags: Tags } => {
  const tags: Tags = {};
  let duration = 0;
  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    const at = trimmed.indexOf(":");
    if (at <= 0) continue;
    const key = trimmed.slice(0, at).trim().toLowerCase();
    const value = trimmed.slice(at + 1).trim();
    if (key === "duration") {
      duration = secondsOf(value);
      continue;
    }
    if (!/^[a-z][a-z ]*$/.test(key)) continue;
    if (Object.hasOwn(tags, key)) continue;
    tags[key] = value;
  }
  return { duration, tags };
};

/** The art in a `gst-launch-1.0 -m` tag message, if it printed one. */
export const parseEmbeddedArt = (stdout: string): Uint8Array | null => {
  // The message escapes punctuation inside its quoted taglist: `image\=\(sample\)<hex>:`.
  const flat = stdout.replace(/\\/g, "");
  const match = /image=\(sample\)([0-9a-fA-F]+):/.exec(flat);
  if (match === null || match[1] === undefined) return null;
  return Buffer.from(match[1], "hex");
};

const yearOf = (value: string | undefined): number => {
  if (value === undefined) return 0;
  const match = /^(\d{4})/.exec(value.trim());
  return match === null ? 0 : Number(match[1]);
};

const numberIn = (value: string | undefined): number => {
  if (value === undefined) return 0;
  const match = /^(\d+)/.exec(value.trim());
  return match === null ? 0 : Number(match[1]);
};

const titleOf = (path: string, tags: Tags): string => {
  const tagged = tags["title"];
  if (tagged !== undefined && tagged.trim().length > 0) return tagged.trim();
  return basename(path, extname(path));
};

const typeOf = (path: string): string => {
  switch (extname(path).toLowerCase()) {
    case ".mp3":
      return "audio/mpeg";
    case ".ogg":
    case ".opus":
      return "audio/ogg";
    case ".m4a":
      return "audio/mp4";
    case ".wav":
      return "audio/wav";
    default:
      return "audio/flac";
  }
};

/** The sidecar cover beside `folder`, matched without regard to case. */
const coverIn = (folder: string): string => {
  let names: string[];
  try {
    names = readdirSync(folder);
  } catch {
    return "";
  }
  for (const wanted of COVERS) {
    const found = names.find((name) => name.toLowerCase() === wanted);
    if (found !== undefined) return join(folder, found);
  }
  return "";
};

interface Tagged {
  path: string;
  relative: string;
  title: string;
  artist: string;
  albumArtist: string;
  album: string;
  year: number;
  track: number;
  duration: number;
  hasImage: boolean;
}

interface Cover {
  /** A sidecar image, or the first track whose embedded art is used. */
  path: string;
  embedded: boolean;
  mtime: number;
}

interface AlbumRecord {
  album: MusicAlbum;
  cover: Cover | null;
}

export class Music {
  home: string;
  run: Run;
  /** Asked of every stream request: a page that does not know it gets nothing. */
  token: string;
  root: string;
  albums: MusicAlbum[];
  records: Map<string, AlbumRecord>;
  files: Map<string, string>;
  cacheMtime: number;
  cacheSet: boolean;
  scanning: Promise<void> | null;

  constructor(home: string, options: MusicOptions = {}) {
    this.home = home;
    this.run = options.run ?? defaultRun;
    // The key in the stream URL is all that guards it, so it comes from the system's secure random
    // source, as the camera's does.
    this.token = randomBytes(16).toString("hex");
    this.root = join(home, "Music");
    this.albums = [];
    this.records = new Map();
    this.files = new Map();
    this.cacheMtime = 0;
    this.cacheSet = false;
    this.scanning = null;
  }

  /** Every album in Music, rescanning once if the folder's mtime has changed. */
  async library(): Promise<MusicAlbum[]> {
    await this.refresh();
    return this.albums.map((album) => ({ ...album, tracks: album.tracks.map((track) => ({ ...track })) }));
  }

  /** Small covers as JPEG data URLs, at most two made at a time. */
  async covers(albumIds: string[]): Promise<MusicCover[]> {
    await this.refresh();
    const wanted: string[] = [];
    for (const albumId of albumIds) {
      if (typeof albumId !== "string" || albumId.length === 0) continue;
      if (!wanted.includes(albumId) && this.records.has(albumId)) wanted.push(albumId);
    }
    const covers: MusicCover[] = [];
    for (let i = 0; i < wanted.length; i += 2) {
      const made = await Promise.all(wanted.slice(i, i + 2).map((albumId) => this.coverFor(albumId)));
      for (const cover of made) if (cover !== null) covers.push(cover);
    }
    return covers;
  }

  /**
   * The real file for a track id, with symlinks resolved, or null when it is not under Music.
   * @param trackId
   */
  async file(trackId: string): Promise<string | null> {
    await this.refresh();
    const path = this.files.get(trackId);
    if (path === undefined) return null;
    try {
      return this.resolve(path);
    } catch {
      return null;
    }
  }

  /**
   * A loopback URL the page's <audio> can load, with this instance's key.
   * @param trackId
   * @param origin
   */
  async url(trackId: string, origin: string): Promise<string> {
    if (origin.length === 0) return "";
    if ((await this.file(trackId)) === null) return "";
    return origin + "/music/" + encodeURIComponent(trackId) + "?k=" + this.token;
  }

  /**
   * Resolve a path under Music and refuse anything whose real location is outside it, or that is
   * not a regular audio file.
   * @param path
   */
  resolve(path: string): string {
    const root = realpathSync(this.root);
    const real = realpathSync(resolve(this.root, path));
    if (real !== root && !real.startsWith(root + sep)) throw new Error("outside Music");
    if (!statSync(real).isFile()) throw new Error("not a file");
    if (!isAudio(real)) throw new Error("not audio");
    return real;
  }

  /** The bytes of a file from `start` for `length` bytes, without reading the rest. */
  read(path: string, start: number, length: number): Uint8Array {
    const fd = openSync(path, "r");
    try {
      const buffer = Buffer.alloc(length);
      const read = readSync(fd, buffer, 0, length, start);
      return buffer.subarray(0, read);
    } finally {
      closeSync(fd);
    }
  }

  /** The content type of a track. */
  typeOf(path: string): string {
    return typeOf(path);
  }

  private async refresh(): Promise<void> {
    if (this.scanning !== null) return this.scanning;
    let mtime = 0;
    try {
      mtime = statSync(this.root).mtimeMs;
    } catch {
      mtime = 0;
    }
    if (this.cacheSet && this.cacheMtime === mtime) return;
    this.scanning = this.scan(mtime).finally(() => {
      this.scanning = null;
    });
    return this.scanning;
  }

  private async scan(mtime: number): Promise<void> {
    const paths = this.walk();
    const tagged: Tagged[] = [];
    for (const path of paths) tagged.push(await this.tag(path));
    const groups = new Map<string, Tagged[]>();
    for (const track of tagged) {
      const key = track.album + "\u0000" + track.albumArtist + "\u0000" + String(track.year);
      const group = groups.get(key);
      if (group === undefined) groups.set(key, [track]);
      else group.push(track);
    }
    const albums: MusicAlbum[] = [];
    const records = new Map<string, AlbumRecord>();
    const files = new Map<string, string>();
    for (const [key, group] of groups) {
      group.sort((a, b) => {
        const left = a.track > 0 ? a.track : 9999;
        const right = b.track > 0 ? b.track : 9999;
        if (left !== right) return left - right;
        return a.title.localeCompare(b.title);
      });
      const albumId = idOf(key);
      const tracks: MusicTrack[] = [];
      for (const track of group) {
        const trackId = idOf(track.relative);
        files.set(trackId, track.path);
        tracks.push({ id: trackId, title: track.title, artist: track.artist, track: track.track, duration: track.duration });
      }
      const first = group[0];
      const album: MusicAlbum = {
        id: albumId,
        name: first.album,
        artist: first.albumArtist,
        year: first.year,
        tracks,
      };
      albums.push(album);
      let cover: Cover | null = null;
      try {
        const sidecar = coverIn(dirname(first.path));
        cover =
          sidecar.length > 0
            ? { path: sidecar, embedded: false, mtime: statSync(sidecar).mtimeMs }
            : first.hasImage
              ? { path: first.path, embedded: true, mtime: statSync(first.path).mtimeMs }
              : null;
      } catch {
        // The cover went away while the album was being read; the album stays, without one.
        cover = null;
      }
      records.set(albumId, { album, cover });
    }
    albums.sort((a, b) => {
      const name = a.name.localeCompare(b.name);
      return name !== 0 ? name : a.artist.localeCompare(b.artist);
    });
    this.albums = albums;
    this.records = records;
    this.files = files;
    this.cacheMtime = mtime;
    this.cacheSet = true;
  }

  private walk(): string[] {
    if (!existsSync(this.root)) return [];
    let root: string;
    try {
      root = realpathSync(this.root);
    } catch {
      return [];
    }
    const found: string[] = [];
    const visit = (folder: string): void => {
      let entries: Dirent[];
      try {
        entries = readdirSync(folder, { withFileTypes: true });
      } catch {
        return;
      }
      entries.sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        if (entry.name.startsWith(".")) continue;
        const path = join(folder, entry.name);
        if (entry.isDirectory()) {
          visit(path);
          continue;
        }
        if (!isAudio(entry.name)) continue;
        try {
          const real = realpathSync(path);
          if (real !== root && !real.startsWith(root + sep)) continue;
          if (statSync(real).isFile()) found.push(real);
        } catch {
          // A link that leads nowhere, or outside Music, is not part of the library.
        }
      }
    };
    visit(root);
    return found;
  }

  private async tag(path: string): Promise<Tagged> {
    const relativePath = relative(realpathSync(this.root), path).split(sep).join("/");
    const fallback: Tagged = {
      path,
      relative: relativePath,
      title: basename(path, extname(path)),
      artist: "Unknown artist",
      albumArtist: "Unknown artist",
      album: basename(dirname(path)) || "Music",
      year: 0,
      track: 0,
      duration: 0,
      hasImage: false,
    };
    const result = await this.run("gst-discoverer-1.0", ["-v", path]);
    if (result.status !== 0) return fallback;
    const { duration, tags } = parseDiscoverer(result.stdout);
    const albumArtist = (tags["album artist"] ?? tags["artist"] ?? "").trim() || "Unknown artist";
    return {
      path,
      relative: relativePath,
      title: titleOf(path, tags),
      artist: (tags["artist"] ?? "").trim() || albumArtist,
      albumArtist,
      album: (tags["album"] ?? "").trim() || basename(dirname(path)) || "Music",
      year: yearOf(tags["datetime"] ?? tags["date"] ?? tags["year"]),
      track: numberIn(tags["track number"]),
      duration,
      hasImage: tags["image"] !== undefined,
    };
  }

  private async coverFor(albumId: string): Promise<MusicCover | null> {
    const record = this.records.get(albumId);
    if (record === undefined || record.cover === null) return null;
    const cover = record.cover;
    const cache = join(
      this.home,
      ".cache/carlos/music",
      albumId + "-" + String(Math.round(cover.mtime)) + ".jpg",
    );
    if (!existsSync(cache)) {
      mkdirSync(dirname(cache), { recursive: true });
      let source = cover.path;
      let temporary = "";
      try {
        if (cover.embedded) {
          const art = await this.embeddedArt(cover.path);
          if (art === null) return null;
          const folder = mkdtempSync(join(tmpdir(), "carlos-music-"));
          temporary = join(folder, "art");
          writeFileSync(temporary, art);
          source = temporary;
        }
        const made = await this.run("gst-launch-1.0", this.coverCommand(source, cache));
        if (made.status !== 0 || !existsSync(cache)) return null;
      } finally {
        if (temporary.length > 0) rmSync(dirname(temporary), { recursive: true, force: true });
      }
    }
    try {
      return { albumId, data: dataUrl(readFileSync(cache)) };
    } catch {
      return null;
    }
  }

  private async embeddedArt(path: string): Promise<Uint8Array | null> {
    // Quoted, as gst-launch parses the joined arguments: a name may hold spaces.
    const result = await this.run("gst-launch-1.0", [
      "-m",
      "filesrc",
      'location="' + path + '"',
      "!",
      "decodebin",
      "!",
      "fakesink",
    ]);
    return parseEmbeddedArt(result.stdout);
  }

  private coverCommand(input: string, output: string): string[] {
    return [
      "-q",
      "filesrc",
      'location="' + input + '"',
      "!",
      "decodebin",
      "!",
      "videoconvert",
      "!",
      "videoscale",
      "!",
      "video/x-raw,width=512,height=512",
      "!",
      "jpegenc",
      "quality=82",
      "!",
      "filesink",
      'location="' + output + '"',
    ];
  }
}
