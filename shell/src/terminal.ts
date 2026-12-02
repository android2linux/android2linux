/**
 * @file The Terminal app's backend: one login shell under a pty in the development VM, reached
 * through cloud-hypervisor's vsock (or the agent's Unix socket directly), one framed session per
 * connection. Frames are a type byte, a big-endian 32-bit payload length and the payload.
 */
import { existsSync } from "node:fs";
import { createConnection } from "node:net";
import type { Socket } from "node:net";
import { StringDecoder } from "node:string_decoder";
import { defineService, method, type Service } from "../host/service.ts";
import type { TerminalEvent, TerminalStatus } from "../contract.ts";

/** Host to agent: open a pty and start the shell. */
export const OPEN = 1;
/** Both ways: raw terminal bytes. */
export const DATA = 2;
/** Host to agent: the pty's new size. */
export const RESIZE = 3;
/** Agent to host: the shell's exit status. */
export const EXIT = 4;

/** One frame as it comes off the wire; `payload` is the bytes after the five-byte header. */
export interface Frame {
  type: number;
  payload: Buffer;
}

/** A frame with a one-byte type, a four-byte big-endian length and the payload. */
export const encodeFrame = (type: number, payload: Buffer): Buffer => {
  const frame = Buffer.allocUnsafe(5 + payload.length);
  frame.writeUInt8(type, 0);
  frame.writeUInt32BE(payload.length, 1);
  payload.copy(frame, 5);
  return frame;
};

/** Reassembles frames from chunks that may split one frame or hold several. */
export class FrameReader {
  private buffer: Buffer = Buffer.alloc(0);

  push(chunk: Buffer): Frame[] {
    if (chunk.length > 0) {
      this.buffer = this.buffer.length === 0 ? Buffer.from(chunk) : Buffer.concat([this.buffer, chunk]);
    }
    const frames: Frame[] = [];
    let offset = 0;
    while (this.buffer.length - offset >= 5) {
      const type = this.buffer.readUInt8(offset);
      const length = this.buffer.readUInt32BE(offset + 1);
      if (this.buffer.length - offset - 5 < length) break;
      const payload = Buffer.from(this.buffer.subarray(offset + 5, offset + 5 + length));
      frames.push({ type, payload });
      offset += 5 + length;
    }
    if (offset > 0) this.buffer = this.buffer.subarray(offset);
    return frames;
  }
}

interface Session {
  id: string;
  socket: Socket;
  reader: FrameReader;
  decoder: StringDecoder;
  ended: boolean;
  explicit: boolean;
}

export interface TerminalOptions {
  /** The vsock Unix socket (cloud-hypervisor); preferred when it exists. */
  vsockPath: string;
  /** The agent's own Unix socket, for a sandbox without a VM. */
  unixPath: string;
  emit: (value: TerminalEvent) => void;
}

export class Terminals {
  vsockPath: string;
  unixPath: string;
  emit: (value: TerminalEvent) => void;
  private sessions = new Map<string, Session>();
  private next = 1;

  constructor(options: TerminalOptions) {
    this.vsockPath = options.vsockPath;
    this.unixPath = options.unixPath;
    this.emit = options.emit;
  }

  status(): TerminalStatus {
    if (existsSync(this.vsockPath)) return { available: true, mode: "vm" };
    if (existsSync(this.unixPath)) return { available: true, mode: "direct" };
    return { available: false, mode: "none" };
  }

