import View from "@lightstart/light";
import { html, key, nothing } from "@lightstart/light/html";
import settings from "../controllers/settings.js";
import { button, checkIcon } from "./carlos-settings-parts.js";

class SettingsSheet extends View {
  updated() {
    const input = this.$(".settings-sheet-input");
    if (input instanceof HTMLElement && document.activeElement !== input) input.focus();
  }

  render() {
    const join = settings.join.value;
    const choice = settings.choice.value;
    return html`
      <div class=${"settings-sheet-host" + (join !== null || choice !== null ? " open" : "")}>
        ${choice !== null ? html`
          <div class="settings-sheet-scrim" @click=${() => settings.closeChoice()}></div>
          <div class="settings-sheet">
            <div class="settings-sheet-grip"></div>
            <div class="settings-sheet-title">${choice.title}</div>
            <div class="settings-sheet-options">
              ${choice.options.map(([value, label]) => key(String(value), html`
                <button type="button" class=${"settings-sheet-option" + (value === choice.current ? " on" : "")} @click=${() => void settings.pickChoice(value)}>
                  <span>${label}</span>
                  ${value === choice.current ? checkIcon() : nothing}
                </button>
              `))}
            </div>
            <div class="settings-sheet-actions">${button("Cancel", () => settings.closeChoice())}</div>
          </div>
        ` : nothing}
        ${choice === null && join !== null ? html`
          <div class="settings-sheet-scrim" @click=${() => settings.closeJoin()}></div>
          <div class="settings-sheet">
            <div class="settings-sheet-grip"></div>
            <div class="settings-sheet-title">${join.ssid}</div>
            <div class="settings-sheet-caption">Enter the password to join.</div>
            <div class="settings-sheet-field">
              <input type=${join.show ? "text" : "password"} class="settings-sheet-input" autocomplete="off" spellcheck="false"
                aria-label=${"Password for " + join.ssid} .value=${join.password}
                @input=${(/** @type {Event} */ event) => settings.setJoinPassword(/** @type {HTMLInputElement} */ (event.currentTarget).value)}
                @keydown=${(/** @type {KeyboardEvent} */ event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  void settings.submitJoin();
                }}>
              ${button(join.show ? "Hide" : "Show", () => settings.toggleJoinShow())}
            </div>
            ${join.error.length > 0 ? html`<div class="settings-error">${join.error}</div>` : nothing}
            <div class="settings-sheet-actions">
              ${button("Cancel", () => settings.closeJoin())}
              ${button(join.busy ? "Connecting…" : "Join", () => void settings.submitJoin(), { primary: true, disabled: join.busy })}
            </div>
          </div>
        ` : nothing}
      </div>
    `;
  }
}

View.register("carlos-settings-sheet", SettingsSheet);
