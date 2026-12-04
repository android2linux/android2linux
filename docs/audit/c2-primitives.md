# C2 primitives: the eight repeated pieces

Read-only inventory, 2026-12-04. Paths are from the repository root; Light is the checkout beside it
(`light/packages/components`). Line numbers are the current working tree.

Rule counts below count a selector once when it mentions the piece's classes (split on `{`; a grouped
selector counts once), and the compact share counts those whose selector contains
`data-size="compact"`.

---

## 1. The empty state

### Occurrences

| View | file:line | classes |
|---|---|---|
| Browser | `shell/app/src/views/carlos-app-browser.js:348` (also 364) | `dl-empty` |
| Files | `shell/app/src/views/carlos-app-files.js:301` | `files-empty` |
| Messages | `shell/app/src/views/carlos-app-messages.js:63` (also 66, 70, 84) | `messages-empty` |
| Music | `shell/app/src/views/carlos-app-music.js:225` | `music-empty` |
| Phone | `shell/app/src/views/carlos-app-phone.js:88` (also 96) | `phone-empty` |
| Photos | `shell/app/src/views/carlos-app-photos.js:321` | `photos-empty` |
| Tasks | `shell/app/src/views/carlos-app-tasks.js:214` (also 221, 227, 309) | `tasks-empty` |
| Quick settings | `shell/app/src/views/carlos-quick.js:220` | `qs-empty` |
| Store › Categories | `shell/app/src/views/carlos-store-categories.js:15` (also 29) | `store-empty` |
| Store › Discover | `shell/app/src/views/carlos-store-discover.js:34` (also 39, 40) | `store-empty` |
| Store › Installed | `shell/app/src/views/carlos-store-installed.js:50` | `store-empty` |
| Settings pages | `carlos-settings-display.js:90`, `carlos-settings-network.js:49,74`, `carlos-settings-sound.js:14`, `carlos-settings-updates.js:19` | `settings-note` (a dim caption, not the app empty) |
| Onboarding | `shell/app/src/views/carlos-onboarding.js:203` | `onboarding-note` |
| Start › Messages tile | `shell/app/src/views/carlos-tile-hub.js:60` | `hubmsg empty` (a message inside a live tile, not an empty state) |

`switcher.css:80` styles `.switcher-empty`, but no view draws it.

### CSS

| File | Rules (compact) |
|---|---:|
| `shell/app/src/styles/tasks.css` | 2 (1) |
| `shell/app/src/styles/messages.css` | 2 (1) |
| `shell/app/src/styles/files-compact.css` | 2 (1) |
| `shell/app/src/styles/phone.css` | 1 |
| `shell/app/src/styles/photos.css` | 1 |
| `shell/app/src/styles/store.css` | 1 |
| `shell/app/src/styles/flat.css` | 1 |
| `shell/app/src/styles/browser-compact.css` | 1 (1) |
| `shell/app/src/styles/quicksettings.css` | 1 |
| **Total** | **12 (4 compact)** |

`settings-note` adds 1 rule in `flat.css:1452`; `onboarding-note` 2 rules in `onboarding.css:93,286`.

### Variation

One left-aligned line of text, sometimes carrying a loading message or an error
(`carlos-app-messages.js:63`, `carlos-store-discover.js:39`). Padding is 12, 16, 18 or 30 px
(`flat.css:986`, `tasks.css:321`, `phone.css:159`, `store.css:140`); compact turns it into
`padding: … var(--layout-margin)` (`tasks.css:618`, `messages.css:393`, `files-compact.css:191`).
Font is `--font-label` for the app lists and `--font-body` for Phone/Photos/Store; colour is always
`--text-secondary`. There is no icon, title or action.

### Light's tag

`lc-empty-state` (`light/packages/components/feedback/empty-state.js`, tag declared line 34; not
`lc-empty`). Props `icon`, `title`, `description`, `size` (`sm|md|lg`); parts `root`, `icon`,
`title`, `description`, `actions`; default slot for an action. Variables in
`feedback/empty-state.css`: `--lc-empty-state-gap`, `-padding`, `-color`, `-background`, `-border`,
`-border-radius`, `-shadow`, `-icon-color`, `-title-size`, `-title-font-weight`, `-desc-size`.
`root` hard-codes `align-items: center; text-align: center` (lines 5–14), and `description`
hard-codes `opacity: 0.65`, `max-width: 32ch`, `line-height: 1.5` (lines 31–36).

