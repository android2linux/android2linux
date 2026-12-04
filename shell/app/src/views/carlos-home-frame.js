/**
 * @file A home package on Start: its frame (a controlled frame on carlOS, an iframe from the page's
 * own build in a tab) on the home's ground, talking to carlOS through the host API. A home that has
 * not drawn its first frame within FALLBACK_AFTER gives way to the shell's tiles.
 */
import View from "@lightstart/light";
import { element, nothing } from "@lightstart/light/html";
import homeLook from "../controllers/home-look.js";
import look from "../controllers/look.js";
import host from "../controllers/host-api.js";
import { backend } from "../lib/backend/index.js";
import { hasControlledFrame } from "../attach/frame.js";
import { CLIENT_CODE } from "../lib/host-scripts.js";
import { attachLightFrame } from "../lib/light-frame.js";

/** @import { App, Installed } from "../../../contract.ts" */
/** @import { FrameElement } from "../lib/frame.js" */

const FALLBACK_AFTER = 4000;

/**
 * Where a tab loads a home: an absolute entry as given (a test's package), else the copy of its
 * bundle in the page's own build.
 * @param {App} home
 * @returns {string}
 */
const sourceOf = (home) => (home.entry.startsWith("/") ? home.entry : "/homes/" + home.id + "/index.html");

/**
 * A home record as the host API sees an installed app: a home needs no grant.
 * @param {App} home
 * @returns {Installed}
 */
const installedOf = (home) => ({ ...home, granted: [], start: false, notifications: false, addedAt: 0, updatedAt: 0 });

class HomeFrame extends View {
  /** @type {"deciding" | "controlled" | "iframe"} */
  _phase = "deciding";
  _homeId = "";
  _origin = "";
  _src = "";
  _sessionId = "";
  _deciding = false;
  /** @type {ReturnType<typeof setTimeout> | null} */
  _timer = null;
  /** @type {WeakSet<Element>} */
  _attached = new WeakSet();
  /** @type {WeakSet<Document>} */
  _tabs = new WeakSet();

  connected() {
    this.classList.add("home-frame");
    this.$own(() => this._teardown());
    return null;
  }

  updated() {
    const home = homeLook.shown.value;
    this.style.background = look.packageTheme.value.ground;
    if (home === null) {
      this._teardown();
      return;
    }
    if (home.id !== this._homeId) {
      this._teardown();
      this._homeId = home.id;
    }
    if (this._phase === "deciding" && !this._deciding) void this._decide(home);
    this._bind(home);
  }

  /** @param {string} level @param {string} text */
  _log(level, text) {
    void Promise.resolve(backend().log(level, "home " + this._homeId + ": " + text)).catch(() => {});
  }

  _teardown() {
    if (this._timer !== null) clearTimeout(this._timer);
    this._timer = null;
    if (this._sessionId.length > 0) host.forget(this._sessionId);
    this._sessionId = "";
    this._homeId = "";
    this._origin = "";
    this._src = "";
    this._phase = "deciding";
    this._deciding = false;
  }

  /** @param {App} home */
  _wait(home) {
    if (this._timer !== null) return;
    this._timer = setTimeout(() => {
      this._timer = null;
      if (homeLook.shownId.value === home.id) return;
      this._log("warn", "did not draw within " + String(FALLBACK_AFTER) + " ms; the tiles stand in");
      homeLook.failed(home.id);
    }, FALLBACK_AFTER);
  }

  /** @param {App} home */
  async _decide(home) {
    this._deciding = true;
    if (hasControlledFrame()) {
      let origin = "";
      try {
        origin = await backend().call.appOrigin(home.id);
      } catch {
        origin = "";
      }
      if (!this.isConnected || this._homeId !== home.id) return;
      this._deciding = false;
      if (typeof origin !== "string" || origin.length === 0) {
        homeLook.failed(home.id);
        return;
      }
      this._origin = origin;
      this._phase = "controlled";
    } else {
      this._deciding = false;
      this._src = sourceOf(home);
      this._phase = "iframe";
    }
    this._wait(home);
    void this.$requestUpdate();
  }

  /** @param {App} home */
  _bind(home) {
    if (this._phase !== "controlled") return;
    const frame = /** @type {FrameElement | null} */ (this.querySelector("controlledframe"));
    if (frame === null) return;
    this._sessionId = home.id;
    void attachLightFrame(frame, installedOf(home), this._origin, this._attached, (level, text) => this._log(level, text));
  }

  /** @param {Event} event */
  _console(event) {
    const ev = /** @type {{ message?: unknown, consoleMessage?: { message?: unknown } }} */ (event);
    const message = typeof ev.message === "string" ? ev.message : ev.consoleMessage?.message;
    if (typeof message !== "string") return;
    host.accept(this._homeId, message);
  }

  _tabLoad() {
    const home = homeLook.shown.value;
    const frame = /** @type {HTMLIFrameElement | null} */ (this.querySelector("iframe"));
    if (home === null || frame === null) return;
    if (this._sessionId !== home.id) {
      this._sessionId = home.id;
      host.open(installedOf(home), /** @type {FrameElement} */ (frame), "", (name, detail) => {
        const win = frame.contentWindow;
        if (win === null) return;
        win.dispatchEvent(new CustomEvent(name, { detail }));
      });
    }
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (doc === null || win === null || this._tabs.has(doc)) return;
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
      host.receive(home.id, data);
    }, true);
    const script = doc.createElement("script");
    script.textContent = CLIENT_CODE;
    (doc.head ?? doc.documentElement).append(script);
    script.remove();
  }

  render() {
    const home = homeLook.shown.value;
    if (home === null) return nothing;
    if (this._phase === "controlled")
      return element("controlledframe", {
        class: "home-frame-view",
        partition: "persist:home-" + home.id,
        style: "display:block;",
        "@consolemessage": (/** @type {Event} */ event) => this._console(event),
      }, nothing);
    if (this._phase === "iframe")
      return element("iframe", { class: "home-frame-view", src: this._src, title: home.name, "@load": () => this._tabLoad() }, nothing);
    return nothing;
  }
}

View.register("carlos-home-frame", HomeFrame);
