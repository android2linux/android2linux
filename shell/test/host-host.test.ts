import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ServiceHost } from "../host/host.ts";
import { defineService, method } from "../host/service.ts";

class Target {
  names: string[];
  handlers: Map<string, (args: unknown[]) => Promise<unknown>>;

  constructor() {
    this.names = [];
    this.handlers = new Map();
  }

  handle(name: string, invoke: (args: unknown[]) => Promise<unknown>): void {
    this.names.push(name);
    this.handlers.set(name, invoke);
  }
}

const sum = defineService({
  name: "math",
  methods: [method("sum", ["number", "number"], (args) => args.num(0) + args.num(1))],
  events: ["changed"],
});

const ping = defineService({ name: "ping", methods: [method("ping", [], () => "pong")] });

describe("host service host", () => {
  it("refuses two services with one name", () => {
    const other = defineService({ name: "math", methods: [method("other", [], () => true)] });
    assert.throws(() => new ServiceHost([sum, other]), /duplicate service "math"/);
  });

  it("refuses two methods with one name, naming both services", () => {
    const first = defineService({ name: "first", methods: [method("same", [], () => true)] });
    const second = defineService({ name: "second", methods: [method("same", [], () => true)] });
    assert.throws(() => new ServiceHost([first, second]), /duplicate method "same" in services "first" and "second"/);
  });

  it("lists methods, events and owners", () => {
    const host = new ServiceHost([sum, ping]);
    assert.deepEqual(host.methodNames(), ["ping", "sum"]);
    assert.deepEqual(host.eventNames(), ["changed"]);
    assert.equal(host.serviceOf("sum"), "math");
    assert.equal(host.serviceOf("missing"), null);
  });

  it("registers every method and rejects arguments that do not fit", async () => {
    const host = new ServiceHost([sum, ping]);
    const target = new Target();
    host.register(target);
    assert.deepEqual(target.names, ["sum", "ping"]);

    const handler = target.handlers.get("sum");
    assert.ok(handler !== undefined);
    assert.equal(await handler([2, 3]), 5);
    await assert.rejects(handler(["2", 3]), /sum: argument 1 must be a number/);
  });

  it("refuses an event the service did not declare", () => {
    const host = new ServiceHost([sum, ping]);
    const seen: string[] = [];
    const emit = host.emitter("math", (name) => {
      seen.push(name);
    });
    emit("changed", true);
    emit("nope", true);
    assert.deepEqual(seen, ["changed"]);
    assert.throws(() => host.emitter("missing", () => undefined), /unknown service "missing"/);
  });
});