  open(cols: number, rows: number): Promise<string> {
    const status = this.status();
    if (status.mode === "none") return Promise.reject(new Error("no development environment on this machine"));
    const path = status.mode === "vm" ? this.vsockPath : this.unixPath;
    return new Promise<string>((resolve, reject) => {
      const socket = createConnection(path);
      // One set of listeners for the connection's whole life (scriptc has no removeListener):
      // until the agent is reached they feed the handshake, then the session.
      let session: Session | null = null;
      let handshake: Buffer | null = status.mode === "vm" ? Buffer.alloc(0) : null;
      let settled = false;
      const fail = (message: string): void => {
        if (settled) return;
        settled = true;
        socket.destroy();
        reject(new Error(message));
      };
      const accept = (rest: Buffer): void => {
        settled = true;
        const opened = this.adopt(socket, cols, rows);
        session = opened;
        resolve(opened.id);
        if (rest.length > 0) this.receive(opened, rest);
      };
      socket.on("connect", () => {
        if (handshake === null) accept(Buffer.alloc(0));
        else socket.write("CONNECT 1024\n");
      });
      socket.on("data", (chunk: Buffer) => {
        if (session !== null) {
          this.receive(session, chunk);
          return;
        }
        if (handshake === null || settled) return;
        handshake = Buffer.concat([handshake, chunk]);
        const at = handshake.indexOf(10);
        if (at < 0) return;
        const line = handshake.subarray(0, at).toString("utf8").replace(/\r$/, "");
        if (!line.startsWith("OK ")) {
          fail("the development environment refused the connection: " + line);
          return;
        }
        accept(handshake.subarray(at + 1));
      });
      socket.on("error", (error: Error) => {
        if (session !== null) this.finish(session, -1);
        else fail("could not reach the development environment: " + error.message);
      });
      socket.on("close", () => {
        if (session !== null) this.finish(session, -1);
        else fail("the development environment closed the connection before accepting it");
      });
    });
  }

  write(id: string, data: string): void {
    const session = this.sessions.get(id);
    if (session === undefined) return;
    this.send(session, DATA, Buffer.from(data, "utf8"));
  }

  resize(id: string, cols: number, rows: number): void {
    const session = this.sessions.get(id);
    if (session === undefined) return;
    this.send(session, RESIZE, Buffer.from(String(cols) + " " + String(rows), "utf8"));
  }

  close(id: string): void {
    const session = this.sessions.get(id);
    if (session === undefined) return;
    session.explicit = true;
    this.finish(session, -1);
  }

  private adopt(socket: Socket, cols: number, rows: number): Session {
    const id = "t" + String(this.next);
    this.next += 1;
    const session: Session = {
      id,
      socket,
      reader: new FrameReader(),
      decoder: new StringDecoder("utf8"),
      ended: false,
      explicit: false,
    };
    this.sessions.set(id, session);
    this.send(session, OPEN, Buffer.from(String(cols) + " " + String(rows), "utf8"));
    return session;
  }

  private receive(session: Session, chunk: Buffer): void {
    for (const frame of session.reader.push(chunk)) {
      if (session.ended) return;
      if (frame.type === DATA) {
        const data = session.decoder.write(frame.payload);
        if (data.length > 0) this.emit({ id: session.id, kind: "data", data, status: 0 });
      } else if (frame.type === EXIT) {
        const parsed = Number.parseInt(frame.payload.toString("utf8").trim(), 10);
        this.finish(session, Number.isFinite(parsed) ? parsed : -1);
      }
    }
  }

  private send(session: Session, type: number, payload: Buffer): void {
    if (session.ended) return;
    try {
      session.socket.write(encodeFrame(type, payload));
    } catch {
      this.finish(session, -1);
    }
  }

  private finish(session: Session, status: number): void {
    if (session.ended) return;
    session.ended = true;
    this.sessions.delete(session.id);
    if (!session.explicit) this.emit({ id: session.id, kind: "exit", data: "", status });
    session.socket.destroy();
  }
}

export const terminalService = (terminals: Terminals): Service =>
  defineService({
    name: "terminal",
    methods: [
      method("terminalStatus", [], () => {
        const value: unknown = terminals.status();
        return Promise.resolve(value);
      }),
      method("terminalOpen", ["number", "number"], (args) => terminals.open(args.num(0), args.num(1))),
      method("terminalWrite", ["string", "string"], (args) => Promise.resolve(terminals.write(args.str(0), args.str(1)))),
      method("terminalResize", ["string", "number", "number"], (args) => Promise.resolve(terminals.resize(args.str(0), args.num(1), args.num(2)))),
      method("terminalClose", ["string"], (args) => Promise.resolve(terminals.close(args.str(0)))),
    ],
    events: ["terminal"],
  });
