/**
 * @file The quick settings' devices: the backlight, the default audio sink and the Wi-Fi radio.
 * Every outside reach is a field (a command runner or a sysfs root, a path), so tests run it
 * against fakes; on a machine without the tool or the device a call answers `present: false`
 * quickly and never throws.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Brightness, Volume, Wifi } from "../contract.ts";

export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

export type Run = (command: string, args: string[], input?: string) => Promise<RunResult>;

export interface DevicesOptions {
  run?: Run;
  /** /sys/class/backlight: one directory per backlight device. */
  backlightRoot?: string;
}

const read = (path: string): string => {
  try {
    return readFileSync(path, "utf8").trim();
  } catch {
    return "";
  }
};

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
    }, 2000);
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

const percent = (value: number): number => Math.max(0, Math.min(100, Math.round(value)));

export class Devices {
  run: Run;
  backlightRoot: string;

  constructor(options: DevicesOptions = {}) {
    this.run = options.run ?? defaultRun;
    this.backlightRoot = options.backlightRoot ?? "/sys/class/backlight";
  }

  async brightness(): Promise<Brightness> {
    const found = this.backlight();
    if (found === null) return { present: false, level: 0 };
    return { present: true, level: percent((found.raw / found.max) * 100) };
  }

  async setBrightness(level: number): Promise<Brightness> {
    const found = this.backlight();
    if (found === null) return { present: false, level: 0 };
    const asked = percent(Number.isFinite(level) ? level : 0);
    // The files are root-owned; logind sets them as the session's user. At least 1% of the
    // device's range, so a low setting can never make the screen go black.
    const lowest = Math.max(1, Math.ceil(found.max / 100));
    const raw = Math.max(lowest, Math.min(found.max, Math.round((asked / 100) * found.max)));
    const set = await this.run("busctl", [
      "call",
      "org.freedesktop.login1",
      "/org/freedesktop/login1/session/auto",
      "org.freedesktop.login1.Session",
      "SetBrightness",
      "ssu",
      "backlight",
      found.name,
      String(raw),
    ]);
    // busctl comes with systemd; with elogind (Alpine with OpenRC) the same call goes by dbus-send.
    if (set.status !== 0)
      await this.run("dbus-send", [
        "--system",
        "--print-reply",
        "--dest=org.freedesktop.login1",
        "/org/freedesktop/login1/session/auto",
        "org.freedesktop.login1.Session.SetBrightness",
        "string:backlight",
        "string:" + found.name,
        "uint32:" + String(raw),
      ]);
    return this.brightness();
  }

  /**
   * The output's volume: PipeWire's default sink (wpctl), else PulseAudio's (pactl), which some
   * phones run instead (postmarketOS with Phosh starts pulseaudio).
   */
  async volume(): Promise<Volume> {
    const wp = await this.run("wpctl", ["get-volume", "@DEFAULT_AUDIO_SINK@"]);
    const match = this.wpctlAnswers(wp) ? /Volume:\s*([0-9]*\.?[0-9]+)/.exec(wp.stdout) : null;
    if (match !== null) {
      const value = Number(match[1]);
      if (Number.isFinite(value)) return { present: true, level: percent(value * 100), muted: wp.stdout.includes("[MUTED]") };
    }
    const [pa, mute] = await Promise.all([
      this.run("pactl", ["get-sink-volume", "@DEFAULT_SINK@"]),
      this.run("pactl", ["get-sink-mute", "@DEFAULT_SINK@"]),
    ]);
    const level = pa.status === 0 ? /(\d+)%/.exec(pa.stdout) : null;
    if (level === null) return { present: false, level: 0, muted: false };
    return { present: true, level: percent(Number(level[1])), muted: mute.status === 0 && /yes/i.test(mute.stdout) };
  }

  /**
   * Whether wpctl named a real default sink. Some phones' wpctl exits 0 after printing
   * "Translate ID error: '-1' is not a valid ID" (their default sink has no PipeWire ID), and
   * PulseAudio's pactl is the tool that answers there.
   */
  private wpctlAnswers(result: RunResult): boolean {
    if (result.status !== 0) return false;
    const output = result.stdout + result.stderr;
    if (/Translate ID error|not a valid ID/i.test(output)) return false;
    return /Volume:/.test(result.stdout);
  }

  /** Which tool answers for the output: "wpctl", "pactl" or "" without either. */
  private async audioTool(): Promise<string> {
    const [wp, pa] = await Promise.all([
      this.run("wpctl", ["get-volume", "@DEFAULT_AUDIO_SINK@"]),
      this.run("pactl", ["get-sink-volume", "@DEFAULT_SINK@"]),
    ]);
    if (this.wpctlAnswers(wp)) return "wpctl";
    if (pa.status === 0 && /%/.test(pa.stdout)) return "pactl";
    return "";
  }

  async setVolume(level: number): Promise<Volume> {
    const tool = await this.audioTool();
    if (tool.length === 0) return { present: false, level: 0, muted: false };
    const asked = percent(Number.isFinite(level) ? level : 0);
    if (tool === "wpctl") await this.run("wpctl", ["set-volume", "@DEFAULT_AUDIO_SINK@", String(asked / 100)]);
    else await this.run("pactl", ["set-sink-volume", "@DEFAULT_SINK@", String(asked) + "%"]);
    return this.volume();
  }

  async setMuted(muted: boolean): Promise<Volume> {
    const tool = await this.audioTool();
    if (tool.length === 0) return { present: false, level: 0, muted: false };
    if (tool === "wpctl") await this.run("wpctl", ["set-mute", "@DEFAULT_AUDIO_SINK@", muted ? "1" : "0"]);
    else await this.run("pactl", ["set-sink-mute", "@DEFAULT_SINK@", muted ? "1" : "0"]);
    return this.volume();
  }

  async wifi(): Promise<Wifi> {
    const [radio, devices] = await Promise.all([
      this.run("nmcli", ["-t", "-f", "WIFI", "g"]),
      this.run("nmcli", ["-t", "-f", "TYPE,STATE", "dev"]),
    ]);
    if (radio.status !== 0) return { present: false, on: false, connected: false };
    const on = radio.stdout.trim() === "enabled";
    let connected = false;
    if (devices.status === 0) {
      for (const rawLine of devices.stdout.split("\n")) {
        const line = rawLine.trim();
        if (line.length === 0) continue;
        const fields = line.split(":");
        if ((fields[0] ?? "") === "wifi" && (fields[1] ?? "") === "connected") {
          connected = true;
          break;
        }
      }
    }
    return { present: true, on, connected: on && connected };
  }

  async setWifi(on: boolean): Promise<Wifi> {
    if (!(await this.wifi()).present) return { present: false, on: false, connected: false };
    await this.run("nmcli", ["radio", "wifi", on ? "on" : "off"]);
    return this.wifi();
  }

  /** The first backlight device that reports a positive maximum, if there is one. */
  private backlight(): { name: string; raw: number; max: number } | null {
    let names: string[] = [];
    try {
      names = readdirSync(this.backlightRoot);
    } catch {
      return null;
    }
    names.sort();
    for (const name of names) {
      const base = join(this.backlightRoot, name);
      const max = Number(read(join(base, "max_brightness")));
      const raw = Number(read(join(base, "brightness")));
      if (!Number.isFinite(max) || max <= 0) continue;
      if (!Number.isFinite(raw)) continue;
      return { name, raw: Math.max(0, Math.min(max, raw)), max };
    }
    return null;
  }
}
