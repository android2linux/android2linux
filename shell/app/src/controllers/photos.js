/**
 * @file Photos: the pictures, the `device` store's photo model followed with `liveRows`, newest
 * first (the `photos.scan` and `photos.delete` actions keep it in step with Pictures); their thumbnails and full views, fetched in
 * batches and kept by name; and what the app shows: the viewer, its sheet and its bars.
 */
import { Controller } from "@lightstart/light/controller/class";
import { liveRows } from "@lightstart/light/model/binder";
import { computed, signal } from "@lightstart/light/signals";
import { act } from "../lib/actions.js";
import { backend } from "../lib/backend/index.js";
import photo from "../models/photo.js";
import { clamp } from "../lib/photos.js";
import windows from "./windows.js";

/** @import { PhotoEntry } from "../../../contract.ts" */

/** @typedef {{ kind: "info" | "delete" }} Sheet */

class Photos extends Controller {
  /** @type {import("@lightstart/light/model/binder").LiveRows<PhotoEntry>} */
  photos = /** @type {import("@lightstart/light/model/binder").LiveRows<PhotoEntry>} */ (/** @type {unknown} */ (liveRows(this, photo, () => ({ order: [{ field: "takenAt", direction: "desc" }, { field: "name", direction: "asc" }] }))));
  /** @type {import("@lightstart/light/signals").Signal<Map<string, string>>} */
  thumbs = signal(/** @type {Map<string, string>} */ (new Map()));
  /** @type {import("@lightstart/light/signals").Signal<Map<string, string>>} */
  views = signal(/** @type {Map<string, string>} */ (new Map()));
  /** @type {import("@lightstart/light/signals").Signal<number>} */
  viewIndex = signal(-1);
  /** @type {import("@lightstart/light/signals").Signal<Sheet | null>} */
  sheet = signal(/** @type {Sheet | null} */ (null));
  barsHidden = signal(false);
  loading = signal(false);

  viewerOpen = computed(() => this.viewIndex.value >= 0);
  currentPhoto = computed(() => this.photos.value[this.viewIndex.value] ?? null);

  /** @type {string[]} */
  _thumbQueue = [];
  /** @type {Set<string>} */
  _queuedThumbs = new Set();
  /** @type {Set<string>} */
  _loadingThumbs = new Set();
  /** @type {Map<string, Promise<string>>} */
  _viewPromises = new Map();
  /** @type {ReturnType<typeof setTimeout> | null} */
  _flushTimer = null;

  constructor() {
    super("photos");
  }

  connected() {
    this.$own(() => {
      if (this._flushTimer !== null) clearTimeout(this._flushTimer);
      this._flushTimer = null;
    });
    return null;
  }

  async refresh() {
    this.loading.value = true;
    try {
      await act("photos.scan", null);
      await this.photos.refresh();
    } catch (error) {
      await this._log("warn", "photos: " + String(error));
    }
    this.loading.value = false;
    if (this.viewIndex.value >= this.photos.value.length) this.closeViewer();
  }

  async showLatest() {
    if (!windows.list.value.some((win) => win.id === "photos")) windows.open("photos");
    else windows.focus("photos");
    await this.refresh();
    if (this.photos.value.length > 0) this.open(0);
  }

  /** @param {number} index */
  open(index) {
    if (this.photos.value.length === 0) return;
    this.closeSheet();
    this.barsHidden.value = false;
    this.showAt(index);
  }

  closeViewer() {
    this.closeSheet();
    this.viewIndex.value = -1;
    this.barsHidden.value = false;
  }

  /** @param {number} index */
  showAt(index) {
    if (this.photos.value.length === 0) return;
    const at = clamp(index, 0, this.photos.value.length - 1);
    this.viewIndex.value = at;
    const photo = this.photos.value[at];
    if (photo === undefined) return;
    void this.viewFor(photo.name);
    for (const near of [at - 1, at + 1]) {
      const entry = this.photos.value[near];
      if (entry !== undefined) void this.viewFor(entry.name);
    }
  }

  next() {
    const at = this.viewIndex.value;
    if (at >= 0 && at < this.photos.value.length - 1) this.showAt(at + 1);
  }

