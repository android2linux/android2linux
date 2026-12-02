import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Args, asyncMethod, method, validate, type ArgKind } from "../host/service.ts";

describe("host service", () => {
  it("validates each argument kind strictly", () => {
    const check = (kinds: ArgKind[], args: unknown[]): string | null => validate(method("rename", kinds, () => true), args);

    assert.equal(check(["string"], ["x"]), null);
    assert.equal(check(["string"], [2]), "rename: argument 1 must be a string");
    assert.equal(check(["string"], []), "rename: argument 1 must be a string");

    assert.equal(check(["number"], [2]), null);
    assert.equal(check(["number"], [Infinity]), "rename: argument 1 must be a number");
    assert.equal(check(["number"], ["2"]), "rename: argument 1 must be a number");

    assert.equal(check(["boolean"], [true]), null);
    assert.equal(check(["boolean"], [1]), "rename: argument 1 must be a boolean");

    assert.equal(check(["strings"], [["a", "b"]]), null);
    assert.equal(check(["strings"], [["a", 2]]), "rename: argument 1 must be an array of strings");
    assert.equal(check(["strings"], ["a"]), "rename: argument 1 must be an array of strings");

    assert.equal(check(["value"], [undefined]), null);
    assert.equal(check(["value"], []), null);
    assert.equal(check(["string", "value"], ["x"]), null);
    assert.equal(check(["value", "number"], [null]), "rename: argument 2 must be a number");
  });

  it("reads validated arguments through Args with safe fallbacks", () => {
    const args = new Args(["x", 2, true, ["a", 1], { any: "thing" }]);
    assert.equal(args.str(0), "x");
    assert.equal(args.str(1), "");
    assert.equal(args.num(1), 2);
    assert.equal(args.num(0), 0);
    assert.equal(args.bool(2), true);
    assert.equal(args.bool(0), false);
    assert.deepEqual(args.strings(3), ["a"]);
    assert.deepEqual(args.value(4), { any: "thing" });
    assert.equal(args.value(9), undefined);
  });

  it("turns a synchronous throw into a rejected promise", async () => {
    const entry = method("boom", [], () => {
      throw new Error("bad");
    });
    await assert.rejects(entry.invoke(new Args([])), /bad/);
  });

  it("keeps an async method's promise", async () => {
    const entry = asyncMethod("wait", [], async () => "done");
    assert.equal(await entry.invoke(new Args([])), "done");
  });
});
