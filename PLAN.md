# carlOS: the plan

A minimal, sealed NixOS whose whole interface is one full-screen page: the shell, an Isolated
Web App on one Chromium (built from source by nixpkgs), with the apps inside it, the web browser
among them; its tabs are `<controlledframe>` elements. A Light backend drives Chromium over the
DevTools protocol. The browser's interface is ours and implements what we use; against
fingerprinting it blends in as Chrome on Linux. Development happens in VMs inside it. Built on
the Mac (aarch64 first) by `scripts/builder`.

Each step ends built, measured (`scripts/measure`, `measurements.md`), booted
(`scripts/boot-check.py`) and committed.

## Done

- Workshop: nix-darwin on the Mac, `scripts/builder` (a builder VM run as the user, no sudo),
  `scripts/boot-check.py` (boots an image headless, passes when the page has drawn, `--run`
  commands over the serial console).
- Trim: no GPU drivers in the VM image (pixman, software rendering); a systemd-repart disk whose
  EFI partition boots the unified kernel image directly (no bootloader, no installer, no Nix);
  the VM kernel (`kernel/vm.config` on tinyconfig, every driver built in, nftables firewall).
- Seal, part 1: perlless activation, /etc a read-only EROFS image, users written at build time,
  an empty machine-id for a fresh ID each boot.
- Phase 1 below.

## Architecture

```
kernel → systemd → sway (one full-screen window; no XWayland)
                     └─ Chromium, one profile: the shell, an Isolated Web App (isolated-app://)
                          ├─ own apps: Light views inside the shell (Settings, Files, …)
                          └─ the browser app: each tab a <controlledframe>, all in one
                             persistent partition ("persist:web"), its requests intercepted
shell backend (scriptc)
  ├─ chromium-launch (C): drops capabilities, maps its stdin/stdout to fds 3/4, execs Chromium
  ├─ CDP client over that pipe (--remote-debugging-pipe)
  ├─ the shell's bridge (Light's __desktop contract over Runtime.addBinding)
  └─ web policy on each controlledframe's target: user agent and client hints of
     Chrome-on-Linux (without the "ControlledFrame" brand Chromium adds), no automation marker
```

Why `<controlledframe>`: a probe on Chromium 157 showed a page inside one behaves as a top-level
tab: `window.top === window`, its own cookies (even `SameSite=Strict`) come back, the server
sees `Sec-Fetch-Dest: document`, `Sec-Fetch-Site: none`, the same user agent; and the embedder
can observe and block its requests. A plain iframe is refused by the app's CSP, and would be
third-party anyway. It needs the shell to be an IWA (manifest with `permissions_policy`
`controlled-frame` and `cross-origin-isolated`, an icon of at least 144 px, a strict CSP with
Trusted Types), installed for now with `--enable-features=IsolatedWebApps,IsolatedWebAppDevMode`
and `--install-isolated-web-app-from-url`; later from a bundle signed with our key.

Rules: never `Runtime.enable` on web targets (it is detectable); no `--enable-automation`; web
content never reaches the backend; Chromium's sandbox stays on. Electron is not used: Chromium
itself is driven over its pipe. Light may change where a real need asks.

## Phases

### 1. Chromium boots in the image — done
`pkgs/chromium-launch` (no capabilities, the DevTools pipe on its stdio) starts nixpkgs'
unwrapped Chromium 157 under cage: without the wrapper's GTK, PipeWire, VA-API, Kerberos and
xdg-utils (and their GStreamer, Python, Perl). Renderers run under seccomp in their own user
and PID namespaces. 1591 MiB system, 611 MiB disk, smaller than the WebKitGTK image it
replaces. Managed policies switch off Google services, sync, telemetry and prefetching.

