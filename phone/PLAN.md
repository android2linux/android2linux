# carlOS on a phone: the plan

The carlOS shell running on a phone with postmarketOS, as a second target next to the NixOS VM image. postmarketOS keeps the kernel, firmware and hardware services (modem, Wi-Fi, GPU); carlOS brings the shell in place of Phosh. The VM target stays exactly as it is: every change still passes `scripts/boot-check.py`.

Written 2026-11-21 from a read-only study of this repository. The first experiment ran the same day: see [Results](#results).

## Contents

- [The phone](#the-phone)
- [What carries over](#what-carries-over)
- [Layout of the second target](#layout-of-the-second-target)
- [First experiment](#first-experiment)
- [Results](#results)
- [Then](#then)
- [Risks, ranked](#risks-ranked)
- [Security on the phone](#security-on-the-phone)
- [Later decisions](#later-decisions)

## The phone

- Xiaomi Redmi Note 9 Pro Max (`excalibur`), Snapdragon 720G, aarch64, postmarketOS v26.06 (Alpine-based: musl, apk; systemd), Phosh session, user `user` (uid 10000), GPU through Mesa freedreno.
- Reached over SSH: `ssh phone-usb` (USB, 172.16.42.1, postmarketOS's USB network address) or `ssh phone` (over Wi-Fi). sudo needs the phone user's PIN: ask the user; never write it in a file.
- Notes on everything installed or changed on it: `~/Projects/phone/AGENTS.md`. Record every carlOS experiment there with how to undo it.
- On the phone: Chromium 156.0.8078.79 (Alpine's) at `/usr/lib/chromium/chromium`; its binary contains `ControlledFrame` strings (a string search, not proof that it works). Available from apk: greetd, cage, sway, grim, wf-recorder.
- Trap found on this phone: removing a uinput virtual keyboard leaves new Chromium windows crashing at start in `xkb_state_update_mask` until a real key is pressed (one tap on the on-screen keyboard fixes it).

## What carries over

Checked against the code:

- **The backend's VM assumptions are defaults, not code.** `shell/backend.ts:18-22`: launcher `/usr/bin/chromium-launch`, Chromium `/usr/bin/chromium`, profile `/tmp/carlos-profile`, home `/var/lib/carlos/home`, all overridable by flags (`--launcher`, `--chromium`, `--user-data-dir`, `--home`, `--web`, `--downloads`, `--blocklist`, `--iwa-port`, extra Chromium flags after `--` or in `CARLOS_CHROMIUM_FLAGS`).
- **The phone binary is what `build-image.sh` already makes**: `SCRIPTC_TARGET=aarch64-linux-musl`, static, cross-linked by zig (Zig 0.16.0, per scriptc's notes), at `shell/dist/image/bin/carlos-shell`. Verify with `file`: `shell/dist/carlos-shell` (from `pnpm build`) is an x86-64 glibc development build, not this.
- **`pkgs/chromium-launch/launch.c` is plain Linux C**, but Nix builds it dynamically against the store: build it for the phone with musl (zig `cc -target aarch64-linux-musl -static`, or `cc` on the phone).
- **Chromium flags** (`shell/src/app.ts:445-458`): `--remote-debugging-pipe`, `--enable-features=IsolatedWebApps,IsolatedWebAppDevMode`, `--enable-blink-features=ControlledFrame`, `--install-isolated-web-app-from-url=<loopback>`, `--disable-blink-features=AutomationControlled`, and others; `nixos/chromium.nix:17-20` adds `--ozone-platform=wayland --no-startup-window`. The IWA and controlled-frame ones depend on the Chromium build.
- **Policies** (`nixos/chromium.nix:59-77`) go to `/etc/chromium/policies/managed/carlos.json` on Alpine (needs root).
- **No system services yet**: the backend uses only the filesystem, `node:os` and Chromium (`shell/contract.ts`: systemInfo, blocklist, gpuInfo, places, files, storage). No D-Bus client exists. Phone services are new work.
- **Does not carry over**: `nixos/session.nix` (a systemd unit for user `kiosk` uid 1000 on tty1, `WLR_RENDERER=pixman`), `nixos/chromium.nix:48-55` (uid 1000 bus path, Nix `CHROME_DEVEL_SANDBOX` and `LD_LIBRARY_PATH`), `seal.nix`, `image.nix`, `kernel.nix`. On the phone the renderer is `gles2` (as `nixos/gpu.nix:37`), not pixman.
- Fonts: `shell/app/src/styles/tokens.css` names Noto Sans and DejaVu Sans; install `font-noto` and `font-dejavu` on the phone for the same metrics.

## Layout of the second target

The VM target is untouched; the phone gets its own folder and a platform switch whose default is today's behaviour.

```
shell/src/platform.ts           paths, launcher, environment, service hooks
shell/src/platform/nixos.ts     today's defaults (backend.ts:18-34), the default
shell/src/platform/alpine.ts    the phone: /usr/lib/chromium/chromium, uid 10000, profile and
                                downloads under /home/user
phone/build.sh                  the backend (as build-image.sh) and chromium-launch, both aarch64 musl static
phone/session.sh                starts the compositor and the backend as the phone user
phone/sway.conf                 or a cage invocation; WLR_RENDERER=gles2, no borders
phone/greetd.toml               a greetd session for it, for when it replaces Phosh
phone/policies/carlos.json     the policies from nixos/chromium.nix
phone/smoke.sh                  the phone's boot-check: over SSH, start it, wait for the markers, take a screenshot
phone/PLAN.md                   this file
```

Start without the switch: the backend already takes every path as a flag, so `phone/session.sh` passing `--launcher`, `--chromium`, `--user-data-dir`, `--home`, `--downloads` and `--web` may be all the phone needs. Add `--platform nixos|alpine` (default: today's behaviour) only when something differs that a flag cannot say, such as the phone services. Smoke-test markers: `carlos-shell: page ready` (`backend.ts:76`) and `[page info] web identity` (`web/app.js:139`), plus the manifest at `http://127.0.0.1:8471/.well-known/manifest.webmanifest`.

## First experiment

Smallest step, written only to `/tmp` on the phone, Phosh untouched. It answers the two biggest risks: whether the phone's Chromium installs the shell as an Isolated Web App, and whether controlled-frame tabs load.

1. Build (on the Mac builder, or anywhere with zig 0.16.0): the backend with `SCRIPTC_TARGET=aarch64-linux-musl` as in `shell/build-image.sh`, plus `web/` and light's `client.js` staged as it does; `chromium-launch` for aarch64 musl, static. Check both with `file` (aarch64, statically linked).
2. Copy to the phone under `/tmp/carlos-user/`: `bin/carlos-shell`, `share/carlos-shell/` (web, light), `chromium-launch`.
3. Over SSH as `user`, run it nested inside Phosh: `XDG_RUNTIME_DIR=/run/user/10000`, `WAYLAND_DISPLAY` = the socket in `/run/user/10000` (`wayland-0` on this phone), then `WLR_BACKENDS=wayland cage -- /tmp/carlos-user/bin/carlos-shell --launcher /tmp/carlos-user/chromium-launch --chromium /usr/lib/chromium/chromium --user-data-dir /tmp/carlos-user/profile --home /tmp/carlos-user/home --web /tmp/carlos-user/share/carlos-shell/web -- --ozone-platform=wayland --no-startup-window`. Start long-running things with `systemd-run --user` so they outlive the SSH session. If cage doesn't nest, try sway with a minimal config.
4. Probe a tab: `CARLOS_OPEN=https://example.com` (`backend.ts:85-86`).
5. Success: the manifest answers on 127.0.0.1:8471; the log shows `page ready`, `shown carlOS`, and `web identity` with `webdriver:false`; example.com loads in a tab; a `grim` screenshot shows the shell.
   - A 60 s timeout at `app.ts:604`: this Chromium doesn't install the IWA in dev mode.
   - Blank tabs: controlled frames are missing from the build.
6. Undo: stop the units, then `rm -rf /tmp/carlos-user`. Nothing else was written.

## Results

**First experiment, 2026-11-21: the shell runs on the phone.** Built on the Mac (`/tmp/phone-build.sh`: the backend with `SCRIPTC_TARGET=aarch64-linux-musl` and `--npm-static @lightstart/light`, `chromium-launch` with `zig cc -target aarch64-linux-musl -static -O2`; zig 0.17.1; no builder VM), both static aarch64. Run on the phone from `/tmp/carlos-user` as a user unit, nested in Phosh:

```sh
systemd-run --user --unit=carlos-exp --collect --setenv=XDG_RUNTIME_DIR=/run/user/10000 \
  --setenv=WAYLAND_DISPLAY=wayland-0 --setenv=WLR_BACKENDS=wayland --setenv=CARLOS_OPEN=https://example.com \
  /usr/bin/cage -- $U/bin/carlos-shell --launcher $U/chromium-launch --chromium /usr/lib/chromium/chromium \
  --user-data-dir $U/profile --home $U/home --downloads $U/home/Downloads \
  --web $U/share/carlos-shell/web --light $U/share/carlos-shell/light -- --ozone-platform=wayland --no-startup-window
```

- `page ready`: Alpine's Chromium 156 installs the shell as an IWA in dev mode (risk 2 cleared).
- `tab loaded https://example.com/`: controlled frames work in Alpine's build (risk 1 cleared).
- `gpu ANGLE (FD618, OpenGL ES 3.2 Mesa 26.1.6) (hardware)`: hardware rendering on the Adreno 618; cage nested with the GLES2 renderer.
- `shown carlOS · redmi · 6.14.7-sm7125`; the user saw the shell in its window.
- **Open:** `[page warn] web identity unknown: Cannot access contents of the page. Extension manifest must request permission to access the respective host.` On the VM (157) this logs `web identity … webdriver:false`; on 156 the probe can't read the frame. Find out whether it's the version or a missing permission before trusting the user-agent and automation-marker policy on the phone.
- Fonts `font-noto` and `font-dejavu` weren't installed: fallback fonts.
- cage noted `wayland-touch-seat0 cannot be mapped to an output device` when nested; touch inside the nested window is untested.

**Second step, 2026-11-21: a repeatable session and check.** `phone/build.sh` (laptop: the cross-compile as the Mac job `/tmp/phone-build.sh`, fetched to `phone/dist/`), `phone/session.sh` (phone: sway with the VM's configuration plus the phone's scale, running the backend with the phone's paths; `--nested` inside Phosh), `phone/smoke.sh` (laptop: deploys to `/tmp/carlos-user`, starts the session nested as the user unit `carlos-phone`, checks the markers and what a site sees through `phone/identity-echo.py`). sway rather than cage, so the Settings display page (sway's IPC) works on the phone too; `apk add sway` on the phone. Nested, phoc gives sway a 720-pixel window, so `--nested` uses scale 2: the page sees the phone's 360 logical pixels (`360x753`, ratio 2); the real session uses scale 3 on the 1080-pixel panel. sway moves what it starts out of the unit: the backend's lines are in the user journal under `sh[pid]`, read by time. Result on 7581e98: 6 passed, 1 failed (below).

**For the shell: the first request of a tab can carry the ControlledFrame brand.** `phone/smoke.sh` saw `sec-ch-ua: …, "ControlledFrame";v="156"` on a tab's first navigation in two runs of three (the page's own `navigator.userAgentData` and later requests were clean). `web/apps/browser.js:567` marks a tab ready on its about:blank `loadstop` and then sets `src`; but about:blank can finish loading before the backend has run `Emulation.setUserAgentOverride` for that target (`src/app.ts:827-865`, after `denyPermissions`, `Network.enable` and `Page.setDownloadBehavior`), and the browser sends the navigation request before the override exists. A fast VM wins the race; the phone often loses it. Proposed fix, in the shell's files (not done here, the shell session had them open): count the controlled frames being configured in `configureAttached` and expose `framesSettled()` (resolves when none is in flight) in `contract.ts`; on loadstop, `browser.js` awaits `desktop.call.framesSettled()` before `tab.ready = true`. The attach event precedes the page's bridge call on the same pipe, so the count already includes the new tab. Setting the override first in `configureAttached` narrows the window too. `phone/smoke.sh` checks it ("no request carries the ControlledFrame brand"). The page's own probe (`web/app.js:136-142`, `executeScript` in the frame) fails on 156 with "Cannot access contents of the page"; the server-side check replaces it on the phone.

**Third step, 2026-11-21: touch, and a session of its own.** Nested, touch reaches the shell (a tap opens Start) but the on-screen keyboard doesn't come up: squeekboard serves phoc's own clients, not a compositor nested in one. `phone/install.sh` installs the build to `~/.local/opt/carlos` (state `~/.local/share/carlos`) and `/usr/share/wayland-sessions/carlos.desktop`, so Phrog (the phone's greetd login screen) offers carlOS next to Phosh; `--uninstall` removes both. Without `--nested`, `session.sh` maps touch to `DSI-1`, starts squeekboard, and runs sway under `systemd-inhibit --what=handle-power-key`: logind would otherwise power the phone off on a short press (Phosh normally takes the key), and sway binds the power key to `exit`, back to the login screen. Chromium writes a launcher entry for the IWA it installs; `session.sh` sets `XDG_DATA_HOME` to the session's state so it stays out of Phosh's app grid (five stray entries from the first runs were removed). The session hasn't been tried from the login screen yet.

**Fourth step, 2026-11-21: the session from the login screen runs.** Two fixes first: Phrog drops a session whose `Exec` it can't see, and `~/.local` is private (700), so the entry runs `/usr/local/bin/carlos-session` (root-owned, installed by hand so far: add it to `install.sh`), which execs the user's `session.sh`; and the session's output went to the console (`/dev/tty7`), so `session.sh` sends it to the journal (`journalctl --user -t carlos-session`). The first login showed a black screen (Chromium running, sway with no window; no log then); the second came up in two seconds: `page ready`, hardware GPU, the shell full screen on the panel (tab strip, address bar, taskbar; no status bar), and the page's own identity probe passed there (`web identity {"webdriver":false,…}`). sway logs `Atomic commit failed: Resource busy` / `Page-flip failed on output DSI-1` a few times at start. **The on-screen keyboard doesn't show yet:** this postmarketOS ships `phosh-osk-stevia`, not squeekboard (`session.sh` now starts whichever exists); it runs under sway, takes `sm.puri.OSK0`, but neither a focused field nor `SetVisible true` over D-Bus draws it. Next: whether stevia works outside Phosh at all (it may expect phoc's protocols), squeekboard from apk, or the shell drawing its own keyboard (the design's, sending keys over CDP), which also avoids Wayland input methods altogether.

**Fifth step, 2026-11-22: the full session in daily-use shape.** The phone layout is built (see
[`LAYOUT.md`](LAYOUT.md), Milestones) and was tried by touch in the session started from the login
screen (logged in with the PIN through Phrog by the touch tool). Found on the way, all fixed:
- A profile that already held the shell IWA reinstalled it at every start under a new random origin
  and opened the old one: the page never connected on a second login. The backend now reuses a
  single existing install (`installedOrigins` in `shell/src/app.ts`).
- Chromium keeps an installed app's window at least 500 px wide: sway gives the shell 540 logical
  pixels (scale 2) and the page zooms itself to 360 (`shell/app/src/lib/size.js`).
- The session had no sound: Phosh starts PulseAudio from its autostart, so `session.sh` does too;
  the volume falls back to `pactl` when PipeWire has no default sink.
- After `output power off`, the panel's first `power on` commit can fail (`Backend commit failed`):
  `setScreen` checks sway's outputs and asks again.
- The status bar's drag down was taken by Chromium as a scroll (`touch-action: none`).
- The shell's keyboard took focus from a page's frame on every key: each key now gives it back
  (blur, then focus), and the field-left report right after a key is ignored.
- A long press on the shell's page opened Chromium's context menu (Back, Reload, Inspect): blocked
  at Compact outside fields.
- Testing notes: Phrog blanks its screen and a touch doesn't wake it (only the power key):
  `systemctl restart greetd` while no session runs brings it back. A nested sway outlives Phosh;
  pick the running sway's socket by its pid (`sway-ipc.<uid>.<pid>.sock`). Screenshots of the
  greeter need root and `XDG_RUNTIME_DIR=/run/user/<greetd uid>`.

## Then

1. ~~The `phone/` folder with `phone/session.sh` and `phone/smoke.sh`~~ done (above); the platform switch only if flags are not enough.
2. **The phone's layout**, planned in detail in [`LAYOUT.md`](LAYOUT.md). The shell today draws the desktop (Expanded): a taskbar, windows, a Start panel. A phone is Compact, and `design/GUIDELINES.md` (the concepts at each size) with the phone canvas (`design/mobile`, `design/renders/mobile/`) says what it becomes: Start is the home screen of tiles with the dock row and the search field; a status bar on top and the gesture bar below instead of the taskbar; every app full screen; an app's places as pivots and its commands as the touch command bar at the bottom; flyouts as sheets; quick settings pulled down; the browser's address at the bottom and its tabs as a page of cards. The shell picks the layout from the size class (under 600 px wide: Compact), so one shell serves both; the components' touch forms are in `design/system/kit.mjs`. This is the largest piece of the phone work.
3. Touch, the on-screen keyboard (squeekboard needs the compositor's input-method support; or the shell draws its own and sends keys over CDP) and screen rotation.
4. Phone services in the backend, probably through a small helper that owns D-Bus and speaks JSON over a socket: battery (sysfs or UPower), power key, lock and suspend (logind and the compositor), Wi-Fi (NetworkManager), modem and SMS (ModemManager), haptics (feedbackd), rotation (iio-sensor-proxy).
5. A greetd session, selectable next to Phosh, before it ever becomes the default.

## Working beside the other sessions

`AGENTS.md` (root) says how to work the Mac and how sessions share it. In short: the phone's
first experiment needs no builder (one cross-compile); the phone work keeps to `phone/` and the
platform code; a change the VM image needs as well (the backend, the shell's layout) is its own
commit, checked with `scripts/boot-check.py` before it is pushed to the Mac.

## Risks, ranked

1. Controlled frames in Alpine's Chromium 156: a runtime flag can't add what the build left out.
2. The IWA dev-mode install on 156 (`--install-isolated-web-app-from-url`, the fixed loopback port).
3. Static linking: verify the binaries before trusting them.
4. Chromium's sandbox and user namespaces on this kernel; Alpine's launcher wrapper vs `chromium-launch`.
5. Renderer: freedreno with `gles2`, nested under Phosh, untested.
6. Session: Phosh owns the seat; nesting first, greetd later.
7. Policies need root; profile and downloads must leave `/tmp` once it's real.
8. Phone services and input: none of it exists yet.

## Decided on 2026-11-21

- carlOS goes to the phone as a session on postmarketOS first; the base stays postmarketOS while
  the shell is made a phone, and the desktop stays NixOS (sealed, A/B, its own Chromium). Moving
  the desktop to Alpine was weighed and not taken: Chromium is most of the size and memory on any
  base, musl saves ~40 MiB, and the seal and the source-built Chromium would be lost.
- Stages: (1) the shell runs on the phone (the first experiment), with Alpine's Chromium if it has
  IWAs and controlled frames, else Nix on postmarketOS for carlOS's layer only (Chromium 157 and
  the shell); (2) the phone's layout (Compact), input, the phone services and a greetd session;
  (3) sealing, by a NixOS image on postmarketOS's kernel and firmware or by verity and A/B on
  postmarketOS, chosen once (2) works.
- The phone's GPU (Adreno 618, freedreno) offers full OpenGL ES 3: Chromium should get the GPU
  there, unlike in UTM (PLAN.md, "The GPU in UTM").
- This work belongs to the phone session; the other sessions keep off the phone.

## Security on the phone

Noted 2026-11-23 by the desktop session, for this session to take up when it suits; nothing on
the phone was changed. The desktop image now encrypts its data at rest and boots verified
(`nixos/data.nix`, `nixos/seal.nix`, `scripts/sign-image`, PLAN.md "Done on 2026-11-23"). On the
phone, only part of that can carry over:

- **No TPM, no Secure Boot with our keys.** The Snapdragon 720G keeps its key store in
  TrustZone (QSEE), which mainline Linux cannot use, and the boot chain is Qualcomm's and
  Xiaomi's: the bootloader was unlocked for postmarketOS and cannot be relocked with our keys.
  So no key sealed to the boot state and no PIN checked by hardware.
- **Encryption at rest with a passphrase does carry over.** postmarketOS has full-disk
  encryption (LUKS, chosen at install) unlocked in the initramfs by `unl0kr`, its touch
  on-screen keyboard. The idea is the desktop's; the key is only as strong as the passphrase.
  The desktop's `pkgs/pin-prompt` reads a keyboard, so `unl0kr` is the one to use here (its look
  could follow carlOS's later).
- **Powerwash carries over:** erasing the LUKS key slots makes the data unreadable at once on any
  LUKS disk; a reset then reinstalls or reformats the data.
- **Settings' Security page** reads the desktop's root runner (`/run/carlos/security.json`);
  on the phone it would show "Not encrypted" and offer TPM actions it cannot back. It needs the
  phone's own answers (LUKS present, passphrase rather than TPM) and to leave out what the phone
  cannot do, as the status bar already does for missing devices.

## Later decisions

- **Which Chromium on the phone.** Alpine's (156, no extra space, but a version and build that carlOS doesn't control), or carlOS's own nixpkgs Chromium 157 through the Nix package manager installed on postmarketOS (one Chromium everywhere; costs about 1 GB and needs Nix's Mesa with freedreno set up outside NixOS).
- **Alpine instead of NixOS for carlOS itself**, so the VM and the phone share one base. Thought for later.
- **NixOS on the phone** would mean carrying postmarketOS's device work (kernel, U-Boot chain, modem helpers, firmware) into Nix; only worth it once the shell works on the phone.
