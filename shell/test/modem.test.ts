import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RunResult, modem, modemService, type Run } from "../src/modem.ts";
import { Args } from "../host/service.ts";

const result = (stdout: string, code = 0, stderr = ""): RunResult => new RunResult(code, stdout, stderr, false);

const listed = (paths: string[]): string => JSON.stringify({ "modem-list": paths });

const detail = (state: string): string =>
  JSON.stringify({
    modem: {
      "3gpp": { "operator-name": "Claro" },
      generic: {
        "signal-quality": { value: "71", recent: true },
        "access-technologies": ["lte"],
        state,
      },
    },
  });

const lte = (state: string): Run => {
  return async (command, args) => {
    if (command !== "mmcli") return result("", 1, "unexpected command");
    if (args[0] === "-L") return result(listed(["/org/freedesktop/ModemManager1/Modem/0"]));
    if (args[0] === "-m" && args[1] === "0") return result(detail(state));
    return result("", 1, "unexpected arguments");
  };
};

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe("modem", () => {
  it("reads an LTE modem's signal, technology and operator while connected", async () => {
    assert.deepEqual(await modem({ run: lte("connected") }), {
      present: true,
      signal: 71,
      tech: "4G",
      operator: "Claro",
      data: true,
    });
  });

  it("reports no data when the modem is only registered", async () => {
    assert.deepEqual(await modem({ run: lte("registered") }), {
      present: true,
      signal: 71,
      tech: "4G",
      operator: "Claro",
      data: false,
    });
  });

  it("reports absent for an empty modem list", async () => {
    const calls: string[][] = [];
    const run: Run = async (command, args) => {
      calls.push(args);
      if (command === "mmcli" && args[0] === "-L") return result(listed([]));
      return result("", 1, "unexpected arguments");
    };
    assert.deepEqual(await modem({ run }), { present: false, signal: 0, tech: "", operator: "", data: false });
    assert.equal(calls.length, 1, "no modem is asked about");
  });

  it("reports absent when mmcli is missing", async () => {
    const run: Run = async () => result("", 1, "spawn mmcli ENOENT");
    assert.deepEqual(await modem({ run }), { present: false, signal: 0, tech: "", operator: "", data: false });
  });

  it("runs two calls at once without one waiting for the other", async () => {
    const slow: Run = async (command, args) => {
      await delay(50);
      return (lte("connected"))(command, args);
    };
    const started = Date.now();
    const [first, second] = await Promise.all([modem({ run: slow }), modem({ run: slow })]);
    const elapsed = Date.now() - started;
    assert.deepEqual(first, second);
    assert.ok(elapsed < 180, "two concurrent calls took " + String(elapsed) + " ms, about one call's two waits");
  });
});

describe("modem service", () => {
  it("answers its name, method and a call reaches the module", async () => {
    const service = modemService({ run: lte("connected") });
    assert.equal(service.name, "modem");
    assert.deepEqual(service.methods.map((entry) => entry.name), ["modem"]);
    assert.deepEqual(service.events, []);
    assert.deepEqual(await service.methods[0]?.invoke(new Args([])), {
      present: true,
      signal: 71,
      tech: "4G",
      operator: "Claro",
      data: true,
    });
  });
});
