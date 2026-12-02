import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { numberOf, recordOf, textOf } from "./check.ts";
import { ServiceHost } from "./host.ts";
import { readJson, writeJson } from "./json-file.ts";
import { defineService, method } from "./service.ts";
import { run } from "./run.ts";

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

const text = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value === null) return "null";
  return "other";
};

const main = async (): Promise<void> => {
  const alpha = defineService({
    name: "alpha",
    methods: [
      method("sum", ["number", "number"], (args) => args.num(0) + args.num(1)),
      method("upper", ["string"], (args) => args.str(0).toUpperCase()),
    ],
    events: ["ready"],
  });
  const beta = defineService({ name: "beta", methods: [method("ping", [], () => "pong")], events: [] });
  const host = new ServiceHost([alpha, beta]);
  const target = new Target();
  host.register(target);

  console.log("methods: " + host.methodNames().join(","));
  console.log("events: " + host.eventNames().join(","));
  const owner = host.serviceOf("upper");
  console.log("service of upper: " + (owner === null ? "none" : owner));

  const sum = target.handlers.get("sum");
  if (sum === undefined) console.log("sum: missing");
  else console.log("sum(2,3): " + text(await sum([2, 3])));

  if (sum === undefined) console.log("bad args: missing");
  else {
    try {
      await sum(["two", 3]);
      console.log("bad args: accepted");
    } catch (error) {
      console.log("bad args: " + (error instanceof Error ? error.message : "rejected"));
    }
  }

  let emitted = 0;
  const emit = host.emitter("alpha", () => {
    emitted += 1;
  });
  emit("ready", true);
  emit("nope", true);
  console.log("emitter: declared " + String(emitted) + ", undeclared dropped " + (emitted === 1 ? "yes" : "no"));

  const duplicateA = defineService({ name: "duplicate-a", methods: [method("same", [], () => true)] });
  const duplicateB = defineService({ name: "duplicate-b", methods: [method("same", [], () => true)] });
  try {
    new ServiceHost([duplicateA, duplicateB]);
    console.log("duplicate method: accepted");
  } catch (error) {
    console.log("duplicate method: " + (error instanceof Error ? error.message : "refused"));
  }

  const yes = await run("true", []);
  console.log("run true: code " + String(yes.code) + ", timed out " + (yes.timedOut ? "yes" : "no"));
  const missing = await run("carlos-host-no-such-command", []);
  console.log("run missing: code " + String(missing.code) + ", timed out " + (missing.timedOut ? "yes" : "no"));

  const folder = mkdtempSync(join(tmpdir(), "carlos-host-check-"));
  const file = join(folder, "store.json");
  writeJson(file, { hello: "world", count: 3 }, 0o600);
  const stored = recordOf(readJson(file));
  if (stored === null) console.log("json: null");
  else console.log("json: " + textOf(stored, "hello") + " " + String(numberOf(stored, "count")));
  rmSync(folder, { recursive: true, force: true });
};

main();
