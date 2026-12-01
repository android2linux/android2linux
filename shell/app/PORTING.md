# Porting the shell to light

The old shell was `shell/web/` (removed at the cut-over, in git history before it): plain DOM code built with `createElement`, one `create*` function per
area. This app is the same shell written the light way. Port an area by reading its old module and
writing the same behaviour as light pieces; the old code is the specification, its comments
included.

## Where things go

| Piece | Folder | What it holds |
|---|---|---|
| Pure logic | `src/lib/<name>.js` | Data, maths, parsing, formatting: no DOM, no backend, testable under node (`test/<name>.test.js`) |
| State and behaviour | `src/controllers/<name>.js` | A `Controller` subclass (`@lightstart/light/controller/class`) holding signals and the methods that change them, default-exporting one instance |
| Data rows | `src/models/<name>.js` | A `defineModel` schema, only for rows the app keeps itself (settings). The backend's data stays the backend's: a controller calls it |
| Drawing | `src/views/<tag>.js` | A `View` subclass whose `render()` returns an `html` template and reads controller signals; it registers its tag (`View.register("carlos-…", Class)`) |
| An app | `src/views/carlos-app-<id>.js` | The view `windows` draws inside the app's window (`lib/apps.js` names the apps); more views of the app are `carlos-<id>-<part>.js` |

Examples to copy the shape of: `src/controllers/device.js` (polls the backend into signals),
`src/controllers/windows.js` (state as signals, methods, effects in `connected()` owned with
`$own`), `src/views/carlos-statusbar.js` (a view reading two controllers),
`src/views/carlos-windows.js` (lists, keys, events).

## The rules

- **The backend:** `import { backend } from "../lib/backend/index.js"`, then
  `await backend().call.<method>(...)`; the methods and their shapes are `shell/contract.ts`'s `Api`.
  Backend events: `backend().on("<name>", fn)` answers the function that stops listening; own it with
  `this.$own(...)`.
- **Other areas:** open an app with `windows.open("<id>")`; Back inside an app with
  `this.$own(windows.onBack("<id>", () => /* took it? */ true))` in the controller; an overlay that
  Back or Home closes registers a layer with `navigation.layer({ priority: LAYER.<name>, back, home })`.
- **Keep the old class names and ids.** The old stylesheets are imported as they are
  (`src/styles/*.css`), so a view renders the same elements with the same classes and the page looks
  the same. Do not edit `src/styles/`; when a class has to change, say so in your report.
- **No `innerHTML`, no `createElement` in views.** Draw with `html` templates. A tag chosen at run
  time is `element(tag)` from `@lightstart/light/html`; a list is `items.map(...)` with
  `key(id, ...)` when the order changes.
- **Icons:** `<lc-icon name="<name>"></lc-icon>`, the names are the files in `icons/` (the old
  `icon("navBack")` is `nav-back`; an app's tile glyph is `app-<name>`).
- **Light's components:** use an `lc-*` tag where it is the same control (`lc-switch`, `lc-slider`,
  `lc-button`, `lc-input`, `lc-tile-grid`, `lc-live-tile`); a view imports nothing to use one.
- **Comments:** light's lint allows JSDoc on a module header and on exported symbols, and type JSDoc
  (`@param`, `@returns`, `@type`, `@typedef`, `@import`) anywhere. No `//` comments and no prose
  JSDoc on inner functions: names carry the meaning, and what must be kept goes in the module header.
- **Types:** the app is JavaScript checked by `light typecheck` with `strict`: type every parameter
  and every signal (`/** @type {import("@lightstart/light/signals").Signal<T>} */`). No `any`.
- **Timers and listeners** are owned: `this.$own(() => clearInterval(id))`.

## Checking your work

From `shell/app/`:

```bash
npx light typecheck 2>&1 | grep -E "<your files>"     # no errors in your files
npx eslint <your files>                                # no errors
npx light check                                        # no errors naming your files
```

The dev server: `npx light serve`, then open the page with `?backend=demo&setup=skip` at a phone's
size (390 × 844) and at a desktop's, and compare it with the design's canvases in `design/mobile/`
and `design/desktop/`.
