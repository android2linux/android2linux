import View from "@lightstart/light";
import { effect } from "@lightstart/light/signals";
import { html, nothing } from "@lightstart/light/html";
import photos from "../controllers/photos.js";
import windows from "../controllers/windows.js";
import { dayLabel, fullDate, groupByDay, megabytes, photoCaption, sizeText, timeLabel } from "../lib/photos.js";

class PhotosApp extends View {
  /** @type {IntersectionObserver | null} */
  _observer = null;
  _lastTap = 0;
  /** @type {ReturnType<typeof setTimeout> | null} */
  _tapTimer = null;
  /** @type {Map<number, { x: number, y: number }>} */
  _pointers = new Map();
  /** @type {{ x: number, y: number, at: number, moved: boolean, multi: boolean } | null} */
  _gesture = null;
  /** @type {{ distance: number, midX: number, midY: number, scale: number, tx: number, ty: number } | null} */
  _pinch = null;
  _zoom = { scale: 1, tx: 0, ty: 0 };
  _shownIndex = -1;
  _previousIndex = -1;

  connected() {
    this.$own(windows.onBack("photos", () => photos.back()));
    const applied = effect(() => {
      const open = photos.viewerOpen.value;
      const frame = this.closest(".fwin");
      const content = this.parentElement;
      if (frame !== null) frame.classList.toggle("photos-viewing", open);
      if (content instanceof HTMLElement)
        if (open) content.dataset.statusbar = "clear";
        else delete content.dataset.statusbar;

    });
    this.$own(() => applied.dispose());
    this.$own(() => {
      if (this._tapTimer !== null) clearTimeout(this._tapTimer);
      this._tapTimer = null;
      if (this._observer !== null) this._observer.disconnect();
      this._observer = null;
    });
    return null;
  }

