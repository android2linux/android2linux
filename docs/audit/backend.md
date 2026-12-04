# Backend: `shell/src`, `shell/host`, `shell/contract.ts`

## Counts

- **Code:**
  - `shell/src` has 25 files and 9,579 lines. The largest are `app.ts` (1,431), `store.ts` (1,208), `settings.ts` (744), `tasks.ts` (685) and `network.ts` (629).
  - `shell/host` has 7 files and 551 lines.
- **The contract:** `shell/contract.ts` is 1,030 lines. Its `Api` has 111 methods and its `Events` has 19 events.
- **The methods by kind:**

| Kind | Count | Examples |
|---|---|---|
| Collection (records the backend keeps) | 43 | tasks, projects and duties (14 methods over `tasks.json`); contacts (4, `contacts.json`); calls (`calls.json`); messages (`messages.jsonl`); installed apps (8, `installed.json`); photos and music (read from `~/Pictures` and `~/Music`) |
| Device (hardware and system tools) | 31 | `mmcli` (modem, SMS, calls), `nmcli` (Wi-Fi, mobile data, APN, airplane), `wpctl`/`pactl` (volume), `/sys/class/backlight`, `/sys/class/power_supply`, GStreamer (camera) |
| Shell (Chromium and sway) | 6 | `insertText`, `pressKey` (CDP), `setScreen`, `leaveSession` (swaymsg), `gpuInfo` |
| Other | 31 | settings (`/var/lib/carlos/settings.json`), security and updates (request files for root helpers), the terminal (vsock), `me` |

- **The events:** 7 carry a whole state (`tasks`, `installed`, `call`, `callLog`, and the demo-only `suggested`, `runs`, `workshop`). 12 are one-off occurrences (`tick`, `open`, `download`, `siteNotification`, `screen`, `powerHold`, `volumeKey`, `screenshot`, `screenshotPrepare`, `screenFading`, `terminal`, `reminder`).
- **Storage:** 13 JSON or JSONL files, each with a reader and writer of its own. Examples are `tasks.ts:311` and `contacts.ts:211`, through `host/json-file.ts`.

Reproduce: `grep -cE '^  [a-zA-Z]+\(' shell/contract.ts`; `grep -n 'method("' shell/src/*.ts`; `wc -l shell/src/*.ts shell/host/*.ts`.

## What breaks Light's conventions

- **A service framework of its own.**
  - `ServiceHost` (`host/host.ts:7`) routes methods by name.
  - `validate` (`host/service.ts:85`) checks argument kinds against a list such as `["string", "number"]`.
  - `Args` (`host/service.ts:10`) turns a wrong type into `""`, `0` or `false` instead of refusing it.
  - Light's model layer validates writes against `T` schemas, and rpc carries the requests.
- **Collections as hand-written CRUD over JSON files.**
  - `tasks.ts` alone has 14 methods for three record kinds, each method reading and rewriting `tasks.json`.
  - Every write answers the whole state, and the page's adapter refetches it.
  - Light's `jsonl` adapter keeps a model per file, appends each write, and announces it on `modelChanged`.
- **A page bridge of its own.**
  - `app.ts:132` installs `__desktop` and `__desktopReply` in the page.
  - `onBinding` (`app.ts:1319`) hand-routes `$ready`, `$emit` and `$log` before the method table.
  - `reply` and `emit` (`app.ts:1382`, `app.ts:501`) evaluate script in the page.
  - It is a request-and-event channel, the job `@lightstart/rpc` does over any `Port`.
- **State as events of whole values.** `tasks`, `installed`, `call` and `callLog` send the full state on every change, and the page refetches. In Light, a model write announces itself, and a value the backend owns is a `mirror`ed signal.
- **Polled readings.** Battery, network, modem, volume, brightness and Wi-Fi are methods the page polls (`device.js` every few seconds). They are state the backend owns and could push.

## What Light offers

- `serveModels({ app, models, port, worker })` in `@lightstart/app/web/worker-entry.ts`. It serves the models' requests on a port, relays `modelChanged`, and adds the project's `serve`, `relay` and `mirror` tables.
- `@lightstart/light/model/jsonl` (`openJsonl`) and `model/sql` (`openSql` over `@lightstart/sqlite`).
- `@lightstart/rpc`: `serve`, `client`, `relay` and `mirror` over a `Port`.

## Target

- **One backend.** The backend is carlOS's model worker:
  - `serveModels` runs over a `Port` built on the CDP binding, which keeps `__desktopSend` and trusts only the shell page's context.
  - The models live in a shared package, with schemas annotated `ModelSchema`.
  - The store is `jsonl` in `~/.local/share/carlos/`.
- **The collection methods go.** That is 43 methods and their tests' plumbing. Contacts, calls, tasks, projects, duties, messages and installed apps become models. Photos and music stay readers of their folders, but answer as models whose rows the backend refreshes.
- **Actions are handlers.** Device, shell and other actions become one `serve` table, typed by an interface that keeps today's names and argument types. Their checks are `T` validation at the handler.
- **The backend pushes its state.** Battery, network, modem, volume, brightness, screen, Wi-Fi and mobile data become `mirror`ed signals the backend owns, so the polls go. The one-off events become `relay`ed emitters.
- **Light changes:**
  - a model-serving entry for a non-browser host, without the IndexedDB adapter;
  - `@lightstart/rpc` compiled cleanly by scriptc ([spikes.md](spikes.md)).

### Open questions

- Should SQLite replace `jsonl` later? `light build` links the native SQLite driver, and raw scriptc does not.
- Where do photos' and music's rows live: files the backend scans into a model, or a source adapter?
