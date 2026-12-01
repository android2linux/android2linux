/**
 * @file SMS over ModemManager: read the messages the modem holds, keep carlOS's own copy of
 * them, group them into conversations and send one. The command runner, the store directory and
 * the clock are fields, so tests run it against fakes; without a modem or mmcli a call answers
 * empty (or "No modem") quickly and never throws. It never deletes anything from the modem: Chatty
 * may take the messages later. Message text and numbers are never written to a log.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Conversation, Message, SendResult } from "../contract.ts";

export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

export type Run = (command: string, args: string[], input?: string) => Promise<RunResult>;

export interface MessagesOptions {
  /** The directory the store (`messages.jsonl`) lives in. */
  dir: string;
  run?: Run;
  clock?: () => number;
}

/** A missing tool or a timeout is a failed run, not an exception; the child is killed. */
const defaultRun: Run = (command, args, input) =>
  new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let done = false;
    let child: ChildProcess;
    try {
      child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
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
    }, 5000);
    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", () => finish(null, "", ""));
    child.on("close", (code: number | null) => finish(typeof code === "number" ? code : null, stdout, stderr));
    if (input !== undefined) child.stdin?.write(input);
    child.stdin?.end();
  });

/** Digits, an optional leading +, and 3 to 20 digits in all. */
const NUMBER = /^\+?\d{3,20}$/;

const object = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const stringOf = (value: unknown): string => (typeof value === "string" ? value : "");

/** The modem's index from its D-Bus path: "/org/freedesktop/ModemManager1/Modem/0" -> "0". */
const indexOf = (path: string): string => {
  const at = path.lastIndexOf("/");
  const index = at >= 0 ? path.slice(at + 1) : path;
  return /^\d+$/.test(index) ? index : "";
};

const smsPathOf = (text: string): string => {
  const match = /\/org\/freedesktop\/ModemManager1\/SMS\/\d+/.exec(text);
  return match === null ? "" : match[0];
};

/** The modem prints an hours-only offset ("-03"); Date.parse needs "-03:00" (and "-0300"). */
const parseTimestamp = (timestamp: string): number => {
  if (timestamp.length === 0) return NaN;
  const fixed = timestamp.replace(/([+-]\d{2})(\d{2})$/, "$1:$2").replace(/([+-]\d{2})$/, "$1:00");
  return Date.parse(fixed);
};

/** FNV-1a over the text, as 8 hex digits: part of a received message's id. */
const hashOf = (text: string): string => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
};

/** A stored line back into a Message, or null for a line that is not one. */
const messageOf = (line: string): Message | null => {
  const value = object(parse(line));
  if (value === null) return null;
  const id = stringOf(value["id"]);
  const number = stringOf(value["number"]);
  if (id.length === 0 || number.length === 0) return null;
  return {
    id,
    number,
    text: stringOf(value["text"]),
    at: typeof value["at"] === "number" ? value["at"] : 0,
    mine: value["mine"] === true,
    state: stringOf(value["state"]),
    read: value["read"] === true,
  };
};

export class Messages {
  run: Run;
  dir: string;
  clock: () => number;
  private messages: Message[];
  private seen: Set<string>;

  constructor(options: MessagesOptions) {
    this.run = options.run ?? defaultRun;
    this.dir = options.dir;
    this.clock = options.clock ?? (() => Date.now());
    this.messages = [];
    this.seen = new Set();
    this.load();
  }

  private file(): string {
    return join(this.dir, "messages.jsonl");
  }

  private load(): void {
    let text = "";
    try {
      text = readFileSync(this.file(), "utf8");
    } catch {
      return;
    }
    for (const line of text.split("\n")) {
      if (line.length === 0) continue;
      const message = messageOf(line);
      if (message !== null) this.messages.push(message);
    }
  }

  private append(message: Message): void {
    this.messages.push(message);
    try {
      mkdirSync(this.dir, { recursive: true });
      appendFileSync(this.file(), JSON.stringify(message) + "\n");
    } catch {
      // The store is carlOS's own copy; a failed write leaves the copy in memory.
    }
  }

  /** Rewrite the whole store (a temp file then a rename) after marking messages read. */
  private rewrite(): void {
    try {
      mkdirSync(this.dir, { recursive: true });
      const temp = this.file() + ".tmp";
      writeFileSync(temp, this.messages.map((message) => JSON.stringify(message)).join("\n") + "\n");
      renameSync(temp, this.file());
    } catch {
      // Keep the in-memory copy; the next write tries again.
    }
  }

  private has(id: string): boolean {
    return this.messages.some((message) => message.id === id);
  }

  private unique(base: string): string {
    let id = base;
    let suffix = 2;
    while (this.has(id)) {
      id = base + "#" + String(suffix);
      suffix += 1;
    }
    return id;
  }

  /** The first modem's index, or "" without one. */
  private async modemIndex(): Promise<string> {
    const listed = await this.run("mmcli", ["-L", "-J"]);
    if (listed.status !== 0) return "";
    const list = object(parse(listed.stdout));
    const paths: unknown[] = list !== null && Array.isArray(list["modem-list"]) ? list["modem-list"] : [];
    const path = paths.find((item): item is string => typeof item === "string");
    if (path === undefined) return "";
    return indexOf(path);
  }

  /** A modem whose messaging answers: the one carlOS can read and send through. */
  async available(): Promise<boolean> {
    const index = await this.modemIndex();
    if (index.length === 0) return false;
    const listed = await this.run("mmcli", ["-m", index, "--messaging-list-sms", "-J"]);
    return listed.status === 0;
  }

