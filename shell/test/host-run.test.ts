import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { run, runSync } from "../host/run.ts";

describe("host run", () => {
  it("runs a program and keeps its output and code", async () => {
    const yes = await run("true", []);
    assert.equal(yes.code, 0);
    assert.equal(yes.stdout, "");
    assert.equal(yes.stderr, "");
    assert.equal(yes.timedOut, false);

    const no = await run("false", []);
    assert.equal(no.code, 1);

    const echo = await run("sh", ["-c", "echo hi"]);
    assert.equal(echo.code, 0);
    assert.equal(echo.stdout, "hi\n");
  });

  it("writes stdin and closes it", async () => {
    const result = await run("cat", [], { stdin: "hello" });
    assert.equal(result.code, 0);
    assert.equal(result.stdout, "hello");
  });

  it("kills a program that outlives its timeout", async () => {
    const result = await run("sleep", ["5"], { timeoutMs: 200 });
    assert.equal(result.code, -1);
    assert.equal(result.timedOut, true);
  });

  it("answers -1 for a program that cannot start", async () => {
    const result = await run("carlos-no-such-program", []);
    assert.equal(result.code, -1);
    assert.equal(result.timedOut, false);
  });

  it("runs synchronously with the same result shape", () => {
    const result = runSync("sh", ["-c", "printf ok"]);
    assert.equal(result.code, 0);
    assert.equal(result.stdout, "ok");
    assert.equal(result.timedOut, false);

    const missing = runSync("carlos-no-such-program", []);
    assert.equal(missing.code, -1);
  });
});
