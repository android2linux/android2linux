import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Auth, authService, type AuthOptions } from "../src/auth.ts";
import { RunResult } from "../host/run.ts";
import { Args } from "../host/service.ts";

const withPin = (pin: string, options: AuthOptions = {}): Auth =>
  new Auth({ check: (value) => value === pin, ...options });

describe("auth", () => {
  it("accepts the right PIN and refuses a wrong one", () => {
    const auth = withPin("2468");
    assert.deepEqual(auth.unlock("2468"), { ok: true, wait: 0 });
    assert.deepEqual(auth.unlock("0000"), { ok: false, wait: 0 });
  });

  it("refuses every try for 30 s after five wrong ones, then allows again", () => {
    let time = 1000;
    const auth = withPin("2468", { now: () => time });
    for (let i = 0; i < 4; i += 1) assert.deepEqual(auth.unlock("0000"), { ok: false, wait: 0 });
    assert.deepEqual(auth.unlock("0000"), { ok: false, wait: 30 }, "the fifth wrong try starts the wait");
    time += 10000;
    assert.deepEqual(auth.unlock("2468"), { ok: false, wait: 20 }, "even the right PIN waits");
    time += 20000;
    assert.deepEqual(auth.unlock("2468"), { ok: true, wait: 0 }, "after 30 s it is allowed again");
  });

  it("doubles the wait with each further five wrong tries, until one is right", () => {
    let time = 1000;
    const auth = withPin("2468", { now: () => time });
    for (let i = 0; i < 4; i += 1) auth.unlock("0000");
    assert.deepEqual(auth.unlock("0000"), { ok: false, wait: 30 });
    time += 30000;
    for (let i = 0; i < 4; i += 1) auth.unlock("0000");
    assert.deepEqual(auth.unlock("0000"), { ok: false, wait: 60 }, "the second wait is twice the first");
    time += 60000;
    assert.deepEqual(auth.unlock("2468"), { ok: true, wait: 0 });
    for (let i = 0; i < 4; i += 1) auth.unlock("0000");
    assert.deepEqual(auth.unlock("0000"), { ok: false, wait: 30 }, "a right PIN starts over at 30 s");
  });

  it("forgets the wrong tries when one is right", () => {
    const auth = withPin("2468");
    for (let i = 0; i < 4; i += 1) auth.unlock("0000");
    assert.deepEqual(auth.unlock("2468"), { ok: true, wait: 0 });
    for (let i = 0; i < 4; i += 1) assert.deepEqual(auth.unlock("0000"), { ok: false, wait: 0 });
  });

  it("asks for no PIN when the user has none", () => {
    const auth = new Auth({ check: (pin) => pin === "" });
    assert.equal(auth.pinRequired(), false);
  });

  it("asks for a PIN when the user has a password and the helper is there", () => {
    const auth = new Auth({ check: (pin) => pin === "2468" });
    assert.equal(auth.pinRequired(), true);
  });

  it("asks for no PIN when no helper is installed", () => {
    const auth = new Auth({
      check: () => {
        throw new Error("unix_chkpwd not found");
      },
    });
    assert.equal(auth.pinRequired(), false);
  });

  it("tries /usr/sbin then /sbin, naming the user and ending the PIN with a NUL", () => {
    const calls: { command: string; args: string[]; input: string }[] = [];
    const auth = new Auth({
      user: "alan",
      spawn: (command, args, input) => {
        calls.push({ command, args, input });
        return command === "/usr/sbin/unix_chkpwd" ? new RunResult(-1, "", "", false) : new RunResult(0, "", "", false);
      },
    });
    assert.deepEqual(auth.unlock("2468"), { ok: true, wait: 0 });
    assert.deepEqual(
      calls.map((call) => call.command),
      ["/usr/sbin/unix_chkpwd", "/sbin/unix_chkpwd"],
    );
    assert.deepEqual(calls[1]?.args, ["alan", "nullok"]);
    assert.equal(calls[1]?.input, "2468\0");
  });

  it("asks for no PIN when every helper path is missing", () => {
    const auth = new Auth({ spawn: () => new RunResult(-1, "", "", false) });
    assert.equal(auth.pinRequired(), false);
  });

  it("exposes the auth service", async () => {
    const service = authService(withPin("2468"));
    assert.equal(service.name, "auth");
    assert.deepEqual(
      service.methods.map((entry) => entry.name),
      ["pinRequired", "unlock"],
    );
    const unlocked = await service.methods[1]?.invoke(new Args(["2468"]));
    assert.deepEqual(unlocked, { ok: true, wait: 0 });
  });
});
