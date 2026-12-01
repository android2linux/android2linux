#!/usr/bin/env python3
"""bench.py SESSION OUT.json - measure one boot of the phone's session, carlOS or Phosh.

Runs on the phone as its user, right after a boot into SESSION ("carlos" or "phosh"), with
Chromium's debugging port on the loopback (phone/bench/run.py arranges both). Writes one JSON
record: when the interface was ready, the session at idle (CPU, wakeups, memory by part), then the
same pages in Chromium (each loaded, then reloaded warm) and Speedometer 3.

Nothing of a page is read but its timings and Speedometer's score. Standard library only.
"""
import base64
import json
import os
import re
import socket
import struct
import subprocess
import sys
import time
import urllib.request

PORT = 9222
SITES = [
    ("wikipedia", "https://en.wikipedia.org/wiki/Linux"),
    ("hackernews", "https://news.ycombinator.com/"),
    ("openstreetmap", "https://www.openstreetmap.org/#map=13/-22.9068/-43.1729"),
    ("lichess", "https://lichess.org/"),
]
SPEEDOMETER = "https://browserbench.org/Speedometer3.0/?startAutomatically=true"
SETTLE = 60
IDLE = 120
CLK_TCK = os.sysconf("SC_CLK_TCK")
UID = os.getuid()


def log(*parts):
    print(time.strftime("%H:%M:%S"), *parts, file=sys.stderr, flush=True)


def uptime():
    with open("/proc/uptime") as f:
        return float(f.read().split()[0])


# --- Chromium's debugging protocol over a WebSocket, just enough of it --------------------------

