/**
 * @file carlOS's models and the device for a tool that starts the native app: kept in memory and
 * served on the ChromiumApp's port as the backend serves them, by the demo's keeper (the page's
 * `lib/backend/demo/keeper.js`) over the handlers the tool registers. The page opens its stores
 * there before it says it is ready, so a tool serves them before `app.start()`; the rows are seeded
 * from the tool's handlers (`tasks`, `contacts`, `conversations`, ...), as the demo's worker seeds a
 * tab's from the demo's.
 */
import { defineApp } from "@lightstart/app";
import { defineWorker, openServedStore, serveModels } from "@lightstart/app/serve";
import type { Port } from "@lightstart/rpc";
import { models } from "@carlos/models/index.ts";
import { stores } from "@carlos/models/stores.ts";
import type { ChromiumApp } from "../../src/app.ts";
import { demoKeeper } from "../../app/src/lib/backend/demo/keeper.js";

export type Handler = (args: unknown[]) => Promise<unknown>;

/** Every handler a tool registers on the app from now on, recorded as it registers it. */
export const recordHandlers = (app: ChromiumApp): Map<string, Handler> => {
  const handlers = new Map<string, Handler>();
  const handle = app.handle.bind(app);
  app.handle = (name: string, invoke: Handler): void => {
    handlers.set(name, invoke);
    handle(name, invoke);
  };
  return handlers;
};

/** Serve the models and the device on the app's port, seeded from these handlers; answers what stops it. */
export const serveDemoModels = async (app: ChromiumApp, handlers: Map<string, Handler>): Promise<() => Promise<void>> => {
  const modelApp = defineApp({ name: "carlos-os", host: "web", stores });
  const store = await openServedStore({ app: modelApp, models, memoryOnly: true });
  const ask = async (name: string, args: unknown[] = []): Promise<unknown> => {
    const handler = handlers.get(name);
    return handler === undefined ? null : handler(args);
  };
  const served = serveModels({ app: modelApp, models, port: app.port as unknown as Port, store, worker: defineWorker(demoKeeper(ask)) });
  return async () => {
    served.dispose();
    await store.close();
  };
};
