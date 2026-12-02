import View from "@lightstart/light";
import { element, html, nothing } from "@lightstart/light/html";
import apps from "../controllers/apps.js";
import browser from "../controllers/browser.js";
import windows from "../controllers/windows.js";
import { backend } from "../lib/backend/index.js";
import { opensInFrame } from "../lib/browser.js";
import { FRAME_READY, adapterScripts, handlePermission, hasControlledFrame, newWindowRequest } from "../lib/frame.js";
import { FRAMEABLE_HOSTS } from "../lib/frameable.js";
import { appMark, idOfWindow, textOn } from "../lib/installed.js";

/** @import { Installed } from "../../../contract.ts" */
/** @import { FrameElement } from "../lib/frame.js" */

class AppSite extends View {
  /** @type {string | null} */
  _appId = null;
  /** @type {WeakSet<Element>} */
  _mounted = new WeakSet();

  connected() {
    const frame = this.closest(".fwin");
    const id = frame instanceof HTMLElement ? frame.dataset.app : undefined;
    if (id === undefined) return null;
    const appId = idOfWindow(id);
    if (appId === null) return null;
    this._appId = appId;
    this.$own(windows.onBack(id, () => this.back()));
    return null;
  }

  /** @returns {Installed | null} */
  record() {
    return this._appId === null ? null : apps.byId(this._appId);
  }

  /**
   * @param {string} level
   * @param {string} text
   */
  _log(level, text) {
    void Promise.resolve(backend().log(level, "app " + String(this._appId) + ": " + text)).catch(() => {});
  }

  /** @returns {boolean} */
  back() {
    const frame = /** @type {FrameElement | null} */ (this.querySelector("controlledframe, iframe"));
    if (frame === null) return false;
    const can = typeof frame.canGoBack === "function" ? frame.canGoBack() : false;
    if (can !== true) return false;
    if (typeof frame.back === "function") frame.back();
    else if (typeof frame.goBack === "function") frame.goBack();
    return true;
  }

  /** @param {Event} event */
  _newWindow(event) {
    const { url } = newWindowRequest(event);
    if (url.length > 0) browser.openUrl(url);
    else this._log("warn", "newwindow without a URL");
  }

  /** @param {Event} event */
  _permission(event) {
    handlePermission(event, (level, text) => this._log(level, text));
  }

  /**
   * @param {FrameElement} frame
   * @param {Installed} record
   * @returns {Promise<void>}
   */
  async _mount(frame, record) {
    if (this._mounted.has(frame)) return;
    this._mounted.add(frame);
    try {
      const adapter = await backend().call.appAdapter(record.id);
      if (typeof frame.addContentScripts === "function") {
        const scripts = adapterScripts(record.entry, adapter);
        if (scripts.length > 0) await Promise.resolve(frame.addContentScripts(scripts)).catch((error) => this._log("warn", "could not install the adapter: " + String(error)));
      }
    } catch (error) {
      this._log("warn", "could not read the adapter: " + String(error));
    }
    if (frame.isConnected && !frame.hasAttribute("src")) frame.setAttribute("src", record.entry);
  }

  /** @param {Installed} record */
  outside(record) {
    const mark = appMark(record);
    const host = (() => {
      try {
        return new URL(record.entry).hostname.replace(/^www\./, "");
      } catch {
        return record.name;
      }
    })();
    return html`
      <div class="view outside">
        <div class="outside-card">
          <span class="outside-mark" style=${"background:" + (mark.colour.length > 0 ? mark.colour : "var(--steel)") + ";color:" + (mark.ink ? "#15171c" : "#fff")}>
            ${mark.url.length > 0 ? html`<img src=${mark.url} alt="" />` : mark.text}
          </span>
          <h2>${record.name} opens in a new tab</h2>
          <p>On a carlOS phone it opens right here. In a browser tab, ${host} doesn't allow being shown inside another page.</p>
          <button type="button" class="outside-open" @click=${() => window.open(record.entry, "_blank", "noopener")}>Open ${host}</button>
        </div>
      </div>
    `;
  }

  render() {
    const record = this.record();
    if (record === null) return nothing;
    this.style.setProperty("--app-color", record.color.length > 0 ? record.color : "var(--surface)");
    this.style.setProperty("--app-fg", textOn(record.color));
    if (hasControlledFrame())
      return element("controlledframe", {
        class: "view",
        partition: "persist:app-" + record.id,
        style: "display:block;",
        "@loadstart": () => this._log("info", "loading " + record.entry),
        "@loadstop": () => this._log("info", "loaded " + record.entry),
        "@loadabort": (/** @type {Event} */ event) => this._log("info", "load aborted " + String(event)),
        "@consolemessage": (/** @type {Event} */ event) => {
          const ev = /** @type {{ message?: unknown, consoleMessage?: { message?: unknown } }} */ (event);
          const message = typeof ev.message === "string" ? ev.message : ev.consoleMessage?.message;
          if (message === FRAME_READY) this._log("info", "ready");
        },
        "@newwindow": (/** @type {Event} */ event) => this._newWindow(event),
        "@permissionrequest": (/** @type {Event} */ event) => this._permission(event),
      }, nothing);
    if (opensInFrame(record.entry, FRAMEABLE_HOSTS))
      return element("iframe", {
        class: "view",
        src: record.entry,
        "@load": () => this._log("info", "loaded " + record.entry),
      }, nothing);
    return html`<div class="views">${this.outside(record)}</div>`;
  }

  updated() {
    const record = this.record();
    if (record === null) return;
    const frame = /** @type {FrameElement | null} */ (this.querySelector("controlledframe"));
    if (frame !== null) void this._mount(frame, record);
  }
}

View.register("carlos-app-site", AppSite);
