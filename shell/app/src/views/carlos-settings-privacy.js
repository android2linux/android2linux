import View from "@lightstart/light";
import { html, key, nothing } from "@lightstart/light/html";
import settings from "../controllers/settings.js";
import { PERMISSION_WORDS, formatCount } from "../lib/settings.js";
import { group, item, toggle, valueText } from "./carlos-settings-parts.js";

class SettingsPrivacy extends View {
  render() {
    const privacy = settings.privacy.value;
    return html`
      ${settings.privacyError.value.length > 0 ? html`<p class="settings-error">${settings.privacyError.value}</p>` : nothing}
      ${privacy === null ? html`
        ${settings.privacyError.value.length === 0 ? html`<p class="settings-note">Checking…</p>` : nothing}
      ` : html`
        ${group(null, [
          item(
            "Block ads and trackers",
            "StevenBlack's list, " + formatCount(privacy.hosts) + " hosts, updated with the system",
            toggle(privacy.blocking, "Block ads and trackers", settings.privacyBusy.value, () => void settings.changeBlocking()),
          ),
        ])}
        ${group("What sites may ask for", privacy.permissions.map((permission) =>
          key(permission.name, item(permission.name, permission.note, valueText(PERMISSION_WORDS[permission.setting] || permission.setting))),
        ))}
      `}
    `;
  }
}

View.register("carlos-settings-privacy", SettingsPrivacy);
