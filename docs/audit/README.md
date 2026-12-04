# carlOS audit, 2026-12-04

Round one of the refactor onto Light (2026-12-02 to 12-04, about 110 commits) moved several things onto Light:
- the device's collections onto models;
- its readings onto `resource()`;
- the DOM out of the controllers;
- the theme onto a Light theme object;
- the stylesheets onto tag scopes;
- Settings onto `lc-*` components.

This audit measures what is left across the whole OS, before round two is planned. The plan built on it is [../round-two.md](../round-two.md). It has one file per area. Each file gives:
1. the counts;
2. what breaks Light's conventions, with examples at `file:line`;
3. what Light already offers;
4. the target.

The counts come from the commands each file names, run on `main` at `cbcc645`.

| File | Area |
|---|---|
| [backend.md](backend.md) | `shell/src`, `shell/host`, `shell/contract.ts`: the services, the contract, storage, the bridge |
| [page-data.md](page-data.md) | the page's controllers, models, the `carlos` adapter, the demo |
| [page-ui.md](page-ui.md) | the page's 65 views, `attach/`, the repeated pieces |
| [css.md](css.md) | the 37 stylesheets |
| [apps-host.md](apps-host.md) | the look packages, Notes, `@carlos/host`, the host protocol, the theme's copies |
| [design-tests.md](design-tests.md) | `design/system` and the tests, rules and tools |
| [spikes.md](spikes.md) | three spikes on the target's risks, with their results |

## What the audit found

1. **Light already has carlOS's architecture.**
   - `@lightstart/app` runs a model layer behind an rpc channel: `defineApp({ worker: true })`, `WorkerStores`, and `serveModels` with `defineWorker({ serve, relay, mirror })`.
   - Its README names our case: "a backend that is not a dedicated worker serves the same channel".
   - carlOS built its own stand-ins for each piece:
     - a `ServiceHost` with its own argument checks;
     - a hand-written contract of 111 methods and 19 events;
     - a custom `carlos` storage adapter that refetches whole states;
     - its own postMessage protocol for apps;
     - its own demo backend of 1,241 lines.
2. **Spike: the model layer crosses.** In node, Light's model worker served carlOS's `task` model to a "page" over rpc. Adds and edits went through, both changes came back to `onChange`, a device call was answered, and a backend-owned `battery` signal arrived mirrored ([spikes.md](spikes.md)).
3. **Spike: the backend can keep its data in Light's store on the phone's compiler.**
   - Light's `jsonl` store compiles with scriptc and runs, at 4.6 MB peak memory for the test.
   - The schemas need a `ModelSchema` annotation, as Light's terminal example does.
   - Two Light changes are needed:
     - a model-serving entry that does not import the IndexedDB adapter;
     - `@lightstart/rpc` made scriptc-clean (`Object.entries`, emitter typing, one spread).
4. **The UI is still hand-made outside Settings.**
   - Only 12 of the 65 views declare props; none uses `$emit`, `$on` or a Light mixin.
   - Views and `attach/` hold 64 `addEventListener` calls, about half of them hand-made pointer gestures.
   - `lc-*` components appear outside `lc-icon` only in Settings.
5. **The CSS is the largest debt.**
   - 10,661 lines and 1,825 rules in 37 global files.
   - 535 rules exist only for the phone size, mostly in separate `*-compact.css` files that style other views' tags.
   - 77 rules list 8 or more view tags.
   - There are 2,000 `px` literals and 220 colour literals, 97 of them `#fff`.
6. **The theme and the colour maths are copied five times.** The copies are in `shell/app/src/lib/theme.js`, `design/system/tokens.mjs`, `@carlos/host` and two look packages. The look packages also share copies of `dateText`, `fontFace`, `songAt`, the music icons and their dev stand-ins.
7. **The design boards draw the UI a third time.** `design/system/kit.mjs` builds tiles, pivots, command bars, list rows, bars, toggles and sliders as HTML strings.

## The target these findings support

The target, as round two's plan sets it, holds. Two refinements:
- **The backend becomes carlOS's model worker.** `serveModels` runs over a `Port` on the CDP bridge, and the page is `defineApp({ worker: true })` with `WorkerStores` given that port. The `carlos` adapter, the collection half of the contract and the demo's collection handlers go. Device actions become `serve` handlers, backend-owned state becomes `mirror`ed signals, and one-off events become `relay`ed.
- **The demo is the same worker.** It runs in a web worker with memory stores and fake device handlers, so the tab and the tests run the real path.

`packages/carlos-ui` (carlOS's tags, a stylesheet each) and one theme source stay as planned. The design boards render with the same tags.
