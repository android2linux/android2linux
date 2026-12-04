/**
 * @file The stores a browser test opens the page with: the demo's worker (the generated
 * `.light/worker.js`), which keeps the page's models (seeded from the demo's data) and answers
 * carlOS's actions, as the backend does on the phone.
 */
import { WorkerStores } from "@lightstart/app/web/worker";

/** @returns {WorkerStores} */
export const demoStores = () => new WorkerStores(() => new Worker(new URL("../../.light/worker.js", import.meta.url), { type: "module" }));
