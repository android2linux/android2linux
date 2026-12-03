/**
 * @file Wi-Fi networks, mobile data and airplane mode through NetworkManager's nmcli. Every
 * outside reach is a field (the asynchronous command runner), so tests run it against fakes; on a
 * machine without nmcli a call answers `present: false` quickly and never throws.
 *
 * A Wi-Fi password never goes on a command line: nmcli is asked for it (`--ask`) and it is written
 * to the child's stdin, so another user reading `ps` sees only the network's name. The shell does
 * not store it either: it lives in the page's memory until the sheet closes.
 */
import { readFileSync, writeFileSync } from "node:fs";
import type {
  Airplane,
  MobileApn,
  MobileApnChoice,
  MobileApnEntry,
  MobileApns,
  MobileCarrier,
  MobileData,
  WifiJoin,
  WifiNetwork,
  WifiNetworks,
} from "../contract.ts";
import { recordOf } from "../host/check.ts";
import { defineService, asyncMethod, type Service } from "../host/service.ts";
import { run, type RunResult, type Runner } from "../host/run.ts";
import { providersFor, resolveApn } from "./apn.ts";

export type Run = Runner;

export interface NetworkOptions {
  run?: Run;
  /** Reads the APN state and the carrier database; tests inject one instead of the filesystem. */
  readFile?: (path: string) => string;
  /** Writes the APN state; tests inject one instead of the filesystem. */
  writeFile?: (path: string, text: string) => void;
  /** Remembers whether carlOS or the person chose the APN. */
  stateFile?: string;
  /** The modem's provider database. */
  providersFile?: string;
}

/** A missing tool or a timeout is a failed run, not an exception; the child is killed. */
const defaultRun: Run = (command, args, options) =>
  run(command, args, {
    timeoutMs: options?.timeoutMs ?? 20000,
    stdin: options?.stdin,
    env: options?.env,
    cwd: options?.cwd,
  });

const defaultReadFile = (path: string): string => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
};

const defaultWriteFile = (path: string, text: string): void => {
  try {
    writeFileSync(path, text);
  } catch {
    // The state is best effort; the connection is already what it is.
  }
};

const emptyCarrier = (): MobileCarrier => ({ name: "", code: "" });

const emptyApn = (mode: "auto" | "manual"): MobileApn => ({
  mode,
  name: "",
  username: "",
  hasPassword: false,
  ipType: "",
});

const emptyMobileData = (present: boolean, on: boolean): MobileData => ({
  present,
  on,
  problem: "",
  carrier: emptyCarrier(),
  apn: emptyApn("auto"),
});

const keyValues = (text: string): Map<string, string> => {
  const values = new Map<string, string>();
  for (const line of text.split("\n")) {
    const at = line.indexOf(":");
    if (at < 0) continue;
    const key = line.slice(0, at).trim();
    if (key.length === 0) continue;
    const value = line.slice(at + 1).trim();
    values.set(key, value === "--" ? "" : value);
  }
  return values;
};

const lockedOf = (value: string): boolean =>
  value.startsWith("sim-puk") || (value.startsWith("sim-pin") && !value.startsWith("sim-pin2"));

const yes = (value: string): boolean => value.trim().toLowerCase() === "yes";

const ipTypeOf = (ipv4: string, ipv6: string): "" | "ipv4" | "ipv6" | "ipv4v6" => {
  const four = ipv4.trim().toLowerCase();
  const six = ipv6.trim().toLowerCase();
  if (four === "disabled" && six !== "disabled") return "ipv6";
  if (six === "disabled" && four !== "disabled") return "ipv4";
  return "";
};

