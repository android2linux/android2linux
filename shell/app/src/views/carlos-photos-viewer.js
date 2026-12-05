/**
 * @file Photos' viewer: the photo alone on black with its band and sheet, the stage that swipes to
 * the next or previous photo, taps for the bars and double-taps to zoom, and a pinch to scale.
 */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html, nothing } from "@lightstart/light/html";
import { withPointerDrag } from "@lightstart/components/mixins/pointer-drag.js";

/** @import { PhotoEntry } from "../../../contract.ts" */
/** @import { BandEvent } from "./carlos-photos-band.js" */
/** @import { SheetEvent } from "./carlos-photos-sheet.js" */

/** @typedef {{ type: "next" } | { type: "previous" } | { type: "toggle-bars" } | { type: "command", id: string } | { type: "close-sheet" } | { type: "delete" }} ViewerEvent */
/** @typedef {{ x: number, y: number, at: number, moved: boolean, multi: boolean }} Gesture */
/** @typedef {{ distance: number, midX: number, midY: number, scale: number, tx: number, ty: number }} Pinch */
/** @typedef {{ scale: number, tx: number, ty: number }} Zoom */

const ViewerProps = View.props({
  open: T.boolean({ defaultValue: false }),
  index: T.number({ defaultValue: -1 }),
  photo: /** @type {import("@lightstart/light/types").TypeDefinition<PhotoEntry | null>} */ (T.object({ attribute: false, defaultValue: null })),
  src: T.string({ defaultValue: "" }),
  when: T.string({ defaultValue: "" }),
  caption: T.string({ defaultValue: "" }),
  barsHidden: T.boolean({ defaultValue: false }),
  sheet: T.string({ defaultValue: "" }),
});

const ViewerBase = /** @type {typeof ViewerProps} */ (View.createClass("carlos-photos-viewer", { mixins: [withPointerDrag({ handle: ".pv-stage", enabled: "_gesturesEnabled", multiple: true })] }, ViewerProps));

class PhotosViewer extends ViewerBase {
  static $methodHooks = true;

  _lastTap = 0;
  /** @type {ReturnType<typeof setTimeout> | null} */
  _tapTimer = null;
  /** @type {Map<number, { x: number, y: number }>} */
  _pointers = new Map();
  /** @type {Gesture | null} */
  _gesture = null;
  /** @type {Pinch | null} */
  _pinch = null;
  /** @type {Zoom} */
  _zoom = { scale: 1, tx: 0, ty: 0 };
  _shownIndex = -1;
  _previousIndex = -1;

  get _gesturesEnabled() {
    return this.open && this.sheet === "";
  }

  firstUpdated() {
    this._shownIndex = this.index;
    this._previousIndex = this._shownIndex;
  }

  willUpdate() {
    this._previousIndex = this._shownIndex;
    this._shownIndex = this.index;
  }

  updated() {
    if (this._previousIndex === this._shownIndex) return;
    this._resetZoom();
    if (this._previousIndex >= 0 && this._shownIndex >= 0) this._slide(this._shownIndex > this._previousIndex ? 1 : -1);
  }

  disconnected() {
    if (this._tapTimer !== null) clearTimeout(this._tapTimer);
    this._tapTimer = null;
    return null;
  }

  /** @param {{ x: number, y: number, pointerId: number }} point */
  onDragStart({ x, y, pointerId }) {
    this._pointers.set(pointerId, { x, y });
    if (this._pointers.size === 1) {
      this._gesture = { x, y, at: Date.now(), moved: false, multi: false };
      this._pinch = null;
      return;
    }
    if (this._pointers.size === 2) {
      if (this._gesture !== null) this._gesture.multi = true;
      const [a, b] = [...this._pointers.values()];
      if (a === undefined || b === undefined) return;
      this._pinch = {
        distance: Math.hypot(a.x - b.x, a.y - b.y),
        midX: (a.x + b.x) / 2,
        midY: (a.y + b.y) / 2,
        scale: this._zoom.scale,
        tx: this._zoom.tx,
        ty: this._zoom.ty,
      };
    }
  }

