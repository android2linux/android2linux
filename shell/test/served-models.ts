/**
 * carlOS's models for a test that starts the page: kept in memory and served on the ChromiumApp's
 * port as backend.ts serves them, since the page opens its stores there before it says it is ready.
 */
import { defineApp } from "@lightstart/app";
import { defineWorker, openServedStore, serveModels, type WorkerDefinition } from "@lightstart/app/serve";
import type { Store } from "@lightstart/light/model/types.ts";
import type { Port } from "@lightstart/rpc";
import { models } from "@carlos/models/index.ts";
import { stores } from "@carlos/models/stores.ts";
import type { ChromiumApp } from "../src/app.ts";

/** Open the models in memory and serve them, with the actions given (none by default), on the app's port. */
export const serveModelsOn = async (app: ChromiumApp, serve: NonNullable<WorkerDefinition["serve"]> = {}): Promise<{ store: Store; dispose: () => Promise<void> }> => {
  const modelApp = defineApp({ name: "carlos-os", host: "web", stores });
  const store = await openServedStore({ app: modelApp, models, memoryOnly: true });
  const served = serveModels({ app: modelApp, models, port: app.port as unknown as Port, store, worker: defineWorker({ serve }) });
  return {
    store,
    dispose: async () => {
      served.dispose();
      await store.close();
    },
  };
};
