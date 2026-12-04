# Spikes

Three spikes test the target's risks before round two is planned. Their code is in [spikes/](spikes/). Each ran outside the repository (in `/tmp`, or in a throwaway worktree), and nothing of them is merged.

## 1. The model layer across a channel (Light's model worker in node)

**Question.** Can carlOS's backend serve the page's models through Light's own model worker, instead of the `carlos` adapter and the collection half of the contract?

**What ran.**
- [model-worker-backend.ts](spikes/model-worker-backend.ts) runs `serveModels` from `@lightstart/app/web/worker-entry` in a node worker thread. It serves carlOS's own `task` model (`shell/app/src/models/task.js`) from a memory store, plus one `serve` handler (`setScreen`) and one mirrored signal (`battery`).
- [model-worker-page.ts](spikes/model-worker-page.ts) plays the page: `configureModel({ request })` over an rpc `client`, `relay(modelChanged)`, `mirror("battery")`, then `task.add`, `task.edit`, `task.getAll`, a device call, and a read of the mirrored value.

**Result.** Everything works, with no change to Light:

```
rows [{"title":"Book the flat","done":true}]
changes heard ["add","edit"]
device call {"on":true}
mirrored battery {"level":79,"charging":"no"}
```

`onChange` heard both writes, so `liveRows` on the page would follow them. Only the port needed carlOS's code: an object with `postMessage` and `addEventListener("message")`, which on the phone is the CDP binding. One trap: a port must ignore every event name but `message`, or rpc's worker client reads the first message as an error and closes.

## 2. The backend's store on Light, compiled by scriptc

**Question.** The phone's backend is a scriptc binary. Can Light's model store and model worker compile into it?

**What ran:** a worktree of the shell with `@lightstart/app`, `@lightstart/rpc` and `@lightstart/sqlite` linked, built with scriptc 0.4.12 (carlOS's) and 0.4.16 (Light's).

**Results:**

| Build | Result |
|---|---|
| [store-jsonl.ts](spikes/store-jsonl.ts): `openJsonl` with the task schema | **Compiles and runs**: 4.6 MB peak memory, a row added, edited and read back from the `.jsonl` file |
| The same over `openSql` and `@lightstart/sqlite/native` | Compiles; fails at run time (`sqlite_shim_open is not defined`): raw scriptc does not link SQLite's native library, while `light build` does |
| `serveModels` + `@lightstart/rpc` | 7 errors in Light: `web/worker-entry.ts` imports the IndexedDB adapter; `rpc/index.ts` uses `Object.entries`; two `Emitter` type mismatches; one object spread |
| A schema passed inline to `defineModel` | scriptc internal error ("union … fewer than 2 arms"). Annotating the schema `const schema: ModelSchema = { … }`, as Light's `examples/tasks-tui` does, avoids it |

**Other findings:**
- `--npm-static` must name only `@lightstart/light`, as `phone/build.sh` does. Naming `@lightstart/rpc` or `@lightstart/app` there breaks their resolution.
- The scriptc internal error deserves a report upstream, with the two-line repro: `defineModel("task", { title: T.string({ required: true }), done: T.boolean({ defaultValue: false }) })`.

**What it takes:**
1. In Light, a model-serving entry for a host that is not a browser worker, with `serveModels`' logic minus the IndexedDB import. It could be `@lightstart/app/serve` or `@lightstart/light/model/serve`, given its port, its store and its tables.
2. In Light, `@lightstart/rpc` made scriptc-clean.
3. In carlOS, the models in a shared package with schemas typed as `ModelSchema`.

## 3. A carlOS tag package

**Question.** Can carlOS ship its own tags the way `@lightstart/components` ships `lc-*`, picked up by the shell's generation with no wiring of its own?

**What ran.**
- [spikes/carlos-ui](spikes/carlos-ui): `@carlos/ui` with `"light": { "tags": "tags.json" }` and one tag, `carlos-empty` (`defineComponent`, `style: true`, `--carlos-empty-*` variables).
- It is linked into the worktree's `shell/app` and used in place of `<div class="store-empty">` in the Store's three views, with the old `.store-empty` rule deleted.

**Result:**
- **Generation.** `light build` generated `defineTag("carlos-empty", …)` in `.light/components.js` and imported `empty.css` in `.light/components.css`, with no wiring.
- **Parity.** The Store's four shots match the baseline at the phone size. The desktop shots differ only by the X tile, which left the catalogue today.
- **Caveat.** The shots show no empty state. The tag's stylesheet carries the old rule's declarations (padding 30px 0, the secondary text colour, the body type), so it matches by construction.
- **Setup needed.** The package needs `@lightstart/light` among its own dependencies to resolve its imports.

## What the spikes change in the plan

- **The data path is proven, and needs two Light changes first:** a non-browser serving entry, and rpc for scriptc. They come before any carlOS data step, through an issue and a PR on Light.
- **`jsonl` is the store.** SQLite waits for `light build` to compile the backend, or for a scriptc link flag.
- **`@carlos/ui` works as designed.** It can start at once.
