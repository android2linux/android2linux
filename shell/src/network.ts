/**
 * @file Wi-Fi networks, mobile data and airplane mode through NetworkManager's nmcli. Every
 * outside reach is a field (the asynchronous command runner), so tests run it against fakes; on a
 * machine without nmcli a call answers `present: false` quickly and never throws.
 *
 * A Wi-Fi password never goes on a command line: nmcli is asked for it (`--ask`) and it is written
 * to the child's stdin, so another user reading `ps` sees only the network's name. The shell does
 * not store it either: it lives in the page's memory until the sheet closes.
 */
import { spawn } from "node:child_process";
import type { Airplane, MobileData, WifiJoin, WifiNetwork, WifiNetworks } from "../contract.ts";

export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

export type Run = (command: string, args: string[], input?: string) => Promise<RunResult>;

export interface NetworkOptions {
  run?: Run;
}

/** A missing tool or a timeout is a failed run, not an exception; the child is killed. */
const defaultRun: Run = (command, args, input) =>
  new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let done = false;
    let child;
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
    }, 20000);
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

const clamp = (value: number): number => (Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0);

/**
 * One line of nmcli's terse output, split on its escaping: `\:` is a colon inside a field and `\\`
 * a backslash. Everything else stays as it came.
 */
export const splitTerse = (line: string): string[] => {
  const fields: string[] = [];
  let field = "";
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === "\\" && i + 1 < line.length) {
      const next = line[i + 1];
      if (next === ":" || next === "\\") {
        field += next;
        i += 1;
        continue;
      }
    }
    if (char === ":") {
      fields.push(field);
      field = "";
      continue;
    }
    field += char;
  }
  fields.push(field);
  return fields;
};

const terse = (value: string, fallback = ""): string => (value.length > 0 ? value : fallback);

const answer = (result: RunResult): string => (result.stderr.length > 0 ? result.stderr : result.stdout);

const joinError = (result: RunResult): string => {
  const text = answer(result).toLowerCase();
  if (/secret|password|psk|authentication|authoriz|handshake|supplicant/.test(text)) return "Wrong password";
  if (/not found|no network with ssid|no such|out of range|not in range|no wi-fi networks/.test(text)) return "Network not found";
  if (/timed out|timeout|did not answer/.test(text)) return "The network did not answer";
  if (/not running|no wi-fi device|networkmanager/.test(text)) return "Wi-Fi is not available";
  return "Could not join the network";
};

interface Connection {
  name: string;
  type: string;
  active: boolean;
}

export class Network {
  run: Run;

  constructor(options: NetworkOptions = {}) {
    this.run = options.run ?? defaultRun;
  }

  /** The networks in reach, the connected one first, then the strongest, hidden ones left out. */
  async wifiNetworks(): Promise<WifiNetworks> {
    const radio = await this.run("nmcli", ["-t", "-f", "WIFI", "g"]);
    if (radio.status !== 0) return { present: false, on: false, networks: [] };
    const on = radio.stdout.trim() === "enabled";
    const [list, saved] = await Promise.all([
      this.run("nmcli", ["-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY", "dev", "wifi", "list", "--rescan", "auto"]),
      this.savedNames(),
    ]);
    const networks: WifiNetwork[] = [];
    if (list.status !== 0) return { present: true, on, networks };
    const bySsid = new Map<string, WifiNetwork>();
    for (const line of list.stdout.split("\n")) {
      if (line.length === 0) continue;
      const fields = splitTerse(line);
      const ssid = fields[1] ?? "";
      if (ssid.length === 0) continue;
      const signal = clamp(Number(fields[2] ?? "0"));
      const secure = (fields[3] ?? "").trim().length > 0;
      const active = (fields[0] ?? "").trim() === "*" || (fields[0] ?? "").trim().toLowerCase() === "yes";
      const entry: WifiNetwork = { ssid, signal, secure, active, known: saved.has(ssid) };
      const previous = bySsid.get(ssid);
      if (previous === undefined) {
        bySsid.set(ssid, entry);
      } else if (entry.signal > previous.signal) {
        bySsid.set(ssid, { ...entry, active: previous.active || entry.active });
      } else if (entry.active) {
        previous.active = true;
      }
    }
    networks.push(...bySsid.values());
    networks.sort((a, b) => (a.active === b.active ? b.signal - a.signal : a.active ? -1 : 1));
    return { present: true, on, networks };
  }

