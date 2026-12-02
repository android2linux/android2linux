import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import type { Server, Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { DATA, EXIT, FrameReader, OPEN, RESIZE, Terminals, encodeFrame, terminalService } from "../src/terminal.ts";
import { Args } from "../host/service.ts";
import type { TerminalEvent, TerminalStatus } from "../contract.ts";
import type { Frame } from "../src/terminal.ts";

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const waitFor = async (check: () => boolean, ms = 2000): Promise<void> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return;
    await delay(5);
  }
  throw new Error("timed out waiting for the fake agent");
};

interface Agent {
  path: string;
  frames: Frame[];
  handshakes: string[];
  sockets: Socket[];
  send: (type: number, payload: Buffer) => void;
  close: () => Promise<void>;
}

/** A fake carlos-devvm-agent: one framed connection, echoing nothing unless told to. */
const startAgent = async (options: { mode: "vm" | "direct"; reply?: string }): Promise<Agent> => {
  const dir = mkdtempSync(join(tmpdir(), "os-terminal-"));
  const path = join(dir, "agent.sock");
  const frames: Frame[] = [];
  const handshakes: string[] = [];
  const sockets: Socket[] = [];
  const reply = options.reply ?? "OK 1073741824\n";
  const server: Server = createServer((socket) => {
    sockets.push(socket);
    const reader = new FrameReader();
    const parse = (chunk: Buffer): void => {
      for (const frame of reader.push(chunk)) frames.push(frame);
    };
    if (options.mode === "direct") {
      socket.on("data", parse);
      return;
    }
    let handshake = Buffer.alloc(0);
    const onHandshake = (chunk: Buffer): void => {
      handshake = Buffer.concat([handshake, chunk]);
      const at = handshake.indexOf(10);
      if (at < 0) return;
      handshakes.push(handshake.subarray(0, at).toString("utf8"));
      const rest = handshake.subarray(at + 1);
      socket.removeListener("data", onHandshake);
      socket.write(reply);
      socket.on("data", parse);
      if (rest.length > 0) parse(rest);
    };
    socket.on("data", onHandshake);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(path, () => resolve());
  });
  return {
    path,
    frames,
    handshakes,
    sockets,
    send: (type, payload) => {
      for (const socket of sockets) socket.write(encodeFrame(type, payload));
    },
    close: () =>
      new Promise<void>((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => {
          rmSync(dir, { recursive: true, force: true });
          resolve();
        });
      }),
  };
};

const terminal = (agent: Agent, mode: "vm" | "direct", events: TerminalEvent[]): Terminals =>
  new Terminals({
    vsockPath: mode === "vm" ? agent.path : agent.path + ".absent",
    unixPath: mode === "direct" ? agent.path : agent.path + ".absent",
    emit: (value) => events.push(value),
  });