class Cdp:
    def __init__(self, url):
        match = re.match(r"ws://([^/:]+):(\d+)(/.*)", url)
        host, port, path = match.group(1), int(match.group(2)), match.group(3)
        self.sock = socket.create_connection((host, port), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode()
        request = (f"GET {path} HTTP/1.1\r\nHost: {host}:{port}\r\nUpgrade: websocket\r\n"
                   f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n")
        self.sock.sendall(request.encode())
        head = b""
        while b"\r\n\r\n" not in head:
            head += self.sock.recv(1)
        if b" 101 " not in head.split(b"\r\n")[0]:
            raise RuntimeError("no websocket: " + head.decode(errors="replace"))
        self.next = 0

    def _send(self, text):
        data = text.encode()
        header = bytearray([0x81])
        mask = os.urandom(4)
        if len(data) < 126:
            header.append(0x80 | len(data))
        elif len(data) < 65536:
            header.append(0x80 | 126)
            header += struct.pack(">H", len(data))
        else:
            header.append(0x80 | 127)
            header += struct.pack(">Q", len(data))
        self.sock.sendall(bytes(header) + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def _exact(self, n):
        buf = b""
        while len(buf) < n:
            chunk = self.sock.recv(n - len(buf))
            if not chunk:
                raise RuntimeError("websocket closed")
            buf += chunk
        return buf

    def _recv(self):
        message = b""
        while True:
            first, second = self._exact(2)
            length = second & 0x7F
            if length == 126:
                length = struct.unpack(">H", self._exact(2))[0]
            elif length == 127:
                length = struct.unpack(">Q", self._exact(8))[0]
            payload = self._exact(length)
            opcode = first & 0x0F
            if opcode == 0x9:  # ping
                continue
            message += payload
            if first & 0x80:
                return json.loads(message)

    def send(self, method, params=None, session=None, timeout=60):
        self.next += 1
        ident = self.next
        body = {"id": ident, "method": method, "params": params or {}}
        if session:
            body["sessionId"] = session
        self._send(json.dumps(body))
        deadline = time.time() + timeout
        self.sock.settimeout(timeout)
        while time.time() < deadline:
            reply = self._recv()
            if reply.get("id") == ident:
                if "error" in reply:
                    raise RuntimeError(f"{method}: {reply['error']}")
                return reply.get("result", {})
        raise TimeoutError(method)

    def evaluate(self, session, expression, timeout=30):
        result = self.send("Runtime.evaluate", {"expression": expression, "returnByValue": True, "awaitPromise": True}, session, timeout)
        return result.get("result", {}).get("value")


def http_json(path):
    with urllib.request.urlopen(f"http://127.0.0.1:{PORT}{path}", timeout=5) as response:
        return json.loads(response.read())


def wait_port(limit=120):
    deadline = time.time() + limit
    while time.time() < deadline:
        try:
            return http_json("/json/version")["webSocketDebuggerUrl"]
        except Exception:
            time.sleep(1)
    raise TimeoutError("Chromium's debugging port never answered")


# --- The session at idle -------------------------------------------------------------------------

def processes():
    found = {}
    for pid in os.listdir("/proc"):
        if not pid.isdigit():
            continue
        try:
            with open(f"/proc/{pid}/stat") as f:
                stat = f.read()
            with open(f"/proc/{pid}/cmdline", "rb") as f:
                cmd = f.read().replace(b"\0", b" ").decode(errors="replace").strip()
            uid = os.stat(f"/proc/{pid}").st_uid
        except OSError:
            continue
        name = stat[stat.index("(") + 1:stat.rindex(")")]
        fields = stat[stat.rindex(")") + 2:].split()
        found[int(pid)] = {"name": name, "cmd": cmd, "uid": uid, "cpu": int(fields[11]) + int(fields[12]), "start": int(fields[19]) / CLK_TCK}
    return found


def group(proc):
    name, cmd = proc["name"], proc["cmd"]
    if name in ("sway", "phoc"):
        return "compositor"
    if name in ("carlos-shell", "chromium-launch", "phosh", "squeekboard", "phosh-mobile-se", "phosh-osk-stevi") or cmd.startswith("/usr/libexec/phosh"):
        return "shell"
    if name in ("chromium", "chrome") or cmd.startswith("/usr/lib/chromium/"):
        return "chromium"
    if re.match(r"(pulseaudio|pipewire|wireplumber)", name):
        return "audio"
    return "other"


PASSWORD = ""


def pss(pid):
    """A process's proportional memory; sway runs with capabilities, so its own user can't read
    its maps and sudo does (the password came on stdin, never in a command line)."""
    try:
        with open(f"/proc/{pid}/smaps_rollup") as f:
            text = f.read()
    except OSError:
        if not PASSWORD:
            return 0
        text = subprocess.run(["sudo", "-S", "-p", "", "cat", f"/proc/{pid}/smaps_rollup"], input=PASSWORD + "\n", capture_output=True, text=True).stdout
    for line in text.splitlines():
        if line.startswith("Pss:"):
            return int(line.split()[1])
    return 0


def memory():
    meminfo = {}
    with open("/proc/meminfo") as f:
        for line in f:
            key, value = line.split(":")
            meminfo[key] = int(value.split()[0])
    groups = {}
    top = []
    for pid, proc in processes().items():
        if proc["uid"] != UID:
            continue
        kb = pss(pid)
        g = group(proc)
        groups[g] = groups.get(g, 0) + kb
        top.append((kb, proc["name"]))
    top.sort(reverse=True)
    return {
        "used_mb": round((meminfo["MemTotal"] - meminfo["MemAvailable"]) / 1024),
        "session_pss_mb": round(sum(groups.values()) / 1024),
        "by_part_mb": {g: round(kb / 1024) for g, kb in sorted(groups.items())},
        "top": [f"{name} {round(kb / 1024)}" for kb, name in top[:10]],
    }


def proc_stat():
    with open("/proc/stat") as f:
        lines = f.read().splitlines()
    cpu = [int(x) for x in lines[0].split()[1:]]
    ctxt = next(int(l.split()[1]) for l in lines if l.startswith("ctxt"))
    with open("/proc/interrupts") as f:
        irq = 0
        for line in f.readlines()[1:]:
            irq += sum(int(x) for x in line.split()[1:9] if x.isdigit())
    return cpu, ctxt, irq


def idle(seconds):
    before = proc_stat()
    procs_before = processes()
    time.sleep(seconds)
    after = proc_stat()
    procs_after = processes()
    total = sum(after[0]) - sum(before[0])
    idle_ticks = (after[0][3] + after[0][4]) - (before[0][3] + before[0][4])
    used = []
    for pid, proc in procs_after.items():
        if pid in procs_before:
            delta = proc["cpu"] - procs_before[pid]["cpu"]
            if delta > 0:
                used.append((delta, proc["name"]))
    used.sort(reverse=True)
    return {
        "cpu_busy_pct": round(100 * (total - idle_ticks) / total, 2),
        "ctxt_per_s": round((after[1] - before[1]) / seconds),
        "irq_per_s": round((after[2] - before[2]) / seconds),
        "top_cpu_s": [f"{name} {round(ticks / CLK_TCK, 2)}" for ticks, name in used[:8]],
    }


# --- When the interface was ready ----------------------------------------------------------------

def ready_at(session):
    """Seconds since boot when the interface showed: carlOS logs it; for Phosh, the moment its
    lock-free home first drew is logged by phoc as the first output commit after phosh started."""
    if session == "carlos":
        out = subprocess.run(["journalctl", "-b", "-o", "short-monotonic", "--no-pager", "-t", "carlos-session"], capture_output=True, text=True).stdout
        for line in out.splitlines():
            if "carlos-shell: shown" in line:
                return float(re.search(r"\[\s*([\d.]+)\]", line).group(1))
        return None
    # Phosh: the start of the phosh process, the closest uniform marker without its own log line.
    starts = [p["start"] for p in processes().values() if p["name"] == "phosh"]
    return round(min(starts), 2) if starts else None


# --- The browser workload ------------------------------------------------------------------------

def attach(cdp, target_id):
    return cdp.send("Target.attachToTarget", {"targetId": target_id, "flatten": True})["sessionId"]


def wait_loaded(cdp, session, host, since=None, limit=90):
    """Until the tab shows the site (not the blank page a new tab starts with) and its load event
    has ended; after a reload, until it is a new document (its time origin moved on)."""
    check = ("(() => { const n = performance.getEntriesByType('navigation')[0];"
             f" return location.host.includes({json.dumps(host)}) && document.readyState === 'complete'"
             " && !!n && n.loadEventEnd > 0 ? performance.timeOrigin : 0; })()")
    deadline = time.time() + limit
    while time.time() < deadline:
        try:
            origin = cdp.evaluate(session, check)
            if origin and (since is None or origin != since):
                return True
        except Exception:
            pass
        time.sleep(0.5)
    return False


TIMING = "JSON.stringify((() => { const n = performance.getEntriesByType('navigation')[0]; return n ? { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) } : null; })())"


def find_target(cdp, host, known, limit=60):
    """The tab now showing the site: a new one, or one that showed something else (carlOS reuses
    its empty startup tab, which keeps its id)."""
    deadline = time.time() + limit
    while time.time() < deadline:
        for t in cdp.send("Target.getTargets")["targetInfos"]:
            if host in t.get("url", "") and host not in known.get(t["targetId"], "") and t.get("type") in ("webview", "page", "other"):
                return t["targetId"]
        time.sleep(0.5)
    raise TimeoutError("no tab for " + host)


def host_of(url):
    return re.match(r"https://(?:www\.)?([^/#?]+)", url).group(1)


def open_site(cdp, session_name, shell_session, url):
    host = host_of(url)
    known = {t["targetId"]: t.get("url", "") for t in cdp.send("Target.getTargets")["targetInfos"]}
    if session_name == "carlos":
        cdp.evaluate(shell_session, f"window.__browser.openTab({json.dumps(url)}); true")
        target = find_target(cdp, host, known)
    else:
        target = cdp.send("Target.createTarget", {"url": url})["targetId"]
    return target, attach(cdp, target)


def start_chromium():
    """Phosh: Chromium as an app, as a person would start it, plus the debugging port and a fresh
    profile; a user service, so it outlives this ssh login."""
    runtime = f"/run/user/{UID}"
    sockets = sorted((f for f in os.listdir(runtime) if re.fullmatch(r"wayland-\d+", f)), key=lambda f: os.stat(os.path.join(runtime, f)).st_mtime)
    env = [f"--setenv=WAYLAND_DISPLAY={sockets[-1]}", f"--setenv=XDG_RUNTIME_DIR={runtime}"]
    subprocess.run(["systemd-run", "--user", "--unit=bench-chromium", "--collect", *env, "/usr/lib/chromium/chromium",
                    f"--remote-debugging-port={PORT}", "--user-data-dir=/tmp/bench-chromium", "--no-first-run",
                    "--no-default-browser-check", "--password-store=basic", "--ozone-platform=wayland", "--enable-features=OverlayScrollbar", "about:blank"], check=True)


def unlock_phosh():
    """Phosh starts at its lock screen after an automatic login, and a window behind it gets no
    frames: logind's unlock opens it, as carlOS's runs unlock their own."""
    out = subprocess.run(["loginctl", "list-sessions", "--no-legend"], capture_output=True, text=True).stdout
    for line in out.splitlines():
        fields = line.split()
        if len(fields) >= 4 and fields[3] == "seat0":
            subprocess.run(["loginctl", "unlock-session", fields[0]])
    time.sleep(2)


def workload(session_name):
    if session_name == "phosh":
        unlock_phosh()
        start_chromium()
    cdp = Cdp(wait_port())
    shell = None
    if session_name == "carlos":
        page = next(t for t in cdp.send("Target.getTargets")["targetInfos"] if t.get("url", "").startswith("isolated-app://") and t.get("type") in ("page", "app"))
        shell = attach(cdp, page["targetId"])
        cdp.evaluate(shell, "window.__shell.unlock(); window.__shell.home(); true")
        time.sleep(2)
    loads = {}
    targets = {}
    for name, url in SITES:
        target, session = open_site(cdp, session_name, shell, url)
        targets[name] = target
        host = host_of(url)
        ok = wait_loaded(cdp, session, host)
        time.sleep(3)
        first = json.loads(cdp.evaluate(session, TIMING) or "null") if ok else None
        origin = cdp.evaluate(session, "performance.timeOrigin")
        # The page reloads itself, as a person's reload does: CDP's Page.reload sent to a carlOS tab
        # (a frame inside the shell's page) reloads the shell, and every tab with it.
        try:
            cdp.evaluate(session, "setTimeout(() => location.reload(), 0); true")
        except Exception:
            pass
        ok = wait_loaded(cdp, session, host, since=origin)
        time.sleep(3)
        warm = json.loads(cdp.evaluate(session, TIMING) or "null") if ok else None
        loads[name] = {"first": first, "warm": warm}
        log(name, loads[name])
    time.sleep(10)
    with_tabs = memory()
    # The phone at rest with the four sites open, Wikipedia in front: what a person carries around.
    if session_name == "carlos":
        cdp.evaluate(shell, f"window.__browser.openSite({json.dumps(SITES[0][1])}); true")
    else:
        cdp.send("Target.activateTarget", {"targetId": targets[SITES[0][0]]})
    time.sleep(30)
    idle_sites = idle(IDLE)
    log("idle with sites", idle_sites["cpu_busy_pct"], "% busy")
    target, session = open_site(cdp, session_name, shell, SPEEDOMETER)
    if session_name != "carlos":
        cdp.send("Target.activateTarget", {"targetId": target})
    score = None
    deadline = time.time() + 20 * 60
    while time.time() < deadline:
        time.sleep(10)
        try:
            state = cdp.evaluate(session, "location.hash + '|' + ((document.querySelector('#result-number') || {}).textContent || '')")
        except Exception:
            continue
        if state and state.startswith("#summary|") and state.split("|", 1)[1].strip():
            score = float(state.split("|", 1)[1])
            break
    log("speedometer", score)
    return {"loads": loads, "memory_with_4_tabs": with_tabs, "idle_with_sites": idle_sites, "speedometer3": score}


def main():
    global PASSWORD
    session_name, out = sys.argv[1], sys.argv[2]
    if not sys.stdin.isatty():
        PASSWORD = sys.stdin.readline().strip()
    record = {"session": session_name, "date": time.strftime("%Y-%m-%d %H:%M")}
    record["ready_s"] = ready_at(session_name)
    starts = {}
    for proc in processes().values():
        part = group(proc)
        if part in ("compositor", "shell") and proc["uid"] == UID:
            starts[part] = round(min(starts.get(part, proc["start"]), proc["start"]), 2)
    record["started_s"] = starts
    wait = SETTLE - (uptime() - (record["ready_s"] or uptime()))
    if wait > 0:
        time.sleep(wait)
    # BENCH_IDLE_ONLY: just the idle sample, with Phosh's Chromium open on an empty tab first, as
    # carlOS's always is (its interface is Chromium): the fair comparison of a phone at rest.
    idle_only = os.environ.get("BENCH_IDLE_ONLY") == "1"
    if idle_only and session_name == "phosh":
        unlock_phosh()
        start_chromium()
        wait_port()
        time.sleep(SETTLE)
    record["memory_idle"] = memory()
    record["idle"] = idle(IDLE)
    if idle_only:
        record["idle_2"] = idle(IDLE)
        with open(out, "w") as f:
            json.dump(record, f, indent=1)
        return
    log("idle", record["idle"]["cpu_busy_pct"], "% busy;", record["memory_idle"]["used_mb"], "MB used")
    try:
        record.update(workload(session_name))
    except Exception as error:
        record["workload_error"] = str(error)
        log("workload failed:", error)
    with open(out, "w") as f:
        json.dump(record, f, indent=1)


if __name__ == "__main__":
    main()
