import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import settings from "../controllers/settings.js";
import { UNLOCK_WORDS } from "../lib/settings.js";
import { button, endBox, group, item } from "./carlos-settings-parts.js";

class SettingsSecurity extends View {
  /**
   * @param {string} label
   * @param {string} value
   * @param {"current" | "pin" | "repeat"} field
   */
  pinInput(label, value, field) {
    return html`
      <input type="password" inputmode="numeric" autocomplete="off" class="security-input" placeholder=${label} aria-label=${label}
        .value=${value} @input=${(/** @type {Event} */ event) => settings.setSecurityField(field, /** @type {HTMLInputElement} */ (event.currentTarget).value)}>
    `;
  }

  /**
   * @param {string} title
   * @param {string} caption
   * @param {ReadonlyArray<unknown>} fields
   * @param {string} confirm
   */
  formBox(title, caption, fields, confirm) {
    const form = settings.securityForm.value;
    return html`
      <div class="security-form">
        <div class="settings-row-label">${title}</div>
        ${caption.length > 0 ? html`<div class="settings-row-caption">${caption}</div>` : nothing}
        ${fields}
        ${form !== null && form.error.length > 0 ? html`<div class="settings-error">${form.error}</div>` : nothing}
        <div class="security-actions">
          ${button("Cancel", () => settings.cancelSecurityForm())}
          ${button(confirm, () => void settings.submitSecurity(), { primary: true })}
        </div>
      </div>
    `;
  }

  render() {
    const state = settings.security.value;
    const form = settings.securityForm.value;
    const error = settings.securityError.value;
    if (state !== null && state.state === "working" && state.message === "powerwash")
      return html`<p class="settings-note">Erasing everything and restarting…</p>`;

    const working = state !== null && state.state === "working";
    const hasPin = state !== null && state.unlock === "tpm+pin";
    const current = hasPin && form !== null ? [this.pinInput("Current PIN", form.current, "current")] : [];
    const encryption = endBox(html`<span class="settings-state">${state !== null && state.encrypted ? "On" : "Off"}</span>`);
    let unlock = endBox();
    if (state !== null)
      if (working)
        unlock = endBox(button("Working…", null, { disabled: true }));
       else if (state.encrypted)
        unlock = endBox(
          hasPin ? button("Remove PIN", () => settings.openRemovePin()) : nothing,
          button(hasPin ? "Change PIN" : "Set a PIN", () => settings.openPinForm(true), { primary: true }),
        );

    const unlockWords = state !== null ? UNLOCK_WORDS[state.unlock] ?? UNLOCK_WORDS.none : UNLOCK_WORDS.none;
    const rows = [
      item("Encryption", "Your files, the browser's data and the development environment, unreadable without this machine.", encryption),
      item("Unlocks with", unlockWords[0] + ". " + unlockWords[1], unlock),
    ];
    if (form !== null && form.kind === "pin")
      rows.push(form.setting === true
        ? this.formBox(hasPin ? "Change the PIN" : "Set a PIN", "4 to 32 digits, asked at every boot.", [
          ...current,
          this.pinInput("New PIN", form.pin, "pin"),
          this.pinInput("New PIN again", form.repeat, "repeat"),
        ], "Save")
        : this.formBox("Remove the PIN", "The TPM alone will open the data at boot.", current, "Remove"));

    const recovery = endBox(
      html`<span class="settings-state">${state !== null && state.recoveryKey ? "Made" : "None"}</span>`,
      state !== null && state.encrypted && !working
        ? button(state.recoveryKey ? "Replace" : "Make one", () => settings.openRecoveryForm(), { primary: !state.recoveryKey })
        : nothing,
    );
    const keyRows = [
      item("Recovery key", "Opens the data if the TPM or the PIN fails: write it down and keep it away from this machine.", recovery),
    ];
    if (form !== null && form.kind === "recovery" && state !== null)
      keyRows.push(this.formBox(state.recoveryKey ? "Replace the recovery key" : "Make a recovery key",
        state.recoveryKey ? "The old key stops working." : "It is shown once.", current, "Make it"));

    if (settings.recoveryKey.value.length > 0)
      keyRows.push(html`
        <div class="security-form">
          <div class="settings-row-label">Your recovery key</div>
          <div class="settings-row-caption">Shown this once. Write it down now.</div>
          <div class="security-key">${settings.recoveryKey.value}</div>
          <div class="security-actions">${button("Done", () => settings.clearRecoveryKey(), { primary: true })}</div>
        </div>
      `);

    let reset = endBox();
    if (form !== null && form.kind === "powerwash")
      reset = endBox(
        html`<span class="settings-confirm">Erase everything and restart?</span>`,
        button("Cancel", () => settings.cancelSecurityForm()),
        button("Erase", () => void settings.submitSecurity(), { primary: true }),
      );
     else
      reset = endBox(button("Powerwash…", () => settings.openPowerwashForm(), { disabled: working || state === null || !state.encrypted }));

    return html`
      ${error.length > 0 ? html`<p class="settings-error">${error}</p>` : nothing}
      ${state === null
        ? error.length === 0 ? html`<p class="settings-note">Checking…</p>` : nothing
        : html`
          ${state.state === "error" && state.message.length > 0 ? html`<p class="settings-error">${state.message}</p>` : nothing}
          ${group("Encryption", rows)}
          ${group("Recovery", keyRows)}
          ${group("Reset", [
            item("Powerwash", "Erase your files, the browser's data and the development environment, and start again as new. It cannot be undone.", reset,
              form !== null && form.kind === "powerwash" ? form.error : ""),
          ])}
        `}
    `;
  }
}

View.register("carlos-settings-security", SettingsSecurity);
