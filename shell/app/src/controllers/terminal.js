/**
 * @file The Terminal's backend: whether a development environment is reachable, and the pty
 * session the view's xterm draws. The bytes themselves go straight to xterm; this controller owns
 * the calls and the message the view shows when there is no shell.
 */
import { Controller } from "@lightstart/light/controller/class";
import { signal } from "@lightstart/light/signals";
import { backend } from "../lib/backend/index.js";

/** @import { TerminalStatus } from "../../../contract.ts" */

class Terminal extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<string>} */
  message = signal("");
  /** @type {import("@lightstart/light/signals").Signal<TerminalStatus | null>} */
  status = signal(/** @type {TerminalStatus | null} */ (null));

  constructor() {
    super("terminal");
  }

  /**
   * Asks the backend whether a shell can open. A failure is shown as the message.
   * @returns {Promise<TerminalStatus | null>}
   */
  async probe() {
    try {
      const status = await backend().call.terminalStatus();
      this.status.value = status;
      if (status === null || status.available !== true) this.message.value = "No development environment on this machine.";
      return status;
    } catch (error) {
      this.fail(error);
      return null;
    }
  }

  /**
   * @param {number} cols
   * @param {number} rows
   * @returns {Promise<string>}
   */
  openSession(cols, rows) {
    return backend().call.terminalOpen(cols, rows);
  }

  /**
   * @param {string} id
   * @param {string} data
   */
  write(id, data) {
    void Promise.resolve(backend().call.terminalWrite(id, data)).catch((error) => this.warn("write failed: " + String(error)));
  }

  /**
   * @param {string} id
   * @param {number} cols
   * @param {number} rows
   */
  resize(id, cols, rows) {
    void Promise.resolve(backend().call.terminalResize(id, cols, rows)).catch((error) => this.warn("resize failed: " + String(error)));
  }

  /** @param {string} id */
  closeSession(id) {
    void Promise.resolve(backend().call.terminalClose(id)).catch((error) => this.warn("close failed: " + String(error)));
  }

  /**
   * Listens to the backend's terminal events; answers the function that stops it.
   * @param {(event: import("../../../contract.ts").TerminalEvent) => void} fn
   * @returns {() => void}
   */
  onEvent(fn) {
    return backend().on("terminal", fn);
  }

  /** @param {string} text */
  warn(text) {
    void Promise.resolve(backend().log("warn", "terminal: " + text)).catch(() => {});
  }

  /** @param {unknown} error */
  fail(error) {
    const text = error instanceof Error ? error.message : String(error);
    this.warn(text);
    this.message.value = text;
  }
}

export default new Terminal();
