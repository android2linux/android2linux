#!/usr/bin/env python3
"""Run the same session on carlOS and on Ubuntu, in the same VM, and measure both.

    compare.py carlos result-vm-sealed-gpu/vm-sealed-gpu.qcow2 --out /tmp/compare/carlos
    compare.py ubuntu ~/VMs/compare/ubuntu.qcow2 --out /tmp/compare/ubuntu
    compare.py table /tmp/compare/carlos /tmp/compare/ubuntu

The VM: 4 cores, 4 GiB, a virtio GPU without 3D at 1920x1200 (both systems render in software),
user networking, a throwaway overlay over the disk. The session: boot; the browser opens
example.com at login; a minute later, a measurement ("one tab"); then the browser restarted with
the six sites below, and after 90 seconds a second one ("six sites"). measure.sh, beside this
script, takes each measurement inside the guest as root: carlOS is driven over its serial console,
Ubuntu over ssh (the key prepare-ubuntu made).
"""
import argparse
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import importlib.machinery

HERE = os.path.dirname(os.path.abspath(__file__))
FIRMWARE = "/opt/homebrew/share/qemu/edk2-aarch64-code.fd"
KEY = os.path.expanduser("~/VMs/compare/key")
SSH_PORT = 2222
SITES = [
    "https://example.com",
    "https://en.wikipedia.org/wiki/Linux",
    "https://github.com/NixOS/nixpkgs",
    "https://www.bbc.com/news",
    "https://news.ycombinator.com",
    "https://www.youtube.com",
]


def qmp(path, command, arguments=None):
    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    s.connect(path)
    f = s.makefile("rw")
    f.readline()
    f.write(json.dumps({"execute": "qmp_capabilities"}) + "\n")
    f.flush()
    f.readline()
    message = {"execute": command}
    if arguments:
        message["arguments"] = arguments
    f.write(json.dumps(message) + "\n")
    f.flush()
    reply = json.loads(f.readline())
    s.close()
    return reply


class Console:
    """A root shell on carlOS's serial console (the debug image lets root in without a password)."""

    def __init__(self, path):
        self.s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.s.connect(path)
        self.s.settimeout(1)
        seen = self.read_until(b"login:", 180, also=(b"\n# ", b"]# "))
        if b"login:" in seen:
            self.s.sendall(b"root\n")
        self.read_until(b"# ", 30)
        self.s.sendall(b"export TERM=dumb SYSTEMD_COLORS=0 SYSTEMD_PAGER=; stty -echo cols 200\n")
        self.read_until(b"# ", 10)

    def read_until(self, marker, seconds, also=()):
        seen = b""
        end = time.time() + seconds
        while time.time() < end and marker not in seen and not any(m in seen for m in also):
            try:
                chunk = self.s.recv(65536)
            except socket.timeout:
                if marker == b"login:":
                    self.s.sendall(b"\n")
                continue
            seen += chunk
        return seen

    def run(self, command, seconds=120):
        self.s.settimeout(0.4)
        try:
            while self.s.recv(65536):
                pass
        except socket.timeout:
            pass
        self.s.settimeout(1)
        data = command.encode() + b"\necho __do''ne__\n"
        # A console echoing back while output still flows garbles a line sent at once.
        for i in range(0, len(data), 8):
            self.s.sendall(data[i:i + 8])
            time.sleep(0.02)
        out = self.read_until(b"__done__", seconds).decode(errors="replace")
        out = re.sub(r"\x1b\[[0-9;?]*[A-Za-z]", "", out).replace("\r", "")
        return out.split("__done__")[0].replace("__do''ne__", "").strip()

    def install(self, path, text):
        # A heredoc typed on the console; the script has no line that is only "EOF".
        return self.run(f"cat > {path} <<'EOF'\n{text}EOF\nchmod +x {path}")


