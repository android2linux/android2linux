/**
 * @file Quick settings' toggles: Wi-Fi, mobile data, airplane mode, blocking, Do not disturb, power
 * and the way into all settings, each a tile; one the system cannot back is hidden.
 */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html, nothing } from "@lightstart/light/html";

/** @typedef {{ present: boolean, on: boolean, connected?: boolean }} Radio */
/** @typedef {"wifi" | "mobile" | "airplane" | "blocking" | "quiet" | "power" | "settings"} ToggleEventType */
/** @typedef {{ type: ToggleEventType }} TogglesEvent */

const TogglesProps = View.props({
  wifi: /** @type {import("@lightstart/light/types").TypeDefinition<Radio>} */ (T.object({ attribute: false, defaultValue: { present: false, on: false, connected: false } })),
  mobile: /** @type {import("@lightstart/light/types").TypeDefinition<Radio>} */ (T.object({ attribute: false, defaultValue: { present: false, on: false } })),
  airplane: /** @type {import("@lightstart/light/types").TypeDefinition<Radio>} */ (T.object({ attribute: false, defaultValue: { present: false, on: false } })),
  blocking: T.boolean({ defaultValue: false }),
  quiet: T.boolean({ defaultValue: false }),
});

class QuickToggles extends TogglesProps {
  /**
   * @param {string} glyph
   * @param {string} label
   * @param {boolean} on
   * @param {ToggleEventType} type
   * @param {boolean} [hidden]
   */
  tile(glyph, label, on, type, hidden = false) {
    return hidden ? nothing : html`
      <button type="button" class=${"qs-tile" + (on ? " on" : "")} aria-pressed=${on ? "true" : "false"}
        @click=${() => this.$emit("carlos-quick-toggles", { type })}>
        <span class="qs-icon"><lc-icon name=${"os-" + (glyph)}></lc-icon></span><span class="qs-label">${label}</span>
      </button>`;
  }

  render() {
    const wifi = this.wifi;
    return html`<div class="qs-grid">
      ${this.tile("wifi", wifi.connected === true ? "Connected" : "Wi-Fi", wifi.on, "wifi", !wifi.present)}
      ${this.tile("mobile", "Mobile data", this.mobile.on, "mobile", !this.mobile.present)}
      ${this.tile("plane", "Airplane mode", this.airplane.on, "airplane", !this.airplane.present)}
      ${this.tile("shield", "Blocking", this.blocking, "blocking")}
      ${this.tile("moon", "Do not disturb", this.quiet, "quiet")}
      ${this.tile("power", "Power", false, "power")}
      ${this.tile("settings", "All settings", false, "settings")}
    </div>`;
  }
}

View.register("carlos-quick-toggles", QuickToggles);
