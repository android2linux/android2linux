// The backend's side: Light's model worker, served on a port, with carlOS's task model.
import { parentPort } from "node:worker_threads";
import { serveModels, defineWorker } from "/home/alanleal/Projects/light/packages/app/web/worker-entry.ts";
import task from "/home/alanleal/Projects/lightos/shell/app/src/models/task.js";
import { signal } from "/home/alanleal/Projects/light/packages/light/signals/index.ts";

const battery = signal({ level: 80, charging: "yes" });
const port = {
  postMessage: (message: unknown) => parentPort!.postMessage(message),
  addEventListener: (name: string, fn: (event: { data: unknown }) => void) => { if (name === "message") parentPort!.on("message", (data) => fn({ data })); },
  removeEventListener: () => undefined,
};
serveModels({
  app: { name: "spike", stores: { device: { adapter: "memory" } } } as never,
  models: { task },
  port: port as never,
  worker: defineWorker({
    serve: { setScreen: (on: unknown) => ({ on }) },
    mirror: { battery: { signal: battery, owner: true } },
  }),
});
setTimeout(() => { battery.value = { level: 79, charging: "no" }; }, 300);
