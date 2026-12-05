/**
 * @file An app's mark: the coloured square its record names, with its picture, its icon, its
 * letters or its name's first letter drawn on it, sized by `--carlos-app-mark-size` and its
 * inside by `--carlos-app-mark-glyph-size`; `bare` draws the mark alone for a caller that is
 * already the app's colour (a store tile or the browser's new-tab tile). A caller that puts the
 * app's own class on the mark (the shell's built-in doors) keeps its stylesheet's tile.
 */

import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html, nothing } from "@lightstart/light/html";
import { markOf } from "../lib/mark.js";

/** @import { App } from "../../../contract.ts" */

class AppMark extends View.props({
  app: /** @type {import("@lightstart/light/types").TypeDefinition<App | null>} */ (T.object({ attribute: false, defaultValue: null })),
  bare: T.boolean({ defaultValue: false }),
}) {
  render() {
    const app = this.app;
    if (app === null) return nothing;
    const mark = markOf(app);
    const themed = this.classList.contains("app-icon") && this.classList.contains(app.id);
    this.toggleAttribute("data-bare", this.bare);
    this.toggleAttribute("data-ink", !this.bare && mark.ink);
    this.style.display = this.bare ? "contents" : "";
    if (this.bare || themed) this.style.removeProperty("--carlos-app-mark-color");
    else this.style.setProperty("--carlos-app-mark-color", mark.color);
    if (mark.image.length > 0) return html`<img class="store-glyph-img" src=${mark.image} alt="" />`;
    if (mark.glyph.length > 0) return html`<lc-icon class="store-glyph-img" name=${"os-" + mark.glyph}></lc-icon>`;
    return html`<span class="store-glyph-text">${mark.text}</span>`;
  }
}

View.register("carlos-app-mark", AppMark);
