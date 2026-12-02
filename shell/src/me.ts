/**
 * @file Who is using the machine: the full name from the passwd GECOS field and the picture in
 * `~/.face` (else `~/.face.icon`). The home, the user and the passwd reader are fields, so tests
 * run it against fakes and the page sees a picture only when one really exists.
 */
import { readFileSync, statSync } from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";
import type { Me as MeInfo, MeInput } from "../contract.ts";
import { recordOf } from "../host/check.ts";
import { readJson, writeJson } from "../host/json-file.ts";
import { defineService, method, type Service } from "../host/service.ts";

/** The largest picture the page takes, in bytes. */
const MAX_PICTURE = 2 * 1024 * 1024;

export type Passwd = () => string;

export interface MeOptions {
  home: string;
  user?: string;
  /** What the passwd file holds; tests inject one instead of reading /etc/passwd. */
  passwd?: Passwd;
  /** Where `me.json` lives; the real backend keeps it in ~/.local/share/carlos. */
  stateDir?: string;
}

const capitalise = (value: string): string =>
  value.length === 0 ? value : value.charAt(0).toUpperCase() + value.slice(1);

const mimeOf = (data: Buffer): string | null => {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (
    data.length >= 8 &&
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47 &&
    data[4] === 0x0d &&
    data[5] === 0x0a &&
    data[6] === 0x1a &&
    data[7] === 0x0a
  ) {
    return "image/png";
  }
  return null;
};

export class Me {
  home: string;
  user: string;
  passwd: Passwd;
  stateDir: string;

  constructor(options: MeOptions) {
    this.home = options.home;
    this.user = options.user ?? userInfo().username;
    this.passwd = options.passwd ?? (() => readFileSync("/etc/passwd", "utf8"));
    this.stateDir = options.stateDir ?? join(options.home, ".local", "share", "carlos");
  }

  /** What setup last saved, or null before it has run. */
  saved(): MeInfo | null {
    const record = recordOf(readJson(join(this.stateDir, "me.json")));
    if (record === null) return null;
    return {
      name: typeof record["name"] === "string" ? record["name"] : "",
      picture: typeof record["picture"] === "string" && record["picture"].length > 0 ? record["picture"] : null,
    };
  }

  /** The GECOS field's first part, or the username with its first letter set large. */
  name(): string {
    const saved = this.saved();
    if (saved !== null) return saved.name;
    let gecos = "";
    try {
      for (const line of this.passwd().split("\n")) {
        const fields = line.split(":");
        if (fields[0] === this.user) {
          gecos = fields[4] ?? "";
          break;
        }
      }
    } catch {
      gecos = "";
    }
    const full = (gecos.split(",")[0] ?? "").trim();
    return full.length > 0 ? full : capitalise(this.user);
  }

  /** `~/.face` or `~/.face.icon` as a data URL; null when absent, unreadable, not JPEG/PNG or over 2 MB. */
  picture(): string | null {
    const saved = this.saved();
    if (saved !== null) return saved.picture;
    for (const name of [".face", ".face.icon"]) {
      const path = join(this.home, name);
      let size = 0;
      try {
        const info = statSync(path);
        if (!info.isFile()) continue;
        size = info.size;
      } catch {
        continue;
      }
      if (size > MAX_PICTURE) return null;
      let data: Buffer;
      try {
        data = readFileSync(path);
      } catch {
        continue;
      }
      const mime = mimeOf(data);
      if (mime === null) continue;
      return "data:" + mime + ";base64," + data.toString("base64");
    }
    return null;
  }

  /** Save the name and picture setup chose, preferring them over the system's from then on. */
  setMe(input: MeInput): MeInfo {
    const name = typeof input?.name === "string" ? input.name.trim() : "";
    const picture = typeof input?.picture === "string" && input.picture.length > 0 ? input.picture : null;
    writeJson(join(this.stateDir, "me.json"), { name, picture }, 0o600);
    return this.info();
  }

  info(): MeInfo {
    return { name: this.name(), picture: this.picture() };
  }
}

export const meService = (me: Me): Service =>
  defineService({
    name: "me",
    methods: [
      method("me", [], () => me.info()),
      method("setMe", ["value"], (args) => me.setMe(args.value(0) as MeInput)),
    ],
    events: [],
  });
