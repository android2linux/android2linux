/**
 * @file The graphical session, through sway (the backend runs under it, so SWAYSOCK is set): the
 * screen off and on for the power key and idle, and leaving the session. Without sway (a test, the
 * laptop) each answers false.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";

export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

export type Run = (command: string, args: string[], input?: string) => Promise<RunResult>;

export interface SessionOptions {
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

const swaymsg = (args: string[]): boolean => {
  if ((process.env.SWAYSOCK ?? "").length === 0) return false;
  try {
    const result = spawnSync("swaymsg", args, { timeout: 3000, stdio: "ignore" });
    return result.status === 0;
  } catch {
    return false;
  }
};

/** Whether every output is powered as asked, from sway's outputs (JSON). */
const screenIs = (on: boolean): boolean => {
  try {
    const result = spawnSync("swaymsg", ["-r", "-t", "get_outputs"], { timeout: 3000, encoding: "utf8" });
    if (result.status !== 0) return false;
    const outputs: unknown = JSON.parse(result.stdout);
    if (!Array.isArray(outputs) || outputs.length === 0) return false;
    return outputs.every((output: unknown) => {
      if (typeof output !== "object" || output === null) return false;
      const record = output as Record<string, unknown>;
      const power = typeof record["power"] === "boolean" ? record["power"] : record["dpms"];
      return power === on;
    });
  } catch {
    return false;
  }
};

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The screen off or on, checked: on the phone the panel's first commit after it was off can fail
 * ("Backend commit failed": the display driver still busy), so it is asked again until sway says so.
 * @param on whether the screen shows
 */
export const setScreen = async (on: boolean): Promise<boolean> => {
  if ((process.env.SWAYSOCK ?? "").length === 0) return false;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    swaymsg(["output", "*", "power", on ? "on" : "off"]);
    if (screenIs(on)) return true;
    await pause(400);
  }
  return false;
};

/** Ends the session: sway exits, and the login screen comes back. */
export const leaveSession = (): boolean => swaymsg(["exit"]);

/**
 * Asks logind for an action; its permission for the active session's user needs no root. systemd
 * answers through systemctl; elogind (Alpine with OpenRC) has no systemctl, and loginctl asks it.
 */
const askLogind = async (action: string, options: SessionOptions): Promise<boolean> => {
  const run = options.run ?? defaultRun;
  for (const tool of ["systemctl", "loginctl"]) {
    try {
      const result = await run(tool, [action]);
      if (result.status === 0) return true;
    } catch {
      // Not installed: the next tool.
    }
  }
  return false;
};

/**
 * Reboots the machine through logind.
 * @returns whether logind accepted the request
 */
export const restart = (options: SessionOptions = {}): Promise<boolean> => askLogind("reboot", options);

/**
 * Powers the machine off through logind.
 * @returns whether logind accepted the request
 */
export const powerOff = (options: SessionOptions = {}): Promise<boolean> => askLogind("poweroff", options);

/**
 * Follows the screen going off and on (the power key, which sway handles itself, or idle): sway
 * announces every output change on its IPC; each one is answered with the outputs' power, so the
 * shell can lock when the screen goes dark. Without sway it does nothing.
 * @param changed called with whether the screen shows, on every change
 */
export const watchScreen = (changed: (on: boolean) => void): void => {
  if ((process.env.SWAYSOCK ?? "").length === 0) return;
  const start = (): void => {
    const child = spawn("swaymsg", ["-m", "-t", "subscribe", '["output"]'], { stdio: ["ignore", "pipe", "ignore"] });
    let last: boolean | null = null;
    child.stdout?.on("data", () => {
      const on = screenIs(true);
      if (on === last) return;
      last = on;
      changed(on);
    });
    // swaymsg ends with sway; while the session runs, a lost subscription is taken again.
    child.on("exit", () => setTimeout(start, 2000));
  };
  start();
};
