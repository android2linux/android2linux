/**
 * @file The music in the home's Music folder: every audio file found under it, grouped into albums
 * by its tags, with each album's cover. GStreamer reads the tags and the length
 * (gst-discoverer-1.0) and extracts art embedded in a track (gst-launch-1.0); a cover.jpg or
 * folder.jpg beside the files wins. The page never learns a path: it gets an opaque id per track
 * and a keyed loopback URL, and only files whose real location is under Music are served.
 */
import albumModel from "@carlos/models/album.ts";
import trackModel from "@carlos/models/track.ts";
import { createHash, randomBytes } from "node:crypto";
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
import type { MusicAlbum, MusicCover, MusicTrack, MusicTrackData } from "../contract.ts";
import { run as defaultRun, type Runner } from "../host/run.ts";
import { asyncMethod, defineService, type Service } from "../host/service.ts";

export interface MusicOptions {
  run?: Runner;
  system?: string;
}

const AUDIO = new Set([".flac", ".mp3", ".ogg", ".opus", ".m4a", ".wav"]);
const COVERS = ["cover.jpg", "cover.jpeg", "cover.png", "folder.jpg", "folder.jpeg", "folder.png"];

const isAudio = (name: string): boolean => AUDIO.has(extname(name).toLowerCase());

const sha = (value: string): string => createHash("sha1").update(value).digest("hex").slice(0, 20);

const idOf = (value: string): string => sha(value);

const dataUrl = (bytes: Uint8Array): string =>
  "data:image/jpeg;base64," + Buffer.from(bytes).toString("base64");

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
  kind: string;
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
  kind: string;
}

interface FoundFile {
  path: string;
  kind: string;
}

export class Music {
  home: string;
  run: Runner;
  /** Asked of every stream request: a page that does not know it gets nothing. */
  token: string;
  root: string;
  systemRoot: string;
  albums: MusicAlbum[];
  records: Map<string, AlbumRecord>;
  files: Map<string, FoundFile>;
  cacheMtime: number;
  cacheSystemMtime: number;
  cacheSet: boolean;
  scanning: Promise<void> | null;
  private watch: ReturnType<typeof setInterval> | null = null;

