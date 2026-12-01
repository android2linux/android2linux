import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import settings from "../controllers/settings.js";
import { updatesState } from "../lib/settings.js";
import { button, endBox, group, item } from "./carlos-settings-parts.js";

class SettingsUpdates extends View {
  render() {
    const updates = settings.updates.value;
    const busy = settings.updatesBusy.value || (updates !== null && (updates.state === "checking" || updates.state === "installing"));
    return html`
      ${settings.updatesError.value.length > 0 ? html`<p class="settings-error">${settings.updatesError.value}</p>` : nothing}
      ${updates === null ? html`
        ${settings.updatesError.value.length === 0 ? html`<p class="settings-note">Checking…</p>` : nothing}
      ` : html`
        ${group(null, [
          item(
            "carlOS " + (updates.current.length > 0 ? updates.current : "…"),
            updates.server.length > 0 ? "Updates come from " + updates.server : "No update server is set.",
            null,
          ),
        ])}
        ${group(null, [item("Updates", "The system's version and its updates", this.actions(updates, busy))])}
      `}
    `;
  }

  /** @param {import("../../../contract.ts").Updates} updates @param {boolean} busy */
  actions(updates, busy) {
    if (settings.updatesConfirm.value)
      return endBox(
        html`<span class="settings-confirm">Restart now?</span>`,
        button("Cancel", () => { settings.updatesConfirm.value = false; }),
        button("Restart", () => void settings.doRestart(), { primary: true, disabled: settings.updatesBusy.value }),
      );

    const state = html`<span class="settings-state">${updatesState(updates)}</span>`;
    if (updates.state === "installed")
      return endBox(state, button("Restart", () => { settings.updatesConfirm.value = true; }, { primary: true, disabled: busy }));

    if (updates.state === "checking" || updates.state === "installing")
      return endBox(state, button(updates.state === "checking" ? "Checking…" : "Installing…", null, { primary: true, disabled: true }));

    if (updates.state === "idle" && updates.available.length > 0)
      return endBox(state, button("Install " + updates.available, () => void settings.beginInstall(), { primary: true, disabled: busy }));

    return endBox(state, button("Check for updates", () => void settings.beginCheck(), { primary: true, disabled: busy }));
  }
}

View.register("carlos-settings-updates", SettingsUpdates);
