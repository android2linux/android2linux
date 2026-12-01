// test.mjs: exercise carlos-devvm-agent over a Unix socket, no dependencies.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, "agent.c");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "devvm-agent-"));
const bin = path.join(tmp, "agent");
const sock = path.join(tmp, "agent.sock");

const FRAME_OPEN = 1;
const FRAME_INPUT = 2;
const FRAME_OUTPUT = 2;
const FRAME_RESIZE = 3;
const FRAME_EXIT = 4;

let passed = 0;
let failed = 0;
let count = 0;

function check(name, ok, detail) {
  count++;
  if (ok) {
    passed++;
    console.log(`ok ${count} - ${name}`);
  } else {
    failed++;
    console.log(`not ok ${count} - ${name}`);
    if (detail) console.log(`# ${detail}`);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(pred, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (pred()) return true;
    await sleep(20);
  }
  return pred();
}

class Conn {
  constructor(socket) {
    this.sock = socket;
    this.buf = Buffer.alloc(0);
    this.output = Buffer.alloc(0);
    this.status = null;
    this.closed = false;
    socket.on("data", (d) => {
      this.buf = Buffer.concat([this.buf, d]);
      this.parse();
    });
    socket.on("close", () => {
      this.closed = true;
    });
    socket.on("error", () => {});
  }

  parse() {
    for (;;) {
      if (this.buf.length < 5) return;
      const type = this.buf[0];
      const len = this.buf.readUInt32BE(1);
      if (this.buf.length < 5 + len) return;
      const payload = this.buf.subarray(5, 5 + len);
      this.buf = this.buf.subarray(5 + len);
      if (type === FRAME_OUTPUT) {
        this.output = Buffer.concat([this.output, payload]);
      } else if (type === FRAME_EXIT) {
        this.status = parseInt(payload.toString("ascii"), 10);
      }
    }
  }

  send(type, payload) {
    const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, "utf8");
    const hdr = Buffer.alloc(5);
    hdr[0] = type;
    hdr.writeUInt32BE(body.length, 1);
    this.sock.write(Buffer.concat([hdr, body]));
  }

  text() {
    return this.output.toString("utf8");
  }
}

function connect() {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ path: sock }, () => resolve(new Conn(socket)));
    socket.once("error", reject);
  });
}

async function openShell(cols = 80, rows = 24) {
  const conn = await connect();
  conn.send(FRAME_OPEN, `${cols} ${rows}`);
  return conn;
}

function compile() {
  const flags = ["-O2", "-Wall", "-Wextra", "-o", bin, src];
  try {
    execFileSync("cc", [...flags, "-lutil"], { stdio: "pipe" });
    return true;
  } catch {
    try {
      execFileSync("cc", flags, { stdio: "pipe" });
      return true;
    } catch (e) {
      console.error((e.stderr && e.stderr.toString()) || e.message);
      return false;
    }
  }
}

async function main() {
  if (!compile()) {
    check("compiles with cc", false);
    return;
  }
  check("compiles with cc", true);

  const agent = spawn(bin, ["--unix", sock, "--shell", "/bin/sh"], {
    stdio: ["ignore", "ignore", "pipe"],
  });
  let agentErr = "";
  agent.stderr.on("data", (d) => {
    agentErr += d.toString();
  });

  try {
    const up = await waitFor(() => fs.existsSync(sock), 5000);
    check("listens on the unix socket", up, agentErr);
    if (!up) return;

    // 1. OPEN, then a command whose result only the shell can produce.
    const conn = await openShell();
    conn.send(FRAME_INPUT, "echo hello-$((40+2))\n");
    const echoed = await waitFor(() => conn.text().includes("hello-42"));
    check("open gives a shell (echo -> hello-42)", echoed, conn.text());

    // 2. RESIZE, then ask the tty its size.
    conn.send(FRAME_RESIZE, "100 30");
    await sleep(150);
    conn.send(FRAME_INPUT, "stty size\n");
    const sized = await waitFor(() => /\b30 100\b/.test(conn.text()));
    check("resize makes stty size print 30 100", sized, conn.text());

    // 3. Exit status and the connection closing after the EXIT frame.
    conn.send(FRAME_INPUT, "exit 3\n");
    const gotExit = await waitFor(() => conn.status === 3);
    check("exit 3 gives an EXIT frame with status 3", gotExit, `status=${conn.status}`);
    const closed = await waitFor(() => conn.closed);
    check("connection closes after EXIT", closed);

    // 4. Two live connections are two independent shells (different pids).
    const a = await openShell();
    const b = await openShell();
    a.send(FRAME_INPUT, "echo alpha-$$\n");
    b.send(FRAME_INPUT, "echo beta-$$\n");
    const gotA = await waitFor(() => /alpha-\d+/.test(a.text()));
    const gotB = await waitFor(() => /beta-\d+/.test(b.text()));
    const pa = (a.text().match(/alpha-(\d+)/) || [])[1];
    const pb = (b.text().match(/beta-(\d+)/) || [])[1];
    const independent =
      gotA &&
      gotB &&
      pa !== undefined &&
      pb !== undefined &&
      pa !== pb &&
      !a.text().includes("beta-") &&
      !b.text().includes("alpha-");
    check("two connections get independent shells", independent, `pids ${pa} ${pb}`);

    a.send(FRAME_INPUT, "exit\n");
    b.send(FRAME_INPUT, "exit\n");
    await waitFor(() => a.closed && b.closed, 3000);
  } finally {
    agent.kill("SIGTERM");
    await sleep(100);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main()
  .catch((e) => {
    console.error(e);
  })
  .finally(() => {
    console.log(`# ${passed} passed, ${failed} failed`);
    process.exit(failed === 0 ? 0 : 1);
  });
