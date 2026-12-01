#!/usr/bin/env python3
"""Screenshots of sites in the shell, for looking at it from outside.

  scripts/screenshots.py image.qcow2 --out shots URL...

Boots the image (a development one: root on the serial console) once; for each URL it points
the session at that URL (a runtime drop-in for carlos-session, gone at the next boot), restarts the
session, waits for the shell to log 'tab loaded <url>' and saves shots/<n>.png.
"""
import argparse
import importlib.machinery
import os
import shutil
import subprocess
import sys
import tempfile
import time

here = os.path.dirname(os.path.abspath(__file__))
check = importlib.machinery.SourceFileLoader("boot_check", os.path.join(here, "boot-check.py")).load_module()


def click(sock, where):
    """A left click at x,y of a 1920x1200 screen, through QEMU's absolute pointer (0..32767)."""
    x, y = (int(v) for v in where.split(","))
    move = [{"type": "abs", "data": {"axis": "x", "value": x * 32767 // 1920}},
            {"type": "abs", "data": {"axis": "y", "value": y * 32767 // 1200}}]
    check.qmp(sock, "input-send-event", {"events": move})
    time.sleep(0.2)
    check.qmp(sock, "input-send-event", {"events": [{"type": "btn", "data": {"down": True, "button": "left"}}]})
    time.sleep(0.1)
    check.qmp(sock, "input-send-event", {"events": [{"type": "btn", "data": {"down": False, "button": "left"}}]})


def main():
    p = argparse.ArgumentParser()
    p.add_argument("image")
    p.add_argument("--out", default="shots")
    p.add_argument("--wait", type=int, default=45)
    p.add_argument("--after", help="a command run on the console after each page, its output printed (the journal, say)")
    p.add_argument("--click", action="append", default=[], help="x,y in the 1920x1200 screen: a left click there once each page has loaded, before its screenshot; repeat it for several, a second apart")
    p.add_argument("urls", nargs="+")
    a = p.parse_args()
    os.makedirs(a.out, exist_ok=True)

    work = tempfile.mkdtemp(prefix="shots-")
    overlay = os.path.join(work, "disk.qcow2")
    sock = os.path.join(work, "qmp.sock")
    console = os.path.join(work, "serial.sock")
    serial = os.path.join(a.out, "serial.log")
    subprocess.run(["qemu-img", "create", "-q", "-f", "qcow2", "-F", "qcow2", "-b", os.path.realpath(a.image), overlay], check=True)
    tpm_args, tpm_process = check.tpm(work, os.path.join(work, "tpm"))
    vm = subprocess.Popen([
        "qemu-system-aarch64", "-machine", "virt", "-accel", "hvf", "-cpu", "host",
        "-smp", "4", "-m", "4096", *check.firmware(work, os.path.join(work, "vars.fd")), *tpm_args,
        "-drive", f"if=virtio,format=qcow2,file={overlay}",
        "-device", "virtio-gpu-pci", "-device", "virtio-rng-pci", "-display", "none",
        "-device", "virtio-tablet-pci", "-device", "virtio-keyboard-pci",
        "-netdev", "user,id=net0", "-device", "virtio-net-pci,netdev=net0",
        "-chardev", f"socket,id=serial0,path={console},server=on,wait=off,logfile={serial}",
        "-serial", "chardev:serial0", "-qmp", f"unix:{sock},server,nowait",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    try:
        while not os.path.exists(console):
            time.sleep(1)
        time.sleep(1)
        commands = []
        for i, url in enumerate(a.urls):
            commands.append(
                "mkdir -p /run/systemd/system/carlos-session.service.d; "
                f"printf '[Service]\\nEnvironment=CARLOS_OPEN={url}\\n' > /run/systemd/system/carlos-session.service.d/open.conf; "
                "systemctl daemon-reload; systemctl restart carlos-session; "
                f"for i in $(seq {a.wait}); do journalctl -u carlos-session -n 40 -o cat --no-pager | grep -q 'tab loaded {url}' && break; sleep 1; done; sleep 8; echo shot-{i}"
            )
        # One command at a time, a screenshot after each: run_commands sends them in order.
        for i, command in enumerate(commands):
            check.run_commands(console, serial, ([] if i else ["sleep 25; true"]) + [command])
            for n, where in enumerate(a.click):
                if n > 0:
                    time.sleep(1.5)
                click(sock, where)
                time.sleep(6)
            png = os.path.abspath(os.path.join(a.out, f"{i + 1}.png"))
            check.qmp(sock, "screendump", {"filename": png, "format": "png"})
            print(f"{a.urls[i]} -> {png}", flush=True)
            if a.after:
                check.run_commands(console, serial, [a.after])
    finally:
        vm.kill()
        tpm_process.kill()
        vm.wait()
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
