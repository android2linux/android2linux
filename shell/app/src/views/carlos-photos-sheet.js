/**
 * @file Photos' sheet over the viewer: a photo's date, camera, size and file in Info, or the
 * question and buttons that delete it. Nothing shows without a photo and a sheet to draw.
 */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html, nothing } from "@lightstart/light/html";
import { fullDate, megabytes, sizeText } from "../lib/photos.js";

/** @import { PhotoEntry } from "../../../contract.ts" */

/** @typedef {{ type: "close" } | { type: "delete" }} SheetEvent */

class PhotosSheet extends View.props({
  kind: T.string({ defaultValue: "" }),
  photo: /** @type {import("@lightstart/light/types").TypeDefinition<PhotoEntry | null>} */ (T.object({ attribute: false, defaultValue: null })),
}) {
  /**
   * @param {string} label
   * @param {string} value
   */
  _infoRow(label, value) {
    return html`<lc-list-row static label=${label} meta=${value}></lc-list-row>`;
  }

  /**
   * @param {string} label
   * @param {boolean} primary
   * @param {SheetEvent} event
   */
  _sheetButton(label, primary, event) {
    return html`<button type="button" class=${"pv-btn" + (primary ? " primary" : "")} @click=${() => this.$emit("carlos-photos-sheet", event)}>${label}</button>`;
  }

  render() {
    const photo = this.photo;
    if (this.kind === "" || photo === null) return nothing;
    if (this.kind === "info") {
      const camera = typeof photo.camera === "string" ? photo.camera : "";
      return html`<carlos-sheet ?open=${true} ?grip=${true} title=${photo.name} @close=${() => this.$emit("carlos-photos-sheet", { type: "close" })}>
        <div class="pv-info">
          ${this._infoRow("Taken", fullDate(photo.takenAt))}
          ${camera.length > 0 ? this._infoRow("Camera", camera) : nothing}
          ${this._infoRow("Size", sizeText(photo))}
          ${this._infoRow("File", megabytes(photo.bytes) + " MB")}
        </div>
        <div slot="actions" class="pv-actions">${this._sheetButton("Done", false, { type: "close" })}</div>
      </carlos-sheet>`;
    }
    return html`<carlos-sheet ?open=${true} ?grip=${true} title="Delete this photo?" caption="It stays in Trash for 30 days, then goes for good." @close=${() => this.$emit("carlos-photos-sheet", { type: "close" })}>
      <div slot="actions" class="pv-actions">
        ${this._sheetButton("Cancel", false, { type: "close" })}
        ${this._sheetButton("Delete", true, { type: "delete" })}
      </div>
    </carlos-sheet>`;
  }
}

View.register("carlos-photos-sheet", PhotosSheet);
