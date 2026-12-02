import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html, nothing } from "@lightstart/light/html";
import store from "../controllers/store.js";
import { iconOf } from "../lib/store.js";

/** @import { App } from "../../../contract.ts" */

class StoreTile extends View.props({
  app: /** @type {import("@lightstart/light/types").TypeDefinition<App | null>} */ (T.object({ attribute: false, defaultValue: null })),
  interactive: T.boolean({ defaultValue: true }),
}) {
  render() {
    const app = this.app;
    if (app === null) return nothing;
    const icon = iconOf(app);
    return html`<button type="button" class=${"store-tile" + (icon.ink ? " ink" : "") + (this.interactive ? "" : " static")}
      style=${"background:" + icon.color}
      data-app-id=${app.id}
      aria-label=${app.name}
      @click=${() => {
        if (this.interactive) store.openApp(app);
      }}>
      <span class="store-tile-glyph"><carlos-store-icon .app=${app}></carlos-store-icon></span>
      <span class="store-tile-name">${app.name}</span>
    </button>`;
  }
}

View.register("carlos-store-tile", StoreTile);
