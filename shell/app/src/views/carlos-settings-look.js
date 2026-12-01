import View from "@lightstart/light";
import { html, key } from "@lightstart/light/html";
import { appUrl } from "@lightstart/app";
import appearance from "../controllers/appearance.js";
import { BACKGROUNDS, FONTS, THEMES } from "../lib/appearance.js";

class SettingsLook extends View {
  /** @param {string} title @param {ReadonlyArray<unknown>} nodes */
  section(title, nodes) {
    return html`
      <div class="look-section">
        <div class="settings-eyebrow">${title}</div>
        ${nodes}
      </div>
    `;
  }

  render() {
    const background = BACKGROUNDS.find((entry) => entry.id === appearance.background.value) ?? BACKGROUNDS[0];
    const theme = appearance.theme.value;
    const font = appearance.font.value;
    return html`
      <carlos-settings-preview></carlos-settings-preview>
      ${this.section("Background", [
        html`<div class="look-backgrounds">
          ${BACKGROUNDS.map((entry) => key(entry.id, html`
            <button type="button" class=${"look-bg" + (entry.id === background.id ? " on" : "")} aria-label=${entry.name} aria-pressed=${entry.id === background.id ? "true" : "false"}
              @click=${() => void appearance.setBackground(entry.id)}>
              <img src=${appUrl("/assets/wallpapers/thumbs/" + entry.file)} alt="" loading="lazy">
            </button>
          `))}
        </div>`,
        html`<p class="look-credit">${background.name + " · " + background.credit}</p>`,
      ])}
      ${this.section("Theme", [
        html`<div class="settings-seg">
          ${THEMES.map((entry) => html`
            <button type="button" class=${entry.id === theme ? "on" : ""} aria-pressed=${entry.id === theme ? "true" : "false"}
              @click=${() => void appearance.setTheme(entry.id)}>${entry.name}</button>
          `)}
        </div>`,
      ])}
      ${this.section("Type", [
        html`<div class="look-fonts">
          ${FONTS.map((entry) => html`
            <button type="button" class=${"look-font" + (entry.id === font ? " on" : "")} aria-label=${entry.name} aria-pressed=${entry.id === font ? "true" : "false"}
              style=${"font-family: \"" + entry.family + "\", sans-serif"} @click=${() => void appearance.setFont(entry.id)}>
              <span class="look-font-aa">Aa</span>
              <span class="look-font-name">${entry.name}</span>
            </button>
          `)}
        </div>`,
      ])}
    `;
  }
}

View.register("carlos-settings-look", SettingsLook);
