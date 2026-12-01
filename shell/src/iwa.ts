/**
 * @file Serve the shell as an Isolated Web App: its page and light's client at the root of a
 * loopback origin, where Chromium's developer-mode installer looks for the manifest at
 * `/.well-known/manifest.webmanifest`. Only GET and HEAD from `127.0.0.1` are answered.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { App, bytes, stream, text, type Context, type Reply } from "@lightstart/server";
import { serve, type NodeServer } from "@lightstart/server/node";
import { Static } from "@lightstart/server/static";
import { BOUNDARY, type Camera } from "./camera.ts";
import type { Music } from "./music.ts";

/** The handle `createIwaServer` answers: the origin to install from and a way to stop. */
export class IwaServer {
  port: number;
  node: NodeServer | null;
  closed: boolean;

  constructor() {
    this.port = 0;
    this.node = null;
    this.closed = false;
  }

  /** The root URL the dev-mode installer is given; the manifest must live under it. */
  url(): string {
    return "http://127.0.0.1:" + String(this.port) + "/";
  }

  close(): void {
    this.closed = true;
    if (this.node !== null) this.node.close();
  }
}

/**
 * Serve `webDir` at the root and light's files under `light/`, with the manifest at the
 * well-known path the installer fetches, on `port` (0: one the system picks). `listening` runs
 * once the port is known.
 * @param webDir
 * @param lightDir
 * @param listening
 */
/**
 * The camera's viewfinder as one long reply, a JPEG per part (`multipart/x-mixed-replace`, which an
 * `<img>` shows as it comes). Only the shell's own Camera page asks for it: the request must come
 * from this origin and carry the camera's key, so a site in a tab cannot turn the camera on.
 * @param c
 * @param camera
 */
const viewfinder = (c: Context, camera: Camera): Reply => {
  if (c.query("k") !== camera.token || !c.sameOrigin()) return text("not found", 404);
  const head = (length: number): string => "--" + BOUNDARY + "\r\nContent-Type: image/jpeg\r\nContent-Length: " + String(length) + "\r\n\r\n";
  return stream(async (out) => {
    camera.attach();
    try {
      let seq = 0;
      while (!out.closed) {
        const frame = await camera.next(seq);
        if (frame === null) continue;
        seq = frame.seq;
        await out.write(head(frame.jpeg.length));
        await out.write(frame.jpeg);
        await out.write("\r\n");
      }
    } finally {
      camera.detach();
    }
  }, "multipart/x-mixed-replace; boundary=" + BOUNDARY).header("cache-control", "no-store");
};

/**
 * A track's bytes for the page's <audio>, with Range support so seeking works. The track's key is
 * in the URL, and the path is resolved and checked against Music before anything is read: a page
 * that guessed an id and the key still cannot leave the folder. The keyed URL is cross-origin to
 * the isolated-app page, so it is the key, not same-origin, that guards it.
 * @param c
 * @param music
 */
const track = async (c: Context, music: Music): Promise<Reply> => {
  if (c.query("k") !== music.token) return text("not found", 404);
  const path = await music.file(c.param("id") ?? "");
  if (path === null) return text("not found", 404);
  const size = statSync(path).size;
  const type = music.typeOf(path);
  const range = c.header("range");
  if (range === null) {
    return bytes(music.read(path, 0, size), type)
      .header("accept-ranges", "bytes")
      .header("cache-control", "no-store");
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (match === null) return text("range not satisfiable", 416).header("content-range", "bytes */" + String(size));
  const left = match[1] ?? "";
  const right = match[2] ?? "";
  let start: number;
  let end: number;
  if (left.length === 0) {
    const length = right.length === 0 ? 0 : Number(right);
    start = Math.max(0, size - length);
    end = size - 1;
  } else {
    start = Number(left);
    end = right.length === 0 ? size - 1 : Math.min(Number(right), size - 1);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
    return text("range not satisfiable", 416).header("content-range", "bytes */" + String(size));
  }
  return bytes(music.read(path, start, end - start + 1), type, 206)
    .header("accept-ranges", "bytes")
    .header("content-range", "bytes " + String(start) + "-" + String(end) + "/" + String(size))
    .header("cache-control", "no-store");
};

export const createIwaServer = (webDir: string, lightDir: string, port: number, listening: (server: IwaServer) => void, camera?: Camera, music?: Music): IwaServer => {
  const manifest = (): Reply => {
    const file = join(webDir, "manifest.webmanifest");
    if (!existsSync(file)) return text("not found", 404);
    const body = new Uint8Array(readFileSync(file));
    return bytes(body, "application/manifest+json; charset=utf-8").header("cache-control", "no-store");
  };
  const app = new App()
    .onRequest((c) => {
      const host = c.header("host") ?? "";
      if ((c.method !== "GET" && c.method !== "HEAD") || !host.startsWith("127.0.0.1:")) return text("not found", 404);
      return null;
    })
    .get("/.well-known/manifest.webmanifest", manifest)
    .get("/camera/stream", (c) => (camera !== undefined ? viewfinder(c, camera) : text("not found", 404)))
    .get("/music/:id", (c) => (music !== undefined ? track(c, music) : text("not found", 404)))
    .plugin(new Static({ root: lightDir, prefix: "/light", cacheControl: "no-store" }))
    .plugin(new Static({ root: webDir, prefix: "", cacheControl: "no-store" }));
  const handle = new IwaServer();
  // The developer-mode install remembers the origin it came from: a port that changed between
  // boots would leave the installed app pointing at nothing, so it is fixed (0 picks one).
  serve(app, { port, host: "127.0.0.1" }).then(
    (node) => {
      handle.node = node;
      handle.port = node.port;
      if (handle.closed) node.close();
      else listening(handle);
    },
    (error: Error) => {
      process.stderr.write("carlos-shell: the IWA server failed: " + error.message + "\n");
    },
  );
  return handle;
};