  firstUpdated() {
    const scroll = this.$(".photos-scroll");
    const stage = this.$(".pv-stage");
    this._observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !(entry.target instanceof HTMLElement)) continue;
        const name = entry.target.dataset.name;
        if (typeof name === "string") photos.requestThumb(name);
      }
    }, { root: scroll instanceof HTMLElement ? scroll : null, rootMargin: "300px" });
    this._observeCells();
    this.$own(this._attachStage(stage));
    this._shownIndex = photos.viewIndex.value;
    this._previousIndex = this._shownIndex;
  }

  willUpdate() {
    this._previousIndex = this._shownIndex;
    this._shownIndex = photos.viewIndex.value;
  }

  updated() {
    this._observeCells();
    if (this._previousIndex === this._shownIndex) return;
    this._resetZoom();
    if (this._previousIndex >= 0 && this._shownIndex >= 0) this._slide(this._shownIndex > this._previousIndex ? 1 : -1);
  }

  _observeCells() {
    const observer = this._observer;
    if (observer === null) return;
    observer.disconnect();
    for (const cell of this.$$(".photos-cell")) observer.observe(cell);
  }

  /** @param {Element | null} stage @returns {() => void} */
  _attachStage(stage) {
    if (!(stage instanceof HTMLElement)) return () => {};
    const down = (/** @type {Event} */ event) => this._stageDown(event);
    const move = (/** @type {Event} */ event) => this._stageMove(event);
    const up = (/** @type {Event} */ event) => this._stageUp(event);
    stage.addEventListener("pointerdown", down);
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerup", up);
    stage.addEventListener("pointercancel", up);
    return () => {
      stage.removeEventListener("pointerdown", down);
      stage.removeEventListener("pointermove", move);
      stage.removeEventListener("pointerup", up);
      stage.removeEventListener("pointercancel", up);
    };
  }

  /** @param {Event} event */
  _stageDown(event) {
    if (!(event instanceof PointerEvent)) return;
    if (event.button !== 0 || photos.sheet.value !== null || !photos.viewerOpen.value) return;
    this._pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const stage = this.$(".pv-stage");
    try {
      stage?.setPointerCapture(event.pointerId);
    } catch {
      return;
    }
    if (this._pointers.size === 1) {
      this._gesture = { x: event.clientX, y: event.clientY, at: Date.now(), moved: false, multi: false };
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

  /** @param {Event} event */
  _stageMove(event) {
    if (!(event instanceof PointerEvent)) return;
    const pointer = this._pointers.get(event.pointerId);
    if (pointer === undefined) return;
    const previousX = pointer.x;
    const previousY = pointer.y;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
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
      const dx = event.clientX - this._gesture.x;
      const dy = event.clientY - this._gesture.y;
      if (Math.hypot(dx, dy) > 8) this._gesture.moved = true;
      if (this._zoom.scale > 1.01) {
        this._zoom.tx += event.clientX - previousX;
        this._zoom.ty += event.clientY - previousY;
        this._applyZoom();
      }
    }
  }

  /** @param {Event} event */
  _stageUp(event) {
    if (!(event instanceof PointerEvent) || !this._pointers.has(event.pointerId)) return;
    this._pointers.delete(event.pointerId);
    const stage = this.$(".pv-stage");
    try {
      if (stage !== null && stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
    } catch {
      return;
    }
    if (this._pointers.size > 0) return;
    const done = this._gesture;
    this._gesture = null;
    this._pinch = null;
    if (done === null || !photos.viewerOpen.value) return;
    const held = Date.now() - done.at;
    if (!done.multi && !done.moved && held < 450) {
      this._tap();
      return;
    }
    if (!done.multi && done.moved && held < 900 && this._zoom.scale <= 1.01) {
      const dx = event.clientX - done.x;
      const dy = event.clientY - done.y;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2)
        if (dx < 0) photos.next();
        else photos.previous();

    }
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
      photos.toggleBars();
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

  /**
   * @param {string} label
   * @param {string} value
   */
  _infoRow(label, value) {
    return html`<div class="pv-info-row"><span class="pv-info-label">${label}</span><span class="pv-info-value">${value}</span></div>`;
  }

  /**
   * @param {string} label
   * @param {boolean} primary
   * @param {() => void} action
   */
  _sheetButton(label, primary, action) {
    return html`<button type="button" class=${"pv-btn" + (primary ? " primary" : "")} @click=${() => action()}>${label}</button>`;
  }

  /**
   * @param {string} act
   * @param {string} label
   * @param {string} glyph
   * @param {() => void} action
   */
  _command(act, label, glyph, action) {
    return html`<button type="button" class="pv-cmd" data-act=${act} aria-label=${label} @click=${(/** @type {Event} */ event) => { event.stopPropagation(); action(); }}>
      <span class="pv-ring"><lc-icon name=${"os-" + (glyph)} size="22"></lc-icon></span>
      <span class="pv-label">${label}</span>
    </button>`;
  }

  _renderSheet() {
    const sheet = photos.sheet.value;
    const photo = photos.currentPhoto.value;
    if (sheet === null || photo === null) return nothing;
    if (sheet.kind === "info") {
      const camera = typeof photo.camera === "string" ? photo.camera : "";
      return html`<div class="pv-grip"></div>
        <div class="pv-sheet-title">${photo.name}</div>
        <div class="pv-info">
          ${this._infoRow("Taken", fullDate(photo.takenAt))}
          ${camera.length > 0 ? this._infoRow("Camera", camera) : nothing}
          ${this._infoRow("Size", sizeText(photo))}
          ${this._infoRow("File", megabytes(photo.bytes) + " MB")}
        </div>
        <div class="pv-actions">${this._sheetButton("Done", false, () => photos.closeSheet())}</div>`;
    }
    return html`<div class="pv-grip"></div>
      <div class="pv-sheet-title">Delete this photo?</div>
      <div class="pv-sheet-caption">It stays in Trash for 30 days, then goes for good.</div>
      <div class="pv-actions">
        ${this._sheetButton("Cancel", false, () => photos.closeSheet())}
        ${this._sheetButton("Delete", true, () => void photos.deleteCurrent())}
      </div>`;
  }

  _renderViewer() {
    const open = photos.viewerOpen.value;
    const photo = photos.currentPhoto.value;
    const src = photo === null ? "" : photos.views.value.get(photo.name) ?? photos.thumbs.value.get(photo.name) ?? "";
    const when = photo === null ? "" : dayLabel(photo.takenAt) + ", " + timeLabel(photo.takenAt);
    const sheet = photos.sheet.value;
    return html`<div class=${"photos-viewer" + (photos.barsHidden.value ? " bars-hidden" : "")} ?hidden=${!open}>
      <div class="pv-stage">
        ${photo === null ? nothing : html`<div class="pv-slide"><img class="pv-img" alt="" .draggable=${false} src=${src} /></div>`}
      </div>
      ${open ? html`<div class="pv-top">
        <div class="pv-when">${when}</div>
        <div class="pv-caption">${photo === null ? "" : photoCaption(photo)}</div>
      </div>` : nothing}
      ${open ? html`<div class="pv-band">
        ${this._command("info", "Info", "info", () => photos.openInfo())}
        ${this._command("delete", "Delete", "trash", () => photos.openDelete())}
      </div>` : nothing}
      ${sheet === null ? nothing : html`<div class="pv-scrim" @click=${() => photos.closeSheet()}></div>
        <div class="pv-sheet" @pointerdown=${(/** @type {Event} */ event) => event.stopPropagation()} @click=${(/** @type {Event} */ event) => event.stopPropagation()}>
          ${this._renderSheet()}
        </div>`}
    </div>`;
  }

  _renderGrid() {
    const list = photos.photos.value;
    if (list.length === 0)
      return html`<lc-empty-state description="No photos yet. The Camera app saves here."></lc-empty-state>`;

    const thumbs = photos.thumbs.value;
    return html`${groupByDay(list).map((group) => html`
      <div class="photos-day photos-eyebrow">${group.label}</div>
      <div class="photos-grid">
        ${group.photos.map((photo) => {
          const data = thumbs.get(photo.name);
          return html`<button type="button" class=${data === undefined ? "photos-cell loading" : "photos-cell"} style=${data === undefined ? "" : 'background-image:url("' + data + '")'} data-name=${photo.name} aria-label=${photo.name} @click=${() => photos.open(list.indexOf(photo))}></button>`;
        })}
      </div>`)}`;
  }

  render() {
    return html`<div class="photos-app" data-view=${photos.viewerOpen.value ? "viewer" : "grid"}>
      <div class="photos-head">
        <div class="photos-eyebrow">Photos</div>
        <div class="photos-title">photos</div>
      </div>
      <div class="photos-scroll" data-cascade>${this._renderGrid()}</div>
      ${this._renderViewer()}
    </div>`;
  }
}

View.register("carlos-app-photos", PhotosApp);
