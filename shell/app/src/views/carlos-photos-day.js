/**
 * @file One day of Photos' grid: the day's heading over its square thumbnails, each a photo to open;
 * a cell in view asks for its thumbnail, so the pictures load in batches as the grid scrolls.
 */
import View, { defineMixin } from "@lightstart/light";
import T from "@lightstart/light/types";
import { html } from "@lightstart/light/html";

/** @import { PhotoEntry } from "../../../contract.ts" */

/** @typedef {{ type: "open", index: number } | { type: "thumb", name: string }} DayEvent */

const withThumbVisibility = defineMixin({
  connected() {
    const host = /** @type {View & { _thumbObserver?: IntersectionObserver | null }} */ (this);
    host._thumbObserver = null;
    host.$own(() => {
      host._thumbObserver?.disconnect();
      host._thumbObserver = null;
    });
  },

  updated() {
    const host = /** @type {View & { _thumbObserver?: IntersectionObserver | null }} */ (this);
    if (host._thumbObserver === null) {
      const scroll = host.closest(".photos-scroll");
      host._thumbObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || !(entry.target instanceof HTMLElement)) continue;
          const name = entry.target.dataset.name;
          if (typeof name === "string") host.$emit("carlos-photos-day", { type: "thumb", name });
        }
      }, { root: scroll instanceof HTMLElement ? scroll : null, rootMargin: "300px" });
    }
    const observer = host._thumbObserver;
    if (observer === undefined) return;
    observer.disconnect();
    for (const cell of host.$$(".photos-cell")) observer.observe(cell);
  },
});

const PhotosDayProps = View.props({
  label: T.string({ defaultValue: "" }),
  photos: /** @type {import("@lightstart/light/types").TypeDefinition<PhotoEntry[]>} */ (T.array({ defaultValue: [] })),
  startIndex: T.number({ defaultValue: 0 }),
  thumbs: /** @type {import("@lightstart/light/types").TypeDefinition<Map<string, string>>} */ (T.object({ attribute: false, defaultValue: new Map() })),
});

const PhotosDayBase = /** @type {typeof PhotosDayProps} */ (View.createClass("carlos-photos-day", { mixins: [withThumbVisibility] }, PhotosDayProps));

class PhotosDay extends PhotosDayBase {
  static $methodHooks = true;

  render() {
    return html`
      <div class="photos-day photos-eyebrow">${this.label}</div>
      <div class="photos-grid">
        ${this.photos.map((photo, index) => {
          const data = this.thumbs.get(photo.name);
          return html`<button type="button" class=${data === undefined ? "photos-cell loading" : "photos-cell"} style=${data === undefined ? "" : 'background-image:url("' + data + '")'} data-name=${photo.name} aria-label=${photo.name} @click=${() => this.$emit("carlos-photos-day", { type: "open", index: this.startIndex + index })}></button>`;
        })}
      </div>
    `;
  }
}

View.register("carlos-photos-day", PhotosDay);
