import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { powerOff, restart, type Run, type RunResult } from "../src/session.ts";

const result = (status: number | null): RunResult => ({ status, stdout: "", stderr: "" });

describe("session power", () => {
  it("asks logind to reboot", async () => {
    const calls: { command: string; args: string[] }[] = [];
    const run: Run = (command, args) => {
      calls.push({ command, args });
      return Promise.resolve(result(0));
    };
    assert.equal(await restart({ run }), true);
    assert.deepEqual(calls, [{ command: "systemctl", args: ["reboot"] }]);
  });

  it("asks logind to power off", async () => {
    const calls: { command: string; args: string[] }[] = [];
    const run: Run = (command, args) => {
      calls.push({ command, args });
      return Promise.resolve(result(0));
    };
    assert.equal(await powerOff({ run }), true);
    assert.deepEqual(calls, [{ command: "systemctl", args: ["poweroff"] }]);
  });

  it("answers false when logind refuses", async () => {
    const run: Run = () => Promise.resolve(result(1));
    assert.equal(await restart({ run }), false);
    assert.equal(await powerOff({ run }), false);
  });

  it("answers false when systemctl is missing or the run throws", async () => {
    const missing: Run = () => Promise.resolve(result(null));
    assert.equal(await restart({ run: missing }), false);
    const broken: Run = () => Promise.reject(new Error("no systemctl"));
    assert.equal(await powerOff({ run: broken }), false);
  });
});
