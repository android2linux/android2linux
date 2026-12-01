/**
 * @file The lock screen's PIN: the session user's password checked the way PAM does, through the
 * setuid helper unix_chkpwd (no root), with a rate limit in the backend so the page cannot bypass
 * it. The checker, the spawn, the user and the clock are fields, so tests run it against fakes.
 */
import { spawnSync } from "node:child_process";
import { userInfo } from "node:os";
import type { Unlock } from "../contract.ts";

export interface SpawnResult {
  status: number | null;
  /** The spawn's error code, "ENOENT" when the helper is not there. */
  error?: string;
}

export type Spawn = (command: string, args: string[], input: string) => SpawnResult;

/** Whether a PIN is the user's password; true means correct. */
export type Check = (pin: string) => boolean;

/** No unix_chkpwd is installed: there is no PIN, and the lock stays a swipe. */
export class NoHelper extends Error {}

export const HELPER_PATHS = ["/usr/sbin/unix_chkpwd", "/sbin/unix_chkpwd"];

const MAX_TRIES = 5;
const WAIT_MS = 30000;

const defaultSpawn: Spawn = (command, args, input) => {
  const result = spawnSync(command, args, { input });
  const error = result.error as NodeJS.ErrnoException | undefined;
  return {
    status: typeof result.status === "number" ? result.status : null,
    error: error?.code,
  };
};

export interface AuthOptions {
  /** The check itself; tests inject one instead of running unix_chkpwd. */
  check?: Check;
  /** How a helper is run; tests inject one instead of spawning. */
  spawn?: Spawn;
  /** Where unix_chkpwd may live, in order. */
  paths?: string[];
  /** The user whose password is checked. */
  user?: string;
  now?: () => number;
}

export class Auth {
  check: Check;
  now: () => number;
  /** null until the first pinRequired(): whether the user has a password and the helper exists. */
  required: boolean | null = null;
  /** Wrong tries since the last right one. */
  failures = 0;
  /** When the wait is over, ms since the epoch; 0 when there is none. */
  blockedUntil = 0;
  /** Waits served since the last right PIN: each one doubles the next (30 s, 60 s, 2 min, ...). */
  lockouts = 0;

  constructor(options: AuthOptions = {}) {
    this.now = options.now ?? Date.now;
    const spawn = options.spawn ?? defaultSpawn;
    const user = options.user ?? userInfo().username;
    const paths = options.paths ?? HELPER_PATHS;
    this.check =
      options.check ??
      ((pin) => {
        for (const command of paths) {
          const result = spawn(command, [user, "nullok"], pin + "\0");
          if (result.error === "ENOENT") continue;
          if (result.error !== undefined) return false;
          return result.status === 0;
        }
        throw new NoHelper("unix_chkpwd not found");
      });
  }

  /**
   * Whether the lock asks for a PIN: no when the helper is missing (the VM, the laptop) or when the
   * user has no password (unix_chkpwd accepts an empty one). Cached after the first answer.
   */
  pinRequired(): boolean {
    if (this.required === null) {
      try {
        this.required = !this.check("");
      } catch {
        this.required = false;
      }
    }
    return this.required;
  }

  /**
   * Check a PIN, with the rate limit: five wrong tries in a row refuse every try for 30 s, and each
   * further five double the wait (a four-digit PIN would otherwise fall to guessing in hours).
   */
  unlock(pin: string): Unlock {
    const now = this.now();
    if (this.blockedUntil > now) return { ok: false, wait: Math.ceil((this.blockedUntil - now) / 1000) };
    let ok = false;
    try {
      ok = this.check(pin);
    } catch {
      ok = false;
    }
    if (ok) {
      this.failures = 0;
      this.blockedUntil = 0;
      this.lockouts = 0;
      return { ok: true, wait: 0 };
    }
    this.failures += 1;
    if (this.failures >= MAX_TRIES) {
      const wait = WAIT_MS * 2 ** Math.min(this.lockouts, 10);
      this.failures = 0;
      this.lockouts += 1;
      this.blockedUntil = now + wait;
      return { ok: false, wait: wait / 1000 };
    }
    return { ok: false, wait: 0 };
  }
}
