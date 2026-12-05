/** @file The desktop's downloads flyout. */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html, key } from "@lightstart/light/html";

/** @import { DownloadItem } from "../lib/browser.js" */

/** @typedef {{ type: "open-folder" }} DownloadsEvent */

class BrowserDownloads extends View.props({
  open: T.boolean({ defaultValue: false }),
  items: /** @type {import("@lightstart/light/types").TypeDefinition<DownloadItem[]>} */ (T.array({ defaultValue: [] })),
}) {
  render() {
    const items = this.items;
    return html`
      <div class="fly" ?hidden=${!this.open}>
        <div class="fly-head">
          <span>Downloads</span>
          <span class="fly-open" role="button" @click=${() => this.$emit("carlos-browser-downloads", { type: "open-folder" })}>Open folder</span>
        </div>
        ${items.length === 0
          ? html`<lc-empty-state description="No downloads yet."></lc-empty-state>`
          : items.map((item) => key(item.id, html`<carlos-browser-download-row .item=${item}></carlos-browser-download-row>`))}
        <div class="fly-foot">Downloads land in Home › Downloads.</div>
      </div>
    `;
  }
}

View.register("carlos-browser-downloads", BrowserDownloads);
