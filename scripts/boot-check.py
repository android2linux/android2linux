#!/usr/bin/env python3
"""Boots an image headless in QEMU on the Mac and passes when the session page has drawn.

  scripts/boot-check.py [image.qcow2] [--timeout 240] [--out boot-check] [--run "command"]...
                         [--expect REGEX]

The disk is a throwaway overlay over the image, so the image stays untouched. Every few seconds
the screen is captured through QMP; the page's background (#111111) covering most of the screen
means cage started, the browser loaded the page and painted it. The last screenshot (PNG) and the serial
console are kept in --out. Each --run logs in as root on the serial console (development
images only) once the boot is over, runs the command and prints what it wrote. With --expect the
verdict is whether the --run output matches REGEX (re.search); the screen check is still reported.
"""
import argparse
import glob
import json
import re
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time

PAGE_BACKGROUND = (17, 17, 17)


# edk2 with Secure Boot, as UTM ships it: QEMU's own aarch64 build has no Secure Boot, and
# nixpkgs' AAVMF stops at "Start boot option" under HVF.
SECURE_FIRMWARE = "/Applications/UTM.app/Contents/Resources/qemu/edk2-aarch64-secure-code.fd"


def firmware(work, state):
    """The firmware and its variables in `state`, kept beside a kept disk like its TPM: blank at
    first (edk2 formats it), which is Setup Mode, where systemd-boot enrolls carlOS's keys and
    Secure Boot comes on. Answers QEMU's arguments."""
    if not os.path.exists(state):
        with open(state, "wb") as f:
            f.truncate(64 * 1024 * 1024)
    return ["-drive", f"if=pflash,format=raw,unit=0,readonly=on,file={SECURE_FIRMWARE}",
            "-drive", f"if=pflash,format=raw,unit=1,file={state}"]