describe("terminal", () => {
  it("reports the mode from which socket path exists", () => {
    const dir = mkdtempSync(join(tmpdir(), "os-terminal-status-"));
    try {
      const vsockPath = join(dir, "vsock");
      const unixPath = join(dir, "agent.sock");
      const events: TerminalEvent[] = [];
      const both = new Terminals({ vsockPath, unixPath, emit: (value) => events.push(value) });
      assert.deepEqual(both.status(), { available: false, mode: "none" });
      writeFileSync(unixPath, "");
      assert.deepEqual(both.status(), { available: true, mode: "direct" });
      writeFileSync(vsockPath, "");
      assert.deepEqual(both.status(), { available: true, mode: "vm" });
      rmSync(vsockPath);
      assert.deepEqual(both.status(), { available: true, mode: "direct" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("opens in both modes, sending OPEN with the size first", async () => {
    for (const mode of ["direct", "vm"] as const) {
      const agent = await startAgent({ mode });
      try {
        const events: TerminalEvent[] = [];
        const sessions = terminal(agent, mode, events);
        const id = await sessions.open(80, 24);
        assert.match(id, /^t\d+$/);
        await waitFor(() => agent.frames.length > 0);
        assert.equal(agent.frames[0]?.type, OPEN);
        assert.equal(agent.frames[0]?.payload.toString("utf8"), "80 24");
        if (mode === "vm") assert.deepEqual(agent.handshakes, ["CONNECT 1024"]);
        sessions.close(id);
      } finally {
        await agent.close();
      }
    }
  });

  it("sends what is typed as an INPUT frame", async () => {
    const agent = await startAgent({ mode: "direct" });
    try {
      const sessions = terminal(agent, "direct", []);
      const id = await sessions.open(80, 24);
      await waitFor(() => agent.frames.length >= 1);
      sessions.write(id, "hello");
      await waitFor(() => agent.frames.some((frame) => frame.type === DATA));
      const frame = agent.frames.find((candidate) => candidate.type === DATA);
      assert.equal(frame?.payload.toString("utf8"), "hello");
      sessions.close(id);
    } finally {
      await agent.close();
    }
  });

  it("sends a RESIZE frame", async () => {
    const agent = await startAgent({ mode: "direct" });
    try {
      const sessions = terminal(agent, "direct", []);
      const id = await sessions.open(80, 24);
      sessions.resize(id, 100, 40);
      await waitFor(() => agent.frames.some((frame) => frame.type === RESIZE));
      const frame = agent.frames.find((candidate) => candidate.type === RESIZE);
      assert.equal(frame?.payload.toString("utf8"), "100 40");
      sessions.close(id);
    } finally {
      await agent.close();
    }
  });

  it("keeps a UTF-8 character split across two OUTPUT frames whole", async () => {
    const agent = await startAgent({ mode: "direct" });
    try {
      const events: TerminalEvent[] = [];
      const sessions = terminal(agent, "direct", events);
      await sessions.open(80, 24);
      const bytes = Buffer.from("é", "utf8");
      agent.send(DATA, bytes.subarray(0, 1));
      agent.send(DATA, bytes.subarray(1));
      await waitFor(() => events.some((event) => event.kind === "data"));
      await delay(20);
      const data = events.filter((event) => event.kind === "data").map((event) => event.data);
      assert.equal(data.join(""), "é");
    } finally {
      await agent.close();
    }
  });

  it("reports the shell's exit status", async () => {
    const agent = await startAgent({ mode: "direct" });
    try {
      const events: TerminalEvent[] = [];
      const sessions = terminal(agent, "direct", events);
      await sessions.open(80, 24);
      agent.send(EXIT, Buffer.from("3", "utf8"));
      await waitFor(() => events.some((event) => event.kind === "exit"));
      const exit = events.find((event) => event.kind === "exit");
      assert.equal(exit?.status, 3);
      assert.equal(exit?.data, "");
    } finally {
      await agent.close();
    }
  });

  it("rejects an open whose handshake is not OK", async () => {
    const agent = await startAgent({ mode: "vm", reply: "NOPE 1\n" });
    try {
      const sessions = terminal(agent, "vm", []);
      await assert.rejects(sessions.open(80, 24), /refused the connection/);
    } finally {
      await agent.close();
    }
  });

  it("rejects an open with no development environment", async () => {
    const sessions = new Terminals({ vsockPath: "/nonexistent/vsock", unixPath: "/nonexistent/agent.sock", emit: () => {} });
    await assert.rejects(sessions.open(80, 24), /no development environment/);
  });

  it("reassembles frames pushed one byte at a time", () => {
    const wire = Buffer.concat([
      encodeFrame(OPEN, Buffer.from("80 24", "utf8")),
      encodeFrame(DATA, Buffer.from("é", "utf8")),
      encodeFrame(EXIT, Buffer.from("0", "utf8")),
    ]);
    const reader = new FrameReader();
    const frames: Frame[] = [];
    for (const byte of wire) frames.push(...reader.push(Buffer.from([byte])));
    assert.deepEqual(
      frames.map((frame) => [frame.type, frame.payload.toString("utf8")]),
      [
        [OPEN, "80 24"],
        [DATA, "é"],
        [EXIT, "0"],
      ],
    );
  });

  it("splits several frames from one chunk", () => {
    const reader = new FrameReader();
    const wire = Buffer.concat([encodeFrame(DATA, Buffer.from("a")), encodeFrame(DATA, Buffer.from("b"))]);
    const frames = reader.push(wire);
    assert.deepEqual(
      frames.map((frame) => frame.payload.toString("utf8")),
      ["a", "b"],
    );
  });
});

describe("terminal service", () => {
  it("names its methods in order and opens through invoke", async () => {
    const agent = await startAgent({ mode: "direct" });
    try {
      const events: TerminalEvent[] = [];
      const sessions = terminal(agent, "direct", events);
      const service = terminalService(sessions);

      assert.equal(service.name, "terminal");
      assert.deepEqual(
        service.methods.map((entry) => entry.name),
        ["terminalStatus", "terminalOpen", "terminalWrite", "terminalResize", "terminalClose"],
      );
      assert.deepEqual(service.events, ["terminal"]);

      const status = (await service.methods[0]!.invoke(new Args([]))) as TerminalStatus;
      assert.deepEqual(status, { available: true, mode: "direct" });

      const id = (await service.methods[1]!.invoke(new Args([80, 24]))) as string;
      assert.match(id, /^t\d+$/);
      await service.methods[4]!.invoke(new Args([id]));
    } finally {
      await agent.close();
    }
  });
});
