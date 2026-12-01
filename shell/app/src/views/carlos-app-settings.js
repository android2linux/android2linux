import View from "@lightstart/light";
import { html, key, nothing } from "@lightstart/light/html";
import settings from "../controllers/settings.js";
import system from "../controllers/system.js";
import { PAGES, summaryFor, visiblePages } from "../lib/settings.js";
import { pageIcon } from "./carlos-settings-parts.js";

class SettingsApp extends View {
  connected() {
    settings.open();
    return null;
  }

  disconnected() {
    settings.stop();
  }

  /** @param {string} id */
  body(id) {
    if (id === "network") return html`<carlos-settings-network></carlos-settings-network>`;
    if (id === "display") return html`<carlos-settings-display></carlos-settings-display>`;
    if (id === "look") return html`<carlos-settings-look></carlos-settings-look>`;
    if (id === "sound") return html`<carlos-settings-sound></carlos-settings-sound>`;
    if (id === "privacy") return html`<carlos-settings-privacy></carlos-settings-privacy>`;
    if (id === "security") return html`<carlos-settings-security></carlos-settings-security>`;
    if (id === "updates") return html`<carlos-settings-updates></carlos-settings-updates>`;
    return html`<carlos-settings-about></carlos-settings-about>`;
  }

  render() {
    const sound = settings.sound.value;
    const pages = visiblePages(sound);
    const chosen = PAGES.find((entry) => entry.id === settings.page.value) ?? PAGES[PAGES.length - 1];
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
          ${listing ? nothing : this.body(chosen.id)}
        </main>
        <carlos-settings-sheet style="display:contents"></carlos-settings-sheet>
      </div>
    `;
  }
}

View.register("carlos-app-settings", SettingsApp);