class Ssh:
    """A shell on Ubuntu over the forwarded port, as the user with passwordless sudo."""

    def __init__(self):
        end = time.time() + 300
        while time.time() < end:
            if self.run("true", 15, check=False) is not None:
                return
            time.sleep(3)
        raise SystemExit("ssh did not come up")

    def run(self, command, seconds=120, check=True):
        try:
            done = subprocess.run(
                ["ssh", "-i", KEY, "-p", str(SSH_PORT), "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=/dev/null",
                 "-o", "LogLevel=ERROR", "-o", "ConnectTimeout=5", "user@127.0.0.1", "sudo sh -c " + shquote(command)],
                capture_output=True, text=True, timeout=seconds)
        except subprocess.TimeoutExpired:
            return None
        if done.returncode == 255:
            return None
        return done.stdout.strip()

    def install(self, path, text):
        return self.run(f"cat > {path} <<'EOF'\n{text}EOF\nchmod +x {path}")


def shquote(text):
    return "'" + text.replace("'", "'\\''") + "'"


def parse(text):
    values = {"top": []}
    for line in text.splitlines():
        key, _, value = line.partition(" ")
        if key == "top":
            name, _, mib = value.rpartition(" ")
            values["top"].append([name, int(mib)])
        elif key == "proc":
            role, _, kib = value.rpartition(" ")
            entry = values.setdefault("roles", {}).setdefault(role, [0, 0])
            entry[0] += 1
            entry[1] += round(int(kib) / 1024)
        elif re.fullmatch(r"-?[0-9]+(\.[0-9]+)?", value):
            values[key] = float(value) if "." in value else int(value)
        elif key:
            values[key] = value
    return values