  /** @param {{ x: number, y: number, pointerId: number }} point */
  onDragMove({ x, y, pointerId }) {
    const pointer = this._pointers.get(pointerId);
    if (pointer === undefined) return;
    const previousX = pointer.x;
    const previousY = pointer.y;
    pointer.x = x;
    pointer.y = y;
    if (this._pointers.size >= 2 && this._pinch !== null) {
      const [a, b] = [...this._pointers.values()];
      if (a === undefined || b === undefined) return;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      this._zoom.scale = Math.max(1, Math.min(5, this._pinch.scale * (distance / Math.max(1, this._pinch.distance))));
      this._zoom.tx = this._pinch.tx + (midX - this._pinch.midX);
      this._zoom.ty = this._pinch.ty + (midY - this._pinch.midY);
      if (this._gesture !== null) this._gesture.moved = true;
      this._applyZoom();
      return;
    }
    if (this._pointers.size === 1 && this._gesture !== null) {
      const dx = x - this._gesture.x;
      const dy = y - this._gesture.y;
      if (Math.hypot(dx, dy) > 8) this._gesture.moved = true;
      if (this._zoom.scale > 1.01) {
        this._zoom.tx += x - previousX;
        this._zoom.ty += y - previousY;
        this._applyZoom();
      }
    }
  }

  /** @param {{ dx: number, dy: number, cancelled: boolean, pointerId: number }} point */
  onDragEnd({ dx, dy, cancelled, pointerId }) {
    if (!this._pointers.has(pointerId)) return;
    this._pointers.delete(pointerId);
    if (this._pointers.size > 0) return;
    const done = this._gesture;
    this._gesture = null;
    this._pinch = null;
    if (done === null || !this.open) return;
    const held = Date.now() - done.at;
    if (!done.multi && !done.moved && !cancelled && held < 450) {
      this._tap();
      return;
    }
    if (!done.multi && done.moved && !cancelled && held < 900 && this._zoom.scale <= 1.01)
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2)
        this.$emit("carlos-photos-viewer", { type: dx < 0 ? "next" : "previous" });
  }

  _tap() {
    const now = Date.now();
    if (now - this._lastTap < 300) {
      this._lastTap = 0;
      this._toggleZoom();
      return;
    }
    this._lastTap = now;
    this._tapTimer = setTimeout(() => {
      this._tapTimer = null;
      if (this._lastTap !== now) return;
      this._lastTap = 0;
      this.$emit("carlos-photos-viewer", { type: "toggle-bars" });
    }, 280);
  }

  _applyZoom() {
    const img = this.$(".pv-img");
    if (img instanceof HTMLElement) img.style.transform = "translate(" + String(this._zoom.tx) + "px, " + String(this._zoom.ty) + "px) scale(" + String(this._zoom.scale) + ")";
  }

  _resetZoom() {
    this._zoom = { scale: 1, tx: 0, ty: 0 };
    const img = this.$(".pv-img");
    if (img instanceof HTMLElement) img.style.transform = "";
  }

  _toggleZoom() {
    if (this._zoom.scale > 1.01) {
      this._resetZoom();
      return;
    }
    this._zoom = { scale: 2, tx: 0, ty: 0 };
    this._applyZoom();
  }

  /** @param {number} direction */
  _slide(direction) {
    const slide = this.$(".pv-slide");
    if (!(slide instanceof HTMLElement) || direction === 0) return;
    const timing = /** @type {KeyframeAnimationOptions} */ ({ duration: 260, easing: "cubic-bezier(0.2, 0, 0, 1)" });
    slide.animate([{ transform: "translateX(" + String(direction * 100) + "%)" }, { transform: "translateX(0)" }], timing);
  }

  /** @param {BandEvent} detail */
  _onBand(detail) {
    this.$emit("carlos-photos-viewer", { type: "command", id: detail.id });
  }

  /** @param {SheetEvent} detail */
  _onSheet(detail) {
    this.$emit("carlos-photos-viewer", detail.type === "close" ? { type: "close-sheet" } : detail);
  }

  render() {
    const photo = this.photo;
    return html`<div class=${"photos-viewer" + (this.barsHidden ? " bars-hidden" : "")} ?hidden=${!this.open}>
      <div class="pv-stage">
        ${photo === null ? nothing : html`<div class="pv-slide"><img class="pv-img" alt="" .draggable=${false} src=${this.src} /></div>`}
      </div>
      ${this.open ? html`<carlos-photos-band .when=${this.when} .caption=${this.caption}
        @carlos-photos-band=${(/** @type {CustomEvent<BandEvent>} */ event) => this._onBand(event.detail)}></carlos-photos-band>` : nothing}
      ${this.sheet === "" ? nothing : html`<carlos-photos-sheet .kind=${this.sheet} .photo=${photo}
        @carlos-photos-sheet=${(/** @type {CustomEvent<SheetEvent>} */ event) => this._onSheet(event.detail)}></carlos-photos-sheet>`}
    </div>`;
  }
}

View.register("carlos-photos-viewer", PhotosViewer);