  previous() {
    const at = this.viewIndex.value;
    if (at > 0) this.showAt(at - 1);
  }

  openInfo() {
    if (this.currentPhoto.value === null) return;
    this.sheet.value = { kind: "info" };
  }

  openDelete() {
    if (this.currentPhoto.value === null) return;
    this.sheet.value = { kind: "delete" };
  }

  closeSheet() {
    this.sheet.value = null;
  }

  toggleBars() {
    if (!this.viewerOpen.value || this.sheet.value !== null) return;
    this.barsHidden.value = !this.barsHidden.value;
  }

  async deleteCurrent() {
    const current = this.currentPhoto.value;
    if (current === null) return;
    this.closeSheet();
    try {
      await act("photos.delete", { name: current.name });
      await this.photos.refresh();
    } catch (error) {
      await this._log("warn", "photos: " + String(error));
      return;
    }
    const thumbs = new Map(this.thumbs.value);
    thumbs.delete(current.name);
    this.thumbs.value = thumbs;
    const views = new Map(this.views.value);
    views.delete(current.name);
    this.views.value = views;
    if (this.photos.value.length === 0) {
      this.closeViewer();
      return;
    }
    this.showAt(Math.min(this.viewIndex.value, this.photos.value.length - 1));
  }

  /** @param {string} name */
  requestThumb(name) {
    if (typeof name !== "string" || name.length === 0) return;
    if (this.thumbs.value.has(name) || this._queuedThumbs.has(name) || this._loadingThumbs.has(name)) return;
    if (this._thumbQueue.length === 0) this._scheduleFlush();
    this._thumbQueue.push(name);
    this._queuedThumbs.add(name);
  }

  /** @param {string} name @returns {Promise<string>} */
  viewFor(name) {
    const cached = this.views.value.get(name);
    if (cached !== undefined) return Promise.resolve(cached);
    const pending = this._viewPromises.get(name);
    if (pending !== undefined) return pending;
    const promise = backend().call.photoView(name).then(
      (data) => {
        this._viewPromises.delete(name);
        if (typeof data !== "string" || data.length === 0) return "";
        const next = new Map(this.views.value);
        next.set(name, data);
        this.views.value = next;
        return data;
      },
      async (error) => {
        this._viewPromises.delete(name);
        await this._log("warn", "photos: " + String(error));
        return "";
      },
    );
    this._viewPromises.set(name, promise);
    return promise;
  }

  /** @returns {boolean} */
  back() {
    if (this.sheet.value !== null) {
      this.closeSheet();
      return true;
    }
    if (this.viewerOpen.value) {
      this.closeViewer();
      return true;
    }
    return false;
  }

  _scheduleFlush() {
    if (this._flushTimer !== null) return;
    this._flushTimer = setTimeout(() => {
      this._flushTimer = null;
      void this._flushThumbs();
    }, 60);
  }

  async _flushThumbs() {
    if (this._thumbQueue.length === 0) return;
    const names = this._thumbQueue.splice(0, 24);
    for (const name of names) this._queuedThumbs.delete(name);
    const wanted = names.filter((name) => !this.thumbs.value.has(name));
    for (const name of wanted) this._loadingThumbs.add(name);
    if (wanted.length > 0)
      try {
        const list = await backend().call.photoThumbs(wanted);
        if (Array.isArray(list)) {
          const next = new Map(this.thumbs.value);
          for (const entry of list) {
            if (entry === null || typeof entry !== "object") continue;
            if (typeof entry.name !== "string" || typeof entry.data !== "string") continue;
            next.set(entry.name, entry.data);
          }
          this.thumbs.value = next;
        }
      } catch (error) {
        await this._log("warn", "photos: " + String(error));
      } finally {
        for (const name of wanted) this._loadingThumbs.delete(name);
      }

    if (this._thumbQueue.length > 0) this._scheduleFlush();
  }

  /** @param {string} level @param {string} text @returns {Promise<void>} */
  async _log(level, text) {
    try {
      await backend().log(level, text);
    } catch {

    }
  }
}

export default new Photos();
