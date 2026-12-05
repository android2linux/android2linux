/**
 * @file The lock screen's host: it covers the screen while the shell is locked, paints the look's
 * theme, and decides whether the package shows in its frame or the shell's fallback. The frame and
 * its session are carlos-lock-frame; the PIN keypad and the fallback are views of their own, drawn
 * above it.
 */
import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import { attachBackdrop } from "../attach/backdrop.js";
import lock from "../controllers/lock.js";
import lockLook from "../controllers/lock-look.js";
import systemLook from "../controllers/look.js";
import apps from "../controllers/apps.js";
import { hasControlledFrame } from "../attach/frame.js";

/** @import { App } from "../../../contract.ts" */
/** @import { LockFrameEvent } from "./carlos-lock-frame.js" */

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

class LockView extends View {
  /** @type {"deciding" | "waiting" | "controlled" | "iframe" | "fallback"} */
  _phase = "deciding";
  /** @type {string} */
  _lookId = "";
  /** @type {string} */
  _origin = "";
  /** @type {string} */
  _src = "";
  /** @type {boolean} */
  _deciding = false;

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
    this._sync();
  }

  _teardown() {
    this._lookId = "";
    this._origin = "";
    this._src = "";
    this._phase = "deciding";
    this._deciding = false;
  }

  _sync() {
    const look = lockLook.look.value;
    if (look === null) {
      if (this._phase === "fallback") return;
      this._lookId = "";
      this._phase = "fallback";
      void this.$requestUpdate();
      return;
    }
    if (look.id !== this._lookId) {
      this._lookId = look.id;
      this._origin = "";
      this._src = "";
      this._phase = "deciding";
      this._deciding = false;
      void this.$requestUpdate();
    }
    if (this._phase === "deciding" && !this._deciding) void this._decide(look);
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
      } else this._phase = "fallback";
      void this.$requestUpdate();
      return;
    }
    const source = sourceOf(look);
    const served = await this._served(source);
    if (!this.isConnected || !lock.locked.value || this._lookId !== look.id) return;
    this._deciding = false;
    this._src = source;
    this._phase = served ? "iframe" : "waiting";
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

  /** @param {LockFrameEvent} detail */
  _onFrame(detail) {
    if (detail.type !== "timeout" || this._phase === "fallback" || this._phase === "deciding") return;
    this._phase = "fallback";
    void this.$requestUpdate();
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
    if (this._phase === "deciding") return nothing;
    return html`<carlos-lock-frame .kind=${this._phase} .look=${look} .origin=${this._origin} .src=${this._src}
      @carlos-lock-frame=${(/** @type {CustomEvent<LockFrameEvent>} */ event) => this._onFrame(event.detail)}></carlos-lock-frame>`;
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
