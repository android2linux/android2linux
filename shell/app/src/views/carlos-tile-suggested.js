import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import T from "@lightstart/light/types";
import start from "../controllers/start.js";

/** @import { HomeTile } from "../lib/home.js" */

class SuggestedTile extends View.props({
  entry: /** @type {import("@lightstart/light/types").TypeDefinition<HomeTile | null>} */ (T.object({ attribute: false, defaultValue: null })),
}) {
  /** @type {ResizeObserver | null} */
  _resize = null;

  connected() {
    this.classList.add("tile", "w", "suggested");
    this.setAttribute("role", "button");
    this.setAttribute("tabindex", "0");
    this.addEventListener("click", () => {
      if (start.suggested.value === null) start.launch("photos");
    });
    const fit = () => {
      const why = /** @type {HTMLElement | null} */ (this.querySelector(".why"));
      if (why === null) return;
      why.hidden = false;
      if (this.scrollHeight > this.clientHeight) why.hidden = true;
    };
    this._resize = new ResizeObserver(() => requestAnimationFrame(fit));
    this._resize.observe(this);
    this.$own(() => this._resize?.disconnect());
  }

  render() {
    const suggested = start.suggested.value;
    if (suggested !== null) {
      this.classList.add("ai");
      this.classList.remove("has-glyph");
      this.dataset.role = "live";
      this.style.setProperty("--carlos-tile", "var(--color-primary)");
      this.style.removeProperty("--carlos-mark");
      this.setAttribute("aria-label", "Suggested");
      return html`
        <span class="eyebrow">${suggested.from !== undefined && suggested.from.length > 0 ? "From " + suggested.from : "Suggested"}</span>
        <span class="q">${suggested.offer}</span>
        <span class="why">${suggested.why ?? ""}</span>
        <span class="name">Suggested</span>
      `;
    }
    this.classList.remove("ai");
    this.setAttribute("aria-label", "Photos");
    const photo = start.latestPhoto.value;
    if (photo.length > 0) {
      this.classList.remove("has-glyph");
      this.dataset.role = "content";
      this.style.removeProperty("--carlos-mark");
      return html`<div class="photo" style=${'background-image:url("' + photo + '")'}></div><div class="shade"></div><span class="name">Photos</span>`;
    }
    this.classList.add("has-glyph");
    this.dataset.role = "door";
    this.style.setProperty("--carlos-tile", "var(--color-app-photos)");
    this.style.setProperty("--carlos-mark", "#3ccf6e");
    return html`${nothing}<span class="glyph"><lc-icon name="os-app-photos"></lc-icon></span><span class="name">Photos</span>`;
  }
}

View.register("carlos-tile-suggested", SuggestedTile);
