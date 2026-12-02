/**
 * @file The mobile network, as ModemManager reports it through mmcli: the signal's quality, the
 * access technology, the operator's display name and whether mobile data is up. The command runner
 * is a field, so tests run it against fakes; without a modem or mmcli a call answers
 * `present: false` quickly and never throws. Nothing private (the SIM's numbers, IMEI, IMSI, ICCID
 * or the operator's own identifiers) is read or returned.
 */
import type { Modem } from "../contract.ts";
import { parseJson, recordOf } from "../host/check.ts";
import { run as hostRun } from "../host/run.ts";
import type { Runner as Run } from "../host/run.ts";
import { defineService, method, type Service } from "../host/service.ts";

export { RunResult } from "../host/run.ts";
export type { Runner as Run, RunOptions } from "../host/run.ts";

export interface ModemOptions {
  run?: Run;
}

/** The modem's commands are short; the old helper killed mmcli after two seconds. */
const defaultRun: Run = (command, args, options) => {
  const timeoutMs = options?.timeoutMs ?? 2000;
  return hostRun(command, args, {
    timeoutMs,
    stdin: options?.stdin,
    env: options?.env,
    cwd: options?.cwd,
  });
};

const absent = (): Modem => ({ present: false, signal: 0, tech: "", operator: "", data: false });

const TECHNOLOGY: Record<string, string> = {
  "5gnr": "5G",
  lte: "4G",
  umts: "3G",
  hsdpa: "3G",
  hsupa: "3G",
  hspa: "3G",
  "hspa-plus": "3G",
  gsm: "2G",
  gprs: "2G",
  edge: "2G",
};

const RANK: Record<string, number> = { "5G": 4, "4G": 3, "3G": 2, "2G": 1 };

/** The strongest technology in mmcli's list (it may report several), or "". */
const technology = (value: unknown): string => {
  if (!Array.isArray(value)) return "";
  let best = "";
  for (const item of value) {
    if (typeof item !== "string") continue;
    const name = TECHNOLOGY[item];
    if (name === undefined) continue;
    if ((RANK[name] ?? 0) > (RANK[best] ?? 0)) best = name;
  }
  return best;
};

/** The modem's index from its D-Bus path: "/org/freedesktop/ModemManager1/Modem/0" -> "0". */
const indexOf = (path: string): string => {
  const at = path.lastIndexOf("/");
  const index = at >= 0 ? path.slice(at + 1) : path;
  return /^\d+$/.test(index) ? index : "";
};

export const modem = async (options: ModemOptions = {}): Promise<Modem> => {
  const run = options.run ?? defaultRun;
  const listed = await run("mmcli", ["-L", "-J"]);
  if (listed.code !== 0) return absent();
  const list = recordOf(parseJson(listed.stdout));
  const paths: unknown[] = list !== null && Array.isArray(list["modem-list"]) ? list["modem-list"] : [];
  const path = paths.find((item): item is string => typeof item === "string");
  if (path === undefined) return absent();
  const index = indexOf(path);
  if (index.length === 0) return absent();

  const shown = await run("mmcli", ["-m", index, "-J"]);
  if (shown.code !== 0) return absent();
  const document = recordOf(parseJson(shown.stdout));
  if (document === null) return absent();
  const body = recordOf(document["modem"]);
  if (body === null) return absent();
  const generic = recordOf(body["generic"]);
  if (generic === null) return absent();

  const quality = recordOf(generic["signal-quality"]);
  const raw = quality === null ? NaN : Number(quality["value"]);
  const signal = Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.round(raw))) : 0;
  const gpp = recordOf(body["3gpp"]);
  const operator = gpp !== null && typeof gpp["operator-name"] === "string" ? gpp["operator-name"] : "";
  return {
    present: true,
    signal,
    tech: technology(generic["access-technologies"]),
    operator,
    data: generic["state"] === "connected",
  };
};

export const modemService = (options: ModemOptions = {}): Service =>
  defineService({
    name: "modem",
    methods: [method("modem", [], () => modem(options))],
    events: [],
  });
