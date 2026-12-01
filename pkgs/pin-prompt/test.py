#!/usr/bin/env python3
"""Tests for carlos-pin-prompt, standard library only.

It compiles prompt.c, creates an ask-password question, runs the program
against a regular file as a fake 32-bpp framebuffer, feeds keys on stdin and
checks the datagram sent back.  TAP output; exit status 1 on failure.
"""
import glob
import gzip
import os
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
PROMPT_C = os.path.join(HERE, "prompt.c")
BIN = None
FONT = None
BG = bytes((0x0C, 0x0E, 0x15))


def find_psf2(tmpdir):
    """Return a path to an uncompressed PSF2 font, or None."""
    names = []
    for d in ("/usr/share/consolefonts", "/usr/share/kbd/consolefonts"):
        names.extend(glob.glob(os.path.join(d, "*.psf")))
        names.extend(glob.glob(os.path.join(d, "*.psf.gz")))

    # Prefer Terminus and the largest glyphs, so the test picture is readable.
    best = None
    best_key = None
    for path in names:
        try:
            if path.endswith(".gz"):
                with gzip.open(path, "rb") as f:
                    data = f.read()
            else:
                with open(path, "rb") as f:
                    data = f.read()
        except OSError:
            continue
        if len(data) < 32 or struct.unpack("<I", data[:4])[0] != 0x864AB572:
            continue
        height, width = struct.unpack("<II", data[24:32])
        key = (0 if "Terminus" in os.path.basename(path) else 1,
               -height, -width, path)
        if best_key is None or key < best_key:
            best_key = key
            best = data
    if best is not None:
        out = os.path.join(tmpdir, "font.psf")
        with open(out, "wb") as f:
            f.write(best)
        return out
    return None


def write_ask(askdir, sockpath, message, not_after=0, ident="test-id"):
    name = "ask.%d" % (os.getpid() * 1000 + int(time.time() * 1000) % 1000)
    body = (
        "[Ask]\n"
        "PID=%d\n"
        "Socket=%s\n"
        "AcceptCached=0\n"
        "Echo=0\n"
        "NotAfter=%d\n"
        "Message=%s\n"
        "Icon=password\n"
        "Id=%s\n"
    ) % (os.getpid(), sockpath, not_after, message, ident)
    tmp = os.path.join(askdir, "." + name)
    final = os.path.join(askdir, name)
    with open(tmp, "w") as f:
        f.write(body)
    os.rename(tmp, final)
    return final


def prepare(base, name):
    d = os.path.join(base, name)
    ask = os.path.join(d, "ask")
    os.makedirs(ask)
    sockpath = os.path.join(d, "s")
    srv = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
    srv.bind(sockpath)
    fb = os.path.join(d, "fb.raw")
    return d, ask, fb, sockpath, srv


def program(args, feed=None):
    p = subprocess.Popen(
        [BIN] + args,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if feed is not None:
        p.stdin.write(feed)
        p.stdin.flush()
        p.stdin.close()
    return p


def args_for(ask, fb, snapshot=None):
    a = [
        BIN,
        "--ask-dir", ask,
        "--fb", fb,
        "--fb-geometry", "1280x800",
        "--tty", "none",
        "--input", "/nonexistent",
        "--keys-stdin",
        "--once",
    ]
    if snapshot:
        a += ["--snapshot", snapshot]
    if FONT:
        a += ["--font", FONT]
    return a[1:]


def stop(p):
    if p.poll() is None:
        p.terminate()
        try:
            p.wait(timeout=2)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()
    try:
        p.stdin.close()
    except Exception:
        pass


def expect_no_datagram(srv, seconds=0.4):
    srv.settimeout(seconds)
    try:
        data = srv.recv(1024)
    except socket.timeout:
        return
    raise AssertionError("unexpected datagram %r" % (data,))


def read_ppm(path):
    with open(path, "rb") as f:
        raw = f.read()
    parts = raw.split(b"\n", 3)
    if len(parts) != 4 or parts[0] != b"P6":
        raise AssertionError("not a P6 PPM: %r" % (path,))
    w, h = (int(x) for x in parts[1].split())
    if parts[2] != b"255":
        raise AssertionError("unexpected maxval %r" % (parts[2],))
    pixels = parts[3]
    if len(pixels) != w * h * 3:
        raise AssertionError("PPM has %d bytes, expected %d" %
                             (len(pixels), w * h * 3))
    return w, h, pixels


def ppm_to_png(ppm, png):
    w, h, pixels = read_ppm(ppm)

    def chunk(kind, data):
        return (struct.pack(">I", len(data)) + kind + data +
                struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF))

    rows = b"".join(b"\x00" + pixels[y * w * 3:(y + 1) * w * 3]
                    for y in range(h))
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    out = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) +
           chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b""))
    with open(png, "wb") as f:
        f.write(out)


