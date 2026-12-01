# carlOS's website

trycarlos.dev: the site for carlOS, a phone OS for old Android phones, as a [light](https://lightstart.dev) app prerendered into static pages. Its hero frames the live OS, the carlOS app's own build served at os.trycarlos.dev, running on its demo backend in the visitor's tab.

## Start

```bash
pnpm install
pnpm dev
```

`pnpm dev` runs `light serve --watch` on the first free port from 3000 and reloads when a file changes.

| Script | Runs |
|---|---|
| `dev` | `light serve --watch` |
| `build` | `light build` into `.deployed/current` |
| `test` | `light test test/*.test.*`: `*.browser.test.*` in headless Chromium, the rest under node |
| `test:e2e` | builds the app, then opens the built pages in headless Chromium |
| `check` | `light check` |
| `lint` | `light lint`: eslint with the project's config |
| `typecheck` | `light typecheck`: `tsc --noEmit` over the sources, the tests and `.light/` |
| `verify` | `light verify`: check, lint, typecheck and test in order |

The browser tests need Chromium: `pnpm exec playwright install chromium`. Run `pnpm verify` before committing.

## Deploy

`scripts/deploy.sh` publishes both halves on GitHub Pages, each repository holding only built files:

| Repository | Domain | What |
|---|---|---|
| `trycarlos/trycarlos.dev` | trycarlos.dev | This site (`light build`, prerendered) |
| `trycarlos/os` | os.trycarlos.dev | The OS: the carlOS app's SPA build (`../shell/app/build.sh`) |

`scripts/deploy.sh site` or `scripts/deploy.sh os` publishes one of them. The live phone's address is the `os` argument (`?os=http://localhost:3001/` points the page at a local OS).

## Where things are

| Path | What |
|---|---|
| `src/app.js` | The app: its address, prerendering, and the `os` and `phone` arguments |
| `src/routes.js` | `/` to `site-home` |
| `src/views/site-root.js` | The header, the page and the footer |
| `src/views/site-home.js` | The landing page's sections |
| `src/views/site-phone.js` | The live phone, framing the OS |
| `src/views/site-mark.js`, `site-wordmark.js`, `src/lib/brand.js` | The mustache and the wordmark, from the identity's geometry |
| `src/styles.css` | The page's styles |
| `public/` | Fonts, the icon and the Start tour's screens |
| `test/smoke.e2e.js` | The prerendered page opens clean |

## Light

The packages are linked from a light checkout (`link:` with pnpm, `file:` with npm). A project started with `--npm` names published versions instead. [AGENTS.md](AGENTS.md) has the conventions; `@lightstart/app`'s README and the other package READMEs in the checkout are the reference.