### Recommendation

`lc-empty-state` dressed by the theme, with `description` only (or `title` for the longer texts).
The theme sets `--lc-empty-state-padding`, `-color`, `-desc-size`, and `-gap: 0`. It cannot match
the shell exactly today because the shell is left-aligned and unconstrained: Light must gain
`--lc-empty-state-align` (or `--lc-empty-state-text-align`), `--lc-empty-state-desc-opacity`,
`--lc-empty-state-desc-max-width` and `--lc-empty-state-desc-line-height`. Without those, a
`carlos-empty` (props `text`, `loading`, `size`) is the fallback.

---

## 2. The list row

### Occurrences

| View | file:line | classes |
|---|---|---|
| Browser | `carlos-app-browser.js:324` (download row), `:382` (more menu) | `dl .k .n .m`, `more-row` |
| Files | `carlos-app-files.js:102` (grid row), `:116`, `:117` | `row`, `row-name`, `row-sub` |
| Messages | `carlos-app-messages.js:17` (also 39) | `messages-thread`, `messages-thread-*` |
| App list (Start) | `carlos-start.js:76`; `carlos-desktop-start.js:193` | `app` (icon + name) |
| Phone | `carlos-app-phone.js:42`, `:72`, `:97`, `:233` | `phone-callrow`, `phone-person`, `phone-import-row`, `phone-numberrow` |
| Photos | `carlos-app-photos.js:243` | `pv-info-row` |
| Tasks | `carlos-app-tasks.js:51,56,66` (trow), `:80` (prow), `:240`, `:241`, `:312`, `:382` | `tasks-trow`, `tasks-prow`, `tasks-donerow`, `tasks-lockrow`, `tasks-planrow`, `tasks-optrow` |
| Search | `carlos-search.js:21` (also 65, 98) | `lrow`, `search-row` |
| Settings | `carlos-app-settings.js:66`; `carlos-settings-network.js:21`; `carlos-settings-parts.js:17,43`; `carlos-settings-about.js:25`; `carlos-settings-security.js:30` | `settings-list-row`, `settings-row*`, `lc-setting-row` |
| Store › Installed | `carlos-store-installed.js:15` | `store-rowitem`, `store-rowtext/name/cap` |
| Store › Install | `carlos-store-install.js:16` | `store-optrow` |
| Store › Categories/Discover | `carlos-store-categories.js:30`, `carlos-store-discover.js:35` | `store-row` (a grid of tiles, not a list row) |

The 27 files that match a `row` token also include section eyebrows (`*-eyebrow`), the keyboard's
key rows (`carlos-keyboard.js:359`) and the store tile grid; those are not list rows.

### CSS

| File | Rules (compact) |
|---|---:|
| `flat.css` | 20 |
| `settings-compact.css` | 20 (16) |
| `files-compact.css` | 10 (9) |
| `start-compact.css` | 8 (8) |
| `phone.css` | 7 |
| `store.css` | 7 (1) |
| `icons-bridge.css` | 6 (2) |
| `browser-compact.css` | 3 (2) |
| `keyboard.css` | 2 (2) |
| `photos.css` | 1 |
| **Total** | **84 (40 compact)** |

The largest rule set is `flat.css`'s shared file-table row: four-column grid, 36 px high, hover and
`.on` rail (`flat.css` row rules). `settings-compact.css` mostly styles Settings rows that already
ride on `lc-setting-row` (`carlos-settings-parts.js:43`).

### Variation

