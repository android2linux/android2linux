# The phone's layout (Compact): the plan

What the shell becomes on a phone, screen by screen, and the order to build it in. The design is
decided: `design/GUIDELINES.md` (the concepts at each size) and the phone boards
(`design/mobile/BOARDS.md`, `design/mobile/*.dc.html`, renders in `design/renders/mobile/`). This
file maps them onto the shell's code. Written 2026-11-21, before any of it is built.

## Contents

- [Rules](#rules)
- [Where the shell is today](#where-the-shell-is-today)
- [The structure](#the-structure)
- [Screen by screen](#screen-by-screen)
- [Touch](#touch)
- [What the backend must add](#what-the-backend-must-add)
- [How to iterate](#how-to-iterate)
- [Milestones](#milestones)
- [Open questions](#open-questions)

## Rules

- **One shell.** The layout follows the size class of the page's width (`design/GUIDELINES.md`:
  Compact under 600 px, Medium to 1199, Expanded from 1200). The VM keeps its Expanded desktop;
  `scripts/boot-check.py` and `pnpm test` must pass after every step.
- **Same concepts, same words, same order** at every size: a size changes density and placement,
  never names or behaviour (principle 1). Files has the same places on the phone.
- **The renders are the target.** Each screen is done when a screenshot of the real shell matches
  its render in `design/renders/mobile/` and every control works by touch on the phone.
- **Nothing the system can't back** (principle 5): the status bar shows the time, then battery,
  network and signal only once the backend reads them.
- **`shell/app/` is shared** with the shell session: check `git status` before editing a file, keep
  commits small, and leave a file alone while another session has it modified.

## Where the shell is today

- `web/app.js` wires a window manager (`shell/windows.js`: windows with title bars, moved and
  resized), the taskbar (`shell/taskbar.js`: Start, search, running apps, tray, clock), Start
  (`shell/start.js`: a panel with all apps by letter and the tiles), desktop icons, and three apps
  (`apps/browser.js`, `apps/files.js`, `apps/settings.js`), each drawn into a window.
- `styles/tokens.css` (generated from `design/system/tokens.mjs`) already has the Compact values:
  16 px margin, the Compact type scale. Nothing in the layout reads the size class yet.
- On the phone (360 × 800 logical at scale 3) it shows the Expanded layout squeezed: the taskbar
  along the bottom, a 20 px Start button in the corner that a finger misses, windows sized for a
  desktop.

## The structure

A size-class signal and a Compact arrangement of the same pieces, not a second shell:

- **`shell/size.js`** (new): the size class as a signal from `matchMedia("(max-width: 599px)")` and
  `(max-width: 1199px)`, and `document.documentElement.dataset.size = "compact" | "medium" |
  "expanded"`, so CSS and code read the same thing. Everything below switches on it.
- **The window manager, Compact:** an app fills the screen between the status bar and the gesture
  bar; no title bar, no caption buttons, no move or resize; one app shown at a time, the others
  kept alive behind it (the browser's tabs must not reload when switching). Same API
  (`wm.open`, focus, close), so the apps don't change how they ask for a surface.
- **System bar, Compact:** the taskbar is hidden; `shell/statusbar.js` (new) on top, 24 px: the
  time left, status icons right; `shell/gesturebar.js` (new) at the bottom: the handle line,
  swipe up for Start, swipe up and hold for the switcher.
- **Start, Compact:** `shell/start.js` renders the home screen instead of the panel: the tiles in
  four columns (unit a quarter of the width, gap 6 px) scrolling down, then the dock row (Browser,
  the search field, Files). Same tiles and order as the desktop's Start.
- **Flyouts become sheets, dialogs sit at the bottom:** one sheet component (up from the bottom,
  scrim behind, swipe down to close) that the apps' flyouts use at Compact.

## Screen by screen

The render and board each screen must match, and what it needs.

| Screen | Render | Needs |
|---|---|---|
| Lock | `Lock` | Later: the clock (Display 56/200), what is waiting, the music; swipe up to unlock. Needs a lock in the session first (none today). |
| Start | `Start` | Home screen of tiles (1×1, 2×1, 2×2), live where the system can back it (tabs count, Files' count, updates); pinned sites; the dock row. Status bar over the wallpaper. |
| Search | `Search` | The dock's field opens search full screen with the keyboard up; results grouped (apps, files, the web). Needs the keyboard. |
| Quick settings | `QuickSettings` | Pulled down from the status bar: the Wi-Fi, Bluetooth, Do not disturb, Blocking tiles, brightness and volume, notifications. Same content as the desktop's tray flyout. |
| Browser | `Browser` | Address bar at the bottom: back, the address with the lock and the blocked count, the tab counter, More. Page full height above it. |
| Tabs | `Tabs` | Behind the counter: a page of tab cards (two columns), new tab, close by swipe or ×. |
| A site asks | `BrowserAsk` | Permission requests as a sheet from the bottom. |
| Downloads | `Downloads` | The pivot after the tabs. |
| Files | `Files` | Places as pivots (big lowercase words across the top, swiped); rich rows of 64 px; the command bar at the bottom: New folder, Search, Sort, Select. |
| A file selected | `FilesSelected` | The command bar swaps to what acts on the selection. |
| Delete | `FilesDelete` | The question at the bottom, full width. |
| Settings | `Settings` | The pages as a list of words; a page opens full screen with the same rows (56 px). |
| Privacy | `SettingsPrivacy` | As on the desktop, rows at touch height. |
| Music, Collection | `Music`, `Collection` | No Music app in the shell yet: out of scope until it exists. |

## Touch

- Targets at least 44 px; list rows 56 px, rich rows 64 px (`design/GUIDELINES.md`, Layout).
- Pressed: scale 0.97 for 100 ms; no hover styles at Compact.
- Nothing that matters within 8 px of the screen's edges except the bars' own gestures.
- Gestures: up from the gesture bar (Start), up and hold (switcher), down from the status bar
  (quick settings), sideways on pivots, down on a sheet (close). Each one is tested with the touch
  tool on the phone, not only looked at.
- A tap is a tap: open and close on release, not on a fast second touch (the Start button today
  toggles shut on a quick double tap).

## What the backend must add

Each is a contract change (`shell/contract.ts`) and backend code; the VM answers "none" where it
has no such hardware, so the status bar there shows nothing for it.

- **Battery:** capacity and whether it charges, from `/sys/class/power_supply` (the phone's gauge is
  `qcom_qg`; its status reads Unknown because there is no charger driver, so "charging" can't be
  backed yet: show the level only).
- **Network for the status bar:** Settings' `network()` already reads `/sys/class/net`, which works on
  the phone; the status bar needs Wi-Fi up or down and, later, the signal.
- **Modem:** signal and operator from ModemManager (D-Bus); later SMS.
- **Lock and the power key:** today the power key leaves the session. A lock screen, screen off on
  the power key and after idle (with `swayidle` or the backend), and suspend left off (as on Phosh
  now) need deciding with the user.
- **The keyboard** (below).

## How to iterate

1. **On the laptop first, fast:** `npx light serve` in `shell/app` with `?backend=demo` renders the
   real page; look at it at a Compact size (390 × 844, the design's baseline, and 360 × 800, the
   phone) and compare it with the render beside it. Most of the layout gets right here, in seconds.
2. **Then on the phone:** the shell serves its page from disk, so a change to `shell/app/` needs no
   new backend: `shell/app/build.sh` into `~/.local/opt/carlos/share/carlos-shell/web` (or the nested
   `/tmp/carlos-user`, `CARLOS_WEB` in `phone/smoke.sh`) and restart the session. Nested inside Phosh it takes about 15 s and touch
   works; take a screenshot and test the gestures with the touch tool.
3. **The full session** (from the login screen) for what nesting can't show: the real panel and
   scale 3, the keyboard, the power key.
4. Each screen ends with its screenshot next to its render in the commit message's description, the
   VM's boot-check passing, and `pnpm test`.

## Milestones

Where it stands on 2026-11-22. "Phone" means checked by touch in the full session on the phone
(logged in from the login screen), not only in the laptop's headless renders.

1. **Frame** — done. Status bar (time, Wi-Fi, battery), apps full screen one at a time, Start as
   home, the taskbar hidden. The gesture bar was replaced by the **navigation bar** (Apps, Home,
   Back; `design/GUIDELINES.md`, "The navigation bar"), floating over the app. Phone: Home, Back
   and Apps work.
2. **Start** — done. Tiles four to a row, the dock row, and a second page with all apps (a swipe
   left or the round arrow). Phone: tiles and dock open their apps.
3. **Browser** — done but for previews. Address bar at the bottom, the tabs page (tabs and
   downloads pivots), More as a sheet (Forward, Reload, New tab, Downloads, Zoom), sites laid out at
   the phone's 360 px (the tabs' zoom). Open: previews in the tab cards (`captureVisibleRegion` was
   probed; nothing usable yet). Phone: browsing, typing an address, a page's search field.
4. **Files and Settings** — done. Pivots, rich rows, the command bar; Search, Sort, Select and long
   press in Files; the pages as a list in Settings. Phone: Settings by touch; Files' commands only
   in renders so far.
5. **Quick settings and the status bar** — done. Pulled down (or tapped) from the status bar:
   Wi-Fi, Blocking, brightness (logind), volume (wpctl, else pactl), All settings; notifications are
   a heading only. Phone: opens, real Wi-Fi and brightness. The mobile signal in the status bar is
   being added.
6. **Keyboard** — done. The shell draws it; it types through the backend (CDP input) into the
   shell's fields and into web pages (the browser's content script reports a page's field; each key
   gives the page's frame its focus back). Phone: typed into the address bar, lichess and
   Wikipedia's search. Open: the `Search` board's results page, accents and other layouts.
7. **Lock, power and idle** — done. The power key (as the key "Power" in the page) locks and turns
   the screen off, two minutes idle the same; the lock screen as `Lock`, then the PIN as `LockPin`,
   checked by `unix_chkpwd` with a growing wait after five wrong tries. Phone: idle lock, screen on,
   wrong and right PIN. Not yet seen on the phone: the physical power key reaching the page (needs a
   person to press it); "Leave carlOS" on the lock screen is the way out meanwhile.

Added on 2026-11-22, after the seven: the mobile signal in the status bar (ModemManager); notifications
(a banner from the top, the list in quick settings, Do not disturb with a moon in the status bar);
the Messages app over ModemManager's SMS (its own store; nothing deleted from the modem, so Chatty
still gets them under Phosh; a Start tile with the unread count; a notification for a new SMS);
the keyboard's accents (long press), capitals and the double-space full stop; Sound and Brightness in
Settings; previews in the tab cards (the controlled frame's promise-only capture). Checked on the
phone: the signal, typing with capitals, previews; Messages reads the modem without errors (it held
no SMS: Chatty had taken them).

Next: a contact name for a number (none on the phone yet), rotation (iio-sensor-proxy), calls (the
modem connects them; call audio is untested on this phone), the physical power key on the lock
screen (needs a person), Medium (tablets).

## Found while building

- **Chromium's 500 px minimum.** An installed app's window (the shell is one) is never narrower than
  500 px; on a 360 px phone Chromium drew 500 and sway cropped it. The session gives the shell 540
  logical pixels (sway scale 2 on the 1080 panel; 4/3 nested, where sway's window is 720) and
  `shell/size.js` zooms a Compact page wider than 430 px back to 360. Sizes inside Compact use
  container units, not viewport units, which the zoom would skew.
- **Websites in the tabs see 540 px** at ratio 2 (the controlled frames don't take the page's zoom):
  the tabs' zoom is the page's factor times their own (`setZoom`, per tab), so sites get 360 px.

- **Network state on the phone.** postmarketOS has BusyBox `ip` (no `-j`) and NetworkManager, not
  networkd: Settings' `network()` sees no addresses and links stay at the kernel's "up". The status
  bar counts a wireless link that is "up" as connected; the Network page needs addresses from
  `/proc` or `iproute2` on the phone (a platform difference to settle with the switch in PLAN.md).

## Open questions

- **The keyboard** — decided: the shell's own (see milestone 6). Other languages' layouts, accents
  (long press) and auto-capitals are still to do.
- **Switching apps:** the switcher as cards of the running apps (like the tabs page), or the tabs page
  itself for the browser and a plain list for the rest.
- **Medium** (tablets, a narrow window on the desktop) comes after Compact; the structure above
  should leave room for it but not build it.