const choiceOf = (value: unknown): MobileApnChoice => {
  const record = recordOf(value);
  if (record === null) throw new Error("setMobileApn: a choice is needed");
  if (record["mode"] === "auto") return { mode: "auto" };
  if (record["mode"] !== "manual") throw new Error('setMobileApn: mode must be "auto" or "manual"');
  const apn = record["apn"];
  const username = record["username"];
  const password = record["password"];
  if (typeof apn !== "string" || typeof username !== "string" || typeof password !== "string") {
    throw new Error("setMobileApn: a manual choice needs an APN, a username and a password");
  }
  const ip = record["ipType"] === undefined ? "" : record["ipType"];
  if (ip !== "" && ip !== "ipv4" && ip !== "ipv6" && ip !== "ipv4v6") {
    throw new Error("setMobileApn: ipType must be empty, ipv4, ipv6 or ipv4v6");
  }
  return { mode: "manual", apn, username, password, ipType: ip };
};

interface SimInfo {
  modem: boolean;
  present: boolean;
  carrier: MobileCarrier;
  locked: boolean;
  gid1: string;
  /** The home network's name, "" when roaming: it names the network's own carrier. */
  network: string;
  bearers: string[];
}

interface ConnectionFields {
  apn: string;
  username: string;
  hasPassword: boolean;
  autoConfig: boolean;
  autoconnect: boolean;
  ipType: "" | "ipv4" | "ipv6" | "ipv4v6";
}

