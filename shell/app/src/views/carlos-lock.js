/**
 * @file The lock screen's host: it covers the screen while the shell is locked, paints the look's
 * theme, and gives the package a frame (a controlled frame on carlOS, an iframe in a tab) or the
 * shell's fallback. The PIN keypad and the fallback are views of their own, drawn above it.
 */
import View from "@lightstart/light";
import { element, html, nothing } from "@lightstart/light/html";
import { attachBackdrop } from "../attach/backdrop.js";
import host from "../controllers/host-api.js";
import lock from "../controllers/lock.js";
import lockLook from "../controllers/lock-look.js";
import systemLook from "../controllers/look.js";
import journal from "../controllers/journal.js";
import apps from "../controllers/apps.js";
import { hasControlledFrame } from "../attach/frame.js";
import { CLIENT_CODE } from "../lib/host-scripts.js";
import { attachLightFrame } from "../lib/light-frame.js";

/** @import { App, Installed } from "../../../contract.ts" */
/** @import { FrameElement } from "../lib/frame.js" */

const FALLBACK_AFTER = 3000;

/**
 * Where a tab loads a look's page: an absolute path on this origin when its record's entry is one
 * (a test's package), else the copy of its bundle in the page's own build (a catalogue entry such as
 * "bundle/" names a folder in the catalogue, not an address here).
 * @param {App} look
 * @returns {string}
 */
const sourceOf = (look) => (look.entry.startsWith("/") ? look.entry : "/locks/" + look.id + "/index.html");

/**
 * @param {string} source
 * @returns {string}
 */
const folderOf = (source) => {
  const at = source.lastIndexOf("/");
  return at < 0 ? "" : source.slice(0, at + 1);
};

/**
 * A look record as the host API sees an installed app: a lock screen needs no grant.
 * @param {App} look
 * @returns {Installed}
 */
const installedOf = (look) => ({ ...look, granted: [], start: false, notifications: false, addedAt: 0, updatedAt: 0 });

class LockView extends View {
  /** @type {"deciding" | "waiting" | "controlled" | "iframe" | "fallback"} */
  _phase = "deciding";
  /** @type {string} */
  _lookId = "";
  /** @type {string} */
  _origin = "";
  /** @type {string} */
  _src = "";
  /** @type {string} */
  _sessionId = "";
  /** @type {boolean} */
  _deciding = false;
  /** @type {ReturnType<typeof setTimeout> | null} */
  _timer = null;
  /** @type {WeakSet<Element>} */
  _attached = new WeakSet();
  /** @type {WeakSet<Document>} */
  _tabs = new WeakSet();

  connected() {
    this.id = "lock";
    this.classList.add("lockscreen");
    this.$own(attachBackdrop(this));
    this.hidden = !lock.locked.value;
    this.$own(() => this._teardown());
    return null;
  }

  updated() {
    this.hidden = !lock.locked.value;
    if (!lock.locked.value) {
      this._teardown();
      return;
    }
    if (lock.packageShown.value) this._stopTimer();
    this._sync();
  }

  /** @param {string} level @param {string} text */
  _log(level, text) {
    journal.write(level, "lock " + this._lookId + ": " + text);
  }

