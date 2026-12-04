# CSS: `shell/app/src/styles`

## Counts

- **Size:** 37 stylesheets, 10,661 lines, 1,825 rules. The largest:

| File | Lines | Phone-size rules | Tags it styles |
|---|---:|---:|---:|
| `flat.css` | 1,510 | 0 | 45 |
| `start-compact.css` | 999 | 159 | 7 |
| `store.css` | 894 | 1 | 12 |
| `phone.css` | 662 | 12 | 3 |
| `tasks.css` | 638 | 32 | 2 |
| `compact.css` | 559 | 86 | 14 |
| `settings-compact.css` | 492 | 34 | 12 |
| `messages.css` | 436 | 24 | 2 |
| `icons-bridge.css` | 399 | 32 | 36 |
| `files-compact.css` | 376 | 56 | 14 |

- **Phone-size rules:** 535 rules start with `:where(html)[data-size="compact"]`. Most of them sit in `*-compact.css` files that style many views: `compact.css` styles 14 tags and `files-compact.css` styles 14, including the keyboard, search and Settings › Lock.
- **Long scope lists:** 77 rules list 8 or more view tags in their `:where()`: 43 in `flat.css`, 20 in `settings-compact.css`, 10 in `files-compact.css`. They are rules shared across views that no single view owns.
- **Literals:**
  - 2,000 `px` literals;
  - 220 colour literals (141 hex). The most frequent: `#fff` (97), `#000` (12), and a dozen `rgba(0, 0, 0, …)` shades.
  - Colour literals cluster in `preview.css` (30), `start-compact.css` (29), `onboarding.css` (25), `flat.css` (20) and `themes.css` (18).
  - There are 30 `!important`, nine of them in `themes.css`.
- **Dead selectors:** 4 class names are found nowhere (`allapps-button`, `t7`, `scra`, `has-shot`). 13 more may be built at run time and need a look (`dock-search`, `site-app`, `compact-group`, `terminal-tile`, ...).
- **Odd files:**
  - `icons-bridge.css` (399 lines, 36 tags) sizes and colours `lc-icon` per view;
  - `xterm.css` (285) is the terminal library's sheet;
  - `tokens.css` and `themes.css` are generated from `design/system`.

Reproduce: `wc -l shell/app/src/styles/*.css`; `grep -c 'data-size="compact"' shell/app/src/styles/*.css`; `grep -oE '[0-9]+px' shell/app/src/styles/*.css | wc -l`.

## What breaks Light's conventions

- **Stylesheets are organised by size class and history, not by tag.** A view's look is spread over `flat.css`, a `*-compact.css` and often `icons-bridge.css`. `carlos-app-files`, for example, is styled in `flat.css`, `files-compact.css` and `icons-bridge.css`. In Light, a tag's stylesheet sits beside it and holds all of its sizes.
- **Shared rules have no owner.** The 77 long-list rules style a piece that appears in many views: rows, buttons, eyebrows, empty states. That piece should be a tag with its own stylesheet.
- **Literal sizes and colours.** 2,000 `px` and 220 colours, where Light reads theme tokens (`--layout-*`, `--font-*`, `--color-*`) and a component's `--<tag>-*` variables. `#fff` on a coloured ground should come from the theme's `on-*` colours.
- **`!important` and `icons-bridge.css`.** Both are overrides of things owned elsewhere, the icon's size and colour. They belong in the owner's variables (`--lc-icon-size`, `color`).

## What Light offers

- **A stylesheet per component:** `style: true` and a `light.tags` table. A part is selected as `[part~=tag-part]`, and `--tag-*` variables carry what the theme sets.
- **Size handled inside the component:** variables set by size and container queries, as `lc-setting-row` does.
- **The `css-scoped-by-tag` and `css-theme-tokens` rules,** already on as errors in carlOS. They need two more checks: no colour literal, and no `data-size` outside a tag's own sheet.

## Target

- **Each piece's CSS moves into its own stylesheet.** The pieces go into `carlos-ui` with stylesheets of their own ([page-ui.md](page-ui.md)), and their phone sizes go inside those stylesheets. `flat.css` and the `*-compact.css` files shrink to each app view's own layout, then go.
- **Literals become tokens.** Colours come from the theme (`on-primary`, `on-surface` and the app tiles' `on-*`), and sizes from `--layout-*` and the components' variables.
- **`icons-bridge.css` goes.** Each view sets `--lc-icon-size` and the colour where it draws the icon.
- **Checks guard the result.** The dead selectors go, and a check holds the rest: no unused class, no colour literal, no `!important`.
