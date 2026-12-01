/**
 * @file The mobile network, as ModemManager reports it through mmcli: the signal's quality, the
 * access technology, the operator's display name and whether mobile data is up. The command runner
 * is a field, so tests run it against fakes; without a modem or mmcli a call answers
 * `present: false` quickly and never throws. Nothing private (the SIM's numbers, IMEI, IMSI, ICCID
 * or the operator's own identifiers) is read or returned.
 */
import { spawn, type ChildProcess } from "node:child_process";
import type { Modem } from "../contract.ts";

export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

export type Run = (command: string, args: string[], input?: string) => Promise<RunResult>;

export interface ModemOptions {
  run?: Run;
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

const absent = (): Modem => ({ present: false, signal: 0, tech: "", operator: "", data: false });

/** A parsed JSON object, or null for anything else (a failed parse included). */
const object = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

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
  if (listed.status !== 0) return absent();
  const list = object(parse(listed.stdout));
  const paths: unknown[] = list !== null && Array.isArray(list["modem-list"]) ? list["modem-list"] : [];
  const path = paths.find((item): item is string => typeof item === "string");
  if (path === undefined) return absent();
  const index = indexOf(path);
  if (index.length === 0) return absent();

  const shown = await run("mmcli", ["-m", index, "-J"]);
  if (shown.status !== 0) return absent();
  const document = object(parse(shown.stdout));
  if (document === null) return absent();
  const body = object(document["modem"]);
  if (body === null) return absent();
  const generic = object(body["generic"]);
  if (generic === null) return absent();

  const quality = object(generic["signal-quality"]);
  const raw = quality === null ? NaN : Number(quality["value"]);
  const signal = Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.round(raw))) : 0;
  const gpp = object(body["3gpp"]);
  const operator = gpp !== null && typeof gpp["operator-name"] === "string" ? gpp["operator-name"] : "";
  return {
    present: true,
    signal,
    tech: technology(generic["access-technologies"]),
    operator,
    data: generic["state"] === "connected",
  };
};