  /**
   * Join a network. One already saved (or an open one) joins with the system's own secrets; a
   * secured one that is not saved gets `password` on nmcli's stdin, never on its command line.
   */
  async joinWifi(ssid: string, password: string): Promise<WifiJoin> {
    const name = ssid.trim();
    if (name.length === 0) return { ok: false, error: "Network not found" };
    const [list, saved] = await Promise.all([
      this.run("nmcli", ["-t", "-f", "SSID,SECURITY", "dev", "wifi", "list", "--rescan", "auto"]),
      this.savedNames(),
    ]);
    let found = false;
    let secure = false;
    if (list.status === 0) {
      for (const line of list.stdout.split("\n")) {
        if (line.length === 0) continue;
        const fields = splitTerse(line);
        if ((fields[0] ?? "") !== name) continue;
        found = true;
        if ((fields[1] ?? "").trim().length > 0) secure = true;
      }
    }
    const known = saved.has(name);
    if (!found && !known) return { ok: false, error: "Network not found" };
    if (secure && !known && password.length === 0) return { ok: false, error: "Password required" };
    const result = secure && !known
      ? await this.run("nmcli", ["--ask", "dev", "wifi", "connect", name], password + "\n")
      : await this.run("nmcli", ["dev", "wifi", "connect", name]);
    if (result.status === 0) return { ok: true, error: "" };
    return { ok: false, error: joinError(result) };
  }

  /** Mobile data: whether a modem is present and whether its connection is up. */
  async mobileData(): Promise<MobileData> {
    const [wwan, hardware] = await Promise.all([
      this.run("nmcli", ["radio", "wwan"]),
      this.run("nmcli", ["-t", "-f", "WWAN-HW", "g"]),
    ]);
    if (wwan.status !== 0) return { present: false, on: false };
    const radio = wwan.stdout.trim().toLowerCase();
    if (radio !== "enabled" && radio !== "disabled") return { present: false, on: false };
    // `radio wwan` says enabled even without a modem; the hardware column is the honest answer.
    if (hardware.status === 0) {
      const hw = hardware.stdout.trim().toLowerCase();
      if (hw === "missing" || hw === "unknown") return { present: false, on: false };
    }
    const connections = await this.connections();
    const mobile = connections.find((entry) => entry.type === "gsm");
    return { present: true, on: radio === "enabled" && mobile !== undefined && mobile.active };
  }

  /** Bring the modem's connection up or down (the radio stays on; airplane mode turns it off). */
  async setMobileData(on: boolean): Promise<MobileData> {
    const connections = await this.connections();
    const mobile = connections.find((entry) => entry.type === "gsm");
    if (mobile === undefined) return this.mobileData();
    await this.run("nmcli", ["con", on ? "up" : "down", "id", mobile.name]);
    return this.mobileData();
  }

  /**
   * Airplane mode turns every radio off. On this phone the modem is NetworkManager's wwan radio,
   * so `radio all` covers it too; Wi-Fi goes with it.
   */
  async airplane(): Promise<Airplane> {
    const radios = await this.run("nmcli", ["-t", "-f", "WIFI,WWAN", "g"]);
    if (radios.status !== 0) return { present: false, on: false };
    const fields = splitTerse(radios.stdout.split("\n")[0] ?? "");
    const wifi = (fields[0] ?? "").trim().toLowerCase();
    const wwan = (fields[1] ?? "").trim().toLowerCase();
    if (wifi !== "enabled" && wifi !== "disabled") return { present: false, on: false };
    return { present: true, on: wifi === "disabled" && wwan !== "enabled" };
  }

  async setAirplane(on: boolean): Promise<Airplane> {
    await this.run("nmcli", ["radio", "all", on ? "off" : "on"]);
    return this.airplane();
  }

  /** The saved connections, by name, with whether each is up. */
  private async connections(): Promise<Connection[]> {
    const result = await this.run("nmcli", ["-t", "-f", "NAME,TYPE,ACTIVE", "con", "show"]);
    if (result.status !== 0) return [];
    const list: Connection[] = [];
    for (const line of result.stdout.split("\n")) {
      if (line.length === 0) continue;
      const fields = splitTerse(line);
      list.push({
        name: terse(fields[0] ?? ""),
        type: (fields[1] ?? "").trim(),
        active: (fields[2] ?? "").trim().toLowerCase() === "yes",
      });
    }
    return list;
  }

  /** Saved Wi-Fi connections' names, so a tap joins one without asking for its password again. */
  private async savedNames(): Promise<Set<string>> {
    const result = await this.run("nmcli", ["-t", "-f", "NAME,TYPE", "con", "show"]);
    const names = new Set<string>();
    if (result.status !== 0) return names;
    for (const line of result.stdout.split("\n")) {
      if (line.length === 0) continue;
      const fields = splitTerse(line);
      const type = (fields[1] ?? "").trim();
      if (type === "802-11-wireless" || type === "wifi") names.add(fields[0] ?? "");
    }
    return names;
  }
}