def tpm(work, state):
    """A TPM 2.0 for the VM, which the image needs: its data partition is encrypted and unlocked
    by the TPM. No physical-presence memory (ppi=false): its 20 KiB window does not fit Apple's
    16 KiB pages, and HVF refuses the device. swtpm (from PATH, or built by Nix once) keeps its
    state in `state`, so a disk kept across boots keeps its TPM too. Answers QEMU's arguments and the swtpm process."""
    swtpm = shutil.which("swtpm")
    if swtpm is None:
        out = subprocess.run(["nix", "build", "--no-link", "--print-out-paths", "nixpkgs#swtpm"],
                             check=True, capture_output=True, text=True).stdout.split()
        swtpm = next(os.path.join(path, "bin", "swtpm") for path in out if not path.endswith("-man"))
    os.makedirs(state, exist_ok=True)
    sock = os.path.join(work, "tpm.sock")
    process = subprocess.Popen([swtpm, "socket", "--tpm2", "--tpmstate", f"dir={state}",
                                "--ctrl", f"type=unixio,path={sock}", "--flags", "startup-clear"],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    since = time.time()
    while not os.path.exists(sock) and time.time() - since < 10:
        time.sleep(0.1)
    return ["-chardev", f"socket,id=chrtpm,path={sock}", "-tpmdev", "emulator,id=tpm0,chardev=chrtpm",
            "-device", "tpm-tis-device,tpmdev=tpm0,ppi=false"], process


def qmp(path, command, arguments=None):
    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    s.settimeout(10)
    s.connect(path)
    f = s.makefile("rw")
    f.readline()  # the greeting
    for message in ({"execute": "qmp_capabilities"}, {"execute": command, "arguments": arguments or {}}):
        f.write(json.dumps(message) + "\n")
        f.flush()
        while True:
            reply = json.loads(f.readline())
            if "return" in reply or "error" in reply:
                break
    s.close()
    return reply


def background_share(ppm_path):
    with open(ppm_path, "rb") as f:
        data = f.read()
    # P6\n<width> <height>\n<max>\n then the pixels
    parts = data.split(b"\n", 3)
    width, height = map(int, parts[1].split())
    pixels = parts[3]
    total = width * height
    step = 7  # a sample of the pixels is enough
    hits = 0
    seen = 0
    for i in range(0, total, step):
        r, g, b = pixels[3 * i], pixels[3 * i + 1], pixels[3 * i + 2]
        seen += 1
        if all(abs(c - t) <= 3 for c, t in zip((r, g, b), PAGE_BACKGROUND)):
            hits += 1
    return hits / seen


def power_off(console, vm, seconds=60):
    """systemctl poweroff on the console, logged in as root first, and wait for QEMU to exit."""
    try:
        s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        s.connect(console)
        # At a login prompt the name logs root in; in a shell it is a command not found.
        s.sendall(b"\nroot\n")
        time.sleep(2)
        s.sendall(b"systemctl poweroff\n")
        s.close()
    except OSError:
        return
    try:
        vm.wait(timeout=seconds)
    except subprocess.TimeoutExpired:
        pass


def pin_on_screen(sock, serial, pin, png, seconds=120):
    """When the initrd asks for the PIN (its question shows on the serial console too), save the
    screen (carlos-pin-prompt's) as `png` and type the PIN on the VM's keyboard, not the console."""
    end = time.time() + seconds
    while time.time() < end:
        if os.path.exists(serial) and b"PIN:" in open(serial, "rb").read():
            break
        time.sleep(0.5)
    time.sleep(1.5)
    qmp(sock, "screendump", {"filename": png, "format": "png"})
    for key in list(pin) + ["ret"]:
        qmp(sock, "send-key", {"keys": [{"type": "qcode", "data": key}]})
        time.sleep(0.1)


def run_commands(console, serial, commands, pin=None):
    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    s.connect(console)
    s.settimeout(1)

    def read_until(marker, seconds, also=()):
        seen = b""
        end = time.time() + seconds
        while time.time() < end and marker not in seen and not any(m in seen for m in also):
            try:
                chunk = s.recv(65536)
            except socket.timeout:
                s.sendall(b"\n") if marker == b"login:" else None
                continue
            seen += chunk
        return seen

    # The data partition's PIN, when one is set: systemd-cryptsetup asks for it on the console
    # in the initrd ("Please enter LUKS2 token PIN:"). Nothing is sent until then: an Enter
    # would be an empty PIN, a wrong one.
    if pin is not None:
        read_until(b"PIN:", 120)
        s.sendall(pin.encode() + b"\n")
    # A login prompt (the system came up), the initrd's emergency shell (it asks for Enter), or
    # a root shell left by an earlier call.
    seen = read_until(b"login:", 60, also=(b"Press Enter to continue", b"]# ", b"\n# "))
    if b"login:" in seen:
        s.sendall(b"root\n")
    else:
        s.sendall(b"\n")
    read_until(b"# ", 30)
    s.sendall(b"export TERM=dumb SYSTEMD_COLORS=0 SYSTEMD_PAGER=; stty -echo cols 200\n")
    read_until(b"# ", 10)
    output = ""
    def drain():
        s.settimeout(0.4)
        while True:
            try:
                if not s.recv(65536):
                    break
            except socket.timeout:
                break
        s.settimeout(1)

    def type_slowly(data):
        # A console echoing back while output still flows garbles a line sent at once.
        for i in range(0, len(data), 8):
            s.sendall(data[i:i + 8])
            time.sleep(0.02)

    for command in commands:
        drain()
        # The marker is split as typed, so a console echoing the line back cannot end the wait.
        type_slowly(command.encode() + b"; echo __do''ne__\n")
        out = read_until(b"__done__", 60).decode(errors="replace")
        out = re.sub(r"\x1b\[[0-9;?]*[A-Za-z]", "", out).replace("\r", "")
        text = out.split("__done__")[0]
        if "__do''ne__" in text:
            text = text.split("__do''ne__", 1)[1]
        text = text.strip()
        print(f"$ {command}\n{text}\n")
        output += text + "\n"
    s.close()
    return output


def main():
    p = argparse.ArgumentParser()
    p.add_argument("image", nargs="?")
    p.add_argument("--timeout", type=int, default=240)
    p.add_argument("--out", default="boot-check")
    p.add_argument("--run", action="append", default=[])
    p.add_argument("--expect", help="pass when the --run output matches this regular expression")
    p.add_argument("--pin", help="type this PIN when the initrd asks for the data partition's")
    p.add_argument("--pin-screen", help="the same on the VM's keyboard, to the screen's prompt (its picture in OUT/pin.png)")
    p.add_argument("--disk", help="boot this disk itself and keep it (no throwaway overlay): for a test across reboots")
    a = p.parse_args()

    image = a.image or (glob.glob("result-vm-chromium/*.qcow2") or [None])[0]
    if not image:
        sys.exit("no image: build one (nix build .#vm-chromium -o result-vm-chromium) or name it")
    image = os.path.realpath(image)
    os.makedirs(a.out, exist_ok=True)

    work = tempfile.mkdtemp(prefix="boot-check-")
    overlay = os.path.join(work, "disk.qcow2")
    sock = os.path.join(work, "qmp.sock")
    console = os.path.join(work, "serial.sock")
    serial = os.path.join(a.out, "serial.log")
    if a.disk:
        overlay = os.path.realpath(a.disk)
    else:
        subprocess.run(["qemu-img", "create", "-q", "-f", "qcow2", "-F", "qcow2", "-b", image, overlay], check=True)

    # A kept disk keeps its TPM, its firmware variables and its machine's UUID (the image's
    # machine ID) beside it; a throwaway overlay gets fresh ones.
    uuid_file = overlay + ".uuid"
    if a.disk and os.path.exists(uuid_file):
        machine_uuid = open(uuid_file).read().strip()
    else:
        machine_uuid = str(__import__("uuid").uuid4())
        if a.disk:
            open(uuid_file, "w").write(machine_uuid + "\n")
    tpm_args, tpm_process = tpm(work, overlay + ".tpm" if a.disk else os.path.join(work, "tpm"))
    vm = subprocess.Popen([
        "qemu-system-aarch64", "-machine", "virt", "-accel", "hvf", "-cpu", "host",
        "-smp", "2", "-m", "2048", "-uuid", machine_uuid, *firmware(work, overlay + ".vars" if a.disk else os.path.join(work, "vars.fd")), *tpm_args,
        "-drive", f"if=virtio,format=qcow2,file={overlay}",
        "-device", "virtio-gpu-pci", "-device", "virtio-rng-pci", "-device", "virtio-keyboard-pci", "-display", "none",
        "-netdev", "user,id=net0", "-device", "virtio-net-pci,netdev=net0",
        "-chardev", f"socket,id=serial0,path={console},server=on,wait=off,logfile={serial}",
        "-serial", "chardev:serial0", "-qmp", f"unix:{sock},server,nowait",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

    started = time.time()
    passed = False
    share = 0.0
    output = ""
    try:
        if a.expect is not None:
            # The verdict is the command output: no need to wait for a dark screen, and the
            # commands can run as soon as the console is ready. One screenshot is still taken
            # afterwards, for the record and the reported share.
            if a.run and vm.poll() is None:
                # QEMU creates the console socket a moment after it starts.
                since = time.time()
                while not os.path.exists(console) and vm.poll() is None and time.time() - since < 60:
                    time.sleep(1)
                time.sleep(1)
                if vm.poll() is not None:
                    sys.exit("qemu exited: " + vm.stderr.read().decode(errors="replace").strip())
                if a.pin_screen:
                    pin_on_screen(sock, serial, a.pin_screen, os.path.join(a.out, "pin.png"))
                output = run_commands(console, serial, a.run, a.pin)
            png = os.path.abspath(os.path.join(a.out, "screen.png"))
            if os.path.exists(sock):
                shot = os.path.join(work, "screen.ppm")
                reply = qmp(sock, "screendump", {"filename": shot})
                if "error" not in reply and os.path.exists(shot):
                    share = background_share(shot)
                qmp(sock, "screendump", {"filename": png, "format": "png"})
        else:
            while time.time() - started < a.timeout:
                time.sleep(5)
                if vm.poll() is not None:
                    print(vm.stderr.read().decode(), file=sys.stderr)
                    break
                if not os.path.exists(sock):
                    continue
                shot = os.path.join(work, "screen.ppm")
                reply = qmp(sock, "screendump", {"filename": shot})
                if "error" in reply or not os.path.exists(shot):
                    continue
                share = background_share(shot)
                if share > 0.5:
                    passed = True
                    break
            if a.run and vm.poll() is None:
                if a.pin_screen:
                    pin_on_screen(sock, serial, a.pin_screen, os.path.join(a.out, "pin.png"))
                output = run_commands(console, serial, a.run, a.pin)
            png = os.path.abspath(os.path.join(a.out, "screen.png"))
            if os.path.exists(sock):
                qmp(sock, "screendump", {"filename": png, "format": "png"})
    finally:
        # A kept disk is shut down as a machine is: a TPM counts a power cut after a PIN was
        # used as a failed try (one per boot, and swtpm locks out after three).
        if a.disk and vm.poll() is None and os.path.exists(console):
            power_off(console, vm)
        vm.kill()
        tpm_process.kill()
        vm.wait()
        shutil.rmtree(work, ignore_errors=True)

    took = int(time.time() - started)
    if a.expect is not None:
        found = re.search(a.expect, output) is not None
        verdict = "pass" if found else "fail"
        print(f"{verdict}: expect {a.expect!r} {'matched' if found else 'not found'} after {took}s; screen {share:.0%}; {a.out}/screen.png, {serial}")
        return 0 if found else 1
    if passed:
        print(f"pass: the page drew in {took}s ({share:.0%} of the screen); {a.out}/screen.png")
        return 0
    print(f"fail: no page after {took}s ({share:.0%} of the screen); {a.out}/screen.png, {serial}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