### 2. The shell backend speaks CDP — done
`shell/` (scriptc, cross-compiled on the Mac by `shell/build-image.sh` into a static aarch64
executable; `pkgs/carlos-shell` takes it in) serves the shell page with light's asset server,
starts Chromium through chromium-launch with `--remote-debugging-pipe` and carries light's
`__desktop` bridge over CDP, so a light desktop page runs unchanged. Bridge calls count only
from the main frame's own context at the shell's origin (an iframe's are refused, tested).
Chromium opens an app window on an empty `data:` page (it refuses `about:blank` as an app URL
and falls back to an ordinary window), the bridge goes in, then the shell page loads. Still to
do: move the Chromium host into light (issue + PR) once phase 3 has shaped it; package scriptc
in Nix so the backend builds inside the image's build, not on the Mac.

### 3. The shell as an Isolated Web App, tabs as controlled frames — done
- sway in place of cage (no XWayland, -87 MiB). The shell's window is the one Chromium opens
  for the installed app, made fullscreen by the backend over CDP (no `--kiosk`, no startup
  window).
- The shell is an IWA (`shell/web/manifest.webmanifest`, an icon, `src/iwa.ts` serving it at
  a loopback root for the dev-mode install: the installer refuses a URL with a path), the
  bridge trusting its `isolated-app://` origin. Light's client runs under the IWA's CSP, and
  so do light's views (read through: `html` puts only a template's static markup through
  `innerHTML`, never a value; no `eval`): the page needs one identity Trusted Types policy
  named `default`, installed before light's modules load. Not usable in an IWA: the inline
  import map light's desktop server injects (the shell imports by path instead), the inline
  `__PRERENDERED__` marker of `light build --prerender`, and theme presets that fetch a font.
