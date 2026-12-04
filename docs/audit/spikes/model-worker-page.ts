// The page's side: models and a device call through the channel, changes heard back.
import { Worker } from "node:worker_threads";
import { client, relay, mirror } from "/home/alanleal/Projects/light/packages/rpc/index.ts";
import { configureModel, onChange } from "/home/alanleal/Projects/light/packages/light/model/index.ts";
import { modelChanged } from "/home/alanleal/Projects/light/packages/light/model/events.ts";
import { signal } from "/home/alanleal/Projects/light/packages/light/signals/index.ts";
import task from "/home/alanleal/Projects/lightos/shell/app/src/models/task.js";

const worker = new Worker(new URL("./model-worker-backend.ts", import.meta.url));
const port = {
  postMessage: (message: unknown) => worker.postMessage(message),
  addEventListener: (name: string, fn: (event: { data: unknown }) => void) => { if (name === "message") worker.on("message", (data) => fn({ data })); },
  removeEventListener: () => undefined,
};
const rpc = client(port as never, { timeoutMs: 5000 });
configureModel({ request: (action, model, payload) => rpc.request("model", { action, model, payload }) });
relay(port as never, { modelChanged });
const battery = signal(null);
mirror(port as never, "battery", battery, { owner: false });

await rpc.request("open", { memoryOnly: true });
const heard: string[] = [];
onChange("task", undefined, (event) => heard.push(event.action));
const added = await task.add({ title: "Book the flat" });
await task.edit(added.id, { done: true });
const all = await task.getAll({});
console.log("rows", JSON.stringify(all.map((r) => ({ title: r.title, done: r.done }))));
await new Promise((r) => setTimeout(r, 600));
console.log("changes heard", JSON.stringify(heard));
console.log("device call", JSON.stringify(await rpc.request("setScreen", true)));
console.log("mirrored battery", JSON.stringify(battery.value));
await worker.terminate();
