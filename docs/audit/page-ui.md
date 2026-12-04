# Page UI: views, `attach/`, repeated pieces

## Counts

- **Views:** 65 files, 8,249 lines.
  - The 10 largest: `carlos-app-browser` (625), `carlos-app-phone` (432), `carlos-app-tasks` (420), `carlos-keyboard` (375), `carlos-app-photos` (346), `carlos-app-files` (319), `carlos-lock` (297), `carlos-app-music` (269), `carlos-app-site` (257), `carlos-onboarding` (231).
- **Props:** 12 views declare them: the 8 tiles, `carlos-app-mark`, `carlos-lock-pin`, `carlos-preview` and `carlos-store-tile`. No view uses `$emit` or `$on`.
- **DOM by hand:**
  - 64 literal `addEventListener` calls in views and `attach/`, and 32 `querySelector(All)` calls in views;
  - 23 `this.$(` calls;
  - 0 Light mixins.
- **Gestures by hand:** pointerdown, move, up and cancel are written out in 8 places: the navigation bar, the keyboard, the status bar, quick settings, photos, onboarding, the switcher and the window drag.
  - Examples: `carlos-navbar.js:27`, `carlos-keyboard.js:31`, `carlos-app-photos.js:87`.
  - Long-press is also by hand, with touchstart and touchend: `carlos-app-music.js:60`, `carlos-app-phone.js:363`.
- **Document-level keydown in views:** `carlos-desktop-start.js:54`, `carlos-powersheet.js:27`, `carlos-quick.js:83`, `carlos-app-settings.js:14`, `carlos-app-files.js:35`. Each handles its own Escape, outside `navigation.layer`.
- **Components:** `lc-icon` is used 146 times. Every other `lc-*` (`lc-segmented`, `lc-setting-row`, `lc-switch`, `lc-slider`, `lc-button`, `lc-tile-grid`) is used only in Settings and Start.
- **Repeated pieces, by class name:**
  - "row" appears in 27 views, "bar" in 14, "btn" in 13, "empty" in 12;
  - "sheet" in 8 and "field" in 8;
  - "pivot" in 7 (Browser, Files, Messages, Music, Phone, Store, Tasks).

  Each is drawn and styled again in every view that has it: `store-btn`, `settings-btn`, the app sheets, `store-empty`, the apps' own empty states.
- **Duplicated views:** `carlos-preview` and `carlos-settings-preview` share 12 class names (`cover`, `ctl`, `pbar`, `greet`, `huge`, `items`, ...). They are two copies of one preview.

Reproduce: the tables in this round's inventory. They can be regenerated with `grep -c addEventListener shell/app/src/views/*.js`, `grep -l "View.props(" shell/app/src/views/*.js`, and a scan of `class="..."` per view.

## What breaks Light's conventions

- **Views as whole screens with no parts.** An app view such as `carlos-app-tasks` (420 lines) holds every sheet, row, field and empty state inline. A child that could take props and `$emit` is a template function or inline markup instead.
- **Gestures without Light's mixins.** `withPointerDrag`, `withSwipeThreshold`, `withEscapeKey`, `withOverlay` and `withClickOutside` exist in `@lightstart/components/mixins`. carlOS re-implements each one.
- **Overlays without Light's overlay stack.** Sheets, the power sheet, quick settings and the keyboard each manage their own Escape, scrim and focus, where `lc-bottom-sheet`, `lc-modal` and the `overlays` stack would.
- **`attach/` holds view helpers that are mixins.** `switcher.js` (331 lines) and `motion.js` (343) are attached to one or two views. `backdrop.js` serves two views and `frame.js` serves five, which makes them the mixin candidates.

## What Light offers

- `View.props` and `T`, `$emit`, `$on`, `$own`, `$`.
- The components' mixins.
- `lc-bottom-sheet`, `lc-modal`, `lc-alert-dialog`, `lc-list-row`, `lc-input`, `lc-textarea`, `lc-tabs`, `lc-segmented`, `lc-button`, `lc-empty` and the rest.
- A package's own tags through a `light.tags` table, each with its stylesheet. This is how `@lightstart/components` ships.

## Target

- **`packages/carlos-ui`:** carlOS's tags, each built with `defineComponent`, a stylesheet, parts and `--carlos-<tag>-*` variables.
  - **First candidates, from the counts:**
    - `carlos-list-row` (27 views have rows);
    - `carlos-sheet` (8), or an `lc-bottom-sheet` dressed by the theme;
    - `carlos-pivots` (7);
    - `carlos-command-bar` (the app bars);
    - `carlos-empty` (12);
    - `carlos-field` (8);
    - `carlos-app-mark` and `carlos-tile` (Start, the Store, search);
    - `carlos-nav-bar`, `carlos-status-bar` and `carlos-keyboard`.
  - **`lc-*` first.** A piece Light has is used as `lc-*` with a theme block, and Light is extended where it falls short, as round one did for Settings.
- **App views become composition.** Each app view becomes a page of parts with props. The biggest are split first: Browser, Phone, Tasks, Keyboard, Photos.
- **Light's mixins replace the hand-made gestures.** Escape goes through `navigation.layer`, or Light's `withEscapeKey` and overlays.
- **One preview.** `carlos-preview` and `carlos-settings-preview` become one view.
