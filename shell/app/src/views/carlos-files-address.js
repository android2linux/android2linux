/**
 * @file Files' address row: back, forward, up and refresh, the breadcrumb, and the desktop search.
 */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html } from "@lightstart/light/html";

/** @import { CrumbsEvent } from "./carlos-files-crumbs.js" */

/** @typedef {{ type: "back" | "forward" | "up" | "refresh" } | { type: "navigate", path: string } | { type: "filter", value: string }} AddressEvent */

class FilesAddress extends View.props({
  path: T.string({ defaultValue: "" }),
  canBack: T.boolean({ defaultValue: false }),
  canForward: T.boolean({ defaultValue: false }),
  canUp: T.boolean({ defaultValue: false }),
  filter: T.string({ defaultValue: "" }),
  searchLabel: T.string({ defaultValue: "Search" }),
}) {
  updated() {
    const field = /** @type {HTMLInputElement | null} */ (this.$(".files-search-field input"));
    if (field !== null) field.type = "text";
  }

  /** @param {CrumbsEvent} detail */
  _crumbs(detail) {
    this.$emit("carlos-files-address", detail);
  }

  render() {
    return html`
      <div class="addr">
        <button type="button" class=${"nb" + (this.canBack ? "" : " dim")} aria-label="Back" title="Back" @click=${() => this.$emit("carlos-files-address", { type: "back" })}><lc-icon name="os-left"></lc-icon></button>
        <button type="button" class=${"nb" + (this.canForward ? "" : " dim")} aria-label="Forward" title="Forward" @click=${() => this.$emit("carlos-files-address", { type: "forward" })}><lc-icon name="os-right"></lc-icon></button>
        <button type="button" class=${"nb" + (this.canUp ? "" : " dim")} aria-label="Up" title="Up" @click=${() => this.$emit("carlos-files-address", { type: "up" })}><lc-icon name="os-up"></lc-icon></button>
        <button type="button" class="nb" aria-label="Refresh" title="Refresh" @click=${() => this.$emit("carlos-files-address", { type: "refresh" })}><lc-icon name="os-reload"></lc-icon></button>
        <div class="path"><carlos-files-crumbs .path=${this.path}
          @carlos-files-crumbs=${(/** @type {CustomEvent<CrumbsEvent>} */ event) => this._crumbs(event.detail)}></carlos-files-crumbs></div>
        <lc-search class="files-search-field" .query=${this.filter} placeholder=${this.searchLabel}
          aria-label=${this.searchLabel} spellcheck="false"
          @search-input=${(/** @type {CustomEvent<string>} */ event) => this.$emit("carlos-files-address", { type: "filter", value: event.detail })}></lc-search>
      </div>
    `;
  }
}

View.register("carlos-files-address", FilesAddress);
