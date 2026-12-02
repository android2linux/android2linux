import View from "@lightstart/light";
import { html, key, nothing } from "@lightstart/light/html";
import { appUrl } from "@lightstart/app";
import { effect } from "@lightstart/light/signals";
import lockLook from "../controllers/lock-look.js";
import { FONTS, fontOf } from "../lib/appearance.js";
import { backend, isNative } from "../lib/backend/index.js";
import { lockThemeOf } from "../lib/lock-look.js";
import { endBox, group, item, toggle } from "./carlos-settings-parts.js";

/** @import { App } from "../../../contract.ts" */
/** @import { Template } from "./carlos-settings-parts.js" */

class SettingsLock extends View {
  /** @type {Map<string, string>} */
  _origins = new Map();

  connected() {
    const load = effect(() => {
      const looks = lockLook.looks.value;
      if (isNative()) void this._loadOrigins(looks);
    });
    this.$own(() => load.dispose());
    return null;
  }

  /** @param {ReadonlyArray<App>} looks */
  async _loadOrigins(looks) {
    let changed = false;
    for (const look of looks) {
      if (this._origins.has(look.id)) continue;
      const preview = look.lock?.preview ?? "";
      if (preview.length === 0) continue;
      try {
        const origin = await backend().call.appOrigin(look.id);
        if (typeof origin === "string" && origin.length > 0) {
          this._origins.set(look.id, origin);
          changed = true;
        }
      } catch {}
    }
    if (changed && this.isConnected) await this.$requestUpdate();
  }

  /** @param {App} look @returns {string} */
  previewUrl(look) {
    const preview = look.lock?.preview ?? "";
    if (preview.length === 0) return "";
    if (!isNative()) return appUrl("/locks/" + look.id + "/" + preview);
    const origin = this._origins.get(look.id) ?? "";
    return origin.length > 0 ? origin + preview : "";
  }

  /** @param {string} title @param {ReadonlyArray<unknown>} nodes @returns {Template} */
  section(title, nodes) {
    return html`
      <div class="look-section">
        <div class="settings-eyebrow">${title}</div>
        ${nodes}
      </div>
    `;
  }

  /** @param {App} look @param {unknown} chosenId @returns {Template} */
  lookCard(look, chosenId) {
    const on = look.id === chosenId;
    const theme = lockThemeOf(look, "", {});
    const preview = this.previewUrl(look);
    return html`
      <button type="button" class=${"lock-look" + (on ? " on" : "")} aria-label=${"Use " + look.name} aria-pressed=${on ? "true" : "false"}
        @click=${() => void lockLook.setLook(look.id)}>
        <span class="lock-look-preview" style=${"background:" + theme.ground + ";color:" + theme.ink}>
          <span class="lock-look-fallback">${look.name}</span>
          ${preview.length > 0 ? html`
            <img src=${preview} alt="" loading="lazy"
              @error=${(/** @type {Event} */ event) => {
                const image = event.currentTarget;
                if (image instanceof HTMLElement) image.style.display = "none";
              }}>
          ` : nothing}
          ${on ? html`<span class="lock-look-check">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5"></path>
            </svg>
          </span>` : nothing}
        </span>
        <span class="lock-look-name">${look.name}</span>
      </button>
    `;
  }

  /** @param {{ id: string, name: string, ground: string, ink: string }} preset @param {string} chosen @returns {Template} */
  themeSwatch(preset, chosen) {
    const on = preset.id === chosen;
    return html`
      <button type="button" class=${"lock-theme" + (on ? " on" : "")} aria-label=${preset.name} aria-pressed=${on ? "true" : "false"}
        style=${"background:" + preset.ground + ";color:" + preset.ink}
        @click=${() => void lockLook.setTheme(preset.id)}>
        <span>Aa</span>
      </button>
    `;
  }

  /** @param {{ id: string, name: string, family: string }} font @param {string} chosen @returns {Template} */
  fontButton(font, chosen) {
    const on = font.id === chosen;
    return html`
      <button type="button" class=${"lock-font" + (on ? " on" : "")} aria-label=${font.name} aria-pressed=${on ? "true" : "false"}
        style=${"font-family: \"" + font.family + "\", sans-serif"}
        @click=${() => void lockLook.setFont(font.id)}>
        <span class="lock-font-aa">Aa</span>
        <span class="lock-font-name">${font.name}</span>
      </button>
    `;
  }

  /**
   * @param {string} label
   * @param {string} choice
   * @param {ReadonlyArray<readonly [string, string]>} options
   * @param {(value: string) => void} pick
   * @returns {Template}
   */
  choice(label, choice, options, pick) {
    return html`
      <div class="lock-seg">
        ${options.map(([value, name]) => html`
          <button type="button" class=${value === choice ? "on" : ""} aria-label=${label + ": " + name} aria-pressed=${value === choice ? "true" : "false"}
            @click=${() => pick(value)}>${name}</button>
        `)}
      </div>
    `;
  }

  render() {
    const looks = lockLook.looks.value;
    const chosenLook = lockLook.look.value;
    const chosenId = chosenLook?.id ?? "";
    const theme = lockLook.theme.value;
    const presets = chosenLook?.lock?.themes ?? [];
    const currentFont = fontOf(lockLook.saved.value?.lockFont);
    const privacy = lockLook.privacy.value;
    const rows = [
      item("Messages", "Who wrote, or only how many", endBox(this.choice("Messages", privacy.messages,
        [["names", "Names"], ["count", "How many"]], (value) => void lockLook.setPrivacy({ messages: value === "names" ? "names" : "count" })))),
      item("Next task", "Its title, or only how many are left", endBox(this.choice("Next task", privacy.task,
        [["title", "Title"], ["count", "How many"]], (value) => void lockLook.setPrivacy({ task: value === "count" ? "count" : "title" })))),
      item("Weather", "Here and now", endBox(toggle(privacy.weather, "Weather", false, () => void lockLook.setPrivacy({ weather: !privacy.weather })))),
      item("What's playing", "The song and the artist", endBox(toggle(privacy.music, "What's playing", false, () => void lockLook.setPrivacy({ music: !privacy.music })))),
    ];
    return html`
      ${looks.length === 0
        ? nothing
        : this.section("Look", [
          html`
            <div class="lock-looks">
              ${looks.map((look) => key(look.id, this.lookCard(look, chosenId)))}
            </div>
          `,
          presets.length === 0
            ? nothing
            : html`
              <div class="lock-themes">
                ${presets.map((preset) => key(preset.id, this.themeSwatch(preset, theme.id)))}
              </div>
            `,
          html`
            <div class="lock-fonts">
              ${FONTS.map((font) => key(font.id, this.fontButton(font, currentFont)))}
            </div>
          `,
        ])}
      ${group("On the lock screen", rows)}
    `;
  }
}

View.register("carlos-settings-lock", SettingsLock);
