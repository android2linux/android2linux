# Building the shell with light's components

A survey of `@lightstart/components` (132 `lc-*` tags; `packages/components/README.md` and
`tags.json`) against the pieces the mockups need. What fits, what does not, and what an
Isolated Web App forbids.

## The pieces, mapped

| Piece | Components | Gap |
|---|---|---|
| Tab strip, horizontal | `lc-tabs .tabs=${[{ id, label, icon, badge, closable }]} reorderable` | None: a data tab draws its close button; `tab-close` `{ index, id }` (button, Delete, middle-click) never selects; a drag or Alt+arrow emits `tab-reorder` `{ from, to, fromId, toId }`, and the owner reorders its tabs |
| Tab list, vertical | `lc-tabs vertical` with the same `.tabs` | None: reorder follows Alt+ArrowUp/Down |
| Address and search field | `lc-search` (`leading`/`trailing` slots, `inline`, `autofocus`), or `lc-input` with `lc-icon` and `lc-badge` | Lock and badge composed into the slots |
| Icon buttons, toolbar | `lc-button iconOnly`, `lc-toolbar`, `lc-divider vertical` | None |
| Command palette | `lc-command-palette anchor="<id or selector>"` (`groups`, `suggestions`, `renderResult`; wraps `lc-search`) | None: with `anchor` it opens as a non-modal panel under the address field, Escape refocusing it; tab cards and apps composed beside it |
| Open-tab cards | `lc-media-card closable` (`aspect`, `scrim`, slots) or `lc-tile closable` (`selected`, `select`) | None: `close` never selects the tile |
| Dock or shelf | `lc-bottom-nav variant="dock"` with `lc-nav-item` (`dot`, `stacked`), or an `lc-tile` grid | Mobile-minded; an "open" dot is the item's dot, not a per-app state |
| Status cluster | plain `html`: `lc-icon`, `lc-badge`, `lc-kbd` in an `lc-toolbar` | No such component |
| Permission prompt | `lc-popover` with `lc-checkbox` and `lc-button` | `lc-alert-dialog` is modal and has no checkbox slot |
| Downloads panel | `lc-panel` or `lc-drawer`, rows as `lc-list-row` with `lc-progress-bar` | No download row; the bar goes under the label |
| Settings | `lc-sidebar`, `lc-sidebar-section`, `lc-nav-item`; groups `lc-card`/`lc-panel`; rows `lc-setting-row` (`label`, `description`, `icon`, the control in its slot) | None: the row labels its control and stacks it on a narrow container |
| Scrim with blur | `lc-scrim open blurred` (`--lc-scrim-blur`, `--lc-scrim-z-index`) | None: it emits `dismiss` on a click or Escape and the owner closes it |
| Key hints | `lc-kbd` | None |

## Composition

A `View` subclass's `render()` returns `html` and follows the signals it reads; a controller
(`Controller` subclass, `liveRows(this, model, () => query)`) holds the tabs, and the view maps
`rows.value`. `View.use(syncPlugin)` lets a definition view follow a controller through a
`sync:` prop instead. (`packages/light/README.md`, `controller/README.md`, `model/README.md`.)

## Theme

`applyTheme` flattens groups to CSS variables that the components read; the mockups' tokens
(`tokens.css`) map onto them:

| tokens.css | light |
|---|---|
| `--bg` | `--canvas-background` |
| `--surface`, `--raised` | `--color-surface`, `--color-surface-light` |
| `--overlay` | `--canvas-backdrop` |
| `--line`, `--line-strong` | `--border-color` (the stronger one per component, `lc.*`) |
| `--text`, `--muted`, `--faint` | `--text-color`, `--text-muted`, `--text-secondary` |
| `--accent`, `--accent-soft` | `--color-primary`, `--color-primary-light` (soft: `color-mix()`) |
| `--secure` | `--color-success` |
| `--radius`, `--radius-small` | `--radius-box`, `--radius-field` |
| `--shadow` | `--shadow-box` |
| `--font`, `--mono` | `--font-family-base`, `--font-mono` |

`defineApp({ scheme: "dark" })` pins the scheme.

## Inside an Isolated Web App

- Trusted Types: light's renderer assigns `innerHTML` (`packages/light/dom/host.js:50`, `:287`)
  and makes no policy; the page installs an identity `default` policy before light loads
  (verified earlier). `unsafeHTML` (the page sections, `lc-markdown`) is the one raw sink: not
  needed by the shell.
- Icons: an app's icons are CSS masks in its generated `.light/icons.css`, from `@iconify-json/<set>`
  and its own `icons/<name>.svg`; nothing is fetched unless a page calls
  `configureIcons({ load: iconify() })` itself.
- Fonts: a theme with `font.google` injects a Google Fonts link; the shell's theme names no
  Google font.
- `lc-image` fetches and inlines its `src`; `lc-link-preview` and `lc-comment` show external
  images (`img-src https:` allows them).
