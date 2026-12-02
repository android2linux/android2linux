import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html, nothing } from "@lightstart/light/html";
import { iconOf } from "../lib/store.js";

/** @import { App } from "../../../contract.ts" */

class StoreIcon extends View.props({
  app: /** @type {import("@lightstart/light/types").TypeDefinition<App | null>} */ (T.object({ attribute: false, defaultValue: null })),
}) {
  render() {
    const app = this.app;
    if (app === null) return nothing;
    const icon = iconOf(app);
    if (icon.url.length > 0) return html`<img class="store-glyph-img" src=${icon.url} alt="">`;
    return html`<span class="store-glyph-text" style=${"color:" + (icon.ink ? "#15171c" : "#fff")}>${icon.text}</span>`;
  }
}

View.register("carlos-store-icon", StoreIcon);
