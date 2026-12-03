/**
 * @file Settings' Lock screen page: the typeface lock screens and homes draw with, and what the lock
 * may show. Which lock screen, and its colours, are Settings › Look's (the layout and the theme).
 */
import View from "@lightstart/light";
import { html, key } from "@lightstart/light/html";
import lockLook from "../controllers/lock-look.js";
import { FONTS, fontOf } from "../lib/appearance.js";
import { endBox, group, item, toggle } from "./carlos-settings-parts.js";

/** @import { Template } from "./carlos-settings-parts.js" */

class SettingsLock extends View {
  /** @param {string} title @param {ReadonlyArray<unknown>} nodes @returns {Template} */
  section(title, nodes) {
    return html`
      <div class="look-section">
        <div class="settings-eyebrow">${title}</div>
        ${nodes}
      </div>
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
      ${this.section("Typeface", [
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
