# carlOS: motion, and videos that show it

Written 2026-11-27. The goal is a shell whose movement is good enough to carry a video, and the
means to film it: repeatable takes at a steady 60 fps on the phone and the desktop, assembled into
short videos for the web. Each step ends built, checked and committed, as everywhere in this
repository.

## Contents

- [Where motion stands](#where-motion-stands)
- [What done looks like](#what-done-looks-like)
- [0. Clear the ground](#0-clear-the-ground)
- [1. The motion language](#1-the-motion-language)
- [2. The motion runtime](#2-the-motion-runtime)
- [3. The transitions](#3-the-transitions)
- [4. Capture](#4-capture)
- [5. Speed on the phone](#5-speed-on-the-phone)
- [6. The videos](#6-the-videos)
- [Order](#order)
- [What needs the person](#what-needs-the-person)

## Where motion stands

- `design/GUIDELINES.md` has one paragraph on motion: a surface slides 24 px and fades in over
  250 ms, leaves in 150 ms, a state change takes 150 ms, tiles turn over, and reduced motion fades
  instead. `tokens.mjs` carries those six values; the shell uses them in 32 places.
- The shell has CSS transitions in eight stylesheets and four keyframe animations (a progress
  sweep, a sheet coming in, the lock's turn and shake). Apps appear and disappear without moving;
  nothing follows a finger except what the browser scrolls; live tiles do not turn.
- The desktop VM in UTM renders without a GPU (PLAN.md, "The GPU in UTM"): any animation filmed
  there stutters. The phone has a GPU (freedreno) and the laptop has one (Iris Xe).

## What done looks like

- Every surface in the shell enters from where it came from and leaves towards where it goes;
  every gesture follows the finger and can be let go or turned back at any moment.
- On the phone, each transition holds 60 fps (no more than one dropped frame in a transition, as
  measured by step 5's harness), and idle CPU stays where it is now (0.87 %).
- A demo is a script: the same scene runs the same way every time, on fake data, and renders to
  video at 60 fps in phone (1080x2400) and desktop (1920x1080, 3840x2160) sizes.
- Three videos exist, edited and exported for where they go (step 6).

## 0. Clear the ground

1. **The Store's uncommitted backend** (`shell/src/store.ts` and its lines in `backend.ts`,
   `contract.ts`, `src/app.ts`, untouched since 2026-11-25): this session takes it over. Read it
   against `ROADMAP.md` §3, run the gates, commit what works as its own commit, and note in
   `ROADMAP.md` what is left. Motion work touches the same shell, so the tree must be clean first.
2. **The phone from HEAD:** once it is on Wi-Fi, `phone/build.sh` and `phone/install.sh`, then a
   session restart (the new keyboard waits on it). Filming happens on what is committed.
3. **Demo data** (`shell/tools/demo/data/`): a contact list of invented names and numbers, a
   conversation thread, a gallery of photos we may publish (our own or freely licensed, with
   their licences beside them), a few files and downloads, a music library. The backend gets a
   `--demo` home that points at it. No real personal data ever goes into a demo.

## 1. The motion language

Design first, as for every screen: boards in `design/system/Motion.dc.html` (and the mobile and
desktop canvases where a transition belongs to a screen), rendered and reviewed before code.

**Principles** (added to `GUIDELINES.md` §Motion):

- **Origin.** A thing grows out of what was touched and goes back into it: an app from its tile,
  a sheet from its edge, a menu from its button, a photo from its thumbnail.
- **Continuity.** An element on both sides of a change moves rather than being replaced (a
  tile's colour becoming the app's header, a thumbnail becoming the photo).
- **The finger leads.** A gesture moves its surface 1:1 while held; on release, the speed and
  the distance decide whether it completes or springs back, and the spring starts at the finger's
  speed.
- **Interruptible.** Any transition can be grabbed or reversed half way; nothing waits for an
  animation to finish before taking input.
- **Order in groups.** Items of a list or a grid arrive in a short cascade (the Metro
  turnstile/stagger), 20 ms apart, at most 8 staggered, the rest together.
- **Calm at rest.** Movement answers the person; nothing moves by itself except live tiles, and
  those turn at most every few seconds, one at a time.
- **Reduced motion:** cross-fades only, at the same timings.

**Tokens** (`tokens.mjs`, generated to `tokens.css` for the canvases and the shell):

- durations: `instant` 100, `state` 150, `enter` 250, `leave` 150, `move` 350 (an element
  travelling across the screen), `page` 300;
- easings: `ease` (out), `ease-in` (leaving), `ease-in-out` (moving between two places);
- springs by name, `snappy`, `smooth` and `bouncy` (stiffness, damping, mass), turned into CSS
  `linear()` curves at build time so CSS and scripts share them;
- `stagger` 20 ms, `stagger-max` 8, `slide` 24 px, `press` 0.97, `tile-turn` 600 ms.

**Boards**, one per transition in step 3, each as a strip of key frames (0, ⅓, ⅔, end) with
its timing and curve, phone and desktop where both exist. The person reviews them before step 3.

## 2. The motion runtime

`shell/web/ui/motion.js`, small and without dependencies, on the Web Animations API (Chromium
157 has `linear()` easings and same-document View Transitions):

- `tokens()`: the durations, easings and springs, read once from the CSS custom properties.
- `spring(name, { velocity })`: an easing and a duration from a spring, starting at a velocity.
- `flip(element, fromRect, toRect, options)`: a FLIP animation between two boxes (transform and
  opacity only, so it stays on the compositor), with an optional clip for corner radii.
- `gesture(element, { axis, distance, onProgress, onEnd })`: pointer events turned into a progress
  from 0 to 1 and a release velocity; drives an animation by its `currentTime`, then completes or
  springs back from where the finger left it.
- `stagger(elements, keyframes, options)`.
- `motionScale`: one number every animation's duration is multiplied by; 1 normally, 4 or 10 to
  look at a transition slowly, and set by the capture tools (step 4).
- `prefers-reduced-motion` respected in one place.

Tests in `shell/test/motion.test.ts` (the spring curve, FLIP's transform, a gesture's
complete-or-return rule) and a page `shell/tools/motion-lab.html` that plays every transition on
a button, at any `motionScale`, for building and reviewing them.

## 3. The transitions

In the order a video needs them. Each is built on the board's timings, checked in the motion lab
and in `tools/shot.ts --phone`, then on the phone.

**Phone (Compact):**

1. **An app opens from its tile and closes back into it.** The tile grows to the screen, its
   colour becomes the app's background, the app's content fades in over it; Back or the gesture
   bar's swipe shrinks it into the tile again (the tile found again if Start scrolled).
2. **Home and the switcher.** Swiping up from the gesture bar shrinks the app with the finger;
   held, the other apps' cards come in beside it; let go to open the one under the finger.
3. **Unlock.** The lock screen lifts with the finger; Start's tiles arrive in a cascade under it.
   A wrong PIN shakes (it does now), a right one dissolves the dots into the unlock.
4. **Quick settings and notifications** pulled down from the status bar, following the finger,
   the toggles' state changes at 150 ms.
5. **The keyboard** rises from the bottom as the field takes focus, the app above it shrinking
   with it in the same frame; the key preview pops above the finger (designed in Typing).
6. **Pivots** (Phone, Settings, Store): the content slides with the finger between pages, the
   headers moving at a slower rate (parallax, as Metro's).
7. **Lists and grids arrive** in a cascade: Start's tiles, All apps, Photos' days, a conversation.
8. **Live tiles turn over** to show new content (Messages' last message, Photos' latest photo,
   the clock), one tile at a time, never while the person is scrolling.
9. **Photos:** a thumbnail grows into the viewer (continuity), swipe between photos, pinch to
   zoom, swipe down to put it back into its place in the grid.
10. **The browser:** the address bar and the tabs page (cards from the current page, as the
    switcher), a new tab sliding in, the page's load progress.
11. **Sheets and dialogs** (Share, Delete, Install): from the bottom, the scrim fading, dismissed
    by a swipe down.
12. **A call:** the incoming call over the lock screen and over apps, answer by a swipe.

**Desktop (Expanded):**

13. **Windows:** open from the taskbar button or the Start tile they were launched from,
    minimize into their taskbar button, maximize and restore (the box moving, not jumping), close.
14. **Start and search** from the taskbar, the tiles cascading; the search results arriving as
    the person types.
15. **Window snapping** to halves, with the target outlined before the drop.

**Boot, both:**

16. **From power to Start in one movement:** the PIN screen (initrd) fades to the shell's
    background colour, the shell's first frame starts on that same colour, and the lock screen or
    Start appears from it, so the boot reads as one continuous sequence on video. Measured with
    `systemd-analyze` before and after; nothing may add to the boot time.

## 4. Capture

Three ways to film, tried in this order as a spike, keeping the ones that give steady 60 fps:

1. **Rendered frame by frame (the main one).** The real shell page on the laptop, in Chromium
   with the fake backend that `tools/shot.ts` already has, driven over CDP. Either
   `HeadlessExperimental.beginFrame` (chrome-headless-shell with `--enable-begin-frame-control`
   and `--run-all-compositor-stages-before-draw`: each frame rendered on demand, so the video is
   exactly 60 fps at any size, however slow the machine), or, if Chromium 157 refuses it,
   `motionScale` 4 with `Page.startScreencast` and the frames re-timed to 60 fps by ffmpeg. The
   spike says which.
2. **On the phone itself**, for footage of the real device: `wf-recorder` under sway (`apk add
   wf-recorder`), at the panel's size; check whether its encoding drops frames on the 720G, and
   fall back to recording raw frames to a file and encoding on the laptop.
3. **The desktop on real hardware**: the shell in the laptop's Chromium with its GPU, filmed by
   approach 1 or by a screen recorder. Not UTM.

**Spike result (2026-11-27):** approach 1's frame-by-frame rendering needs
chrome-headless-shell, which cannot run the shell as an Isolated Web App (no controlled frames,
so no browser tabs on video). The slowed timeline works in the real Chromium (158 on the laptop,
headless): `Animation.setPlaybackRate(0.1)` slows every CSS and Web Animations animation tenfold,
`Page.captureScreenshot` in a loop gives about 290 shots per second of video, and picking the
nearest shot for each 1/60 s gives a smooth 60 fps (a 1 s ease-out move: 67 frames, each a step
further, none repeated while it moves). That is the capture method; what runs on JavaScript
timers rather than animations (the director's own gestures included) is slowed by the director
to match.

The tools, in `shell/tools/demo/`:

- **Scenes as data** (`scenes/*.ts`): a list of steps (open an app, tap a tile, swipe from a
  point to a point over a time with an easing, type text at a typing speed, wait, scroll), the
  layout (phone or desktop), the size, and the demo data.
- **The director** (`director.ts`): runs a scene against the page over CDP (touch through
  `Input.dispatchTouchEvent`, so gestures are the ones a finger makes), captures by the chosen
  method, and writes `out/<scene>/<size>.mp4` (H.264, high bitrate; VAAPI on the laptop).
- **A touch indicator** for videos: a soft dot where the finger is, fading on release; on in
  demos, off otherwise.
- `pnpm demo <scene> [--size phone|desktop|4k]`.

## 5. Speed on the phone

- **A frame harness** (`shell/tools/frames.ts`, run against the phone's Chromium over the CDP
  pipe the backend already holds): plays each transition and records frame times (CDP tracing,
  or `long-animation-frame` entries), reporting dropped frames per transition.
- Only `transform`, `opacity` and `clip-path` animate; `will-change` is set during an animation
  and taken off after, so idle layers do not stay in memory (the shell's renderer is already
  measured in `measurements.md`).
- The heavy surfaces (Start's tiles, Photos' grid) checked for layers and repaints with the
  shell's `tools/memdump.ts` LayerTree output before and after.
- Results go in `measurements.md`: per transition, frames dropped on the phone, before and after.

## 6. The videos

Storyboards first (a board per video in `design/video/`: the shots, their timing, the captions),
reviewed by the person, then rendered by the director and assembled by
`scripts/video/assemble` (ffmpeg): the phone footage in a device frame or bare, captions burnt in
from a file, a title and an end card in carlOS's look, the music track, and exports for:

- 9:16 1080x1920 (Shorts, Reels, TikTok), 16:9 1920x1080 and 3840x2160 (YouTube, X), a square
  1080x1080 (Instagram, Threads), and a short loop as WebM and GIF for READMEs.

The first three:

1. **The phone in 30 seconds** (9:16): unlock, Start's tiles, an app from its tile, the switcher,
   Photos, a message typed with suggestions, quick settings, back to Start.
2. **The desktop in 60 seconds** (16:9): the boot from the PIN screen to the desktop, Start, the
   browser with its blocking, Files, a window maximised and snapped, the Terminal in the
   development environment, Settings.
3. **Security in 45 seconds** (16:9): the PIN at boot, Settings' Security page, a recovery key,
   Powerwash erasing everything and the machine coming back new, with plain captions on what each
   step protects.

Later: one short clip per feature for the blog posts (the `blog` skill posts them).

## Order

1. Step 0: the Store committed, the phone on HEAD, the demo data.
2. Step 1: the language and the tokens; the boards for transitions 1 to 8. **Review.**
3. Step 2: the runtime and the motion lab.
4. The capture spike (step 4, approach 1) early, on transition 1 alone, so filming is proven
   before most of the work is done.
5. Step 3, transitions 1 to 8 (the phone's core), each checked on the phone; step 5's harness
   from the first one on.
6. Video 1's storyboard, scene and first cut. **Review.**
7. Transitions 9 to 16 with their boards; videos 2 and 3.
8. A last polish pass over the frame report, then the exports.

## What needs the person

- Reviews: the motion boards (step 1), the storyboards and the first cut of each video.
- The phone on Wi-Fi for installs, and its PIN typed at the prompt when `apk` needs root.
- Music for the videos: a track they choose and may publish (its licence noted beside it).
- Photos for the demo gallery that may be published.
- Optional: footage of the phone in hand, filmed with another camera, for the start of video 1.
