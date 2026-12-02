import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html, nothing } from "@lightstart/light/html";
import { markOf } from "../lib/mark.js";

/** @import { App } from "../../../contract.ts" */

class AppMark extends View.props({
  app: /** @type {import("@lightstart/light/types").TypeDefinition<App | null>} */ (T.object({ attribute: false, defaultValue: null })),
}) {
  connected() {
    this.style.display = "contents";
  }

  render() {
    const app = this.app;
    if (app === null) return nothing;
    const mark = markOf(app);
    if (mark.image.length > 0) return html`<img class="store-glyph-img" src=${mark.image} alt="" />`;
    if (mark.glyph.length > 0) return html`<lc-icon class="store-glyph-img" name=${"os-" + mark.glyph}></lc-icon>`;
    return html`<span class="store-glyph-text">${mark.text}</span>`;
  }
}

View.register("carlos-app-mark", AppMark);
