# carlOS: the architecture

How the shell, the backend, the apps and the system fit together, what is there today
(2026-12-02) and the shape they grow into. `PLAN.md` is what was built and why, `ROADMAP.md`
the next features; this is where they land. A draft, to be argued with.

## Contents

- [In one picture](#in-one-picture)
- [Today](#today)
- [The shape to grow into](#the-shape-to-grow-into)
  1. [One app record](#1-one-app-record)
  2. [The page: a shell apps plug into](#2-the-page-a-shell-apps-plug-into)
  3. [What an app may ask: the host API](#3-what-an-app-may-ask-the-host-api)
  4. [The backend: services on one host](#4-the-backend-services-on-one-host)
  5. [Installing, versions, updates](#5-installing-versions-updates)
  6. [The system: one artefact each](#6-the-system-one-artefact-each)
  - [What moves into Light](#what-moves-into-light)
- [The order](#the-order)
- [Decisions taken here](#decisions-taken-here)

## In one picture

```
                 the catalogue (apps/, published)        the Workshop (made apps)
                            │  App records, versions, bundles  │
                            ▼                                  ▼
┌─ the page (shell/app, one Light app, an IWA) ───────────────────────────────────────┐
│  slots: apps · tiles · settingsPages · searchProviders · hubSources                  │
│  controllers: apps (one list: shell apps + installed) · system (signals) · windows   │
│  ┌ shell app ┐ ┌ shell app ┐ ┌ site / PWA ───────────┐ ┌ Light app ────────────────┐ │
│  │ Light view│ │ Light view│ │ <controlledframe>      │ │ <controlledframe>         │ │
│  │ (Files…)  │ │ (Music…)  │ │ partition persist:app-x│ │ its own origin + partition│ │
│  └───────────┘ └───────────┘ │ web permissions only   │ │ host API: can/request/on  │ │
│                              └────────────────────────┘ └───────────────────────────┘ │
│  the page is the broker: grants checked here, then one call to the backend           │
└──────────────────────────────── Light's desktop bridge over CDP ─────────────────────┘
                                                │
┌─ the backend (shell/, one static binary) ──────▼────────────────────────────────────┐
│  host: dispatch generated from the services · run() · jsonFile() · platform facts    │
│        loopback server (the page, per-app origins, keyed streams) · root requests    │
│  services: files · music · photos · camera · contacts · messages · calls · tasks ·   │
│            network · devices · session · settings · security · store · terminal · … │
└──────────────────────────────────────────────────────────────────────────────────────┘
                                                │
       NixOS sealed image (systemd) ────────────┴──────────── Alpine / postmarketOS (apk)
```

## Today

The surveys behind this section are of `shell/`, `shell/app/`, `apps/`, `nixos/`, `packaging/`,
`phone/` and Light itself; the file references are the evidence.

### Four kinds of app, four records, and more lists

An app is one of: a shell app (a Light view inside the page: Files, Music, Settings), a site
pinned on Start, a PWA, or a made app (a Light app the Workshop writes, designed, not built). Each
is described by a different record, and none of the records carries a kind, a version, the layouts
it suits or what it asks for:

| Record | Where | Fields |
|---|---|---|
| `AppEntry` | `shell/app/src/lib/apps.js:7-32` | id, name, icon, window size, bare, titleClass, maximized |
| `CatalogEntry` | `shell/app/src/lib/catalog.js:8-35` | name, bg, mark, glyph, text, ink, url, app, start |
| `app.json` | `apps/<id>/app.json`, documented in `apps/README.md:34-51` | id, name, description, url, color, extension (a folder), categories, status, tested (objects), notes |
| `StoreApp` | `shell/contract.ts:548-559`, from `apps/catalogue.json` | the same, flattened lossily by `apps/catalogue.py:19-30` (extension a boolean, tested a date) |
| `InstalledApp` | `shell/contract.ts:567-576` | id, name, url, iconUrl, color, start, notifications, addedAt |

Settings and Terminal appear in both `APPS` and `APPS_AND_SITES`. Beside the records, three
hard-coded lists repeat the same sites in three shapes: the browser's new tab (`PINNED`,
`carlos-app-browser.js:38-43`), the desktop Start's "Pinned sites" (`carlos-desktop-start.js:145-188`)
and Start's doors (`lib/home.js:19-25`). Start, All apps, Search, the taskbar and the switcher
each build their own list from these. There is no one answer to "which apps does this machine
have".

### The backend: one flat contract, wired by hand

`shell/contract.ts` is one `Api` interface of 102 methods, grouped by comments only; `restart` is
declared twice (lines 128 and 192) and registered twice in `backend.ts` (197 and 225, the second
winning). `backend.ts` constructs every module and writes one `app.handle(...)` line per method,
coercing arguments with `text(list, 0)`, `num(list, 1)` (`backend.ts:103-236`). A module is a
class with injected paths here, a plain function there (`power.ts`, `modem.ts`, `session.ts`);
nothing declares what a module offers, needs or owns. A method missing from the map fails at call
time with `no method`.

The same helpers are written again in each module: the spawn-with-timeout runner in about twelve
files, the validation helpers (`recordOf`, `textOf`, `parseJson`) in seven, the atomic
write-then-rename of a JSON file in ten. Platform differences are probed inline as fallbacks:
`systemctl` then `loginctl`, `busctl` then `dbus-send`, `wpctl` then `pactl`, `networkctl` then
`nmcli` then `ip`. State lives in two homes: `--home` is `/var/lib/carlos/home` on the image, but
the Store and Me use `homedir()` (`backend.ts:67, 87-89`).

The bridge admits every method to the one trusted page context (`app.ts:1139-1148`); there is no
notion of a capability, a caller or a version.

### The page: wired by convention, none of Light's composition

The page is a Light app and keeps the controller boundary (no view reaches the backend), but it
uses none of what Light has for composition: no `defineSlot`, no `defineExtension`, no `sync:`
prop anywhere. An app is found by the tag convention `carlos-app-<id>`
(`lib/apps.js:45`, `carlos-windows.js:103`); the Settings app chooses a page with an if-chain
(`carlos-app-settings.js:19-27`) over a 913-line controller that loads, summarises and validates
every page. Adding a shell app touches `apps.js`, a view, a controller, an icon, the desktop
Start's hand-built groups, `home.js` for a tile, the contract, the demo handlers and the demo data.

System state is read by several controllers with their own timers (`device`, `quick`, `clock`,
`power`, `weather`, which fetches Open-Meteo outside the contract). The Store's five contract
methods and the `installed` event have no caller on the page and no demo handler: the demo's
parity with the contract is type-level only.

### Installed apps are metadata; nothing has a version

`installApp` writes a record to `installed.json` (`store.ts:440-455`); nothing is installed as
files, every tab and site shares one `persist:web` partition (`carlos-app-browser.js:295`), and
uninstall clears data by origin. A site opens as a browser tab, which the design contradicts: "an
installed app is an app, not a tab" (`design/mobile/BOARDS.md:104`). The adapter that lays
WhatsApp out for a phone is a Manifest V3 extension for a Phosh-era installer (`apps/install`);
the shell already injects a content script per frame (`carlos-app-browser.js:478-490`), so the
same adapter can run there once CSS and `document-idle` are added. No app has a version, a
publisher, a declared permission or an update path; the backend and the page have no version
either (`IMAGE_VERSION` exists on NixOS only).

### Two systems that drift

The session bootstrap exists three times (`nixos/session.nix`, `phone/session.sh`, the apk
`carlos-session`), Chromium's flags in three places, its managed policies on NixOS only. The root
runner that Updates and Security depend on (`nixos/updates.nix`, requests as files under
`/var/lib/carlos/requests`) has no equivalent on apk, so those two Settings pages have nowhere to
go on the phone. Networking is systemd-networkd on one side and NetworkManager on the other; the
backend carries code for both and finds out which at run time.

## The shape to grow into

Six pieces, each small, each the one place its concern lives. Nothing here needs a rewrite: the
page stays one Light app, the backend one binary, the contract one set of types; what changes is
how they are composed.

### 1. One app record

Every app, whatever its kind, is one `App`; the catalogue lists them, the shell ships its own as
them, the Store installs them, Start draws them. In `shell/contract.ts` (the types both sides
share), replacing `AppEntry`, `CatalogEntry`, `StoreApp` and `InstalledApp`:

```ts
interface App {
  id: string;                                   // [a-z0-9-]{1,40}
  kind: "shell" | "site" | "pwa" | "light";
  name: string;
  description: string;
  icon: { name?: string; url?: string; file?: string; text?: string; ink?: boolean };
  color: string;                                // #rrggbb: the tile, and the bars (GUIDELINES)
  categories: string[];
  layouts: ("phone" | "desktop")[];
  /** site, pwa: the URL. light: the bundle's index. shell: "" (the view is carlos-app-<id>). */
  entry: string;
  window?: { width: number; height: number; bare?: boolean };   // a desktop's window, today's AppEntry
  adapter?: { css?: string; js?: string; runAt?: "document-idle" | "document-start" };   // a site's phone layout
  /** What it asks carlOS for: "files:own", "files:pictures", "contacts:read", "tasks", "location",
   *  "notifications", "system:battery", ... A site or PWA lists only web permissions. */
  uses: string[];
  /** shell: the shell's version; site: ""; pwa: its manifest's, or ""; light: the bundle's. */
  version: string;
  source: "shell" | "catalogue" | "site" | "made";
  tested?: { date: string; device: string; os: string }[];
}

interface Installed extends App {
  granted: string[];                            // of `uses`, what the person allowed at install
  start: boolean;                               // a tile on Start
  notifications: boolean;
  addedAt: number;
  updatedAt: number;
}

interface Catalogue { apps: App[]; fetchedAt: number; offline: boolean }
```

`apps/<id>/app.json` is written in this shape, so the catalogue generator flattens nothing. The
shell's own apps are `App` records too (`kind: "shell"`), filled into the page's `apps` slot by
each app's extension (next section). The sites Start shows today become `Installed` records with
`source: "site"`, seeded once on a fresh machine (and in the demo), so the tiles stay and the Store's
Installed page shows them. The `installed` event carries `Installed[]`; `installedApps()`,
`installApp(app, granted)`, `uninstallApp(id)`, `setAppGrants(id, granted)` are the backend's
methods for it.

### 2. The page: a shell apps plug into

Light's slots and extensions are made for exactly this (`@lightstart/app`'s `defineSlot`,
`defineExtension`, `src/extensions/<name>.js`, found by the generation). The page defines its
open places once, in `src/slots.js`:

| Slot | Item | Who fills it | Who draws it |
|---|---|---|---|
| `apps` | `App` (kind shell) | each shell app's extension | the `apps` controller's list |
| `tiles` | `{ kind, cols, steps, priority, view }` | the apps that have a Start tile (hub, today, player, person, runs) | `carlos-start` |
| `settingsPages` | `{ id, name, icon, tint, caption, view, load, summary }` | Settings' pages, one extension each or one file each | `carlos-app-settings` |
| `searchProviders` | `{ id, search(text) → rows }` | Tasks (add from text), the Store, the Browser (go to, search the web) | `carlos-search` |
| `hubSources` | `{ id, rows }` | Messages, sites with notifications | `carlos-tile-hub` |

A shell app is `src/extensions/<id>.js`:

```js
export default defineExtension({
  name: "music",
  fills: [apps.entry({ id: "music", kind: "shell", name: "Music", icon: { name: "music" }, color: "…",
                       layouts: ["phone", "desktop"], window: { width: 1060, height: 760 }, uses: ["files:music"], … }),
         tiles.entry({ kind: "player", cols: 4, steps: 1, priority: 7 })],
  controllers: [music],
});
```

Its views stay in `src/views/` (Light's rule: the file name is the tag, the generation finds it);
`carlos-windows` keeps drawing `carlos-app-<id>`. Adding a shell app becomes: one extension file,
its views and controller, its icon. The desktop Start's groups and `home.js` read the records.

One `apps` controller owns the list: the `apps` slot's items plus `installedApps()` kept fresh by
the `installed` event. `apps.all`, `apps.onStart`, `apps.byId(id)` are what Start, All apps,
Search, the taskbar, the switcher and the Store's Installed page read; `apps.open(id)` dispatches
by kind: a shell app opens its view in a window; a site or a PWA opens a window holding a
`<controlledframe partition="persist:app-<id>">` with its adapter as a content script and no
address bar; a Light app opens a window holding a frame on its own origin (section 5). The Browser
stays the app for the open web; it stops being where installed sites live.

One `system` controller owns the machine's signals: `battery`, `cell`, `network`, `online`,
`brightness`, `volume`, `screen`, `now`, each a signal with one timer or one event behind it, where
`device`, `quick`, `clock` and `power` poll today. Views read them as they do now; a Light app in
a frame receives them mirrored over the host API (next section). Weather moves behind the
backend, so the page makes no request of its own.

The page keeps the PORTING rules; this adds three: an app lives in its extension, a place several
apps fill is a slot, and a list the user sees of apps comes from `apps`, never from a literal.

### 3. What an app may ask: the host API

Web content never reaches the backend (PLAN's rule), so an app in a frame talks to the page, and
the page is the broker: it knows the app's `granted` list, checks it, and makes one backend call.
The page-side shape is the one `@lightstart/mobile/page` already gives a page asking its host
(`packages/mobile/page.ts:109-117`), reused rather than invented:

```ts
carlos.present                       // true inside carlOS
await carlos.ready                   // → { capabilities: string[] }, what this app was granted
carlos.can("contacts:read")          // boolean
await carlos.request("files.list", ["Pictures"])
carlos.on("system.battery", (battery) => …)   // a mirrored signal, one-way
```

Three tiers of app, three sets of capabilities:

- A **shell app** has everything: it calls the backend directly, as today.
- A **Light app** has what its record `uses` and the person granted at install (the Install sheet's
  switches grow from three to what the app asks). Its capabilities name backend services and
  scopes: `files:own` (its own folder), `files:pictures`, `contacts:read`, `tasks`, `location`,
  `notifications`, `system:*`. A request it was not granted is refused with a plain reason.
- A **site or PWA** has only the web's permissions (camera, microphone, geolocation,
  notifications). The shell answers each prompt per origin over CDP (`Browser.setPermission`) from
  the record's grants, and remembers the answer there; today everything is denied silently
  (`app.ts:702-718`).

The channel is `@lightstart/rpc` (`serve` on the page, `client` in the app, `mirror` for the
signals), over a `Port` adapter for a controlled frame; a small client script the shell injects
with `addContentScripts` sets the global the app's `carlos` probes, as the mobile shell sets
`__lightMobile`. Which transport the frame allows (`contentWindow.postMessage`, or a content
script relaying as the shortcuts do today) is the first spike of phase 4.

### 4. The backend: services on one host

A backend module becomes a **service**: one file that declares what it offers, needs and owns, in
the way `defineExtension` declares a page extension and `defineServerContribution` a server's
(`packages/api/server/contribution.ts:17-27`). The host composes them; nothing is wired by hand.

```ts
export default defineService({
  name: "music",
  /** Platform facts it needs; without them every method answers present: false, from one place. */
  needs: { tools: ["gst-discoverer-1.0", "gst-launch-1.0"], paths: ["home", "cache"] },
  methods: {
    library: { args: [], run: () => library() },
    covers:  { args: [T.array(T.string())], run: (ids) => covers(ids) },
    stream:  { args: [T.string()], run: (id) => streamUrl(id) },
  },
  events: { nowPlaying: T.object({ … }) },
  /** Routes on the loopback server; the host mounts them and keys each with a per-run token. */
  serves: [{ path: "/music/:id", keyed: true, handler: serveTrack }],
  /** Requests to the root runner this service may file. */
  privileged: [],
  state: { files: ["music-covers"] },
});
```

What this buys, and what it removes:

- **Dispatch is generated.** The host registers `music.library` for every method, validates the
  arguments against their `T` schemas (Light's types), and answers a shaped error. The hundred-odd
  `app.handle` lines (97 in `backend.ts`, 6 in `app.ts`) and the per-module `recordOf`/`textOf`
  helpers go; a method cannot be registered twice or forgotten.
- **The contract is checked, not trusted.** `contract.ts` stays the one written surface the page
  reads, with today's method names. A parity test holds three lists equal: the methods the
  services register, the methods `Api` declares, and the methods the demo backend answers. The
  events too. That closes today's silent gaps (a duplicate `restart`, the demo without the Store).
- **Shared plumbing lives once**, in `shell/host/`: `run(cmd, args, { timeout, stdin })`, which
  never rejects and never puts a secret on a command line; `jsonFile(path)` with the atomic write
  and a schema; `platform`, the facts read once at start (init: systemd or OpenRC; logind:
  systemd or elogind; network: networkd or NetworkManager; audio: PipeWire, PulseAudio or none;
  modem: yes or no; root runner: yes or no; the tools present; the paths: state, cache, home,
  profile). The `systemctl`-then-`loginctl` probes become one lookup. The two homes become one
  `paths.state`.
- **Privilege has one protocol.** The root runner (`carlos.requests`) becomes a service of its own
  with a typed request and a typed report; a service that files requests says so in `privileged`,
  and the host refuses the method where the runner is absent, so Security and Updates say "not on
  this system" rather than writing into a directory that does not exist.
- **The loopback server has one shape.** Per-service routes with tokens, the page's files, and the
  per-app origins of section 5, all mounted by the host.

The services keep their tests; moving a module behind `defineService` changes no behaviour and no
method name, so the page does not notice.

Under scriptc a service is built from small classes (`Method` holding its function in a field,
`Service` holding methods), as Light's desktop host holds its `Route`s: a `Map` of constructors
and `JSON.stringify` of an instance do not compile natively. Arguments are checked against a
kind each (`string`, `number`, `boolean`, `strings`, `value`) rather than Light's `T` schemas,
which are not proven native.

### 5. Installing, versions, updates

**A Light app bundle** is `light build`'s output plus `app.json` (the record with its version) and
`SHA256SUMS`, as one `carlos-app` tarball. Installing unpacks it to
`<state>/apps/<id>/<version>/` and points `<state>/apps/<id>/current` at it, the same layout
Light's own `.deployed/builds/<id>` and `current` use, so the previous version stays for a
rollback as the OS's A/B slots do. The backend's loopback server serves `current` at an origin of
its own, `http://<id>.apps.localhost:8471/` (Chromium resolves `*.localhost` to loopback without
DNS; to confirm in the spike), so each app has its own storage and cookies, and
`partition="persist:app-<id>"` keeps them apart in the frame too. Uninstall removes the folder and
the partition's data: exactly the app's, nothing else's.

**A site or PWA** installs as its record; its data is its partition. **A shell app** versions with
the shell. **A made app** is a Light app bundle the Workshop builds; its versions are the host
folder's git history (ROADMAP §5), and Undo installs the previous bundle.

**The catalogue** is `apps/catalogue.json`, generated from `apps/<id>/app.json`, every record in the
one shape with its version, and for a Light app the bundle's URL and hash. It is published beside
the packages at `packages.trycarlos.dev` and signed with the same key `scripts/build-packages`
already signs the apk index with, so an install verifies what it fetched. The Store compares the
installed versions with the catalogue's and offers Update per app: a bundle swap for a Light app,
a record refresh for a PWA (its service worker updates itself), nothing for a site. A submission
is a pull request adding `apps/<id>/`, as the design's "put it in the store" says
(`design/mobile/BOARDS.md:114`).

### 6. The system: one artefact each

The same principle, lower down: one artefact, declared rather than probed.

- **One session.** The steps that are the same on both systems (sway's config, the power key,
  touch, the inhibit, the backend's flags) move into one script both deployments install, or into
  the backend itself, which already knows its flags; `nixos/session.nix` and the apk's
  `carlos-session` call it. Chromium's policies ship with both.
- **A root runner on apk too.** The same `carlos-requests` script and request directory, started by
  a systemd path unit on postmarketOS and an OpenRC service on Alpine, so Updates (as `apk upgrade`
  there) and Security have a place to go, and `platform.rootRunner` is true on both.
- **Versions everywhere.** The backend and the page carry a version (`carlos-shell --version`, the
  build id); About shows the system's (`IMAGE_VERSION`, or the apk's `pkgver`), the shell's, and
  each app's; the contract has a version the page checks at `ready`.

### What moves into Light

PLAN already planned to move the Chromium host into Light once carlOS had shaped it; the same
holds for these, each its own scoped package per Light's rule, after a first life in `shell/host/`:

| Piece | Where it belongs | Why Light has none |
|---|---|---|
| `defineService` and the host that composes services into a desktop bridge (generated dispatch, `T`-validated arguments, namespaced events, keyed loopback routes) | `@lightstart/host` (backend side) | the desktop host is `handle(name, fn)` by hand (`native/desktop/host.js:111`); `light.server` contributions compose models and endpoints but not events or privileges |
| The page-side client `present`, `ready`, `can`, `request`, `on` | `@lightstart/host/page`, from `@lightstart/mobile/page`'s shape | the shape exists for the mobile shell only |
| A `Port` over a controlled frame | `@lightstart/rpc` | ports exist for workers and `MessagePort`s |
| A `build.json` in each build folder (id, time, files, hashes) | `@lightstart/build` | a build is a folder name; nothing names its contents |

Not needed: loading an extension into a running Light app. Light's generation is static by design
(`packages/app/node/generate.ts:280-317`), and a frame gives a runtime app its isolation, storage
and versions for free.

## The order

Where it stands (2026-12-02): phases 1 to 3 are done; of phase 4, installed sites as apps (their
own window and partition, the adapter injected), the Store and Search are done, and per-site
permissions wait for a check on the phone, as do downloads in an app's partition and host blocking
for installed sites (it runs in the Browser's frames only). Phases 5 to 7 are not started.

Each step ends tested (`pnpm test`, `pnpm typecheck`, `pnpm check`), measured where it claims to
save something (`@lightstart/perf` on the page, `measurements.md`), checked on the phone and
committed small. The order puts the foundations under what ROADMAP wants next (the Store, the
Workshop) rather than building those on today's lists.

1. **The record and the contract.** `App`, `Installed`, `Catalogue` in `shell/contract.ts`;
   `apps/<id>/app.json` and the generator in the one shape; the Store's methods take them. Types
   only, plus the catalogue: a day.
2. **The backend's foundations.** `shell/host/`: `run`, `jsonFile`, `platform`, `defineService` and
   the composing host. Move the services one at a time behind it, behaviour unchanged, tests
   unchanged, method names unchanged; drop the duplicate `restart`; one `paths.state`. The parity
   test between the services, `contract.ts` and the demo.
3. **The page on slots.** `src/slots.js`, the `apps` and `system` controllers, each shell app as an
   extension, Settings' pages as a slot, Start, All apps, Search, the taskbar and the switcher
   reading `apps`. Perf before and after.
4. **Apps as records.** Installed sites as records on Start; a site app in its own window and
   partition with its adapter as a content script (WhatsApp first, on the phone); the Store app
   from its boards (discover, app page, install sheet, installed) over `installedApps`; Search finds
   store apps; per-origin web permissions answered from the record.
5. **Light apps at runtime.** The spikes first: the frame's channel and the `*.localhost` origin.
   Then the bundle, install, serve, uninstall; the host API with capabilities; one Light app built
   by hand (Runs, which the Workshop was to make first) installed from a bundle. Then the Workshop
   builds bundles and installs them: it only needs those three verbs.
6. **Versions and updates.** Versions on the backend and the page; the catalogue signed and
   published beside the packages; Update per app in the Store; the previous version kept.
7. **The system.** One session artefact, the root runner on apk, versions in About. These can run
   beside 3 to 6, in the system's own commits.

## Decisions taken here

Judgement calls this document makes, to confirm or overturn:

- **A runtime app runs in a frame, not as code inside the shell.** Isolation, its own storage, a
  version to roll back and a clean uninstall come free; the shell's IWA CSP stays strict; Light's
  static generation stays as it is. The cost is a channel to design (phase 5's spike) and a frame
  per open app.
- **An installed site leaves the browser and gets its own partition.** Uninstall then removes
  exactly its data, and the Store's Installed page can say what each app got. The design's line
  "the browser's logins" (`BOARDS.md:104`) goes the other way: a site installed from the browser
  would ask to sign in once more. The design line is worth revisiting.
- **Backend method names stay as they are** (decided 2026-12-02). Namespacing them
  (`call.music.library()`) would touch every controller while the page is being redesigned; the
  host refuses a name registered twice, which is the clash namespacing would have prevented.
- **No migrations, no aliases, no release notes for these changes.** carlOS is in development on
  one phone that is updated as a whole; an old record that no longer validates is dropped.
- **The page's half of this (section 2, phase 3) belongs to whoever redesigns the page**, since it
  restructures the same files: slots, the `apps` and `system` controllers, apps as extensions.
- **Capabilities are named by service and scope** (`files:pictures`), granted at install and
  changeable in the Store's Installed page, and the page brokers them. Finer grants (a folder, a
  contact) can come later inside the same names.
- **The catalogue stays a folder of `app.json` files in this repository**, published as one JSON,
  rather than a separate `carlos-store` repository now; moving it later is a path change.
