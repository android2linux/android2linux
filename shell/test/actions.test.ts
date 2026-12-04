import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { defineApp } from "@lightstart/app";
import { defineWorker, openServedStore, serveModels } from "@lightstart/app/serve";
import { client, type Port } from "@lightstart/rpc";
import { models } from "@carlos/models/index.ts";
import { stores } from "@carlos/models/stores.ts";
import taskModel from "@carlos/models/task.ts";
import { ACTION_NAMES } from "@carlos/models/actions.ts";
import { carlosActions, type Keepers } from "../src/actions.ts";
import { Tasks } from "../src/tasks.ts";

type Listener = (message: { data: unknown }) => void;

/** Two ends of an in-memory channel, as the bridge's port and the page's. */
const pair = (): [Port, Port] => {
  const heard: [Listener[], Listener[]] = [[], []];
  const end = (mine: Listener[], theirs: Listener[]): Port =>
    ({
      postMessage: (data: unknown) => {
        const copy: unknown = JSON.parse(JSON.stringify(data));
        void Promise.resolve().then(() => {
          for (const listener of theirs) listener({ data: copy });
        });
      },
      addEventListener: (name: string, listener: Listener) => {
        if (name === "message") mine.push(listener);
      },
      removeEventListener: () => undefined,
    }) as unknown as Port;
  return [end(heard[0], heard[1]), end(heard[1], heard[0])];
};

describe("carlOS's actions", () => {
  it("serves every action beside the models, and a task action changes the rows", async () => {
    const dir = mkdtempSync(join(tmpdir(), "os-actions-"));
    const app = defineApp({ name: "actions-test", host: "web", stores });
    const store = await openServedStore({ app, models, memoryOnly: true });
    const tasks = new Tasks({ dir, clock: () => new Date(2026, 10, 22, 12).getTime() });
    const table = carlosActions({ tasks } as unknown as Keepers);
    assert.deepEqual(Object.keys(table).sort(), [...ACTION_NAMES].sort(), "every action the page may ask has an answer");
    const [backendEnd, pageEnd] = pair();
    const served = serveModels({ app, models, port: backendEnd, store, worker: defineWorker({ serve: table }) });
    try {
      const rpc = client(pageEnd, { timeoutMs: 5000 });
      await rpc.request("open", {});
      assert.equal(await rpc.request("tasks.fromText", { text: "call the bank tomorrow at 16", project: null }), null);
      const added = await taskModel.getAll({});
      assert.deepEqual(added.map((row) => [row["title"], row["due"], row["time"]]), [["Call the bank", "2026-11-23", "16:00"]]);
      await rpc.request("tasks.toggle", { id: String(added[0]?.["id"]) });
      assert.equal((await taskModel.getAll({}))[0]?.["done"], true);
      assert.equal(await rpc.request("tasks.snooze", { kind: "duty", id: "none", minutes: 5 }), false);
      rpc.close();
    } finally {
      served.dispose();
      await store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
