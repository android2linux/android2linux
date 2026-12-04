# Page data: controllers, models, the adapter, the demo

## Counts

- **Controllers:** 42 controllers, 7,732 lines. Across them:
  - 111 distinct `backend().call` methods;
  - 17 `backend().on` events;
  - 20 resources (18 `resource`, 2 `keyedResource`);
  - 16 `liveRows`;
  - 167 `signal(` and 103 `computed(`;
  - 34 timers.
  - The largest are `settings.js` (836 lines, 27 backend methods, 31 computeds, 6 timers), `browser.js` (670), `host-api.js` (506, importing 17 other controllers), `music.js` (441) and `files.js` (400).
- **Models:** 12 models in `src/models/`. Eleven are in the `device` store over the `carlos` adapter. `setting` is in the page's own `main` store (IndexedDB).
- **The adapter:** `lib/backend/adapter.js` is 465 lines. It maps each model to a source, a backend method that answers a whole state (`tasks()`, `contacts()`, `calls()`, `installedApps()`, ...). It filters and pages that state locally with `buildQueryResult`, and refreshes it on an event (`tasks`, `callLog`, `installed`).
  - Contacts, conversations, photos, albums and tracks have no event: they refresh only when the page asks again.
- **The demo:** `lib/backend/demo/handlers.ts` is 1,241 lines with 106 handlers, plus `bridge.ts` (159). It re-implements the backend's answers in the page.
- **Hand-made state signals** remain where a resource or a model would hold them:
  - settings: 18 `*Busy`/`*Error` signals (`wifiBusy`, `wifiError`, `displayBusy`, ...);
  - messages: `convError`, `listError`, `newError`;
  - lock: `pinBusy`, `pinError`;
  - `loading` signals in music, photos and store.

Reproduce: `grep -oE 'call\.[a-zA-Z]+\(' shell/app/src/controllers/*.js | sort -u`; `grep -c 'signal(' shell/app/src/controllers/*.js`.

## What breaks Light's conventions

- **A custom adapter that refetches whole states.** `adapter.js:291` (`stateOf`) loads a source's whole state and `adapter.js:312` (`rowsOf`) filters it on the page. Writes call a backend method and keep the state it answers (`written`, `adapter.js:324`). A Light store keeps rows and announces each write.
- **Two stores for the person's data.** `setting` lives in the page's IndexedDB (`main`) while the backend keeps `settings.json` (screen, lock, blocking). Screen and lock settings are therefore read with `screenSettings()` and kept apart from the `setting` model.
- **Controllers that are API clients.** `settings.js` calls 27 backend methods and keeps a busy and error pair for most of them. `quick.js` repeats 7 of the same setters. `host-api.js` imports 17 controllers to answer apps.
- **Polls for pushed state.** `device.js` polls 11 readings on an interval (`device.js:43`). `power.js`, `lock.js` and `settings.js` add their own timers.
- **The demo duplicates the backend.** Every backend change is written twice: in `shell/src`, and in `demo/handlers.ts`.

## What Light offers

- `defineApp({ worker: true })` and `WorkerStores`: the page's models over rpc, with `liveRows`, `onChange` and the model api unchanged.
- `mirror(port, name, signal)` for backend-owned values, and `relay` for occurrences.
- `resource()` with `mutate` for the few reads that stay requests.

## Target

- **The page's models and stores.**
  - The page is a worker app: `stores` are declared once and opened in the backend.
  - `setting` moves to the backend with the other models, which also holds today's `settings.json` fields.
- **Device state arrives as signals.** The `device` controller's resources become signals mirrored from the backend, and the polls go.
- **Fewer busy and error pairs.** Settings' pairs become each action's own promise. Where a busy state shows on screen, one helper wraps it (`resource.mutate` or a small `action()` helper in `lib/`).
- **The demo is the same worker.** It runs in a web worker with memory stores and fake device handlers, and `demo/handlers.ts` shrinks to the fake device answers.
- **`host-api.js` answers through the same tables.** It serves apps from the controllers' signals, without importing them one by one ([apps-host.md](apps-host.md)).
