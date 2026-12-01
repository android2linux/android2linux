# carlos-devvm-agent

A small terminal agent for a carlOS development VM (Alpine, or an Alpine
sandbox). It listens on a stream socket and gives the host a login shell on a
pseudo-terminal, one shell per connection. It is plain C99/POSIX with no
dependencies beyond libc; it is built statically against musl for aarch64.

## Command line

```
carlos-devvm-agent --vsock PORT [--shell PATH]
carlos-devvm-agent --unix PATH  [--shell PATH]
```

- `--vsock PORT`: listen on AF_VSOCK, `VMADDR_CID_ANY`, the given port (in the VM).
- `--unix PATH`: listen on a Unix stream socket at PATH (unlinked first, chmod 0660).
- `--shell PATH`: the shell, run with `-l` (default: `$SHELL`, else `/bin/sh`).

The agent can run as PID 1: it reaps every child and never exits on a client's
error. Each accepted connection is handled by its own child process; the
listener keeps accepting.

## Protocol

Both directions, after the connection is accepted. Frames are: 1 byte type,
then a 4-byte big-endian unsigned payload length, then the payload. Payloads up
to 1 MiB; a bigger length, or an unknown type, closes that connection.

Host → agent:

- type 1 OPEN, payload ASCII `"COLS ROWS"` (e.g. `"80 24"`). Must be the first
  frame; anything else first closes the connection.
- type 2 INPUT, raw bytes written to the pty.
- type 3 RESIZE, payload ASCII `"COLS ROWS"`: `TIOCSWINSZ` on the pty master
  (the shell then gets SIGWINCH).

Agent → host:

- type 2 OUTPUT, raw bytes read from the pty master (each read as one frame,
  reads of up to 64 KiB).
- type 4 EXIT, payload the shell's exit status as ASCII decimal (128+signal if
  killed by a signal), sent once after the shell exits and the pty is drained
  (EIO on read of the master means drained); then the connection is closed.

If the host closes the connection, the agent sends SIGHUP to the shell's
process group and cleans up.

The shell runs after OPEN via `forkpty` with the given window size. In the
child: `TERM=xterm-256color`; `HOME`/`USER`/`PATH` are kept if set, else
`HOME=/root` and `PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`;
`chdir(HOME)`; the shell is exec'd as a login shell.

## Testing

```bash
node pkgs/devvm-agent/test.mjs
```

The script compiles `agent.c` with `cc` into a temporary directory, starts it in
`--unix` mode on a temporary socket, and checks OPEN/output, RESIZE (`stty size`
prints `30 100`), EXIT with status 3 plus the close, and two simultaneous
connections getting independent shells. It prints `ok N - name` /
`not ok N - name` and exits non-zero on any failure.

Build with Nix:

```bash
nix-build -E 'with import <nixpkgs> {}; pkgs.pkgsStatic.callPackage ./pkgs/devvm-agent { }'
```
