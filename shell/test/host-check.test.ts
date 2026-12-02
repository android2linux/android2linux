import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { boolOf, numberOf, parseJson, recordOf, stringsOf, textOf } from "../host/check.ts";

describe("host check", () => {
  it("narrows records and ignores arrays, null and primitives", () => {
    assert.deepEqual(recordOf({ a: 1 }), { a: 1 });
    assert.equal(recordOf(null), null);
    assert.equal(recordOf([]), null);
    assert.equal(recordOf("x"), null);
    assert.equal(recordOf(3), null);
  });

  it("reads typed fields with fallbacks", () => {
    const record = { text: "hi", num: 4, truth: true, list: ["a", 2, "b"] };
    assert.equal(textOf(record, "text"), "hi");
    assert.equal(textOf(record, "num", "fallback"), "fallback");
    assert.equal(textOf(record, "missing"), "");
    assert.equal(numberOf(record, "num"), 4);
    assert.equal(numberOf(record, "text", 7), 7);
    assert.equal(numberOf({ n: Infinity }, "n", 1), 1);
    assert.equal(boolOf(record, "truth"), true);
    assert.equal(boolOf(record, "text", true), true);
    assert.deepEqual(stringsOf(record, "list"), ["a", "b"]);
    assert.deepEqual(stringsOf(record, "text"), []);
  });

  it("parses JSON and answers null on a syntax error", () => {
    assert.deepEqual(parseJson('{"a":1}'), { a: 1 });
    assert.equal(parseJson("{ not json"), null);
  });
});
