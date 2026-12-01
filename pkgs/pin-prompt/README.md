# carlos-pin-prompt

A small graphical password agent for the initrd.  At boot systemd-cryptsetup
asks for the data partition's PIN, or for its recovery key when the TPM cannot
unlock it.  It does so through systemd's ask-password protocol.  The agents
systemd ships talk to `/dev/console`, which on this machine is not the screen
the user is looking at, so this program answers the questions itself: it draws
a full-screen prompt on the framebuffer and reads the keyboard from evdev.

It uses libc and Linux headers only.  The build installs the Terminus 16x32
bold PSF2 font next to the binary.

## Command line

```
carlos-pin-prompt [--ask-dir DIR] [--fb PATH] [--fb-geometry WxH]
                   [--tty PATH|none] [--input DIR] [--font PATH]
                   [--snapshot FILE] [--keys-stdin] [--once]
```

* `--ask-dir` — where systemd writes `ask.*` files (default
  `/run/systemd/ask-password`).
* `--fb` — framebuffer device (default `/dev/fb0`).  A regular file needs
  `--fb-geometry WxH` and is used as a 32-bpp XRGB8888 test buffer.
* `--tty` — terminal put in `KD_GRAPHICS` while the prompt is shown (default
  `/dev/tty1`); `none` leaves terminal modes alone.
* `--input` — evdev directory (default `/dev/input`).  Every device that
  reports `EV_KEY` with `KEY_ENTER` is opened and grabbed while the prompt is
  visible.
* `--font` — uncompressed PSF2 font.  Without it the program still works but
  draws no text.
* `--snapshot` — test hook: after each redraw write the frame as a binary PPM.
* `--keys-stdin` — test hook: read keys from standard input instead of evdev.
* `--once` — exit after answering one question.

Keys: digits, letters and `-`; Backspace corrects; Escape clears; Enter sends
if at least one character was typed.  A US keymap is assumed.

## The protocol, briefly

The directory holds INI files named `ask.*`.  Each has an `[Ask]` section with
`PID=`, `Socket=`, `AcceptCached=`, `Echo=`, `NotAfter=` (CLOCK_MONOTONIC
microseconds, 0 for no deadline), `Message=`, `Icon=` and `Id=`.  The program
watches the directory with inotify and scans it once at start.

A question whose `NotAfter` has passed, or whose process is gone, is ignored.
The answer is one datagram sent to the `Socket` path (an `AF_UNIX`
`SOCK_DGRAM` socket): `+` followed by the password bytes, no newline.  A cancel
answer (`-`) is never sent.  When the question file disappears the prompt is
hidden and the next oldest waiting question is shown.

If the same question (same `Id` and `Message`) is asked again within two
seconds of an answer, the program assumes the answer was wrong and adds
"That was not right. Try again." above the field.

## Testing

```sh
python3 pkgs/pin-prompt/test.py
```

The test compiles `prompt.c` with `cc`, creates a temporary ask directory and a
datagram socket, writes a question, runs the program against a 1280x800 file
framebuffer with `--keys-stdin`, types `2468` (plus a wrong digit and a
Backspace) and checks that exactly `+2468` arrives.  It also checks that a
deleted question and an expired `NotAfter` send nothing.  The captured frame is
written to `/tmp/pin-prompt-test.png` for inspection.
