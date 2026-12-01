import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import settings from "../controllers/settings.js";
import { group, item, slider, toggle } from "./carlos-settings-parts.js";

class SettingsSound extends View {
  render() {
    const sound = settings.sound.value;
    return html`
      ${settings.soundError.value.length > 0 ? html`<p class="settings-error">${settings.soundError.value}</p>` : nothing}
      ${sound === null ? html`
        ${settings.soundError.value.length === 0 ? html`<p class="settings-note">Checking…</p>` : nothing}
      ` : sound.present !== true ? html`
        <p class="settings-note">No speaker.</p>
      ` : html`
        ${group(null, [item("Volume", "How loud the speaker is", slider("volume", sound.level, 0))])}
        ${group(null, [item("Mute", "Silence the speaker", toggle(sound.muted, "Mute", settings.soundBusy.value, () => void settings.changeMute()))])}
      `}
    `;
  }
}

View.register("carlos-settings-sound", SettingsSound);