def session(kind, image, out):
    os.makedirs(out, exist_ok=True)
    work = tempfile.mkdtemp(prefix="compare-")
    overlay = os.path.join(work, "disk.qcow2")
    subprocess.run(["qemu-img", "create", "-q", "-f", "qcow2", "-F", "qcow2", "-b", os.path.realpath(image), overlay], check=True)
    sock = os.path.join(work, "qmp.sock")
    console = os.path.join(work, "serial.sock")
    # carlOS needs a TPM (its data partition is unlocked by it); Ubuntu goes without.
    check = importlib.machinery.SourceFileLoader("boot_check", os.path.join(HERE, "..", "boot-check.py")).load_module()
    tpm_args, tpm_process = check.tpm(work, os.path.join(work, "tpm")) if kind == "carlos" else ([], None)
    # carlOS boots with Secure Boot (its own keys, enrolled at the first boot); Ubuntu as before.
    firmware_args = check.firmware(work, os.path.join(work, "vars.fd")) if kind == "carlos" else ["-bios", FIRMWARE]
    netdev = "user,id=net0" + (f",hostfwd=tcp:127.0.0.1:{SSH_PORT}-:22" if kind == "ubuntu" else "")
    started = time.time()
    vm = subprocess.Popen([
        "qemu-system-aarch64", "-machine", "virt", "-accel", "hvf", "-cpu", "host",
        "-smp", "4", "-m", "4096", *firmware_args, *tpm_args,
        "-drive", f"if=virtio,format=qcow2,file={overlay}",
        "-device", "virtio-gpu-pci,xres=1920,yres=1200", "-device", "virtio-rng-pci", "-display", "none",
        "-netdev", netdev, "-device", "virtio-net-pci,netdev=net0",
        "-chardev", f"socket,id=serial0,path={console},server=on,wait=off,logfile={os.path.join(out, 'serial.log')}",
        "-serial", "chardev:serial0", "-qmp", f"unix:{sock},server,nowait",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    result = {"kind": kind, "image": os.path.realpath(image), "vm": "4 cores, 4 GiB, virtio-gpu 1920x1200 without 3D"}
    try:
        while not os.path.exists(console) and vm.poll() is None:
            time.sleep(0.5)
        shell = Console(console) if kind == "carlos" else Ssh()
        result["shell_ready_s"] = round(time.time() - started)
        shell.install("/tmp/measure.sh", open(os.path.join(HERE, "measure.sh")).read())
        name = "chromium" if kind == "carlos" else "chrome"
        end = time.time() + 300
        while time.time() < end and not shell.run(f"pgrep -x {name} >/dev/null && echo up"):
            time.sleep(2)
        result["browser_seen_s"] = round(time.time() - started)
        result["version"] = shell.run(f"{'chromium' if kind == 'os' else 'google-chrome'} --version 2>/dev/null || true")

        def measure(label):
            text = shell.run("sh /tmp/measure.sh", 180)
            values = parse(text)
            result[label] = values
            qmp(sock, "screendump", {"filename": os.path.abspath(os.path.join(out, label + ".png")), "format": "png"})
            print(f"{label}: used {values.get('mem_used_mib')} MiB, browser {values.get('browser_pss_mib')} MiB, rest {values.get('rest_pss_mib')} MiB, cpu {values.get('cpu_busy_pct')}%")

        # Where the early boot went: the random pool ready, the switch out of the initrd.
        result["boot_marks"] = shell.run("journalctl -b -o short-monotonic --no-pager | grep -E 'crng init done|Switching root|Startup finished' | cut -c1-120")
        time.sleep(60)
        measure("one_tab")

        urls = " ".join(SITES)
        if kind == "carlos":
            shell.run("mkdir -p /run/systemd/system/carlos-session.service.d; "
                      f"printf '[Service]\\nEnvironment=\"CARLOS_OPEN={urls}\"\\n' > /run/systemd/system/carlos-session.service.d/open.conf; "
                      "systemctl daemon-reload; systemctl restart carlos-session")
        else:
            shell.run(f"echo {shquote(urls)} > /etc/compare-urls; pkill -x chrome; sleep 5; "
                      "sudo -u user env XDG_RUNTIME_DIR=/run/user/1000 WAYLAND_DISPLAY=wayland-0 "
                      "DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1000/bus setsid -f /usr/local/bin/start-browser >/dev/null 2>&1")
        time.sleep(90)
        measure("six_sites")
    finally:
        vm.kill()
        if tpm_process is not None:
            tpm_process.kill()
        vm.wait()
        shutil.rmtree(work, ignore_errors=True)
    with open(os.path.join(out, "result.json"), "w") as f:
        json.dump(result, f, indent=2)
    print(f"{out}/result.json")


def table(dirs):
    results = [json.load(open(os.path.join(d, "result.json"))) for d in dirs]
    rows = [
        ("browser", lambda r: r.get("version", "")),
        ("shell ready, s after power-on", lambda r: r.get("shell_ready_s")),
        ("browser running, s after power-on", lambda r: r.get("browser_seen_s")),
        ("startup (systemd)", lambda r: r["one_tab"].get("startup")),
        ("disk used, MiB", lambda r: r["one_tab"].get("disk_used_mib")),
    ]
    for phase in ("one_tab", "six_sites"):
        for key, label in (("mem_used_mib", "memory used, MiB"), ("browser_pss_mib", "browser, MiB"), ("rest_pss_mib", "everything else, MiB"),
                           ("processes", "processes"), ("browser_processes", "browser processes"), ("cpu_busy_pct", "CPU busy over 30 s, %")):
            rows.append((f"{phase.replace('_', ' ')}: {label}", lambda r, p=phase, k=key: r[p].get(k)))
    print("| | " + " | ".join(r["kind"] for r in results) + " |")
    print("|---|" + "---|" * len(results))
    for label, get in rows:
        print(f"| {label} | " + " | ".join(str(get(r)) for r in results) + " |")
    for r in results:
        roles = r["six_sites"].get("roles", {})
        if roles:
            print(f"\n{r['kind']}, six sites, the browser by role (count, MiB): " + ", ".join(f"{k} {v[0]}× {v[1]}" for k, v in sorted(roles.items(), key=lambda kv: -kv[1][1])))
        sizes = r["six_sites"].get("renderers_mib")
        if sizes:
            print(f"{r['kind']}, six sites, each renderer (MiB): {sizes}")
        if r.get("boot_marks"):
            print(f"{r['kind']} boot: " + " | ".join(line.strip() for line in r["boot_marks"].splitlines()))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("kind", choices=["carlos", "ubuntu", "table"])
    p.add_argument("paths", nargs="+")
    p.add_argument("--out", default="compare")
    a = p.parse_args()
    if a.kind == "table":
        table(a.paths)
    else:
        session(a.kind, a.paths[0], a.out)


if __name__ == "__main__":
    main()
