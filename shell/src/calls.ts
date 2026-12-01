/**
 * @file Phone calls over ModemManager: the current call, the log carlOS keeps because the modem
 * forgets, and the phone's audio routes. mmcli is run the way messages.ts runs it, with a replaceable
 * runner; a D-Bus monitor says when to look again, so a call is not found by polling. Without a
 * modem or mmcli every answer is empty and nothing throws. Numbers are never written to a log.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CallAudio, CallInfo, CallLogEntry, CallsState } from "../contract.ts";

export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

export type Run = (command: string, args: string[], input?: string) => Promise<RunResult>;

/** What calls need of the contacts: a name for a number. */
export interface NameBook {
  nameFor(number: string): string;
}

export interface CallsOptions {
  /** The directory the log (`calls.json`) lives in. */
  dir: string;
  contacts?: NameBook;
  run?: Run;
  clock?: () => number;
  /** Starts the D-Bus monitor; it calls `changed` when a call event arrives. */
  watch?: (changed: () => void) => void;
  /** Rings (true) or stops ringing (false). */
  ring?: (on: boolean) => void;
  /** Whether the phone's voice device exists. */
  voiceDevice?: () => boolean;
  emitCall?: (call: CallInfo | null) => void;
  emitLog?: (log: CallLogEntry[]) => void;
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

/** The ringtone: feedbackd's phone-incoming-call event, stopped when the call is taken or ends. */
const defaultRing = ((): ((on: boolean) => void) => {
  let child: ChildProcess | null = null;
  return (on: boolean): void => {
    if (on) {
      if (child !== null) return;
      try {
        child = spawn("fbcli", ["-e", "phone-incoming-call", "-t", "60"], { stdio: "ignore" });
      } catch {
        child = null;
        return;
      }
      child.on("exit", () => {
        child = null;
      });
      child.on("error", () => {
        child = null;
      });
      return;
    }
    if (child === null) return;
    try {
      child.kill("SIGTERM");
    } catch {
      // Already gone.
    }
    child = null;
  };
})();

/** The D-Bus monitor: any Call event says to look at the modem again; a lost monitor comes back. */
const defaultWatch = (changed: () => void): void => {
  const start = (): void => {
    let child: ChildProcess;
    try {
      child = spawn("gdbus", ["monitor", "--system", "--dest", "org.freedesktop.ModemManager1"], {
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      setTimeout(start, 2000);
      return;
    }
    child.stdout?.on("data", (chunk: Buffer) => {
      if (chunk.toString().includes("Call")) changed();
    });
    child.on("error", () => setTimeout(start, 2000));
    child.on("exit", () => setTimeout(start, 2000));
  };
  start();
};

/**
 * The audio controls for a call, the phone's only route (the loudspeaker): the q6voice path opened
 * by q6voiced, then the codec's playback and capture mixers. Kept in one place, on and off.
 */
const AUDIO_ON: [string, string][] = [
  ["TERT_MI2S_RX Voice Mixer VoiceMMode1", "1"],
  ["VoiceMMode1 Capture Mixer TX_CODEC_DMA_TX_3", "1"],
  ["TX DEC0 MUX", "SWR_MIC"],
  ["TX SMIC MUX0", "ADC0"],
  ["TX_AIF1_CAP Mixer DEC0", "1"],
  ["ADC1_MIXER Switch", "1"],
  ["ADC1 Switch", "1"],
];

const AUDIO_OFF: [string, string][] = [
  ["TERT_MI2S_RX Voice Mixer VoiceMMode1", "0"],
  ["VoiceMMode1 Capture Mixer TX_CODEC_DMA_TX_3", "0"],
  ["ADC1_MIXER Switch", "0"],
  ["ADC1 Switch", "0"],
  ["TX SMIC MUX0", "ZERO"],
  ["TX_AIF1_CAP Mixer DEC0", "0"],
];

const MUTE_CONTROL = "VoiceMMode1 Capture Mixer TX_CODEC_DMA_TX_3";

/** A number: digits, spaces, +, -, (, ), * and #; at most 32 characters and at least one digit. */
const NUMBER = /^[0-9+\-()*# ]{1,32}$/;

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

const callPathOf = (text: string): string => {
  const match = /\/org\/freedesktop\/ModemManager1\/Call\/\d+/.exec(text);
  return match === null ? "" : match[0];
};

/** ModemManager's call state, as the page names it. */
export const stateOf = (value: string): CallInfo["state"] => {
  if (value === "ringing-in" || value === "waiting") return "ringing";
  if (value === "active") return "active";
  if (value === "held") return "held";
  if (value === "terminated") return "ended";
  if (value === "dialing" || value === "ringing-out") return "dialing";
  return "dialing";
};

const directionOf = (value: string): CallInfo["direction"] => (value.startsWith("out") ? "out" : "in");

const entryOf = (value: unknown): CallLogEntry | null => {
  const record = object(value);
  if (record === null) return null;
  const id = stringOf(record["id"]);
  const number = stringOf(record["number"]);
  if (id.length === 0 || number.length === 0) return null;
  return {
    id,
    number,
    name: stringOf(record["name"]),
    direction: record["direction"] === "out" ? "out" : "in",
    missed: record["missed"] === true,
    at: typeof record["at"] === "number" && Number.isFinite(record["at"]) ? record["at"] : 0,
    seconds: typeof record["seconds"] === "number" && Number.isFinite(record["seconds"]) ? record["seconds"] : 0,
  };
};

const copyCall = (call: CallInfo): CallInfo => ({ ...call });

const sameCall = (left: CallInfo | null, right: CallInfo | null): boolean => {
  if (left === null || right === null) return left === right;
  return (
    left.id === right.id &&
    left.number === right.number &&
    left.name === right.name &&
    left.direction === right.direction &&
    left.state === right.state &&
    left.startedAt === right.startedAt &&
    left.answeredAt === right.answeredAt
  );
};

interface SeenCall {
  path: string;
  number: string;
  direction: CallInfo["direction"];
  state: CallInfo["state"];
}

export class Calls {
  run: Run;
  dir: string;
  clock: () => number;
  contacts: NameBook;
  ring: (on: boolean) => void;
  voiceDevice: () => boolean;
  private emitCall: (call: CallInfo | null) => void;
  private emitLog: (log: CallLogEntry[]) => void;
  private call: CallInfo | null;
  private log: CallLogEntry[];
  private muted: boolean;
  private audioOn: boolean;
  private lastState: CallInfo["state"] | null;
  private emitted: boolean;
  private emittedCall: CallInfo | null;
  private running: Promise<void> | null;
  private pending: boolean;
  private debounce: ReturnType<typeof setTimeout> | null;

  constructor(options: CallsOptions) {
    this.run = options.run ?? defaultRun;
    this.dir = options.dir;
    this.clock = options.clock ?? (() => Date.now());
    this.contacts = options.contacts ?? { nameFor: () => "" };
    this.ring = options.ring ?? defaultRing;
    this.voiceDevice = options.voiceDevice ?? (() => existsSync("/proc/asound/card0/pcm6p"));
    this.emitCall = options.emitCall ?? (() => {});
    this.emitLog = options.emitLog ?? (() => {});
    this.call = null;
    this.log = [];
    this.muted = false;
    this.audioOn = false;
    this.lastState = null;
    this.emitted = false;
    this.emittedCall = null;
    this.running = null;
    this.pending = false;
    this.debounce = null;
    this.load();
    (options.watch ?? defaultWatch)(() => this.schedule());
  }

  private file(): string {
    return join(this.dir, "calls.json");
  }

  private load(): void {
    let text = "";
    try {
      text = readFileSync(this.file(), "utf8");
    } catch {
      return;
    }
    const parsed = parse(text);
    const wrapper = object(parsed);
    const list = Array.isArray(parsed)
      ? parsed
      : wrapper !== null && Array.isArray(wrapper["log"])
        ? wrapper["log"]
        : [];
    const entries: CallLogEntry[] = [];
    for (const item of list) {
      const entry = entryOf(item);
      if (entry !== null) entries.push(entry);
    }
    this.log = entries.slice(0, 500);
  }

  /** The log on disk: a temp file in the same directory, then a rename. */
  private save(): void {
    try {
      mkdirSync(this.dir, { recursive: true });
      const temp = this.file() + ".tmp";
      writeFileSync(temp, JSON.stringify({ log: this.log }));
      renameSync(temp, this.file());
    } catch {
      // Keep the in-memory log; the next change tries again.
    }
  }

  private schedule(): void {
    if (this.debounce !== null) clearTimeout(this.debounce);
    this.debounce = setTimeout(() => {
      this.debounce = null;
      void this.refresh();
    }, 150);
  }

  private audioState(): CallAudio {
    return { available: this.voiceDevice(), speaker: true, muted: this.muted };
  }

  /** The current call, the log and the audio; it does not ask the modem. */
  state(): CallsState {
    return {
      current: this.call === null ? null : copyCall(this.call),
      log: this.log.map((entry) => ({ ...entry })),
      audio: this.audioState(),
    };
  }

  private async amixer(control: string, value: string): Promise<void> {
    await this.run("amixer", ["-c0", "-q", "cset", "name=" + control, value]);
  }

  private async audioSetOn(): Promise<void> {
    for (const [control, value] of AUDIO_ON) await this.amixer(control, value);
    if (this.muted) await this.amixer(MUTE_CONTROL, "0");
  }

  private async audioSetOff(): Promise<void> {
    for (const [control, value] of AUDIO_OFF) await this.amixer(control, value);
  }

  private emitCurrent(): void {
    const next = this.call === null ? null : copyCall(this.call);
    if (this.emitted && sameCall(this.emittedCall, next)) return;
    this.emitted = true;
    this.emittedCall = next;
    this.emitCall(next);
  }

  private emitLogNow(): void {
    this.emitLog(this.log.map((entry) => ({ ...entry })));
  }

  /** A call is over: ring and audio off, one log entry, then the modem's call is deleted. */
  private async finish(call: CallInfo, now: number): Promise<void> {
    this.ring(false);
    if (this.audioOn) {
      this.audioOn = false;
      await this.audioSetOff();
    }
    this.muted = false;
    this.lastState = null;
    const current = this.call !== null && this.call.id === call.id;
    if (current) this.call = null;
    if (current && call.startedAt > 0) {
      const missed = call.direction === "in" && call.answeredAt === 0;
      const seconds = call.answeredAt > 0 ? Math.max(0, Math.round((now - call.answeredAt) / 1000)) : 0;
      const entry: CallLogEntry = {
        id: call.id + "@" + String(call.startedAt),
        number: call.number,
        name: this.contacts.nameFor(call.number),
        direction: call.direction,
        missed,
        at: call.startedAt,
        seconds,
      };
      this.log.unshift(entry);
      if (this.log.length > 500) this.log.length = 500;
      this.save();
      this.emitLogNow();
    }
    await this.run("mmcli", ["-m", "any", "--voice-delete-call=" + call.id]);
    this.emitCurrent();
  }

  /** Ring, audio and the page follow the call's state as it changes. */
  private async effects(): Promise<void> {
    const call = this.call;
    const before = this.lastState;
    const after = call === null ? null : call.state;
    if (call !== null && after === "ringing" && call.direction === "in" && before !== "ringing") this.ring(true);
    if (before === "ringing" && after !== "ringing") this.ring(false);
    if (after === "active" && before !== "active" && !this.audioOn && this.voiceDevice()) {
      this.audioOn = true;
      await this.audioSetOn();
    }
    this.lastState = after;
    this.emitCurrent();
  }

  private async syncOnce(): Promise<void> {
    const now = this.clock();
    const listed = await this.run("mmcli", ["-m", "any", "--voice-list-calls", "-J"]);
    const paths: string[] = [];
    if (listed.status === 0) {
      // mmcli prints the list under one flat key, {"modem.voice.call": [paths]}; a nested
      // modem.voice.calls is read too.
      const document = object(parse(listed.stdout));
      const flat = document === null ? undefined : document["modem.voice.call"];
      const modem = document === null ? null : object(document["modem"]);
      const voice = modem === null ? null : object(modem["voice"]);
      const nested = voice === null ? undefined : voice["calls"];
      const calls: unknown[] = Array.isArray(flat) ? flat : Array.isArray(nested) ? nested : [];
      for (const item of calls) if (typeof item === "string") paths.push(item);
    }
    const seen: SeenCall[] = [];
    for (const path of paths) {
      const shown = await this.run("mmcli", ["-o", path, "-J"]);
      if (shown.status !== 0) continue;
      const document = object(parse(shown.stdout));
      if (document === null) continue;
      const body = object(document["call"]);
      if (body === null) continue;
      const properties = object(body["properties"]) ?? body;
      const number = stringOf(properties["number"]);
      const direction = directionOf(stringOf(properties["direction"]));
      const state = stateOf(stringOf(properties["state"]));
      seen.push({ path, number, direction, state });
    }

    const previous = this.call;
    const match = previous === null ? undefined : seen.find((item) => item.path === previous.id);
    if (previous !== null && (match === undefined || match.state === "ended")) {
      await this.finish(previous, now);
    }

    const live = seen.filter((item) => item.state !== "ended");
    const primary = live[0];
    if (primary === undefined) {
      if (this.call !== null) await this.finish(this.call, now);
      await this.effects();
      return;
    }

    const current = this.call;
    if (current !== null && current.id === primary.path) {
      current.number = primary.number;
      current.name = this.contacts.nameFor(primary.number);
      current.direction = primary.direction;
      if (primary.state === "active" && current.answeredAt === 0) current.answeredAt = now;
      current.state = primary.state;
    } else {
      if (current !== null) await this.finish(current, now);
      this.call = {
        id: primary.path,
        number: primary.number,
        name: this.contacts.nameFor(primary.number),
        direction: primary.direction,
        state: primary.state,
        startedAt: now,
        answeredAt: primary.state === "active" ? now : 0,
      };
    }
    await this.effects();
  }

  /** Ask the modem about the calls; overlapping calls share the work. */
  async refresh(): Promise<void> {
    if (this.running !== null) {
      this.pending = true;
      await this.running;
      if (this.pending) {
        this.pending = false;
        await this.refresh();
      }
      return;
    }
    const work = (async () => {
      do {
        this.pending = false;
        await this.syncOnce();
      } while (this.pending);
    })();
    this.running = work;
    try {
      await work;
    } finally {
      if (this.running === work) this.running = null;
    }
  }

  /** Place a call; an invalid number answers a call that never started. */
  async dial(raw: string): Promise<CallInfo> {
    const number = raw.trim();
    const empty: CallInfo = {
      id: "",
      number,
      name: this.contacts.nameFor(number),
      direction: "out",
      state: "ended",
      startedAt: this.clock(),
      answeredAt: 0,
    };
    if (!NUMBER.test(number) || !/[0-9]/.test(number)) return empty;
    // One call at a time: a second tap while one is dialling or on would make another, which the
    // modem refuses (DeviceInUse) and which ends the first.
    if (this.call !== null && this.call.state !== "ended") return copyCall(this.call);
    // The modem gets the digits alone (and a leading +, * and #): spaces, dashes and brackets are
    // only for reading.
    const dialled = number.replace(/[ ()\-]/g, "");
    const created = await this.run("mmcli", ["-m", "any", "--voice-create-call=number=" + dialled]);
    const path = created.status === 0 ? callPathOf(created.stdout) : "";
    if (path.length > 0) await this.run("mmcli", ["-o", path, "--start"]);
    await this.refresh();
    return this.call === null ? empty : copyCall(this.call);
  }

  /** Answer the ringing call. */
  async answer(): Promise<void> {
    const call = this.call;
    if (call === null || call.state !== "ringing") return;
    await this.run("mmcli", ["-o", call.id, "--accept"]);
    await this.refresh();
  }

  /** Hang up the current call; a ringing one is declined. */
  async hangup(): Promise<void> {
    const call = this.call;
    if (call === null) return;
    await this.run("mmcli", ["-o", call.id, "--hangup"]);
    await this.refresh();
  }

  /** Send DTMF tones, one digit at a time; only 0-9, * and #. */
  async sendTones(digits: string): Promise<void> {
    if (!/^[0-9*#]+$/.test(digits)) return;
    const call = this.call;
    if (call === null) return;
    for (const digit of digits) await this.run("mmcli", ["-o", call.id, "--send-dtmf=" + digit]);
  }

  /** Mute or unmute the uplink; the loudspeaker stays the only route. */
  async setAudio(speaker: boolean, muted: boolean): Promise<CallAudio> {
    void speaker;
    this.muted = muted;
    if (this.audioOn && this.call !== null && (this.call.state === "active" || this.call.state === "held")) {
      await this.amixer(MUTE_CONTROL, muted ? "0" : "1");
    }
    return this.audioState();
  }
}