  _teardown() {
    this._stopTimer();
    if (this._sessionId.length > 0) host.forget(this._sessionId);
    this._sessionId = "";
    this._lookId = "";
    this._origin = "";
    this._src = "";
    this._phase = "deciding";
    this._deciding = false;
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
      this._phase = "fallback";
      this._stopFrame();
      void this.$requestUpdate();
    }, FALLBACK_AFTER);
  }

  _stopFrame() {
    this._stopTimer();
    if (this._sessionId.length > 0) host.forget(this._sessionId);
    this._sessionId = "";
  }

  _sync() {
    const look = lockLook.look.value;
    if (look === null) {
      if (this._phase === "fallback") return;
      this._stopFrame();
      this._lookId = "";
      this._phase = "fallback";
      void this.$requestUpdate();
      return;
    }
    if (look.id !== this._lookId) {
      this._stopFrame();
      this._lookId = look.id;
      this._origin = "";
      this._src = "";
      this._phase = "deciding";
      this._deciding = false;
      void this.$requestUpdate();
    }
    if (this._phase === "deciding" && !this._deciding) void this._decide(look);
    this._bind(look);
  }

  /** @param {App} look */
  async _decide(look) {
    this._deciding = true;
    if (hasControlledFrame()) {
      let origin = "";
      try {
        origin = await apps.originOf(look.id);
      } catch {
        origin = "";
      }
      if (!this.isConnected || !lock.locked.value || this._lookId !== look.id) return;
      this._deciding = false;
      if (typeof origin === "string" && origin.length > 0) {
        this._origin = origin;
        this._phase = "controlled";
        this._startTimer();
      } else this._phase = "fallback";
      void this.$requestUpdate();
      return;
    }
    const source = sourceOf(look);
    const served = await this._served(source);
    if (!this.isConnected || !lock.locked.value || this._lookId !== look.id) return;
    this._deciding = false;
    this._src = source;
    if (served) {
      this._phase = "iframe";
      this._startTimer();
    } else {
      this._phase = "waiting";
      this._startTimer();
    }
    void this.$requestUpdate();
  }

  /** @param {string} source @returns {Promise<boolean>} */
  async _served(source) {
    try {
      const response = await fetch(source, { method: "HEAD" });
      return response.ok;
    } catch {
      return false;
    }
  }

  /** @param {App} look */
  _bind(look) {
    if (this._phase !== "controlled") return;
    const frame = /** @type {FrameElement | null} */ (this.querySelector("controlledframe"));
    if (frame === null) return;
    void attachLightFrame(frame, installedOf(look), this._origin, this._attached, (level, text) => this._log(level, text));
  }

  /** @param {Event} event */
  _console(event) {
    const ev = /** @type {{ message?: unknown, consoleMessage?: { message?: unknown } }} */ (event);
    const message = typeof ev.message === "string" ? ev.message : ev.consoleMessage?.message;
    if (typeof message !== "string") return;
    host.accept(this._lookId, message);
  }

  _tabLoad() {
    const look = lockLook.look.value;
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

  /**
   * The package's mark beside the keypad, from its origin on carlOS or its folder in a tab.
   * @param {App | null} look
   * @returns {string}
   */
  _markOf(look) {
    if (look === null || look.lock === null || look.lock.mark.length === 0) return "";
    if (this._phase !== "controlled" && this._phase !== "iframe") return "";
    const base = this._origin.length > 0 ? this._origin : folderOf(this._src);
    const prefix = base.length === 0 || base.endsWith("/") ? base : base + "/";
    return prefix + look.lock.mark.replace(/^\/+/, "");
  }

  /** @param {App | null} look */
  _content(look) {
    if (this._phase === "fallback" || look === null) {
      if (!lock.fellBack.value) queueMicrotask(() => (lock.fellBack.value = true));
      return html`<carlos-lock-fallback></carlos-lock-fallback>`;
    }
    if (this._phase === "controlled")
      return element("controlledframe", {
        class: "lock-frame",
        partition: "persist:lock-" + look.id,
        style: "display:block;",
        "@consolemessage": (/** @type {Event} */ event) => this._console(event),
      }, nothing);
    if (this._phase === "iframe")
      return element("iframe", {
        class: "lock-frame",
        src: this._src,
        "@load": () => this._tabLoad(),
      }, nothing);
    return nothing;
  }

  render() {
    this.classList.toggle("leaving", lock.leaving.value);
    if (!lock.locked.value) return nothing;
    const look = lockLook.look.value;
    const theme = systemLook.packageTheme.value;
    this.style.setProperty("--carlos-lock-ground", theme.ground);
    this.style.setProperty("--carlos-lock-ink", theme.ink);
    this.style.setProperty("--carlos-lock-ink-dim", theme.inkDim);
    this.style.setProperty("--carlos-lock-accent", theme.accent);
    this.style.setProperty("--carlos-lock-font", theme.font);
    return html`
      ${this._content(look)}
      ${lock.pinShown.value ? html`<carlos-lock-pin mark=${this._markOf(look)}></carlos-lock-pin>` : nothing}
    `;
  }
}

View.register("carlos-lock", LockView);
