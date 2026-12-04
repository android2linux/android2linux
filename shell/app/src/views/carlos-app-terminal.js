import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import terminal from "../controllers/terminal.js";
import { exitText, tokenOf } from "../lib/terminal.js";
import { FitAddon } from "../vendor/xterm/addon-fit.mjs";
import { Terminal } from "../vendor/xterm/xterm.mjs";

/**
 * The parts of xterm this view uses.
 * @typedef {{
 *   cols: number,
 *   rows: number,
 *   loadAddon: (addon: unknown) => void,
 *   open: (host: HTMLElement) => void,
 *   onData: (fn: (data: string) => void) => unknown,
 *   write: (data: string) => void,
 *   focus: () => void,
 *   dispose: () => void,
 * }} Xterm
 * @typedef {{ fit: () => void }} Fit
 */

class TerminalApp extends View {
  /** @type {Xterm | null} */
  _term = null;
  /** @type {Fit | null} */
  _fit = null;
  /** @type {string | null} */
  _session = null;
  /** @type {(() => void) | null} */
  _unsubscribe = null;
  /** @type {ResizeObserver | null} */
  _observer = null;
  /** @type {{ cols: number, rows: number }} */
  _size = { cols: 0, rows: 0 };
  _exited = false;

  connected() {
    return null;
  }

  firstUpdated() {
    void this.start();
  }

  disconnected() {
    this.stop();
    return null;
  }

  async start() {
    const host = this.$(".terminal-app");
    if (!(host instanceof HTMLElement)) return;
    const status = await terminal.probe();
    if (!this.isConnected) return;
    if (status === null || status.available !== true) return;

    const styles = getComputedStyle(document.documentElement);
    const background = tokenOf(styles, "--color-surface", "#1b1e26");
    const foreground = tokenOf(styles, "--text-color", "#eef0f4");
    const instance = /** @type {Xterm} */ (new Terminal({
      fontFamily: tokenOf(styles, "--font-mono", "monospace"),
      fontSize: 14,
      theme: { background, foreground, cursor: foreground },
    }));
    const fit = /** @type {Fit} */ (new FitAddon());
    instance.loadAddon(fit);
    instance.open(host);
    fit.fit();
    this._term = instance;
    this._fit = fit;

    const id = await terminal.openSession(instance.cols, instance.rows);
    if (!this.isConnected) {
      terminal.closeSession(id);
      this.stop();
      return;
    }
    this._session = id;
    this._size = { cols: instance.cols, rows: instance.rows };

    instance.onData((data) => {
      if (this._session === null || this._exited) return;
      terminal.write(this._session, data);
    });

    this._unsubscribe = terminal.onEvent((event) => {
      if (this._term === null || this._session === null) return;
      if (event === null || event.id !== this._session) return;
      if (event.kind === "data")
        this._term.write(event.data);
       else if (event.kind === "exit") {
        this._exited = true;
        this._term.write(exitText(event.status));
      }
    });

    this._observer = new ResizeObserver(() => {
      if (this._fit === null || this._term === null) return;
      this._fit.fit();
      if (this._session === null) return;
      if (this._term.cols === this._size.cols && this._term.rows === this._size.rows) return;
      this._size = { cols: this._term.cols, rows: this._term.rows };
      terminal.resize(this._session, this._term.cols, this._term.rows);
    });
    this._observer.observe(host);
    instance.focus();
  }

  stop() {
    if (this._observer !== null) {
      this._observer.disconnect();
      this._observer = null;
    }
    if (this._unsubscribe !== null) {
      this._unsubscribe();
      this._unsubscribe = null;
    }
    if (this._session !== null) {
      const id = this._session;
      this._session = null;
      terminal.closeSession(id);
    }
    if (this._term !== null) {
      this._term.dispose();
      this._term = null;
    }
    this._fit = null;
    this._exited = false;
  }

  render() {
    const message = terminal.message.value;
    return html`
      <div class="terminal-app">
        ${message.length > 0 ? html`<div class="terminal-message">${message}</div>` : nothing}
      </div>
    `;
  }
}

View.register("carlos-app-terminal", TerminalApp);
