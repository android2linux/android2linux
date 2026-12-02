import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Args } from "../host/service.ts";
import { RunResult } from "../host/run.ts";
import { powerOff, restart, sessionService, type Run } from "../src/session.ts";

const result = (status: number | null): RunResult => new RunResult(status ?? -1, "", "", false);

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

  it("asks elogind through loginctl where systemctl is missing (Alpine with OpenRC)", async () => {
    const calls: string[] = [];
    const run: Run = (command, args) => {
      calls.push(command + " " + args.join(" "));
      return Promise.resolve(result(command === "loginctl" ? 0 : null));
    };
    assert.equal(await powerOff({ run }), true);
    assert.deepEqual(calls, ["systemctl poweroff", "loginctl poweroff"]);
  });

  it("exposes the session service with restart on it", async () => {
    const calls: { command: string; args: string[] }[] = [];
    const run: Run = (command, args) => {
      calls.push({ command, args });
      return Promise.resolve(result(0));
    };
    const service = sessionService({ run });
    assert.equal(service.name, "session");
    assert.deepEqual(service.methods.map((entry) => entry.name), ["setScreen", "leaveSession", "restart", "powerOff"]);
    assert.equal(await service.methods[2]?.invoke(new Args([])), true);
    assert.deepEqual(calls, [{ command: "systemctl", args: ["reboot"] }]);
  });
});
