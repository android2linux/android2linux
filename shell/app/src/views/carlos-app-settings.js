import View from "@lightstart/light";
import { element, html, key, nothing } from "@lightstart/light/html";
import settings from "../controllers/settings.js";
import system from "../controllers/system.js";
import { summaryFor, visiblePages } from "../lib/settings.js";
import { settingsPages } from "../slots.js";
import { pageIcon } from "./carlos-settings-parts.js";

/** @import { SettingsPage } from "../slots.js" */

class SettingsApp extends View {
  connected() {
    settings.open();
    document.addEventListener("keydown", this._escape);
    this.$own(() => document.removeEventListener("keydown", this._escape));
    return null;
  }

  /** @param {KeyboardEvent} event */
  _escape = (event) => {
    if (event.key === "Escape" && settings.escape()) event.preventDefault();
  };

  disconnected() {
    settings.stop();
  }

  /** @param {SettingsPage} page */
  body(page) {
    return element(page.view);
  }

  render() {
    const sound = settings.sound.value;
    const all = settingsPages.items.value;
    const pages = visiblePages(sound, all);
    const chosen = all.find((entry) => entry.id === settings.page.value) ?? all[all.length - 1];
    const compact = system.size.value === "compact";
    const listing = compact && settings.listView.value;
    const state = {
      network: settings.network.value,
      display: settings.display.value,
      brightness: settings.brightness.value,
      sound: settings.sound.value,
      privacy: settings.privacy.value,
      security: settings.security.value,
      updates: settings.updates.value,
      about: settings.about.value,
    };
    return html`
      <div class=${"settings-app" + (listing ? " settings-list-view" : "")}>
        <aside class="settings-side">
          ${pages.map((entry) => html`
            <button type="button" class=${"settings-nav" + (entry.id === settings.page.value ? " on" : "")} @click=${() => settings.setPage(entry.id)}>
              ${pageIcon(entry.icon)}
              <span>${entry.name}</span>
            </button>
          `)}
        </aside>
        <div class="settings-list">
          <div class="settings-list-head">
            <div class="settings-list-eyebrow">Settings</div>
            <h1 class="settings-list-title">settings</h1>
            <div class="settings-list-rows" data-cascade="">
              ${pages.map((entry) => key(entry.id, html`
                <button type="button" class="settings-list-row" aria-label=${entry.name} @click=${() => settings.setPage(entry.id)}>
                  <span class="settings-list-icon" style=${"background:var(--" + entry.tint + ")"}>${pageIcon(entry.icon)}</span>
                  <span class="settings-list-text">
                    <span class="settings-list-name">${entry.name.toLowerCase()}</span>
                    <span class="settings-list-caption">${summaryFor(entry.id, state)}</span>
                  </span>
                </button>
              `))}
            </div>
          </div>
        </div>
        <main class="settings-main">
          ${compact && !listing ? html`
            <div class="settings-compact-head">
              <button type="button" class="settings-back" aria-label="Back to Settings" @click=${() => settings.showList()}><lc-icon name="os-left"></lc-icon></button>
              <div class="settings-eyebrow">Settings</div>
            </div>
          ` : nothing}
          <h1>${chosen.name.toLowerCase()}</h1>
          <p class="settings-sub">${chosen.caption}</p>
          ${listing ? nothing : this.body(chosen)}
        </main>
        <carlos-settings-sheet style="display:contents"></carlos-settings-sheet>
      </div>
    `;
  }
}

View.register("carlos-app-settings", SettingsApp);