Leading can be a coloured key, a 48/56 px tile, an avatar with initials, a checkbox or nothing;
trailing can be one time/meta, three columns (Files: date, type, size) or a button
(`store-rowitem`'s `.store-more`). Heights are 36, 44, 56, 64 or 72 px; hover is
`--color-hover`; selection is `.on` with a 4 px primary rail (`flat.css` `.row.on::before`) or a
background. A row may be a grid (Files), a flex line (Phone/Tasks) or a nested `lc-setting-row`.

### Light's tag

`lc-list-row` (`light/packages/components/display/list-row.js`): props `href`, `icon`, `iconSize`,
`label`, `hint`, `meta`, `chevron`, `flat`, `unread`, `wrap`, `size` (`sm|md|lg`), `disabled`,
`selected`, `static`; event `select`; parts `row`, `badge`, `text`, `label`, `hint`, `meta`,
`chevron`, `dot`; slots `leading`, `label`, `trailing`. Variables in `display/list-row.css` cover
gap, padding, background, colour, border, radius, hover, label/hint/meta size and colour, badge
size/background, selected background/border, disabled opacity.

Missing for an exact match: no arbitrary row height (only padding), only one `meta` part (extra
trailing columns need the slot), no selection rail (`[selected]` only changes background/border),
and no table/grid layout.

### Recommendation

`lc-list-row` dressed by the theme for the simple rows (person, file, message, setting line). Theme
sets `--lc-list-row-gap`, `-padding`, `-background`, `-color`, `-border-width: 0`,
`-border-radius: 0`, `-label-size`, `-label-font-weight`, `-hint-size`, `-hint-color`, `-meta-size`,
`-meta-color`, `-hover-background`, `-selected-background`, `-badge-size`, `-badge-border-radius`;
views pass avatars/tiles/buttons through the `leading`/`trailing` slots. Files' four-column table
row stays view-local (or becomes `carlos-file-row`); Settings already uses `lc-setting-row`.

---

## 3. The pivots

### Occurrences

| View | file:line | classes |
|---|---|---|
| Browser | `carlos-app-browser.js:358` | `pivots` |
| Files | `carlos-app-files.js:258` | `files-pivots` |
| Messages | `carlos-app-messages.js:185` | `messages-pivot` (a static label, not a switch) |
| Music | `carlos-app-music.js:257` | `music-pivots` |
| Phone | `carlos-app-phone.js:412` | `phone-pivots` |
| Store | `carlos-app-store.js:43` | `store-pivots` |
| Tasks | `carlos-app-tasks.js:184` | `tasks-pivots` |

### CSS

| File | Rules (compact) |
|---|---:|
| `browser-compact.css` | 2 (2) |
| `compact.css` | 2 (2) |
| `files-compact.css` | 4 (4) |
| `music.css` | 5 (4) |
| `store.css` | 4 (1) |
| `phone.css` | 3 |
| `tasks.css` | 3 (3) |
| `messages.css` | 2 (1) |
| **Total** | **25 (17 compact)** |

### Variation

Big lowercase words (2–4 per view) in a row; the current one is `--text-color`, the rest
`--text-muted`. Tasks and Phone use `font: 300 clamp(31px, 8.7vw, 34px)/1.1`; Store, Music, Files and
Browser use `var(--font-headline)` with `--font-headline-tracking` (`tasks.css:564`, `phone.css:39`,
`store.css:87`, `music.css:323`, `files-compact.css:54`, `browser-compact.css:145`). Browser hides
the pivot outside Compact (`compact.css:393`), Store hides it on desktop (`store.css:704`), Music
shows it only on Compact (`music.css:68,310`), and Files/Music scroll sideways. Messages' single
`messages-pivot` is a heading, not a switch.

### Light's tag

`lc-segmented` (`light/packages/components/form/segmented.js`): props `options`, `value`, `values`,
`multiple`, `disabled`, `size`, `block`, `name`, `label`; event `change`; parts are classes
`segmented-track`, `segmented-option`, `segmented-count` (no `part=` names). Variables in
`form/segmented.css`: gap, track padding/background/border/radius/shadow/backdrop, option flex,
padding, min-height, font-size/weight, line-height, color, hover color/background,
selected-background/color/font-weight, count weight/color/opacity. `lc-tabs` is the underlined-tab
shape, not this.

Missing: no letter-spacing variable, no text-transform variable, and the track does not scroll
horizontally.

### Recommendation

`lc-segmented` dressed by the theme once Light gains `--lc-segmented-letter-spacing`,
`--lc-segmented-text-transform` and a scrollable/overflow option. The theme sets
`--lc-segmented-track-background: transparent`, `-track-padding: 0`, `-gap: 14px…26px`,
`-border-radius: 0`, `-option-padding: 0`, `-option-min-height`, `-font-size: clamp(31px, 8.7vw, 34px)`,
`-font-weight: 300`, `-line-height: 1.1`, `-color: var(--text-muted)`,
`-hover-background: transparent`, `-selected-background: transparent`,
`-selected-color: var(--text-color)`, `-selected-font-weight: 300`. Messages' static label should be
a heading, not a segmented control.

---

## 4. The command bar

### Occurrences

| View | file:line | classes |
|---|---|---|
| Browser | `carlos-app-browser.js:175` (desktop), `:380` (compact “…” menu) | `toolbar`, `nb`, `more-sheet`, `more-row` |
| Files | `carlos-app-files.js:271` (desktop), `:173` | `cmds`, `fbtn`, `files-cmd`; compact `files-cmdbar` |
| Messages | `carlos-app-messages.js:195` | `messages-cmdbar`, `messages-cmd` (compact only) |
| Phone | `carlos-app-phone.js:425`, `:266` | `phone-cmdbar`, `phone-cmd`, `phone-cmd-short/long` |
| Tasks | `carlos-app-tasks.js:397`, `:102` | `tasks-cmdbar`, `tasks-cmd`, `tasks-cmd-short/long` |
| Store › Installed | `carlos-store-installed.js:52` | `store-cmdbar`, `store-cmd`, `store-cmd-ring` |
| Photos | `carlos-app-photos.js:262` | `pv-band`, `pv-cmd`, `pv-ring`, `pv-label` |

### CSS

| File | Rules (compact) |
|---|---:|
| `tasks.css` | 16 (7) |
| `phone.css` | 15 (6) |
| `files-compact.css` | 9 (8) |
| `flat.css` (browser toolbar) | ~10 |
| `messages.css` | 6 (5) |
| `store.css` | 6 (3) |
| `compact.css` | ~5 (5) |
| `browser-compact.css` | 1 (1) |
| `photos.css` | 1 |
| **Total** | **~70 (~37 compact)** |

(`icons-bridge.css`, `keyboard.css` and `lock.css` also match “bar” but style the keyboard and status
bars, not this piece.)

### Variation

Desktop is a 48 px `--color-chrome` bar of horizontal icon+long-label buttons (`tasks.css`,
`phone.css`, `flat.css .toolbar`). Compact is a bottom bar (`background: var(--color-bar)`, padding,
`margin-bottom: var(--layout-navbar-clear)`) of stacked 40/44 px outlined-circle glyphs with a
lowercase short label (`tasks.css` compact rules, `phone.css` compact rules, `files-compact.css`,
`messages.css`). Each view chooses its items from its current view/selection; Files adds a selected
count; Browser adds the “…” sheet; Store hides the bar's background on desktop; Photos draws a
floating band of circular commands. Items need `icon`, `short`, `long`, `primary`, `active`,
`hidden`, `action`.

### Light's tag

`lc-toolbar` (`light/packages/components/layout/toolbar.js`): props `size` (`xs|sm|md`), `variant`
(`default|floating|ghost`), `align`, `vertical`, `wrap`, `scrollable`; it sets child
`lc-button`/`lc-divider` sizes (`layout/toolbar.css`). `lc-bottom-nav`
(`app/bottom-nav.js`): props `variant` (`default|floating|filled|pill|dock`), `fixed`; slot default;
part `nav`; variables in `app/bottom-nav.css`. `lc-nav-item` gives icon+label+active/badge/dot/count.
Together they cover the row and the bottom bar, but neither draws the outlined ring, swaps a short
label for a long one, or stacks the icon over the label in `lc-toolbar`.

### Recommendation

`carlos-command-bar` with props `items` (`{ icon, short, long, primary, active, hidden, action }`),
`variant` (`"bar" | "band"`), `count`, and a `more` item/menu; it renders a desktop row and a compact
ringed bottom bar from the same items. Use `lc-bottom-sheet`/`lc-dropdown` for the “…” menu.
Light cannot express this as one tag without a ringed item style and the short/long + icon-over-label
swap; `lc-toolbar` + `lc-bottom-nav` would be two divergent markup trees.

---

## 5. The sheets

### Occurrences

| View | file:line | classes |
|---|---|---|
| Browser | `carlos-app-browser.js:380` | `more-sheet`, `more-scrim` |
| Files | `carlos-app-files.js:215` (prompt), `:222` (sort) | `prompt`, `prompt-scrim`, `files-sort`, `files-sort-scrim` |
| Phone | `carlos-app-phone.js:185,199,214,226`; overlay `:329` | `phone-sheet`, `phone-scrim`, `phone-overlay` |
| Photos | `carlos-app-photos.js:312` (info/delete) | `pv-sheet`, `pv-scrim` |
| Tasks | `carlos-app-tasks.js:412` (add, plan, project, delete, duty, lock); overlay `:410` | `tasks-sheet`, `tasks-scrim`, `tasks-overlay`, `tasks-grip` |
| Store › Install | `carlos-store-install.js:20`; `carlos-store-addsite.js` | `store-sheet`, `store-scrim`, `store-grip` |
| Store › Installed menu | `carlos-store-installed.js:36` | `store-menu`, `store-menu-scrim` |
| Settings › Sheet | `carlos-settings-sheet.js:43,100,116` | `settings-sheet`, `settings-sheet-scrim` |
| Onboarding | `carlos-onboarding.js:193` | `onboarding-sheet`, `onboarding-sheet-panel` |

### CSS

| File | Rules (compact) |
|---|---:|
| `settings-compact.css` | 46 (18) |
| `flat.css` | 20 |
| `powersheet.css` | 17 |
| `store.css` | 13 (4) |
| `onboarding.css` | 9 |
| `phone.css` | 8 (2) |
| `browser-compact.css` | 6 (4) |
| `photos.css` | 6 (1) |
| `tasks.css` | 5 (1) |
| `files-compact.css` | 3 (2) |
| `icons-bridge.css` | 3 |
| **Total** | **136 (32 compact)** |

### Variation

The same markup is a **centred dialog on desktop and a bottom sheet on compact**: Tasks'
`.tasks-overlay` is `display:flex; align-items:center; justify-content:center` and `.tasks-sheet` is
520 px wide with `padding: 20px; background: var(--color-chrome); box-shadow: var(--shadow-4)`
(`tasks.css:365–391`); at compact the overlay becomes `align-items: flex-end`, the sheet `width:100%`
with bottom padding, and the grip is shown (`tasks.css:621–631`). Store and Settings are always
bottom sheets (`store.css:584`, `settings-compact.css:257`); the Store menu is an anchored popover.
All scrims are `background: var(--canvas-backdrop)` (`tasks.css:373`, `phone.css:337`,
`photos.css:170`, `store.css:579`, `settings-compact.css:257`, `browser-compact.css:12`). Bodies
repeat a grip, title, caption, fields/choices and an action row; some are confirmations.

### Light's tag

`lc-bottom-sheet` (`overlay/bottom-sheet.js`): props `open`, `detent`, `grabber`, `expandable`,
`expanded`; parts `backdrop`, `panel`, `nav`, `grabber`, `content`; events `detent-changed`,
`sheet-opened`, `sheet-closed`; variables in `overlay/bottom-sheet.css` for background, border
radius, z-index, nav height, grabber size/colour, padding, safe bottom, max/sheet height, gutter,
half height. `lc-modal` (`overlay/modal.js`): props `open`, `closeOnEscape`, `closeOnBackdropClick`,
`size`, `variant` (`sheet`), `caption`; parts `dialog`, `header`, `close-button`, `body`, `footer`,
`caption`; variables include `--lc-modal-overlay`. `lc-alert-dialog` is a centred alert with
`title`/`message`/`variant`/`confirmText`/`cancelText`.

Missing in `lc-bottom-sheet`: the backdrop colour is hard-coded `rgba(0, 0, 0, 0.5)` (no
`--lc-bottom-sheet-backdrop`) and the panel shadow is hard-coded (no `--lc-bottom-sheet-shadow`).
Neither component supplies the repeated title/caption/actions body.

### Recommendation

`carlos-sheet` (props `open`, `title`, `caption`, `grip`, `actions`, default slot for the body) that
renders `lc-modal` on desktop and `lc-bottom-sheet` on compact, giving the current centred/bottom
behaviour with one markup. Its scrim and panel are dressed through the two tags' variables; Light
must add `--lc-bottom-sheet-backdrop` and `--lc-bottom-sheet-shadow`. Use `lc-alert-dialog` only where
a centred alert is acceptable; the shell's delete confirmations are currently sheets.

---

## 6. The fields

### Occurrences

| View | file:line | classes |
|---|---|---|
| Browser | `carlos-app-browser.js:129`, input `:147` | `field address-field` |
| Files | `carlos-app-files.js:215`, `:265`, `:284–286` | bare input, `field search` |
| Messages | `carlos-app-messages.js:89,111,128,191` | `messages-input`, `messages-to-input`, `messages-new-input`, `messages-search-input` |
| Phone | `carlos-app-phone.js:203,229,234,235` | `phone-field`, `phone-kindfield` |
| Store | `carlos-app-store.js:49`; `carlos-store-addsite.js:14` | `store-field`, `store-input` |
| Tasks | `carlos-app-tasks.js:291,292,328,361,362` | `tasks-field` |
| Onboarding | `carlos-onboarding.js:134` | `onboarding-field` |
| Search | `carlos-search.js:114–116` | `search-field` |
| Settings › Security | `carlos-settings-security.js:15` | `security-input` |
| Settings › Sheet | `carlos-settings-sheet.js:24,121` | `settings-sheet-input`, `settings-sheet-field` |

No view draws a `<textarea>`.

### CSS

| File | Rules (compact) |
|---|---:|
| `flat.css` | 5 |
| `store.css` | 5 (1) |
| `messages.css` | 4 (1) |
| `onboarding.css` | 3 |
| `phone.css` | 2 |
| `settings-compact.css` | 1 |
| `settings-security.css` | 1 |
| `tasks.css` | 1 |
| `icons-bridge.css` | 1 |
| **Total** | **23 (2 compact)** |

(`xterm.css` styles the terminal's own textarea and is not this piece.)

### Variation

Heights are 34, 36, 40, 44 or 48 px; the ground is `--color-field`; radius is 0 except Onboarding's
4 px translucent field (`onboarding.css:93`). Some are bare inputs, some are wrappers with a leading
search icon (`.field`, `.store-field`, `.search-field`). Font is `--font-body` or `--font-label`;
placeholder is `--text-muted`; security uses letter-spacing. Labels are `aria-label`, not visible
labels.

### Light's tag

`lc-input` (`form/input.js`, `withFormControl`): props include `label`, `name`, `value`,
`placeholder`, `disabled`, `readonly`, `required`, `autocomplete`, `size` (`xs|sm|md|lg|xl`),
`type`, `inputmode`, `min`/`max`/`step`, `prefix`, `error`/`success`/`variant`, `w-full`; events
`input`/`change`; variables in `form/input.css` cover width, height, padding, font, colour,
background, border width/colour/radius, shadow, placeholder, focus, disabled, readonly, prefix and
icon. `lc-textarea` mirrors it but is unused here. `lc-search` (`form/search.js`) is the documented
icon+input field, with its own height/background/border/icon variables.

Missing: `lc-input`'s render has no leading/trailing slot, though its CSS has `:has(.lc-icon)` rules
(`form/input.css:208–242`) for a child icon; the documented API has only a text `prefix`. No
arbitrary pixel size (the `size` enum maps to fixed rem heights, but the `--lc-input-height` variable
does override it).

### Recommendation

`lc-input` dressed by the theme for the bare fields: theme sets `--lc-input-height`,
`--lc-input-padding-x`, `--lc-input-background: var(--color-field)`, `--lc-input-color`,
`--lc-input-border-width: 0`, `--lc-input-border-radius: 0`, `--lc-input-font-size`,
`--lc-input-font-weight`, `--lc-input-placeholder-color`; because the desktop heights differ
(36/44/48), the variables are set per scope or per call. The icon fields use `lc-search`. `lc-textarea`
is not needed. Light should gain a documented leading-icon prop/slot on `lc-input` if the field+icon
is to be one tag.

---

## 7. The app mark

The inner mark already exists: `carlos-app-mark` (`views/carlos-app-mark.js:19–21`) renders image,
`os-…` glyph or text from `markOf()` (`lib/mark.js:58–72`). What is repeated is the coloured square
around it.

### Occurrences

| View | file:line | classes |
|---|---|---|
| Browser | `carlos-app-browser.js:224`, `:247` | `nt-tile .glyph`, `outside-mark` |
| App site | `carlos-app-site.js:166`, `:189` | `outside-mark` |
| Desktop Start | `carlos-desktop-start.js:197–198` | `app-icon` + `carlos-app-mark` |
| Notification | `carlos-notification.js:40` | `app-icon` |
| Quick settings | `carlos-quick.js:170` | `app-icon` |
| Search | `carlos-search.js:44,50`, `:66` | `app-icon`, `store-kind` |
| Start | `carlos-start.js:56,62` | `app-icon` + `carlos-app-mark` |
| Store › App page | `carlos-store-app-page.js:55` | `store-apphead-glyph` |
| Store › Discover | `carlos-store-discover.js:18` | `store-hero-art` |
| Store › Installed | `carlos-store-installed.js:18` | `store-kind` |
| Store › Tile | `carlos-store-tile.js:24` | `store-tile-glyph` |
| Taskbar | `carlos-taskbar.js:32,50` | `app-icon` |
| Start › Messages tile | `carlos-tile-hub.js:25` | `hub-app` |
| Windows | `carlos-windows.js:101,124` | `app-icon` |
| Title bars | `flat.css` (`.titlebar .app-icon`) | `app-icon` |

### CSS

| File | Rules (compact) |
|---|---:|
| `flat.css` | 24 |
| `store.css` | 20 (5) |
| `start-compact.css` | 7 (7) |
| `icons-bridge.css` | 5 (1) |
| `browser-outside.css` | 3 |
| `site.css` | 3 |
| `app-mark.css` | 2 |
| `compact.css` | 2 (2) |
| `themes.css` | 2 (2) |
| `notifications.css` | 1 |
| `quicksettings.css` | 1 |
| `switcher.css` | 1 |
| **Total** | **71 (17 compact)** |

The mark content itself is only 2 rules in `app-mark.css`; the rest size the wrapper or the inner
glyph per view (`store.css` glyph sizes, `flat.css .app-icon`).

### Variation

Wrapper sizes are 20, 22, 28, 30, 32, 40, 48, 52, 56, 64, 84 and 150 px; Shape is square for app
marks (the `store-kind`/`app-icon` boxes) and round for people's avatars. Colour/ink come from
`markOf()` (palette colour + contrast ink) or from per-door literals; the inside is an image, an
`os-…` glyph or custom mark text, at different font sizes. Several callers still pass inline
`background`/`color`.

### Light's tag

No app-mark/brand tag. The closest is `lc-avatar` (`display/avatar.js`): props `src`, `name`, `seed`,
`icon`, `size` (`xs…xl`), `shape` (`circle|square|rounded`), `status`, `ring`; variables
`--lc-avatar-size`, `-fill`, `-color`, `-border`, `-border-radius`, `-shadow`, `-initials-font-weight`.
It can draw a coloured square with a glyph or initials, but it derives initials from `name` (two
letters), cannot render arbitrary `markOf().text`, has no slot, and has no palette/ink logic.
`lc-tile` is a thumbnail with a footer, not an app mark.

### Recommendation

`carlos-app-icon` (or fold the wrapper into a renamed `carlos-app-mark`): props `app` (or
`color`/`ink`/`image`/`glyph`/`text` for built-in doors), `size`, `shape` (`square|circle|rounded`),
rendering the existing `carlos-app-mark` inside a box painted from `markOf()`. It removes the
repeated inline `background`/`color` and the per-view glyph sizes. `lc-avatar` stays for people's
avatars, not app marks.

---

## 8. The tile (Start's live tiles)

### Occurrences

| View | file:line | classes |
|---|---|---|
| Start | `carlos-start.js:43–51` (tile), `:53–64` (mark), `:76` (app row), `:82–97` (dock), `:110–119` | `tile`, `app-icon`, `dock4`, `sq`; child `carlos-tile-*` |
| Desktop Start | `carlos-desktop-start.js:193`, live tile builder `:185–230` | `tile`, `app`, `live` |
| Door tile | `carlos-tile-door.js:30–36` | `tile has-glyph`, `glyph`, `name` |
| Messages/hub tile | `carlos-tile-hub.js:46–66` | `tile w tall hub`, `hub-eyebrow`, `hubmsg`, `hub-apps`, `count` |
| Person tile | `carlos-tile-person.js:29–36` | `tile w tall person`, `photo`, `shade`, `live`, `huge` |
| Player tile | `carlos-tile-player.js:60–64` | `tile player`, `cover`, `ptext`, `ctl`, `pbar` |
| Runs tile | `carlos-tile-runs.js:29–34` | `tile runs`, `name`, `live`, `big` |
| Suggested tile | `carlos-tile-suggested.js:36–59` | `tile w suggested`, `eyebrow`, `q`, `why`, `name` |
| Today tile | `carlos-tile-today.js:66+` | `today-strip tall`, `items`, `projs`, `box`, `add` |
| Workshop tile | `carlos-tile-workshop.js:24–28` | `tile has-glyph workshop`, `glyph`, `name` |

### CSS

| File | Rules (compact) |
|---|---:|
| `start-compact.css` | 105 (103) |
| `flat.css` | 20 |
| `themes.css` | 17 (17) |
| `compact.css` | 14 (13) |
| `icons-bridge.css` | 11 (10) |
| `site.css` | 1 |
| **Total** | **168 (143 compact)** |

The tile's grid spans come from `data-cols`/`data-steps`/`data-priority`
(`carlos-start.js:46–50`), consumed by `lc-tile-grid` (`light/packages/components/layout/tile-grid.js`).

### Variation

Role is `door` (glyph + name), `live` (a number/label), or `content` (photo + shade + live text).
Size is 1 or 2 columns and 1 or 2 rows (`w`, `tall`, or the data attributes); there is a `has-glyph`
variant, an ink/dark-text variant, a count badge, and seven different bodies (door, hub, person,
player, runs, suggested, today, workshop). `start-compact.css:102–120` has a `.tile.flip` / `.face`
front/back turn, but no view ever sets `.flip` or a `.face` — it is dead CSS.

### Light's tag

`lc-tile-grid` is already used and fits (`columns`, `gap`, `fit`, `dockSteps`, `grid-layout`).
`lc-tile` (`display/tile.js`) is a thumbnail with an aspect-ratio media box, badge, actions and a
footer label — not a Metro tile. `lc-live-tile` (`display/live-tile.js`) gives exactly the dead flip:
props `flipped`, `axis`; parts front/back; slots default/back; event `turn`; variables
`--lc-live-tile-duration`, `-easing`, `-perspective`. Neither gives a full-bleed coloured tile with an
overlaid name/live content and grid spans.

### Recommendation

`carlos-tile` as the base tag (props `role` (`door|live|content`), `cols`, `steps`, `priority`,
`color`, `mark`, `ink`, `glyph|image|text`, `name`, `count`; slots default/live/cover), rendered as a
child of the existing `lc-tile-grid`. The seven tile views become slot content or named variants of
`carlos-tile`. Use `lc-live-tile` for the flip if it is wanted, and delete the dead `.tile.flip`
CSS at `start-compact.css:102–120`.

---

## Surprises

- Light's tag is `lc-empty-state`, not `lc-empty`.
- The app mark's inner renderer already exists (`carlos-app-mark`); only its coloured box is repeated.
- Start's tile flip is styled but unused (`start-compact.css:102–120`), while `lc-live-tile` already
  provides it.
- The sheets are centred dialogs on desktop and bottom sheets only on compact
  (`tasks.css:365–391, 621–631`), so `lc-bottom-sheet` alone would change the desktop look; a size-
  switching `carlos-sheet` (or `lc-modal` + `lc-bottom-sheet`) is needed.
- No view draws a `<textarea>`; `lc-textarea` is not needed now.
- `switcher-empty` (`switcher.css:80`) is dead, and Messages' `.messages-pivot` is a static heading,
  not a real pivot.
- Settings already uses `lc-setting-row`, `lc-button`, `lc-segmented`, `lc-switch` and `lc-slider`, so
  part of the “row”/“field” debt is already on Light.
