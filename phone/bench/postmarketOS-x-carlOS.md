# postmarketOS x carlOS

postmarketOS as it ships, with its interface (Phosh), against carlOS, the distro built on top of
it, which replaces that interface with its own shell: the shell's page and its tabs in one Chromium,
under sway, with a small backend. Same phone, same base below the interface (Alpine and
postmarketOS v26.06, the kernel, the drivers, the modem, Chromium 156), so every difference here
comes from what carlOS changes.

Measured 2026-11-22 on a Xiaomi Redmi Note 9 Pro Max (excalibur: Snapdragon 720G, 6 GB), three
fresh boots of each, alternating, medians. Harness: [run.py](run.py) and [bench.py](bench.py); the
six records are in [results/](results/). carlOS at 906c502.

## Results

| | postmarketOS (Phosh) | carlOS | |
|---|---|---|---|
| **Memory used, four sites open** | 1911 MB | **1400 MB** | **511 MB less (−27 %)** |
| The interface's own memory (PSS), four sites open | 1207 MB | 843 MB | |
| **CPU busy at rest, four sites open** (Wikipedia in front) | 1.22 % | 1.30 % | the same |
| Memory used at rest, nothing open | 1209 MB | 1188 MB | the same, with carlOS's Chromium running |
| CPU busy at rest, nothing open | 0.51 % | 0.87 % | carlOS carries its Chromium |
| Speedometer 3 | 3.52 | 3.58 | the same (+1.7 %) |
| Reload, warm (ms): Wikipedia, Hacker News, OpenStreetMap, Lichess | 1023, 489, 1132, 998 | 1046, 624, 1115, 781 | the same within noise |
| Interface up after boot | 17.7 s (Phosh started) | 22.2 s (shell drawn) | not the same marker: see below |

"At rest": the screen on, nobody touching the phone, two minutes sampled after a settle. "Nothing
open" is each session as it boots: Phosh with no browser, carlOS with its Chromium (its interface)
and an empty tab. "Four sites open" is both with the same four sites loaded in Chromium.

## What it says

- **Memory is where the architecture pays.** With the same four sites open, the phone has half a
  gigabyte more free under carlOS. Chromium costs the same in both (709 MB under Phosh, 714 MB
  under carlOS, where it also draws the whole interface), but Phosh's stack around it is gone:
  phosh and its keyboard (≈130 MB), phoc (≈67 MB against sway's 39 MB) and the apps a Phosh session
  keeps running (Chatty, GNOME Calls, udiskie, GNOME Online Accounts: ≈265 MB).
- **CPU at rest is the same with sites open.** Once Chromium is running in both, carlOS's interface
  adds nothing measurable (1.30 % against 1.22 %). With nothing open carlOS is higher (0.87 %
  against 0.51 %) because its interface is that Chromium; a Phosh user who opens a browser pays the
  same.
- **Web performance is the same.** Speedometer 3 and warm reloads don't move: drawing the interface
  in the same Chromium as the sites costs the sites nothing.
- **Boot is a few seconds slower at most.** carlOS logs when its shell has drawn (22.2 s); Phosh
  has no such line, so its figure is when the phosh process started (17.7 s), before it draws. The
  compositors start about a second apart; the shell then takes about 5.5 s to start Chromium and
  load its page.

## Idle CPU, fixed on the way

The first series measured carlOS at 3.1 % busy at rest against Phosh's 0.5 %, with five times the
context switches. On the phone, per process: Chromium's GPU process, the page's renderer and its
main process, waking constantly. The causes, fixed one by one and measured after each:

| carlOS | CPU busy at rest, nothing open |
|---|---|
| First series | 3.1 % |
| Start's live tiles no longer turn behind the lock screen (each turn redrew the lock's glass) | 1.26 % |
| No heartbeat: the backend sent the page a message every second, only for Settings' uptime; the lock screen's clock redraws on the minute, not every 10 s | 0.8–0.9 % |
| The browser reads its tab's title only while it's on screen | 0.87 % (this series) |

## How it was measured

- Each run boots the phone straight into the session (greetd's automatic login), waits a minute
  after the interface is up, then samples the system at rest for two minutes with the screen on
  (screen blanking off in both): CPU, context switches and interrupts from /proc, memory used
  (MemTotal − MemAvailable) and each process's proportional memory (PSS), grouped into compositor,
  shell, Chromium, audio and the rest.
- Then it opens four sites in Chromium (Wikipedia's Linux article, Hacker News, OpenStreetMap over
  Rio, Lichess), each loaded and then reloaded from inside the page, measures memory with the four
  open, brings Wikipedia to the front and samples two more minutes at rest, then runs Speedometer
  3.0 in a fifth tab; all through Chromium's debugging port on the loopback.
- In carlOS the sites open as the shell's own tabs; Phosh is unlocked (logind) and Chromium runs as
  an app, as a person would start it, with a fresh profile and the keyring left alone.

## Caveats

- **First loads aren't compared:** carlOS's tabs use the phone's own profile, whose cache already
  held parts of these sites, and Phosh's Chromium a fresh one. Warm reloads compare like with like.
- **Battery wasn't measured**, only the CPU that drains it.
- **Only Chromium's work was compared.** Phosh's native apps (Calls, Chatty, Settings) have no
  carlOS counterpart in these runs.
- In boots with the debugging port on, carlOS logs one Chromium sandbox crash about a minute in
  (seccomp: pwritev2); it doesn't appear without the port and no tab was lost to it.
- CDP's Page.reload sent to a carlOS tab reloads the shell's page and every tab with it (the tab is
  a frame in that page): the harness reloads from inside the page instead. An earlier series hit it
  and was discarded.