- The browser app (`shell/web/app.js`): tabs as `<controlledframe partition="persist:web">`,
  each opened on about:blank (hidden: an empty tab shows the shell's own page) and navigated
  by setting `src`, which the server sees as typed (`Sec-Fetch-Site: none`, tested); new
  windows as new tabs; back, forward, reload.
- Each controlled frame's target is paused on attach and given the browser's user agent and
  client hints without the `ControlledFrame` brand (tested on the header and in the page);
  `--disable-blink-features=AutomationControlled` makes `navigator.webdriver` false, checked
  in the real window.

### 4. The browser we need
- ~~Reach the web~~: done, a development image opens `https://example.com` at startup
  (`CARLOS_OPEN`, `nixos/debug.nix`), the page logs `tab loaded <url>`, and the boot check
  passes on that line (`--expect`): the site paints inside a controlled frame in the real
  window, over TLS through the VM's network.
- ~~Fonts~~: the base is Noto's Latin, Greek and Cyrillic set and colour emoji (+10 MiB over
  DejaVu); other scripts (Noto's full set, 49 MiB; CJK, 62 MiB) show as boxes until phase 6
  installs them as packs on demand.
- ~~Address bar, tabs, back/forward/reload, keyboard shortcuts, downloads~~: done. Keys typed
  in a page never reach the shell, so a content script in each tab catches the shortcuts and
  reports them over the console with a per-tab random token the page cannot read. Downloads
  come only from controlled frames, land in /var/lib/carlos/downloads under a name the
  backend chooses (a server's `../../evil.txt` becomes `evil.txt`, tested), with a panel.
- Permission prompts: in the real window a site asking for the microphone or notifications
  hangs at "asking…" (test-pages/perm.html served from the Mac): no `permissionrequest`
  reaches the shell and the app window has no prompt of its own, so nothing answers; headless
  auto-denied. Next: answer over CDP (`Browser.setPermission` on the frame's origin, denied by
  default, the mockup's prompt when the user is asked), and check geolocation over https.
- ~~Blocking~~: done, by host, through each controlled frame's request interceptor
  (`http://*/*` and `https://*/*`, blocking), against a Set the page builds from the backend's
  `blocklist()` (nixpkgs' StevenBlack hosts file, the one file of its package, so the list
  updates with the image; ~80k hosts load in ~90 ms); a request is blocked when its host or
  any parent domain is listed, never a tab's own document; a count per tab shows in the
  toolbar. Tested with a blocked and an allowed host on a local server.
- Pop-ups: `newwindow` → `event.window.attach(frame)` into a new tab (the frame must have no
  `src` yet); the pop-up opens and loads there. Whether it keeps its opener is unconfirmed:
  headless, the test's click stalled; its test is skipped until the image can show it.
- Permissions: every `permissionrequest` is denied and logged (a prompt comes later). Headless
  Chromium never raised the event, for geolocation or the microphone; test skipped, to revisit
  in the image.
- ~~Client hints~~: done, copied from the shell's own page (`navigator.userAgentData` and
  `getHighEntropyValues` over CDP, the manifest granting `ch-ua-high-entropy-values`), so the
  brand order matches a real tab's; controlled frames stay paused until the hints are known.
- Fingerprint, checked against public tests from the image (`scripts/screenshots.py` on
  bot.sannysoft.com, browserleaks.com/javascript, creepjs): the identity passes (no automation
  markers, a plugin list, sane navigator values). Flags: no WebGL ("Canvas has no webgl
  context"; CreepJS "56% like headless") in the check VM, which has no 3D device, so to re-read
  from UTM where the GPU is; the UTC timezone (a Settings item: the OS should carry one); the
  minimal font set, which few machines share (a trade-off to weigh against on-demand packs);
  WebRTC exposing the public address as any Chrome does (the `WebRtcIPHandling` policy can
  stop it). Engine patches wait for a build server.

### 5. Seal, part 2
- ~~Read-only store under dm-verity~~: done, `nixos/seal.nix` (the image `vm-sealed`): the
  store on an EROFS partition under a dm-verity hash partition, the root hash in the UKI, a
  tmpfs root, /etc the read-only image it was, /var on one writable partition, the browser's
  profile under /var/lib/carlos. Two findings on the way: repart formats EROFS with the
  image's 512-byte sector unless told `-b4096`, and libblkid names only the 4 KiB kind, so
  without it udev never marks the verity device ready; and systemd's GPT generator mounts the
  ESP at /boot whatever the partition's flags, so its units are masked. Disk 604 MiB.
- ~~A/B updates~~: done, tested end to end by `scripts/update-check`: a VM on version A
  fetches version B from the Mac with `systemd-sysupdate` (the UKI into the ESP, the store and
  verity partition into the empty second slots), reboots onto B, and B's session comes up and
  loads a page. systemd-boot (a static file on the ESP, no installer) takes the newest UKI;
  boot counting (three tries) falls back to the previous version if B never reaches its
  session, and the blessing marks it good when it does. The published partitions carry their
  partition UUID in the file name (`@u`), which sysupdate sets on the slot: the initrd finds
  the store by it (half of the UKI's root hash). `scripts/publish` and `scripts/serve-updates`
  serve an update from the Mac; a real update server later. Updates are not signed yet
  (`Verify=no`): signing SHA256SUMS with our key comes with that server.
- ~~No root login and no emergency shell outside development images~~: done, the image
  `vm-release` (`nixos/release.nix` in place of `nixos/debug.nix`): root's login is refused on
  the console (tested), the initrd has no emergency shell, no development tools.
- The shell as a signed web bundle (our key) installed by policy, not through IWA developer
  mode: nice to have, not a blocker. Linux Chromium 157 reads `IsolatedWebAppInstallForceList`
  but refuses a bundle signed with our own key ("Not in the managed allowlist": Google's list);
  it would take a one-function Chromium patch, so a build server. What it would add is small
  for us: the shell's files already come from the verity-protected store and update with the
  image. The remaining difference is that developer mode trusts whatever answers on the
  shell's loopback port (8471), which only a program already running on the machine could
  take, and the backend binds it before Chromium starts.

What the locked nixpkgs provides: `image.repart.verityStore.enable` (module
`nixos/modules/image/repart-verity-store.nix`) makes the store partition an EROFS image under
a dm-verity hash partition and writes the root hash into the UKI on the ESP, with the
partition ids `00-esp`, `10-store-verity`, `20-store` by default; the repart module expects
sysupdate-style A/B labels (a version in the label, short enough to increment); and
`systemd.sysupdate` (`nixos/modules/system/boot/systemd/sysupdate.nix`) declares the
transfers (new UKI, store and verity partitions from an update server), the timer that
checks, and an optional reboot once a new version is installed.

### 6. Apps and development VMs
Light views inside the shell (with the `default` Trusted Types policy of phase 3, and the
`lc-*` components' stylesheets served from the shell's own origin), each with narrow backend
capabilities. The shell's look: `design/` (three directions as mockups, Mac-like, Flat and Metro, listed in `design/index.html`,
and `design/light-components.md`, which maps each piece to light's components, the mockups'
tokens to light's theme variables, and what an IWA forbids: a local icon source, no Google
font). In this order:
1. Settings: network, display, power, installing updates, font packs on demand (a script's
   fonts installed when asked for, or offered when a page shows boxes).
2. Files: the user's data and downloads.
3. Dev VM terminal: microvm.nix VMs with git/node/pnpm. The monitors nixpkgs offers for
   arm64, measured: cloud-hypervisor 83 MiB, crosvm 100 MiB, firecracker 67 MiB (no display;
   fine for a VM reached from the shell's terminal), QEMU 1.5 GiB (out).
4. Notes and other own Light apps.

## Done on 2026-11-23: verified boot and the PIN on the screen

- Secure Boot on carlOS's own keys (`scripts/make-keys`; private keys on the Mac only, public
  ones in `keys/`): systemd-boot enrolls them from the ESP at the first boot (`/loader/keys/auto`,
  `secure-boot-enroll force` in these VM images; a real machine's image will enroll by hand),
  and the firmware then starts only what they signed.
- `scripts/sign-image` signs after the build, on the builder: the UKI rebuilt by ukify with
  `.pcrpkey` and `.pcrsig` (PCR 11 for each boot phase) and signed, systemd-boot signed, both put
  in the ESP inside the disk, and the update's UKI. Nix never sees a private key.
- The data partition's key is sealed against PCR 7 (Secure Boot with our keys) and PCR 11
  through our signature: only this machine booting a UKI we signed gets it, and an update needs
  no re-enrollment. With PCR 11 extended by anything else, the TPM refuses (checked).
- `pkgs/pin-prompt`: the PIN asked on the screen in the initrd, in carlOS's look (framebuffer,
  evdev, systemd's password-agent protocol; it takes the VT back when systemd's console agent
  resets it to text).
- Fixed on the way: the kernel lacked efivarfs (boot counting and the stub's measurements were
  invisible to userspace) and /dev/fb0; the machine ID is the firmware's UUID
  (`systemd.machine_id=firmware`), not a new one each boot (a journal directory and a TPM anchor
  on the ESP per boot); bless-boot runs only while the loader counts.
- The QEMU scripts boot with UTM's Secure Boot firmware (nixpkgs' AAVMF stops at "Start boot
  option" under HVF; QEMU's own aarch64 edk2 has no Secure Boot).
- Checked over five boots on one disk: enrollment and Secure Boot on, the PIN and a recovery
  key, the PIN on the screen, Powerwash, a changed PCR 11 refused.

Next: the TPM and Secure Boot in UTM's own VM; a real machine's image (manual enrollment,
Microsoft's keys beside ours for option ROMs).

## Done on 2026-11-22 (evening): encryption at rest and Powerwash

- `nixos/data.nix`: the image ships without its data partition; the initrd makes it at the first
  boot (systemd-repart: LUKS2 holding ext4, the whole free disk, the key sealed by the TPM against
  PCR 7) and unlocks it with the TPM, and with a PIN once Settings sets one (asked on the text
  console in the initrd for now).
- Settings' Security page: set, change or remove the PIN, a recovery key shown once, Powerwash
  (the key slots erased, the partition removed, a reboot makes a new one). The root runner
  answers them (`carlos.requests` in `nixos/updates.nix`: handlers other modules add).
- The QEMU scripts give the VM a TPM (swtpm; `tpm-tis-device,ppi=false`, HVF refuses the PPI
  window). A TPM counts a power cut after a PIN was used as a failed try, and swtpm locks out
  after three: `boot-check.py --disk` powers the VM off, and `--pin` types the PIN.
- Checked in the image, four boots on one disk: first boot, PIN and recovery key, the PIN at
  boot, Powerwash, a new partition; nothing failed but the update timer (no server in the VM).

Next for it: a graphical PIN prompt in the initrd; signed PCR 11 policies with verified boot
(Secure Boot, our own key), so the key is released only to our UKIs; the TPM in UTM's VM.

## Done on 2026-11-22 (night)

- The base has nothing to build or script with: no Python, gnupg, nano, file, ssh client, swaybg,
  gdk-pixbuf or librsvg; Chromium without 218 of its interface languages and Vulkan's debug
  layers. vm-release 1377 → 1296 MiB before the Chromium cut; vm-sealed-gpu 1549 → 1414 MiB.
- The development environment (`nixos/devvm.nix`): Alpine 3.24, its minirootfs pinned in the
  image (4 MiB) and unpacked on first start into `/var/lib/carlos-devvm/root`, run by
  systemd-nspawn with its own 65536 user ids and the host's network where there is no KVM (the
  Mac's VMs, the phone: Snapdragon 720G boots Linux below Qualcomm's hypervisor). apk works in it.
- `pkgs/devvm-agent`: a login shell under a pty per connection, framed (type, length, payload)
  over a Unix socket; static musl, built with zig beside the backend (68 KB).
- The Terminal app: `src/terminal.ts` relays the agent to the page; `apps/terminal.js` draws it
  with xterm.js 6 (vendored in `web/vendor/xterm`). Checked in the image: the taskbar's Terminal
  opens Alpine's `dev:~#`. `tools/terminal-shot.ts` checks the page against a real agent locally.

Next for it: the VM where `/dev/kvm` exists (cloud-hypervisor, the same agent over vsock, the
image's own kernel with vsock, KVM, TUN and NAT; testable on the laptop's hardware or an x86_64
image, not on the M2, which has no nested virtualization); start the container on demand rather
than at boot; the user's projects shared into it; a user other than root inside.

## Done on 2026-11-21 (evening)

- The shell on the design system (tokens, kit), renamed carlOS, and the Flat desktop.
- Settings: Network (from the kernel and iproute2; the image uses dhcpcd, not networkd),
  Display (sway's IPC: modes, scale), Privacy (blocking on/off, what sites may ask for), Updates
  (check, install, restart through a root runner, `nixos/updates.nix`, that takes only those three
  requests; tested against the test update server), About (sealed, versions, memory, storage).
- The browser: no request leaves with the ControlledFrame brand any more (a tab's first address
  waits for the backend's FRAME_READY in its frame; frames never run without an identity); tab
  titles and icons, loading and stop, back/forward state, the address as host and path, search
  (DuckDuckGo) for what is not an address, a new tab page, zoom.
- The session: stopping it ends the backend and Chromium (logind ends the scope; the backend closes
  Chromium on SIGTERM).
- The data partition grows into the disk at boot (`nixos/grow-data.nix`); the image's disk is 32 GB.

Open in the browser: site icons from other origins do not load in the IWA (fetch them through the
backend); controlled frames have no find(); permission prompts; the pop-up's opener.

## The GPU in UTM (found 2026-11-21)

Chromium 157 renders in software in UTM, and cannot do better there. Its GPU process asks ANGLE
for an OpenGL ES 3.0 context and no longer falls back to ES 2. UTM's virtio-gpu offers two
routes and neither gives ANGLE enough: virgl exposes OpenGL ES 3.0 (`eglinfo`: virgl, ES 3.0, no
desktop GL: the host is ANGLE on Metal) without the extensions ANGLE's GLES backend needs, and
Venus exposes Vulkan 1.4 (`vulkaninfo`: Virtio-GPU Venus (Apple M2 Pro)) through MoltenVK, whose
features fall short of ANGLE's Vulkan backend for ES 3.0. Tried, from the console with
`CARLOS_CHROMIUM_FLAGS`: `--use-angle=gles`, `--use-angle=gles-egl`, `--use-gl=egl`,
`--disable-es3-gl-context`, `--use-gl=angle --use-angle=vulkan` with the Vulkan features; each
ends in "eglCreateContext ES 3.0 failed ... ES version fallback is disabled". sway does use the
GPU (gles2). The image keeps Venus and the Vulkan loader for later; real hardware (a native
Mesa driver: the laptop's Iris Xe) is where Chromium's GPU path is to be checked.

Found on the way: stopping `carlos-session` leaves Chromium running (the PAM session moves the
processes into a logind scope that outlives the service), so a restart hands over to the old
Chromium ("Opening in existing browser session") and the new backend finds its port taken.
Fixed: the backend now closes Chromium on SIGTERM (and SIGINT), waits up to 5 s, and kills it if
it is still there.

## Later

The clock at boot: the kernel does not take the RTC's time early (files made at boot are dated
systemd's floor, March 2026, until NTP corrects it), although `CONFIG_RTC_HCTOSYS` is set.
x86_64 and real hardware (with a Mesa for its one GPU), Secure Boot with our own keys, an
update server, a build server for a patched Chromium.
