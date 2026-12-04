# Apps and the host: `apps/*`, `@carlos/host`, the host protocol, the theme

## Counts

- **The apps' sources:**

| App | Lines (src) | Talks to carlOS through |
|---|---:|---|
| `apps/notes` | 411 | nothing (a Light app with its own models) |
| `apps/lock-mustache` | 879 | `@carlos/host` (`whenCarlos`, `follow`) |
| `apps/lock-glance` | 829 | `@carlos/host` |
| `apps/home-mustache` | 796 | `@carlos/host` |
| `packages/carlos-host` | 130 | the page's `carlos-request`, `carlos-response` and `carlos-event` messages |

- **The host protocol:** 24 requests in the capability table (`shell/app/src/lib/host-api.js:23-48`), served in `controllers/host-api.js:360-470`. Their families are `app.*`, `system.*`, `notify`, `lock.*` (10) and `home.*` (10). A lock screen may use only `lock.*`, and a home only `home.*` (`lib/host-api.js:134`).
- **Two transports for one protocol:**
  - **Controlled frames.** A token-prefixed console line carries each request (`lib/host-scripts.js:85`), and the shell answers by `executeScript` (`controllers/host-api.js:228`).
  - **iframes in a tab.** The tab path uses `postMessage`: listeners at `views/carlos-home-frame.js:161` and `views/carlos-lock.js:228`.
  - **Duplication.** The same request handling is written in `carlos-home-frame.js`, `carlos-lock.js` and `carlos-app-site.js`.
- **Duplicated code across the OS:**
  - **Colour maths.** `mix`, `luminance`, `contrast`, `channels`, `hexOf`, `labOf`, `dimmed`, `alpha`, `distance`, `markOn` and `derive` are each in both `shell/app/src/lib/theme.js` and `design/system/tokens.mjs`, with the same bodies. `contrast` and a `luminanceOf` are also in `apps/lock-mustache/src/lib/look.js:81` and `apps/home-mustache/src/lib/look.js:120`.
  - **`lightThemeOf`.** It is in `shell/app/src/lib/theme.js:204` (the full role set) and `packages/carlos-host/index.js:79` (four colours), and the three look packages call the host's.
  - **Across the look packages:**
    - `dateText`, `fontFace`, `SELAWIK`, `WEEKDAYS` and `MONTHS` (three copies each);
    - `songAt` and `timeLeft` (two);
    - the music icons `PREVIOUS`, `NEXT`, `PAUSE` and `PLAY` (two);
    - `reduced` (two), the `LOCK` icon (two) and `COBALT` (two);
    - the dev stand-ins in `dev-carlos.js` (three).

Reproduce: `grep -n "export const \(mix\|contrast\|derive\|lightThemeOf\)" -r shell/app/src/lib design/system packages apps/*/src`.

## What breaks Light's conventions

- **A protocol of its own.** The host protocol is request, response and event messages with ids and tokens, which is `@lightstart/rpc`'s job. Its `follow(name)` (request a value, then hear its event) is `mirror`.
- **Two transports and three copies of the frame wiring.** In Light, a `Port` adapter per transport sits under one `serve`. The capability table stays carlOS's own, as a check in front of the handlers.
- **Shared code copied instead of shared.** The colour maths, the theme mapping, the date words and the music icons belong in one package that the shell, the apps and the design boards import.

## What Light offers

`@lightstart/rpc` (`serve`, `client`, `mirror`, `relay`), the theme objects `applyTheme` takes, and the components (`lc-icon` for the music glyphs).

## Target

- **`@carlos/host` becomes an rpc client.**
  - Its `follow` becomes a mirrored signal: `lock.lines`, `lock.music`, `home.apps` and the theme.
  - The shell serves one table through a `Port` per frame, for controlled frames and tab iframes alike. The per-frame token and the capability check (`refusal`) stay in front of it.
  - The three frame views share one attach helper.
- **One theme and colour module.** The colour maths and the theme mapping live once, in `carlos-ui` or `carlos-theme`, generated from or replacing `design/system/tokens.mjs`. The shell, `@carlos/host`, the apps and the boards import it.
- **One package for the apps' shared code.** The date words, the font face, `songAt`/`timeLeft` and the music icons (as `lc-icon` names) go into one place. The look packages keep only their faces.
- **One dev stand-in.** `dev-carlos.js` goes; the stand-in is `@carlos/host/dev` serving the same table.
