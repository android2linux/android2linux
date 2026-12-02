import { spawn, spawnSync, type ChildProcess } from "node:child_process";

export class RunResult {
  code: number;
  stdout: string;
  stderr: string;
  timedOut: boolean;

  constructor(code: number, stdout: string, stderr: string, timedOut: boolean) {
    this.code = code;
    this.stdout = stdout;
    this.stderr = stderr;
    this.timedOut = timedOut;
  }
}

export interface RunOptions {
  timeoutMs?: number;
  stdin?: string;
  env?: Record<string, string>;
  cwd?: string;
}

export type Runner = (command: string, args: string[], options?: RunOptions) => Promise<RunResult>;

const DEFAULT_TIMEOUT_MS = 5000;

const envOf = (extra: Record<string, string>): Record<string, string> => {
  const entries: [string, string][] = [];
  for (const key of Object.keys(process.env)) {
    const value = process.env[key];
    if (typeof value === "string") entries.push([key, value]);
  }
  for (const key of Object.keys(extra)) entries.push([key, extra[key]]);
  return Object.fromEntries(entries);
};

export const run: Runner = (command, args, options) =>
  new Promise((resolve) => {
    const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    let stdout = "";
    let stderr = "";
    let done = false;
    let child: ChildProcess;
    const environment = envOf(options?.env ?? {});
    try {
      child = spawn(command, args, {
        stdio: ["pipe", "pipe", "pipe"],
        cwd: options?.cwd ?? process.cwd(),
        env: environment,
      });
    } catch {
      resolve(new RunResult(-1, "", "", false));
      return;
    }
    const finish = (code: number, out: string, err: string, timedOut: boolean): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(new RunResult(code, out, err, timedOut));
    };
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // Already gone.
      }
      finish(-1, "", "", true);
    }, timeoutMs);
    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", () => finish(-1, "", "", false));
    child.on("close", (code: number | null) => finish(typeof code === "number" ? code : -1, stdout, stderr, false));
    try {
      if (options?.stdin !== undefined) child.stdin?.write(options.stdin);
      child.stdin?.end();
    } catch {
      // The child may already have closed its input.
    }
  });

export const runSync = (command: string, args: string[], options?: RunOptions): RunResult => {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const result = spawnSync(command, args, {
    encoding: "utf8",
    timeout: timeoutMs,
    input: options?.stdin ?? "",
    cwd: options?.cwd ?? process.cwd(),
    env: envOf(options?.env ?? {}),
  });
  const stdout = typeof result.stdout === "string" ? result.stdout : "";
  const stderr = typeof result.stderr === "string" ? result.stderr : "";
  let timedOut = false;
  if (result.error !== undefined && result.error !== null) timedOut = result.error.message.includes("ETIMEDOUT");
  const code = timedOut ? -1 : typeof result.status === "number" ? result.status : -1;
  return new RunResult(code, stdout, stderr, timedOut);
};
