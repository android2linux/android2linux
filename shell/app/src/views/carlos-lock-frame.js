/**
 * @file The lock screen's frame host: a look package's controlled frame on carlOS or its iframe in
 * a tab, with the host session the package's requests go through, and the reveal timer that asks
 * the parent for the fallback when the package has not shown itself. The parent decides which
 * frame a look gets; this view only draws and wires it.
 */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { element, nothing } from "@lightstart/light/html";
import { effect } from "@lightstart/light/signals";
import host from "../controllers/host-api.js";
import journal from "../controllers/journal.js";
import lock from "../controllers/lock.js";
import { CLIENT_CODE } from "../lib/host-scripts.js";
import { attachLightFrame } from "../lib/light-frame.js";

/** @import { App, Installed } from "../../../contract.ts" */
/** @import { FrameElement } from "../lib/frame.js" */

/** @typedef {{ type: "timeout" }} LockFrameEvent */

const FALLBACK_AFTER = 3000;

/**
 * A look record as the host API sees an installed app: a lock screen needs no grant.
 * @param {App} look
 * @returns {Installed}
 */
const installedOf = (look) => ({ ...look, granted: [], start: false, notifications: false, addedAt: 0, updatedAt: 0 });

const FrameProps = View.props({
  kind: T.string({ defaultValue: "" }),
  look: /** @type {import("@lightstart/light/types").TypeDefinition<App | null>} */ (T.object({ attribute: false, defaultValue: null })),
  origin: T.string({ defaultValue: "" }),
  src: T.string({ defaultValue: "" }),
});

class LockFrame extends FrameProps {
  /** @type {ReturnType<typeof setTimeout> | null} */
  _timer = null;
  /** @type {string} */
  _sessionId = "";
  /** @type {WeakSet<Element>} */
  _attached = new WeakSet();
  /** @type {WeakSet<Document>} */
  _tabs = new WeakSet();

  connected() {
    const follow = effect(() => {
      if (lock.packageShown.value) this._stopTimer();
    });
    this.$own(() => follow.dispose());
    this._startTimer();
    return null;
  }

  disconnected() {
    this._stopTimer();
    const look = this.look;
    if (look !== null) host.forget(look.id);
    this._sessionId = "";
  }

  updated() {
    if (this.kind !== "controlled") return;
    const look = this.look;
    if (look === null) return;
    const frame = /** @type {FrameElement | null} */ (this.querySelector("controlledframe"));
    if (frame === null) return;
    void attachLightFrame(frame, installedOf(look), this.origin, this._attached, (level, text) => this._log(level, text));
  }

  /** @param {string} level @param {string} text */
  _log(level, text) {
    const look = this.look;
    if (look !== null) journal.write(level, "lock " + look.id + ": " + text);
  }

  _stopTimer() {
    if (this._timer === null) return;
    clearTimeout(this._timer);
    this._timer = null;
  }

  _startTimer() {
    if (this._timer !== null || lock.packageShown.value) return;
    this._timer = setTimeout(() => {
      this._timer = null;
      if (!this.isConnected || !lock.locked.value || lock.packageShown.value) return;
      this.$emit("carlos-lock-frame", /** @type {LockFrameEvent} */ ({ type: "timeout" }));
    }, FALLBACK_AFTER);
  }

  /** @param {Event} event */
  _console(event) {
    const look = this.look;
    if (look === null) return;
    const ev = /** @type {{ message?: unknown, consoleMessage?: { message?: unknown } }} */ (event);
    const message = typeof ev.message === "string" ? ev.message : ev.consoleMessage?.message;
    if (typeof message !== "string") return;
    host.accept(look.id, message);
  }

  _tabLoad() {
    const look = this.look;
    const frame = /** @type {HTMLIFrameElement | null} */ (this.querySelector("iframe"));
    if (look === null || frame === null) return;
    if (this._sessionId !== look.id) {
      this._sessionId = look.id;
      host.open(installedOf(look), /** @type {FrameElement} */ (frame), "", (name, detail) => {
        const win = frame.contentWindow;
        if (win === null) return;
        win.dispatchEvent(new CustomEvent(name, { detail }));
      });
    }
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (doc === null || win === null) return;
    if (this._tabs.has(doc)) return;
    this._tabs.add(doc);
    win.addEventListener("carlos-request", (event) => {
      const detail = /** @type {CustomEvent} */ (event).detail;
      if (typeof detail !== "string") return;
      let data;
      try {
        data = JSON.parse(detail);
      } catch {
        return;
      }
      host.receive(look.id, data);
    }, true);
    const script = doc.createElement("script");
    script.textContent = CLIENT_CODE;
    (doc.head ?? doc.documentElement).append(script);
    script.remove();
  }

  render() {
    const look = this.look;
    if (look === null) return nothing;
    if (this.kind === "controlled")
      return element("controlledframe", {
        class: "lock-frame",
        partition: "persist:lock-" + look.id,
        style: "display:block;",
        "@consolemessage": (/** @type {Event} */ event) => this._console(event),
      }, nothing);
    if (this.kind === "iframe")
      return element("iframe", {
        class: "lock-frame",
        src: this.src,
        "@load": () => this._tabLoad(),
      }, nothing);
    return nothing;
  }
}

View.register("carlos-lock-frame", LockFrame);
