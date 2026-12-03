/**
 * @file Settings' Home page: the homes this phone has (the shell's own tiles first, then the home
 * packages) as their previews, the chosen one's colour presets, and its own settings: a package's
 * choices (its layout, how it marks an app, ...) or, for the tiles, their style.
 */
import View from "@lightstart/light";
import { html, key, nothing } from "@lightstart/light/html";
import { appUrl } from "@lightstart/app";
import { effect } from "@lightstart/light/signals";
import appearance from "../controllers/appearance.js";
import homeLook from "../controllers/home-look.js";
import { THEMES } from "../lib/appearance.js";
import { backend, isNative } from "../lib/backend/index.js";
import { TILES, homeThemeOf } from "../lib/home-look.js";
import { group, item, endBox } from "./carlos-settings-parts.js";

/** @import { App, HomeOption } from "../../../contract.ts" */
/** @import { Template } from "./carlos-settings-parts.js" */

const CHECK = html`<span class="lock-look-check">
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5"></path>
  </svg>
</span>`;

class SettingsHome extends View {
  /** @type {Map<string, string>} */
  _origins = new Map();

  connected() {
    const load = effect(() => {
      const homes = homeLook.homes.value;
      if (isNative()) void this._loadOrigins(homes);
    });
    this.$own(() => load.dispose());
    return null;
  }

  /** @param {ReadonlyArray<App>} homes */
  async _loadOrigins(homes) {
    let changed = false;
    for (const home of homes) {
      if (this._origins.has(home.id) || (home.home?.preview ?? "").length === 0) continue;
      try {
        const origin = await backend().call.appOrigin(home.id);
        if (typeof origin === "string" && origin.length > 0) {
          this._origins.set(home.id, origin);
          changed = true;
        }
      } catch {}
    }
    if (changed && this.isConnected) await this.$requestUpdate();
  }

  /** @param {App} home @returns {string} */
  previewUrl(home) {
    const preview = home.home?.preview ?? "";
    if (preview.length === 0) return "";
    if (!isNative()) return appUrl("/homes/" + home.id + "/" + preview);
    const origin = this._origins.get(home.id) ?? "";
    return origin.length > 0 ? origin + preview : "";
  }

  /** @param {string} title @param {ReadonlyArray<unknown>} nodes @returns {Template} */
  section(title, nodes) {
    return html`<div class="look-section"><div class="settings-eyebrow">${title}</div>${nodes}</div>`;
  }

  /** The shell's own tiles, drawn small: a few squares over the wallpaper. @param {boolean} on */
  tilesCard(on) {
    return html`
      <button type="button" class=${"lock-look" + (on ? " on" : "")} aria-label="Use Tiles" aria-pressed=${on ? "true" : "false"}
        @click=${() => void homeLook.setHome(TILES)}>
        <span class="lock-look-preview home-tiles-preview">
          ${Array.from({ length: 10 }, (_, index) => html`<i class=${"t" + String(index)}></i>`)}
          ${on ? CHECK : nothing}
        </span>
        <span class="lock-look-name">Tiles</span>
      </button>
    `;
  }

  /** @param {App} home @param {boolean} on */
  homeCard(home, on) {
    const theme = homeThemeOf(home, "", "", {});
    const preview = this.previewUrl(home);
    return html`
      <button type="button" class=${"lock-look" + (on ? " on" : "")} aria-label=${"Use " + home.name} aria-pressed=${on ? "true" : "false"}
        @click=${() => void homeLook.setHome(home.id)}>
        <span class="lock-look-preview" style=${"background:" + theme.ground + ";color:" + theme.ink}>
          <span class="lock-look-fallback">${home.name}</span>
          ${preview.length > 0 ? html`<img src=${preview} alt="" loading="lazy" @error=${(/** @type {Event} */ event) => {
            const image = event.currentTarget;
            if (image instanceof HTMLElement) image.style.display = "none";
          }}>` : nothing}
          ${on ? CHECK : nothing}
        </span>
        <span class="lock-look-name">${home.name}</span>
      </button>
    `;
  }

  /**
   * @param {string} label
   * @param {string} chosen
   * @param {ReadonlyArray<{ id: string, name: string }>} choices
   * @param {(id: string) => void} pick
   */
  choice(label, chosen, choices, pick) {
    return html`<div class="lock-seg">
      ${choices.map((choice) => html`<button type="button" class=${choice.id === chosen ? "on" : ""} aria-label=${label + ": " + choice.name} aria-pressed=${choice.id === chosen ? "true" : "false"}
        @click=${() => pick(choice.id)}>${choice.name}</button>`)}
    </div>`;
  }

  /** @param {HomeOption} option @param {string} chosen */
  option(option, chosen) {
    return item(option.name, "", endBox(this.choice(option.name, chosen, option.choices, (id) => void homeLook.setOption(option.id, id))));
  }

  render() {
    const homes = homeLook.homes.value;
    const home = homeLook.home.value;
    const chosenId = homeLook.chosenId.value;
    const theme = homeLook.theme.value;
    const presets = home?.home?.themes ?? [];
    const options = homeLook.options.value;
    return html`
      ${this.section("Home", [
        html`<div class="lock-looks">
          ${this.tilesCard(chosenId === TILES)}
          ${homes.map((entry) => key(entry.id, this.homeCard(entry, entry.id === chosenId)))}
        </div>`,
        presets.length === 0 ? nothing : html`<div class="lock-themes">
          ${presets.map((preset) => key(preset.id, html`<button type="button" class=${"lock-theme" + (preset.id === theme.id ? " on" : "")} aria-label=${preset.name} aria-pressed=${preset.id === theme.id ? "true" : "false"}
            style=${"background:" + preset.ground + ";color:" + preset.ink} @click=${() => void homeLook.setTheme(preset.id)}><span>Aa</span></button>`))}
        </div>`,
      ])}
      ${home === null
        ? group("Tiles", [item("Style", "Solid colours, glass over the background, or Mustache's", endBox(this.choice("Style", appearance.theme.value, THEMES, (id) => void appearance.setTheme(id))))])
        : (home.home?.options ?? []).length === 0
          ? nothing
          : group(home.name, (home.home?.options ?? []).map((option) => this.option(option, options[option.id] ?? option.default)))}
    `;
  }
}

View.register("carlos-settings-home", SettingsHome);
