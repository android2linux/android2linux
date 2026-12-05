import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html } from "@lightstart/light/html";

/**
 * The Browser's toolbar: Back, Forward, Reload or Stop, the address field, the zoom and blocked
 * badges, Downloads, the tab count and More.
 * @typedef {{
 *   type: "back" | "forward" | "reload" | "address-focus" | "address-input" | "address-blur" | "address-submit" | "reset-zoom" | "downloads" | "tabs" | "more",
 *   value?: string,
 * }} ToolbarEvent
 * @import { AddressEvent } from "./carlos-browser-address.js"
 */
class BrowserToolbar extends View.props({
  url: T.string({ defaultValue: "" }),
  focused: T.boolean({ defaultValue: false }),
  text: T.string({ defaultValue: "" }),
  loading: T.boolean({ defaultValue: false }),
  canBack: T.boolean({ defaultValue: false }),
  canForward: T.boolean({ defaultValue: false }),
  zoom: T.number({ defaultValue: 1 }),
  blocked: T.number({ defaultValue: 0 }),
  tabCount: T.number({ defaultValue: 0 }),
}) {
  /** @param {AddressEvent} detail */
  _address(detail) {
    this.$emit("carlos-browser-toolbar", { type: "address-" + detail.type, value: detail.value ?? "" });
  }

  render() {
    const zoom = this.zoom;
    const blocked = this.blocked;
    return html`
      <div class="toolbar">
        <button type="button" class="nb" aria-label="Back" title="Back" ?disabled=${!this.canBack} @click=${() => this.$emit("carlos-browser-toolbar", { type: "back" })}><lc-icon name="os-left"></lc-icon></button>
        <button type="button" class="nb" aria-label="Forward" title="Forward" ?disabled=${!this.canForward} @click=${() => this.$emit("carlos-browser-toolbar", { type: "forward" })}><lc-icon name="os-right"></lc-icon></button>
        <button type="button" class="nb" aria-label=${this.loading ? "Stop" : "Reload"} title=${this.loading ? "Stop" : "Reload"} @click=${() => this.$emit("carlos-browser-toolbar", { type: "reload" })}><lc-icon name=${"os-" + (this.loading ? "x" : "reload")}></lc-icon></button>
        <carlos-browser-address .url=${this.url} .focused=${this.focused} .text=${this.text} @carlos-browser-address=${(/** @type {CustomEvent<AddressEvent>} */ event) => this._address(event.detail)}></carlos-browser-address>
        <button type="button" class="badge zoom-badge" ?hidden=${Math.abs(zoom - 1) < 0.001} title="Reset zoom" aria-label="Reset zoom" @click=${() => this.$emit("carlos-browser-toolbar", { type: "reset-zoom" })}>${String(Math.round(zoom * 100)) + "%"}</button>
        <span id="blocked" class="badge blocked-badge" ?hidden=${blocked === 0} title="Blocked requests in this tab">${blocked > 0 ? String(blocked) + " blocked" : ""}</span>
        <button type="button" class="nb" id="downloads" aria-label="Downloads" title="Downloads" @click=${() => this.$emit("carlos-browser-toolbar", { type: "downloads" })}><lc-icon name="os-download"></lc-icon></button>
        <button type="button" class="nb tabs-count" aria-label="Tabs" title="Tabs" @click=${() => this.$emit("carlos-browser-toolbar", { type: "tabs" })}>${String(this.tabCount)}</button>
        <button type="button" class="nb" aria-label="More" title="More" @click=${() => this.$emit("carlos-browser-toolbar", { type: "more" })}><lc-icon name="os-more"></lc-icon></button>
      </div>
    `;
  }
}

View.register("carlos-browser-toolbar", BrowserToolbar);