  constructor(home: string, options: MusicOptions = {}) {
    this.home = home;
    this.run = options.run ?? defaultRun;
    // The key in the stream URL is all that guards it, so it comes from the system's secure random
    // source, as the camera's does.
    this.token = randomBytes(16).toString("hex");
    this.root = join(home, "Music");
    this.systemRoot = options.system ?? "";
    this.albums = [];
    this.records = new Map();
    this.files = new Map();
    this.cacheMtime = 0;
    this.cacheSystemMtime = 0;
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
   * The real file for a track id, with symlinks resolved, or null when it is not under the root it
   * was found in.
   * @param trackId
   */
  async file(trackId: string): Promise<string | null> {
    await this.refresh();
    const found = this.files.get(trackId);
    if (found === undefined) return null;
    const root = found.kind === "system" ? this.systemRoot : this.root;
    if (root.length === 0) return null;
    try {
      return this.under(root, found.path);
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
    return this.under(this.root, path);
  }

  /** Resolve a path under the system folder, with the same check as the home folder's. */
  resolveSystem(path: string): string {
    if (this.systemRoot.length === 0) throw new Error("no system music");
    return this.under(this.systemRoot, path);
  }

  /** Resolve a path under `root`, refusing one whose real location is outside it. */
  private under(root: string, path: string): string {
    const base = realpathSync(root);
    const real = realpathSync(resolve(root, path));
    if (real !== base && !real.startsWith(base + sep)) throw new Error("outside Music");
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

  /**
   * A track's whole file, base64, with its media type, for the page's blob: URL; empty for a track
   * that is not there or a file too large to send at once (over 64 MB).
   * @param trackId
   */
  async track(trackId: string): Promise<MusicTrackData> {
    const path = await this.file(trackId);
    if (path === null) return { type: "", data: "" };
    try {
      const size = statSync(path).size;
      if (size <= 0 || size > 64 * 1024 * 1024) return { type: "", data: "" };
      return { type: typeOf(path), data: Buffer.from(this.read(path, 0, size)).toString("base64") };
    } catch {
      return { type: "", data: "" };
    }
  }

  private async refresh(): Promise<void> {
    if (this.scanning !== null) return this.scanning;
    let mtime = 0;
    try {
      mtime = statSync(this.root).mtimeMs;
    } catch {
      mtime = 0;
    }
    let systemMtime = 0;
    if (this.systemRoot.length > 0) {
      try {
        systemMtime = statSync(this.systemRoot).mtimeMs;
      } catch {
        systemMtime = 0;
      }
    }
    if (this.cacheSet && this.cacheMtime === mtime && this.cacheSystemMtime === systemMtime) return;
    this.scanning = this.scan(mtime, systemMtime).finally(() => {
      this.scanning = null;
    });
    return this.scanning;
  }

  private async scan(mtime: number, systemMtime: number): Promise<void> {
    const paths = [...this.walk(this.root, "home"), ...this.walk(this.systemRoot, "system")];
    const tagged: Tagged[] = [];
    for (const found of paths) tagged.push(await this.tag(found.path, found.relative, found.kind));
    const groups = new Map<string, Tagged[]>();
    for (const track of tagged) {
      const key = track.kind + "\u0000" + track.album + "\u0000" + track.albumArtist + "\u0000" + String(track.year);
      const group = groups.get(key);
      if (group === undefined) groups.set(key, [track]);
      else group.push(track);
    }
    const albums: MusicAlbum[] = [];
    const records = new Map<string, AlbumRecord>();
    const files = new Map<string, FoundFile>();
    for (const group of groups.values()) {
      group.sort((a, b) => {
        const left = a.track > 0 ? a.track : 9999;
        const right = b.track > 0 ? b.track : 9999;
        if (left !== right) return left - right;
        return a.title.localeCompare(b.title);
      });
      const first = group[0];
      const tagKey = first.album + "\u0000" + first.albumArtist + "\u0000" + String(first.year);
      const albumId = first.kind === "system" ? idOf("system album:" + first.relative) : idOf(tagKey);
      const tracks: MusicTrack[] = [];
      for (const track of group) {
        const trackId = track.kind === "system" ? idOf("system:" + track.relative) : idOf(track.relative);
        files.set(trackId, { path: track.path, kind: track.kind });
        tracks.push({ id: trackId, title: track.title, artist: track.artist, track: track.track, duration: track.duration });
      }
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
      records.set(albumId, { album, cover, kind: first.kind });
    }
    albums.sort((a, b) => {
      const left = records.get(a.id);
      const right = records.get(b.id);
      const leftKind = left === undefined ? "home" : left.kind;
      const rightKind = right === undefined ? "home" : right.kind;
      if (leftKind !== rightKind) return leftKind === "home" ? -1 : 1;
      const name = a.name.localeCompare(b.name);
      return name !== 0 ? name : a.artist.localeCompare(b.artist);
    });
    this.albums = albums;
    this.records = records;
    this.files = files;
    this.cacheMtime = mtime;
    this.cacheSystemMtime = systemMtime;
    this.cacheSet = true;
    await this.syncRows(albums);
  }

  /** The `album` and `track` rows brought in step with a scan: new ones added, changed ones edited, gone ones removed. */
  private async syncRows(albums: MusicAlbum[]): Promise<void> {
    const albumRows = new Map<string, Record<string, unknown>>();
    for (const row of await albumModel.getAll({})) albumRows.set(String(row["id"]), row);
    const trackRows = new Map<string, Record<string, unknown>>();
    for (const row of await trackModel.getAll({})) trackRows.set(String(row["id"]), row);
    for (const album of albums) {
      const row = albumRows.get(album.id);
      albumRows.delete(album.id);
      const system = this.records.get(album.id)?.kind === "system";
      if (row === undefined) await albumModel.add({ id: album.id, name: album.name, artist: album.artist, year: album.year, system });
      else if (row["name"] !== album.name || row["artist"] !== album.artist || row["year"] !== album.year || row["system"] !== system) await albumModel.edit(album.id, { name: album.name, artist: album.artist, year: album.year, system });
      for (const track of album.tracks) {
        const kept = trackRows.get(track.id);
        trackRows.delete(track.id);
        const fields = { album: album.id, title: track.title, artist: track.artist, track: track.track, duration: track.duration };
        if (kept === undefined) await trackModel.add({ id: track.id, album: fields.album, title: fields.title, artist: fields.artist, track: fields.track, duration: fields.duration });
        else if (kept["album"] !== fields.album || kept["title"] !== fields.title || kept["artist"] !== fields.artist || kept["track"] !== fields.track || kept["duration"] !== fields.duration) await trackModel.edit(track.id, fields);
      }
    }
    for (const id of trackRows.keys()) await trackModel.remove(id);
    for (const id of albumRows.keys()) await albumModel.remove(id);
  }

  /** Scan now, then look at the folders every five minutes (a scan happens only when they changed). */
  async open(): Promise<void> {
    await this.refresh();
    if (this.watch === null) this.watch = setInterval(() => void this.refresh().catch(() => undefined), 300000);
  }

  stop(): void {
    if (this.watch === null) return;
    clearInterval(this.watch);
    this.watch = null;
  }

  private walk(folder: string, kind: string): Array<{ path: string; relative: string; kind: string }> {
    if (folder.length === 0 || !existsSync(folder)) return [];
    let root: string;
    try {
      root = realpathSync(folder);
    } catch {
      return [];
    }
    const found: Array<{ path: string; relative: string; kind: string }> = [];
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
          if (statSync(real).isFile()) {
            found.push({ path: real, relative: relative(root, real).split(sep).join("/"), kind });
          }
        } catch {
          // A link that leads nowhere, or outside the folder, is not part of the library.
        }
      }
    };
    visit(root);
    return found;
  }