  /** Read the modem's messages into the store, once each (by number, timestamp and text). */
  private async sync(): Promise<void> {
    const index = await this.modemIndex();
    if (index.length === 0) return;
    const listed = await this.run("mmcli", ["-m", index, "--messaging-list-sms", "-J"]);
    if (listed.status !== 0) return;
    const document = object(parse(listed.stdout));
    if (document === null) return;
    // mmcli prints the list under one flat key, {"modem.messaging.sms": [paths]}; a nested
    // modem.messaging.sms is read too.
    const flat = document["modem.messaging.sms"];
    const modem = object(document["modem"]);
    const messaging = modem === null ? null : object(modem["messaging"]);
    const nested = messaging === null ? undefined : messaging["sms"];
    const paths: unknown[] = Array.isArray(flat) ? flat : Array.isArray(nested) ? nested : [];
    const pending = new Set<string>();
    const fresh: string[] = [];
    for (const item of paths) {
      if (typeof item !== "string") continue;
      if (this.seen.has(item) || pending.has(item)) continue;
      pending.add(item);
      fresh.push(item);
    }
    const details = await Promise.all(fresh.map((path) => this.run("mmcli", ["-s", path, "-J"])));
    for (let i = 0; i < fresh.length; i += 1) {
      const path = fresh[i] ?? "";
      if (this.seen.has(path)) continue;
      const shown = details[i] ?? { status: null, stdout: "", stderr: "" };
      if (shown.status !== 0) continue;
      const detailDocument = object(parse(shown.stdout));
      if (detailDocument === null) continue;
      const sms = object(detailDocument["sms"]);
      if (sms === null) continue;
      const content = object(sms["content"]);
      const properties = object(sms["properties"]);
      const state = properties === null ? "" : stringOf(properties["state"]);
      // A multipart SMS in "receiving" has no complete text yet; a later sync retries it.
      if (state === "receiving") continue;
      const number = content === null ? "" : stringOf(content["number"]);
      if (number.length === 0) continue;
      const text = content === null ? "" : stringOf(content["text"]);
      const timestamp = properties === null ? "" : stringOf(properties["timestamp"]);
      const parsed = parseTimestamp(timestamp);
      if (!Number.isFinite(parsed) && timestamp.length === 0) continue;
      const at = Number.isFinite(parsed) ? parsed : this.clock();
      const pdu = properties === null ? "" : stringOf(properties["pdu-type"]);
      const mine = pdu === "submit" || state === "sent" || state === "sending" || state === "failed";
      // Keyed on what the message is, not its D-Bus path: ModemManager numbers the paths afresh
      // when it restarts, and the messages stay on the modem.
      const id = number + "@" + (Number.isFinite(parsed) ? String(at) : timestamp) + "#" + hashOf(text);
      if (this.has(id)) {
        this.seen.add(path);
        continue;
      }
      this.append({ id, number, text, at, mine, state, read: mine });
      this.seen.add(path);
    }
  }

  /** One row per number, the last message's first line, most recent conversation first. */
  async conversations(): Promise<Conversation[]> {
    await this.sync();
    const byNumber = new Map<string, Conversation>();
    for (const message of this.messages) {
      const first = message.text.split("\n")[0] ?? "";
      const existing = byNumber.get(message.number);
      if (existing === undefined) {
        byNumber.set(message.number, {
          number: message.number,
          last: first,
          at: message.at,
          unread: message.read ? 0 : 1,
        });
      } else {
        if (message.at >= existing.at) {
          existing.last = first;
          existing.at = message.at;
        }
        if (!message.read) existing.unread += 1;
      }
    }
    return [...byNumber.values()].sort((left, right) => right.at - left.at);
  }

  /** A number's messages, oldest first; reading one marks its received messages read. */
  async conversation(number: string): Promise<Message[]> {
    await this.sync();
    let changed = false;
    for (const message of this.messages) {
      if (message.number === number && !message.read) {
        message.read = true;
        changed = true;
      }
    }
    if (changed) this.rewrite();
    return this.messages
      .filter((message) => message.number === number)
      .sort((left, right) => left.at - right.at)
      .map((message) => ({ ...message }));
  }

  async send(number: string, text: string): Promise<SendResult> {
    if (!NUMBER.test(number)) return { ok: false, error: "Enter a number with 3 to 20 digits" };
    if (text.length < 1 || text.length > 1000) {
      return { ok: false, error: "A message can be between 1 and 1000 characters" };
    }
    const index = await this.modemIndex();
    if (index.length === 0) return { ok: false, error: "No modem" };
    const safe = text.replace(/'/g, "\u2019");
    const created = await this.run("mmcli", ["-m", index, "--messaging-create-sms=number='" + number + "',text='" + safe + "'"]);
    const path = created.status === 0 ? smsPathOf(created.stdout) : "";
    let ok = false;
    let state = "failed";
    if (path.length > 0) {
      const sent = await this.run("mmcli", ["-s", path, "--send"]);
      if (sent.status === 0) {
        ok = true;
        state = "sent";
      }
      this.seen.add(path);
    }
    const at = this.clock();
    const id = this.unique((path.length > 0 ? path : "local") + "@" + String(at));
    this.append({ id, number, text, at, mine: true, state, read: true });
    return ok ? { ok: true, error: "" } : { ok: false, error: "Could not send" };
  }
}
