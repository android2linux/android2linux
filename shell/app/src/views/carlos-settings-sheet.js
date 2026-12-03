import View from "@lightstart/light";
import { html, key, nothing } from "@lightstart/light/html";
import settings from "../controllers/settings.js";
import { IP_TYPES } from "../lib/mobile.js";
import { button, checkIcon } from "./carlos-settings-parts.js";
/** @import { ApnSheet } from "../controllers/settings.js" */

class SettingsSheet extends View {
  updated() {
    const input = this.$(".settings-sheet-input");
    const typing = document.activeElement instanceof HTMLInputElement && this.contains(document.activeElement);
    if (input instanceof HTMLElement && !typing) input.focus();
  }

  /**
   * @param {string} label
   * @param {"apn" | "username" | "password"} field
   * @param {string} value
   * @param {string} type
   */
  apnField(label, field, value, type = "text") {
    return html`
      <label class="settings-sheet-label">${label}
        <input type=${type} class="settings-sheet-input" autocomplete="off" spellcheck="false" autocapitalize="off" .value=${value}
          @input=${(/** @type {Event} */ event) => settings.setApnField(field, /** @type {HTMLInputElement} */ (event.currentTarget).value)}
          @keydown=${(/** @type {KeyboardEvent} */ event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            void settings.chooseApn("form");
          }}>
      </label>
    `;
  }

  /** @param {ApnSheet} sheet */
  apn(sheet) {
    const using = settings.mobile.value?.apn;
    const auto = using === undefined || using.mode === "auto";
    const carrier = sheet.carrier.name.length > 0 ? sheet.carrier.name + (sheet.carrier.code.length > 0 ? " · " + sheet.carrier.code : "") : "No carrier found";
    const form = sheet.form;
    return html`
      <div class="settings-sheet-scrim" @click=${() => settings.closeApn()}></div>
      <div class="settings-sheet settings-apn">
        <div class="settings-sheet-grip"></div>
        <div class="settings-sheet-title">Access point</div>
        <div class="settings-sheet-caption">${carrier}</div>
        ${form === null ? html`
          <div class="settings-sheet-options">
            <button type="button" class=${"settings-sheet-option" + (auto ? " on" : "")} ?disabled=${sheet.busy} @click=${() => void settings.chooseApn("auto")}>
              <span class="settings-sheet-option-text"><span>Automatic</span><small>carlOS chooses from your SIM's carrier</small></span>
              ${auto ? checkIcon() : nothing}
            </button>
            ${sheet.entries.map((entry) => {
              const on = !auto && using !== undefined && using.name === entry.apn;
              return key(entry.provider + " " + entry.apn, html`
                <button type="button" class=${"settings-sheet-option" + (on ? " on" : "")} ?disabled=${sheet.busy} @click=${() => void settings.chooseApn(entry)}>
                  <span class="settings-sheet-option-text"><span>${entry.apn}</span><small>${entry.provider}</small></span>
                  ${on ? checkIcon() : nothing}
                </button>
              `);
            })}
            <button type="button" class="settings-sheet-option" ?disabled=${sheet.busy} @click=${() => settings.openApnForm()}>
              <span class="settings-sheet-option-text"><span>Type your own</span><small>The access point your carrier gives for data</small></span>
            </button>
          </div>
          ${sheet.loading ? html`<div class="settings-sheet-caption">Looking up your carrier's access points…</div>` : nothing}
          ${sheet.error.length > 0 ? html`<div class="settings-error">${sheet.error}</div>` : nothing}
          <div class="settings-sheet-actions">${button("Cancel", () => settings.closeApn())}</div>
        ` : html`
          ${this.apnField("Access point name", "apn", form.apn)}
          ${this.apnField("Username, if your carrier gives one", "username", form.username)}
          ${this.apnField("Password, if your carrier gives one", "password", form.password, "password")}
          <div class="settings-sheet-label">IP version
            <div class="settings-sheet-seg" role="radiogroup" aria-label="IP version">
              ${IP_TYPES.map(([value, label]) => key(value || "auto", html`
                <button type="button" role="radio" aria-checked=${form.ipType === value ? "true" : "false"} class=${form.ipType === value ? "on" : ""}
                  @click=${() => settings.setApnField("ipType", value)}>${label}</button>
              `))}
            </div>
          </div>
          ${sheet.error.length > 0 ? html`<div class="settings-error">${sheet.error}</div>` : nothing}
          <div class="settings-sheet-actions">
            ${button("Cancel", () => settings.closeApn())}
            ${button(sheet.busy ? "Saving…" : "Save", () => void settings.chooseApn("form"), { primary: true, disabled: sheet.busy })}
          </div>
        `}
      </div>
    `;
  }

  render() {
    const join = settings.join.value;
    const choice = settings.choice.value;
    const apnSheet = settings.apnSheet.value;
    return html`
      <div class=${"settings-sheet-host" + (join !== null || choice !== null || apnSheet !== null ? " open" : "")}>
        ${apnSheet !== null ? this.apn(apnSheet) : nothing}
        ${apnSheet === null && choice !== null ? html`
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
        ${apnSheet === null && choice === null && join !== null ? html`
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
