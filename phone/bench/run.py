#!/usr/bin/env python3
"""run.py [RUNS] [SESSIONS...] - benchmark carlOS against Phosh on the phone, from the laptop.

For each run and session (alternating, so time of day and battery weigh on both alike): point the
login screen's automatic login at the session, reboot, wait for SSH, run bench.py on the phone and
fetch its record into phone/bench/results/. At the end the phone boots into carlOS again, without
the debugging port. The phone's sudo password comes from PHONE_PIN (never written anywhere).
`phone` (or PHONE_HOST) is an ssh host alias for the device.

  PHONE_PIN=... phone/bench/run.py 3            three runs each of carlos and phosh
  PHONE_PIN=... phone/bench/run.py 1 phosh      one Phosh run (to try the harness)
"""
import json
import os
import subprocess
import sys
import time

HOST = os.environ.get("PHONE_HOST", "phone")
HERE = os.path.dirname(os.path.abspath(__file__))
RESULTS = os.path.join(HERE, "results")
COMMANDS = {"carlos": "/usr/local/bin/carlos-session", "phosh": "phosh-session"}
FLAGS = "$HOME/.local/share/carlos/chromium-flags"


def ssh(command, timeout=60, check=True):
    return subprocess.run(["ssh", "-o", "ConnectTimeout=6", HOST, command], capture_output=True, text=True, timeout=timeout, check=check).stdout


def sudo(command):
    pin = os.environ["PHONE_PIN"].replace("'", "")
    return ssh(f"printf '%s\\n' '{pin}' | sudo -S -p '' sh -c '{command}'")


def autologin(session):
    sudo(f'sed -i "/^\\[initial_session\\]/,/^user/ s|^command = \\".*\\"$|command = \\"{COMMANDS[session]}\\"|" /etc/greetd/carlos.toml')
    # Only the initial session's line may change: the login screen's own command must stay.
    text = ssh("cat /etc/greetd/carlos.toml")
    if "phrog-greetd-session" not in text:
        raise RuntimeError("the login screen's command was touched: " + text)


def reboot_and_wait():
    try:
        sudo("systemctl reboot")
    except subprocess.CalledProcessError:
        pass
    time.sleep(30)
    deadline = time.time() + 300
    while time.time() < deadline:
        try:
            ssh("true", timeout=10)
            return
        except Exception:
            time.sleep(3)
    raise TimeoutError("the phone didn't come back")


def run_one(session, index):
    log(f"{session} #{index}: booting")
    autologin(session)
    if session == "carlos":
        ssh(f"echo --remote-debugging-port=9222 > {FLAGS}")
    else:
        ssh(f"rm -f {FLAGS}")
    reboot_and_wait()
    subprocess.run(["scp", "-q", os.path.join(HERE, "bench.py"), f"{HOST}:/tmp/bench.py"], check=True)
    log(f"{session} #{index}: measuring")
    out = f"/tmp/bench-{session}-{index}.json"
    idle_only = "BENCH_IDLE_ONLY=1 " if os.environ.get("BENCH_IDLE_ONLY") == "1" else ""
    result = subprocess.run(["ssh", HOST, f"{idle_only}python3 /tmp/bench.py {session} {out}"], input=os.environ["PHONE_PIN"] + "\n", text=True, timeout=45 * 60)
    if result.returncode != 0:
        log(f"{session} #{index}: bench.py exited {result.returncode}")
    os.makedirs(RESULTS, exist_ok=True)
    local = os.path.join(RESULTS, f"{time.strftime('%Y%m%d-%H%M')}-{session}-{index}.json")
    subprocess.run(["scp", "-q", f"{HOST}:{out}", local], check=False)
    return local


def log(*parts):
    print(time.strftime("%H:%M:%S"), *parts, flush=True)


def main():
    runs = int(sys.argv[1]) if len(sys.argv) > 1 else 3
    sessions = sys.argv[2:] or ["carlos", "phosh"]
    files = []
    try:
        for index in range(1, runs + 1):
            for session in sessions:
                files.append(run_one(session, index))
    finally:
        log("back to carlOS")
        ssh(f"rm -f {FLAGS}", check=False)
        autologin("carlos")
        reboot_and_wait()
    for path in files:
        if os.path.exists(path):
            with open(path) as f:
                record = json.load(f)
            log(os.path.basename(path), "ready", record.get("ready_s"), "speedometer", record.get("speedometer3"), record.get("workload_error", ""))


if __name__ == "__main__":
    main()
