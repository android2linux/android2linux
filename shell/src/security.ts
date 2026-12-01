/**
 * @file Settings' Security page: the data partition's encryption (nixos/data.nix). The backend
 * runs as kiosk, so a change is a request the root runner answers: it leaves what the LUKS
 * header now says, and how the request went, in /run/carlos/security.json, and a new recovery
 * key once in /run/carlos/recovery-key, which the page takes and the backend then deletes.
 */
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { SecurityState } from "../contract.ts";

export interface SecurityOptions {
  /** Where root-run requests are left (kiosk's, 0700). */
  requestsDir?: string;
  /** What the runner last reported. */
  stateFile?: string;
  /** A new recovery key, until it is taken. */
  recoveryFile?: string;
}

/** A PIN is 4 to 32 digits; "" means none (the TPM alone). */
export const validPin = (pin: string): boolean => pin === "" || /^[0-9]{4,32}$/.test(pin);

const recordOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const unlockOf = (value: unknown): SecurityState["unlock"] =>
  value === "tpm" || value === "tpm+pin" ? value : "none";

const stateOf = (value: unknown): SecurityState["state"] =>
  value === "working" || value === "error" ? value : "idle";

export class Security {
  requestsDir: string;
  stateFile: string;
  recoveryFile: string;

  constructor(options: SecurityOptions = {}) {
    this.requestsDir = options.requestsDir ?? "/var/lib/carlos/requests";
    this.stateFile = options.stateFile ?? "/run/carlos/security.json";
    this.recoveryFile = options.recoveryFile ?? "/run/carlos/recovery-key";
  }

  /** What the runner last reported; before its first report, nothing is known to be on. */
  status(): SecurityState {
    let record: Record<string, unknown> | null = null;
    try {
      record = recordOf(JSON.parse(readFileSync(this.stateFile, "utf8")));
    } catch {
      record = null;
    }
    if (record === null) return { encrypted: false, unlock: "none", recoveryKey: false, state: "idle", message: "" };
    return {
      encrypted: record["encrypted"] === true,
      unlock: unlockOf(record["unlock"]),
      recoveryKey: record["recoveryKey"] === true,
      state: stateOf(record["state"]),
      message: typeof record["message"] === "string" ? record["message"] : "",
    };
  }

  /** A PIN to type at boot ("" for none), replacing `current` ("" when there is none). */
  setPin(pin: string, current: string): SecurityState {
    if (!validPin(pin)) throw new Error("a PIN is 4 to 32 digits");
    this.request("set-pin", JSON.stringify({ pin, current }));
    return { ...this.status(), state: "working", message: "" };
  }

  /** A new recovery key, the old one wiped; take it with takeRecoveryKey once idle. */
  createRecoveryKey(current: string): SecurityState {
    this.request("recovery-key", JSON.stringify({ current }));
    return { ...this.status(), state: "working", message: "" };
  }

  /** The new recovery key, once: "" when there is none (or it was already taken). */
  takeRecoveryKey(): string {
    let key = "";
    try {
      key = readFileSync(this.recoveryFile, "utf8").trim();
    } catch {
      return "";
    }
    try {
      unlinkSync(this.recoveryFile);
    } catch {
      // The runner left it for kiosk; if it cannot go, the next key replaces it.
    }
    return key;
  }

  /** Erase everything on the data partition and restart with a new one. */
  powerwash(): boolean {
    this.request("powerwash", "");
    return true;
  }

  /** Ask the runner for a fresh report. */
  refresh(): SecurityState {
    this.request("security", "");
    return this.status();
  }

  /**
   * The runner fires on any file in the requests folder, so a request is written beside it and
   * renamed in: it never sees one half written. 0600: a PIN may be in it.
   */
  private request(action: string, content: string): void {
    mkdirSync(this.requestsDir, { recursive: true });
    const temporary = join(dirname(this.requestsDir), ".request-" + action);
    writeFileSync(temporary, content, { mode: 0o600 });
    renameSync(temporary, join(this.requestsDir, action));
  }
}