def case_answer(base):
    d, ask, fb, sockpath, srv = prepare(base, "answer")
    ppm = os.path.join(d, "frame.ppm")
    write_ask(ask, sockpath, "Please enter LUKS2 token PIN:")
    p = program(args_for(ask, fb, ppm), b"24689\x7f\n")
    try:
        srv.settimeout(8)
        data = srv.recv(1024)
        if data != b"+2468":
            raise AssertionError("datagram was %r, wanted b'+2468'" % (data,))
        p.wait(timeout=8)
        if p.returncode != 0:
            raise AssertionError("program exited %d: %s" %
                                 (p.returncode, p.stderr.read().decode()))
        expect_no_datagram(srv, 0.2)
    finally:
        stop(p)

    if not os.path.exists(ppm):
        raise AssertionError("no snapshot written")
    w, h, pixels = read_ppm(ppm)
    if (w, h) != (1280, 800):
        raise AssertionError("snapshot is %dx%d" % (w, h))
    if not any(pixels[i:i + 3] != BG for i in range(0, len(pixels), 3)):
        raise AssertionError("framebuffer is all background")
    if os.path.getsize(fb) != 1280 * 800 * 4:
        raise AssertionError("framebuffer file has the wrong size")
    with open(fb, "rb") as f:
        rawfb = f.read()
    bg32 = struct.pack("<I", 0x000C0E15)
    if all(rawfb[i:i + 4] == bg32 for i in range(0, len(rawfb), 4)):
        raise AssertionError("framebuffer file is all background")
    ppm_to_png(ppm, "/tmp/pin-prompt-test.png")


def case_deleted(base):
    d, ask, fb, sockpath, srv = prepare(base, "deleted")
    path = write_ask(ask, sockpath, "Please enter LUKS2 token PIN:")
    p = program(args_for(ask, fb))
    try:
        time.sleep(0.5)          # let it scan and show the prompt
        os.unlink(path)
        time.sleep(0.5)
        if p.poll() is not None:
            raise AssertionError("program exited after the question vanished")
        expect_no_datagram(srv, 0.4)
    finally:
        stop(p)


def case_expired(base):
    d, ask, fb, sockpath, srv = prepare(base, "expired")
    now_us = int(time.clock_gettime(time.CLOCK_MONOTONIC) * 1000000)
    write_ask(ask, sockpath, "Please enter LUKS2 token PIN:",
              not_after=now_us - 10000000)
    p = program(args_for(ask, fb))
    try:
        time.sleep(0.6)
        if p.poll() is not None:
            raise AssertionError("program exited on an expired question")
        expect_no_datagram(srv, 0.4)
    finally:
        stop(p)


def main():
    global BIN, FONT
    tmp = tempfile.mkdtemp(prefix="pp-", dir="/tmp")
    try:
        BIN = os.path.join(tmp, "carlos-pin-prompt")
        subprocess.run(
            ["cc", "-std=c99", "-D_GNU_SOURCE", "-O2", "-Wall", "-Wextra",
             "-o", BIN, PROMPT_C],
            check=True,
        )

        FONT = find_psf2(tmp)
        if FONT:
            print("# using PSF2 font %s" % FONT)
        else:
            print("# no PSF2 font found; running without --font")

        cases = [
            ("answers a PIN with one datagram and draws the frame", case_answer),
            ("drops a question that is deleted and sends nothing", case_deleted),
            ("ignores a question whose NotAfter has passed", case_expired),
        ]
        results = []
        for i, (name, fn) in enumerate(cases, 1):
            try:
                fn(tmp)
                results.append((i, name, True, ""))
            except Exception as e:          # noqa: BLE001 - report everything
                results.append((i, name, False, str(e)))

        failed = False
        for i, name, ok, detail in results:
            if ok:
                print("ok %d - %s" % (i, name))
            else:
                failed = True
                print("not ok %d - %s" % (i, name))
                if detail:
                    print("# %s" % detail.replace("\n", "\n# "))
        return 1 if failed else 0
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
