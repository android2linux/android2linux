import View from "@lightstart/light";
import { html, key, nothing } from "@lightstart/light/html";
import settings from "../controllers/settings.js";
import system from "../controllers/system.js";
import { stateWords } from "../lib/settings.js";
import { apnSummary, mobileAdvice, mobileCaption } from "../lib/mobile.js";
import { actionItem, checkIcon, group, item, signalIcon, toggle, valueText } from "./carlos-settings-parts.js";
/** @import { WifiNetwork } from "../../../contract.ts" */

class SettingsNetwork extends View {
  /** @param {WifiNetwork} entry */
  wifiRow(entry) {
    return html`
      <div class="settings-item settings-wifi" tabindex=${entry.active ? nothing : "0"} role=${entry.active ? nothing : "button"} aria-label=${entry.active ? nothing : "Join " + entry.ssid}
        @click=${entry.active ? null : () => settings.chooseWifi(entry)}
        @keydown=${entry.active ? null : (/** @type {KeyboardEvent} */ event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          settings.chooseWifi(entry);
        }}>
        <div class="settings-row">
          <div class="settings-row-text">
            <div class="settings-row-label">${entry.ssid}</div>
            <div class="settings-row-caption">${entry.active ? "Connected" : entry.secure ? "Secured" : "Open"}</div>
          </div>
          <div class="settings-row-end settings-wifi-end">
            ${entry.active ? checkIcon() : nothing}
            ${signalIcon(entry.signal)}
            ${entry.secure ? html`<lc-icon name="os-lock"></lc-icon>` : nothing}
          </div>
        </div>
      </div>
    `;
  }

  render() {
    const wifi = settings.wifi.value;
    const mobile = settings.mobile.value;
    const network = settings.network.value;
    const compact = system.size.value === "compact";
    return html`
      ${settings.wifiError.value.length > 0 ? html`<p class="settings-error">${settings.wifiError.value}</p>` : nothing}
      ${wifi !== null && wifi.present === true ? html`
        ${group(null, [item("Wi-Fi", wifi.on ? "On" : "Off", toggle(wifi.on, "Wi-Fi", settings.wifiBusy.value, () => void settings.changeWifiRadio()))])}
        ${wifi.on === true ? html`
          ${settings.wifiStatus.value.length > 0 ? html`<p class="settings-note">${settings.wifiStatus.value}</p>` : nothing}
          ${wifi.networks.length > 0
            ? group("Networks", wifi.networks.map((entry) => key(entry.ssid, this.wifiRow(entry))))
            : group("Networks", [html`<p class="settings-note">No networks in reach.</p>`])}
        ` : nothing}
      ` : wifi === null && settings.wifiError.value.length === 0 ? html`<p class="settings-note">Checking Wi-Fi…</p>` : nothing}
      ${settings.mobileError.value.length > 0 ? html`<p class="settings-error">${settings.mobileError.value}</p>` : nothing}
      ${mobile !== null && mobile.present === true ? html`
        ${group("Mobile", [
          item("Mobile data", mobileCaption(mobile), toggle(mobile.on, "Mobile data", settings.mobileBusy.value, () => void settings.changeMobile())),
          mobile.problem === "no-sim" ? nothing : actionItem("Access point", "How data reaches your carrier", valueText(apnSummary(mobile.apn)), () => void settings.openApn()),
        ])}
        ${mobileAdvice(mobile).length > 0 ? html`<p class="settings-note">${mobileAdvice(mobile)}</p>` : nothing}
      ` : nothing}
      ${settings.networkError.value.length > 0 ? html`<p class="settings-error">${settings.networkError.value}</p>` : nothing}
      ${network === null
        ? settings.networkError.value.length === 0 ? html`<p class="settings-note">Checking…</p>` : nothing
        : html`
          ${network.interfaces.map((iface) => {
            const eyebrow = iface.kind === "wired" ? "Wired" : iface.kind === "wireless" ? "Wi-Fi" : iface.name;
            return group(eyebrow, [
              item("State", iface.name, valueText(iface.state === "routable" ? "Connected" : stateWords(iface.state))),
              item("Addresses", "The addresses this interface has", valueText(iface.addresses.length > 0 ? iface.addresses.join(", ") : "None", compact)),
              item("Gateway", "Where the traffic leaves", valueText(iface.gateway.length > 0 ? iface.gateway : "None")),
              item("Method", "How the address was set", valueText(iface.method.length > 0 ? iface.method : "—")),
              item("MAC", "The interface's hardware address", valueText(iface.mac.length > 0 ? iface.mac : "—")),
            ]);
          })}
          ${network.interfaces.length === 0 ? html`<p class="settings-note">No network interfaces.</p>` : nothing}
          ${group("DNS", [item("Servers", "The resolvers this machine uses", valueText(network.dns.length > 0 ? network.dns.join(", ") : "None"))])}
        `}
    `;
  }
}

View.register("carlos-settings-network", SettingsNetwork);