  private async tag(path: string, relativePath: string, kind: string): Promise<Tagged> {
    const fallback: Tagged = {
      path,
      relative: relativePath,
      kind,
      title: basename(path, extname(path)),
      artist: "Unknown artist",
      albumArtist: "Unknown artist",
      album: basename(dirname(path)) || "Music",
      year: 0,
      track: 0,
      duration: 0,
      hasImage: false,
    };
    const result = await this.run("gst-discoverer-1.0", ["-v", path], { timeoutMs: 20000 });
    if (result.code !== 0) return fallback;
    const { duration, tags } = parseDiscoverer(result.stdout);
    const albumArtist = (tags["album artist"] ?? tags["artist"] ?? "").trim() || "Unknown artist";
    return {
      path,
      relative: relativePath,
      kind,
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
        const made = await this.run("gst-launch-1.0", this.coverCommand(source, cache), { timeoutMs: 20000 });
        if (made.code !== 0 || !existsSync(cache)) return null;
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
    const result = await this.run(
      "gst-launch-1.0",
      [
        "-m",
        "filesrc",
        'location="' + path + '"',
        "!",
        "decodebin",
        "!",
        "fakesink",
      ],
      { timeoutMs: 20000 },
    );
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

export const musicService = (music: Music): Service =>
  defineService({
    name: "music",
    methods: [
      asyncMethod("musicLibrary", [], () => music.library()),
      asyncMethod("musicCovers", ["strings"], (args) => music.covers(args.strings(0))),
      asyncMethod("musicTrack", ["string"], (args) => music.track(args.str(0))),
    ],
    events: [],
  });
