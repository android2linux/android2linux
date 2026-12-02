import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import store from "../controllers/store.js";
import { useSwitches } from "../lib/store.js";

/** @typedef {ReturnType<typeof html>} Template */

/**
 * @param {string} label
 * @param {string} caption
 * @param {boolean} on
 * @param {(on: boolean) => void} change
 * @param {string} key
 * @returns {Template}
 */
const option = (label, caption, on, change, key) => html`<div class="store-optrow" data-option=${key}>
  <div class="store-opttext">
    <div class="store-optname">${label}</div>
    <div class="store-optcap">${caption}</div>
  </div>
  <button type="button" class=${"store-toggle" + (on ? " on" : "")} role="switch" aria-checked=${on ? "true" : "false"} aria-label=${label} @click=${() => change(!on)}></button>
</div>`;

class StoreInstall extends View {
  render() {
    const sheet = store.sheet.value;
    if (sheet === null) return nothing;
    const app = sheet.app;
    const update = sheet.existing !== null;
    const uses = useSwitches(app);
    return html`<div class="store-overlay">
      <div class="store-scrim" @click=${() => store.closeSheet()}></div>
      <div class="store-sheet" role="dialog" aria-label=${(update ? "Update " : "Install ") + app.name}>
        <div class="store-grip"></div>
        <div class="store-sheet-title">${update ? "Update " : "Install "}${app.name}</div>
        <div class="store-sheet-caption">${update
          ? "The same app, with what you choose here."
          : "It opens as an app of its own, with its own sign-in: nothing it keeps is shared with the browser."}</div>
        <div class="store-sheet-tile"><carlos-store-tile .app=${app} .interactive=${false}></carlos-store-tile></div>
        ${option("Pin to Start", "Its tile, live with new messages", sheet.start, (on) => store.setSheetToggle("start", on), "start")}
        ${app.uses.includes("notifications")
          ? option("Notifications", "Banners, and the list in quick settings", sheet.notifications, (on) => store.setSheetToggle("notifications", on), "notifications")
          : nothing}
        ${app.adapter === null
          ? nothing
          : option("Phone layout", "The adapter from carlOS", sheet.phone, (on) => store.setSheetToggle("phone", on), "phone")}
        ${uses.map((use) => option(use.label, use.caption, sheet.granted.includes(use.use), (on) => store.setSheetUse(use.use, on), use.use))}
        ${sheet.error.length === 0 ? nothing : html`<div class="store-error">${sheet.error}</div>`}
        <div class="store-sheet-actions">
          <button type="button" class="store-btn" data-action="cancel" @click=${() => store.closeSheet()}>Cancel</button>
          <button type="button" class="store-btn primary" data-action="confirm" @click=${() => void store.confirmSheet()}>${update ? "Update" : "Install"}</button>
        </div>
      </div>
    </div>`;
  }
}

View.register("carlos-store-install", StoreInstall);