const emptyFields = (): ConnectionFields => ({
  apn: "",
  username: "",
  hasPassword: false,
  autoConfig: false,
  autoconnect: false,
  ipType: "",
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
  readFile: (path: string) => string;
  writeFile: (path: string, text: string) => void;
  stateFile: string;
  providersFile: string;
  /** The SIM code automatic resolution last ran for in this process. */
  autoCode: string | null;
  /** What automatic resolution last found: it may leave no APN, or several to choose from. */
  autoProblem: "" | "no-apn" | "choose-apn";

  constructor(options: NetworkOptions = {}) {
    this.run = options.run ?? defaultRun;
    this.readFile = options.readFile ?? defaultReadFile;
    this.writeFile = options.writeFile ?? defaultWriteFile;
    this.stateFile = options.stateFile ?? "/var/lib/carlos/mobile-apn.json";
    this.providersFile = options.providersFile ?? "/usr/share/mobile-broadband-provider-info/serviceproviders.xml";
    this.autoCode = null;
    this.autoProblem = "";
  }

  /** The networks in reach, the connected one first, then the strongest, hidden ones left out. */
  async wifiNetworks(): Promise<WifiNetworks> {
    const radio = await this.run("nmcli", ["-t", "-f", "WIFI", "g"]);
    if (radio.code !== 0) return { present: false, on: false, networks: [] };
    const on = radio.stdout.trim() === "enabled";
    const [list, saved] = await Promise.all([
      this.run("nmcli", ["-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY", "dev", "wifi", "list", "--rescan", "auto"]),
      this.savedNames(),
    ]);
    const networks: WifiNetwork[] = [];
    if (list.code !== 0) return { present: true, on, networks };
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
    if (list.code === 0) {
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
      ? await this.run("nmcli", ["--ask", "dev", "wifi", "connect", name], { stdin: password + "\n" })
      : await this.run("nmcli", ["dev", "wifi", "connect", name]);
    if (result.code === 0) return { ok: true, error: "" };
    return { ok: false, error: joinError(result) };
  }

  /** Mobile data: whether a modem is present, whether its connection is up, and why not. */
  async mobileData(): Promise<MobileData> {
    const [wwan, hardware] = await Promise.all([
      this.run("nmcli", ["radio", "wwan"]),
      this.run("nmcli", ["-t", "-f", "WWAN-HW", "g"]),
    ]);
    if (wwan.code !== 0) return emptyMobileData(false, false);
    const radio = wwan.stdout.trim().toLowerCase();
    if (radio !== "enabled" && radio !== "disabled") return emptyMobileData(false, false);
    // `radio wwan` says enabled even without a modem; the hardware column is the honest answer.
    if (hardware.code === 0) {
      const hw = hardware.stdout.trim().toLowerCase();
      if (hw === "missing" || hw === "unknown") return emptyMobileData(false, false);
    }
    const connections = await this.connections();
    const mobile = connections.find((entry) => entry.type === "gsm");
    const { mode, off } = this.state();
    const sim = await this.simInfo();
    if (mode === "auto" && sim.carrier.code.length > 0 && this.autoCode !== sim.carrier.code) {
      await this.applyAuto(mobile, sim);
    }
    const fields = mobile === undefined ? emptyFields() : await this.connectionFields(mobile.name);
    const apn: MobileApn = {
      mode,
      name: fields.apn,
      username: fields.username,
      hasPassword: fields.hasPassword,
      ipType: fields.ipType,
    };
    const on = radio === "enabled" && mobile !== undefined && mobile.active;
    let problem: MobileData["problem"] = "";
    if (!on && !off) {
      if (sim.modem && !sim.present) problem = "no-sim";
      else if (sim.locked) problem = "sim-locked";
      else if (await this.throttled(sim.bearers)) problem = "throttled";
      else if (mode === "auto" && this.autoProblem === "no-apn" && apn.name.length === 0) problem = "no-apn";
      else if (mode === "auto" && this.autoProblem === "choose-apn") problem = "choose-apn";
      else if (fields.autoconnect && radio === "enabled") problem = "failed";
    }
    return { present: true, on, problem, carrier: sim.carrier, apn };
  }

  /** The access points the provider database lists for the SIM's home carrier. */
  async mobileApns(): Promise<MobileApns> {
    const sim = await this.simInfo();
    if (sim.carrier.code.length === 0) return { carrier: sim.carrier, entries: [] };
    let xml = "";
    try {
      xml = this.readFile(this.providersFile);
    } catch {
      xml = "";
    }
    const entries: MobileApnEntry[] = [];
    for (const provider of providersFor(xml, sim.carrier.code)) {
      for (const entry of provider.apns) entries.push(entry);
    }
    return { carrier: sim.carrier, entries };
  }

  /** Choose the access point: automatic resolution, one from the list, or the person's own. */
  async setMobileApn(choice: MobileApnChoice): Promise<MobileData> {
    const connections = await this.connections();
    const mobile = connections.find((entry) => entry.type === "gsm");
    if (mobile === undefined) return this.mobileData();
    this.autoCode = null;
    if (choice.mode === "auto") {
      this.saveState({ mode: "auto" });
      const sim = await this.simInfo();
      await this.applyAuto(mobile, sim);
      return this.mobileData();
    }
    this.saveState({ mode: "manual" });
    this.autoProblem = "";
    await this.writeEntry(
      mobile.name,
      { provider: "", apn: choice.apn, username: choice.username, password: choice.password },
      choice.ipType,
    );
    await this.connectOnce(mobile.name);
    return this.mobileData();
  }

  /** Bring the modem's connection up or down (the radio stays on; airplane mode turns it off). */
  async setMobileData(on: boolean): Promise<MobileData> {
    const connections = await this.connections();
    const mobile = connections.find((entry) => entry.type === "gsm");
    if (mobile === undefined) return this.mobileData();
    this.saveState({ off: !on });
    await this.run("nmcli", ["con", on ? "up" : "down", "id", mobile.name]);
    return this.mobileData();
  }

  /**
   * Airplane mode turns every radio off. On this phone the modem is NetworkManager's wwan radio,
   * so `radio all` covers it too; Wi-Fi goes with it.
   */
  async airplane(): Promise<Airplane> {
    const radios = await this.run("nmcli", ["-t", "-f", "WIFI,WWAN", "g"]);
    if (radios.code !== 0) return { present: false, on: false };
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

  /**
   * What the person chose: who picks the APN ("auto" unless they did) and whether they turned
   * data off, so data that is off by choice is no problem. Unreadable is auto and on.
   */
  private state(): { mode: "auto" | "manual"; off: boolean } {
    let text = "";
    try {
      text = this.readFile(this.stateFile);
    } catch {
      text = "";
    }
    if (text.length === 0) return { mode: "auto", off: false };
    try {
      const parsed: unknown = JSON.parse(text);
      const record = recordOf(parsed);
      if (record === null) return { mode: "auto", off: false };
      return { mode: record["mode"] === "manual" ? "manual" : "auto", off: record["off"] === true };
    } catch {
      return { mode: "auto", off: false };
    }
  }

  private saveState(changes: { mode?: "auto" | "manual"; off?: boolean }): void {
    const next = { ...this.state(), ...changes };
    try {
      this.writeFile(this.stateFile, JSON.stringify(next));
    } catch {
      // The choice still applies now; only remembering it across restarts can fail.
    }
  }

  /** The SIM's own carrier, from ModemManager, never the network it currently serves. */
  private async simInfo(): Promise<SimInfo> {
    const empty: SimInfo = {
      modem: false,
      present: false,
      carrier: emptyCarrier(),
      locked: false,
      gid1: "",
      network: "",
      bearers: [],
    };
    const modemResult = await this.run("mmcli", ["-m", "any", "-K"]);
    if (modemResult.code !== 0) return empty;
    const modem = keyValues(modemResult.stdout);
    const simPath = modem.get("modem.generic.sim") ?? "";
    const unlock = modem.get("modem.generic.unlock-required") ?? "";
    const bearers: string[] = [];
    for (const key of modem.keys()) {
      if (!/^modem\.generic\.bearers\.value\[\d+\]$/.test(key)) continue;
      const path = modem.get(key) ?? "";
      if (path.length > 0) bearers.push(path);
    }
    const info: SimInfo = {
      modem: true,
      present: simPath.length > 0 && simPath !== "/",
      carrier: emptyCarrier(),
      locked: lockedOf(unlock),
      gid1: "",
      network: (modem.get("modem.3gpp.registration-state") ?? "") === "home" ? modem.get("modem.3gpp.operator-name") ?? "" : "",
      bearers,
    };
    if (!info.present) return info;
    const simResult = await this.run("mmcli", ["-i", "any", "-K"]);
    if (simResult.code === 0) {
      const sim = keyValues(simResult.stdout);
      info.carrier = {
        name: sim.get("sim.properties.operator-name") ?? "",
        code: sim.get("sim.properties.operator-code") ?? "",
      };
      info.gid1 = sim.get("sim.properties.gid1") ?? "";
    }
    return info;
  }

  /** Whether the newest data bearer failed with the modem's Throttled error. */
  private async throttled(bearers: string[]): Promise<boolean> {
    if (bearers.length === 0) return false;
    const latest = bearers[bearers.length - 1];
    if (latest === undefined) return false;
    const result = await this.run("mmcli", ["-b", latest, "-K"]);
    if (result.code !== 0) return false;
    const values = keyValues(result.stdout);
    const error = values.get("bearer.status.connection-error.name") ?? "";
    return error.toLowerCase().includes("throttled");
  }

  /** The gsm profile's APN, username, password presence and IP method. */
  private async connectionFields(name: string): Promise<ConnectionFields> {
    const result = await this.run("nmcli", [
      "-s",
      "-t",
      "-f",
      "gsm.apn,gsm.username,gsm.password,gsm.auto-config,connection.autoconnect,ipv4.method,ipv6.method",
      "con",
      "show",
      "id",
      name,
    ]);
    if (result.code !== 0) return emptyFields();
    const fields = emptyFields();
    const values = new Map<string, string>();
    for (const line of result.stdout.split("\n")) {
      if (line.length === 0) continue;
      const parts = splitTerse(line);
      const key = parts[0] ?? "";
      values.set(key, parts.slice(1).join(":"));
    }
    fields.apn = values.get("gsm.apn") ?? "";
    fields.username = values.get("gsm.username") ?? "";
    // Only whether there is one: the secret itself is read to know that and goes no further.
    fields.hasPassword = (values.get("gsm.password") ?? "").length > 0;
    fields.autoConfig = yes(values.get("gsm.auto-config") ?? "");
    fields.autoconnect = yes(values.get("connection.autoconnect") ?? "");
    fields.ipType = ipTypeOf(values.get("ipv4.method") ?? "", values.get("ipv6.method") ?? "");
    return fields;
  }

  /**
   * Resolve the APN from the SIM's home code and write it explicitly. The password goes to
   * nmcli's editor on stdin, never its command line.
   */
  private async applyAuto(mobile: Connection | undefined, sim: SimInfo): Promise<void> {
    this.autoCode = sim.carrier.code;
    this.autoProblem = "";
    if (mobile === undefined || sim.carrier.code.length === 0) return;
    let xml = "";
    try {
      xml = this.readFile(this.providersFile);
    } catch {
      xml = "";
    }
    const resolved = resolveApn(providersFor(xml, sim.carrier.code), { gid1: sim.gid1, spn: sim.carrier.name, network: sim.network });
    if (resolved.kind === "none") {
      this.autoProblem = "no-apn";
      return;
    }
    if (resolved.kind === "choose") {
      this.autoProblem = "choose-apn";
      return;
    }
    const fields = await this.connectionFields(mobile.name);
    const entry = resolved.entry;
    const same = !fields.autoConfig && fields.apn === entry.apn && fields.username === entry.username && fields.hasPassword === entry.password.length > 0;
    if (same) return;
    await this.writeEntry(mobile.name, entry);
    // Working data stays as it is (the APN applies from its next connection); data that is down,
    // perhaps for want of this APN, gets its one try.
    if (!mobile.active) await this.connectOnce(mobile.name);
  }

  /**
   * One try on the new access point, unless the person turned data off or the radio is off:
   * NetworkManager may have stopped retrying after the old one failed, and each failed try
   * lengthens the modem's back-off, so it is one and no more.
   */
  private async connectOnce(name: string): Promise<void> {
    if (this.state().off) return;
    const radio = await this.run("nmcli", ["radio", "wwan"]);
    if (radio.code !== 0 || radio.stdout.trim().toLowerCase() !== "enabled") return;
    await this.run("nmcli", ["con", "up", "id", name]);
  }

  private async writeEntry(name: string, entry: MobileApnEntry, ipType?: "" | "ipv4" | "ipv6" | "ipv4v6"): Promise<void> {
    const args = ["con", "modify", "id", name, "gsm.auto-config", "no", "gsm.apn", entry.apn, "gsm.username", entry.username];
    if (ipType === "ipv4") args.push("ipv4.method", "auto", "ipv6.method", "disabled");
    else if (ipType === "ipv6") args.push("ipv4.method", "disabled", "ipv6.method", "auto");
    else if (ipType !== undefined) args.push("ipv4.method", "auto", "ipv6.method", "auto");
    if (entry.password.length === 0) args.push("gsm.password", "");
    await this.run("nmcli", args);
    if (entry.password.length > 0) {
      await this.run("nmcli", ["con", "edit", "id", name], {
        stdin: "set gsm.password " + entry.password + "\nsave persistent\nquit\n",
      });
    }
  }

  /** The saved connections, by name, with whether each is up. */
  private async connections(): Promise<Connection[]> {
    const result = await this.run("nmcli", ["-t", "-f", "NAME,TYPE,ACTIVE", "con", "show"]);
    if (result.code !== 0) return [];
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
    if (result.code !== 0) return names;
    for (const line of result.stdout.split("\n")) {
      if (line.length === 0) continue;
      const fields = splitTerse(line);
      const type = (fields[1] ?? "").trim();
      if (type === "802-11-wireless" || type === "wifi") names.add(fields[0] ?? "");
    }
    return names;
  }
}

export const networkService = (network: Network): Service =>
  defineService({
    name: "network",
    methods: [
      asyncMethod("wifiNetworks", [], () => network.wifiNetworks()),
      asyncMethod("joinWifi", ["string", "string"], (args) => network.joinWifi(args.str(0), args.str(1))),
      asyncMethod("mobileData", [], () => network.mobileData()),
      asyncMethod("setMobileData", ["boolean"], (args) => network.setMobileData(args.bool(0))),
      asyncMethod("mobileApns", [], () => network.mobileApns()),
      asyncMethod("setMobileApn", ["value"], (args) => network.setMobileApn(choiceOf(args.value(0)))),
      asyncMethod("airplane", [], () => network.airplane()),
      asyncMethod("setAirplane", ["boolean"], (args) => network.setAirplane(args.bool(0))),
    ],
    events: [],
  });
