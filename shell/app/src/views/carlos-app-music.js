import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import music from "../controllers/music.js";
import windows from "../controllers/windows.js";
import { PLACES, timeText, yearText } from "../lib/music.js";

/**
 * @param {Element | null} element
 * @param {{ next: () => void, previous: () => void }} handlers
 * @returns {() => void}
 */
const attachSwipe = (element, { next, previous }) => {
  if (element === null) return () => {};
  /** @type {{ id: number, x: number, y: number } | null} */
  let start = null;
  let taken = false;
  /** @type {{ x: number, y: number } | null} */
  let touch = null;
  /** @param {Event} event */
  const down = (event) => {
    if (document.documentElement.dataset.size !== "compact" || !(event instanceof PointerEvent)) return;
    if (event.target instanceof Element && event.target.closest("input, textarea, .no-swipe") !== null) return;
    start = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  /** @param {Event} event */
  const up = (event) => {
    if (start === null || !(event instanceof PointerEvent) || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    start = null;
    if (event.type !== "pointerup" || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    taken = true;
    if (dx < 0) next();
    else previous();
  };
  /** @param {Event} event */
  const touchStart = (event) => {
    if (!(event instanceof TouchEvent)) return;
    touch = event.touches.length === 1 ? { x: event.touches[0]?.clientX ?? 0, y: event.touches[0]?.clientY ?? 0 } : null;
    taken = false;
  };
  /** @param {Event} event */
  const touchEnd = (event) => {
    if (touch === null || !(event instanceof TouchEvent) || event.changedTouches.length === 0) return;
    const changed = event.changedTouches[0];
    const dx = (changed?.clientX ?? 0) - touch.x;
    const dy = (changed?.clientY ?? 0) - touch.y;
    touch = null;
    if (taken) {
      taken = false;
      return;
    }
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) next();
    else previous();
  };
  const cancel = () => {
    start = null;
  };
  element.addEventListener("pointerdown", down);
  element.addEventListener("pointerup", up);
  element.addEventListener("pointercancel", cancel);
  element.addEventListener("touchstart", touchStart, { passive: true });
  element.addEventListener("touchend", touchEnd, { passive: true });
  return () => {
    element.removeEventListener("pointerdown", down);
    element.removeEventListener("pointerup", up);
    element.removeEventListener("pointercancel", cancel);
    element.removeEventListener("touchstart", touchStart);
    element.removeEventListener("touchend", touchEnd);
  };
};

class MusicApp extends View {
  _place = "";
  _previousPlace = "";

  connected() {
    this.$own(windows.onBack("music", () => music.back()));
    return null;
  }

  firstUpdated() {
    const page = this.$(".music-page");
    this.$own(attachSwipe(page, {
      next: () => {
        const at = PLACES.findIndex((place) => place.id === music.place.value);
        const next = PLACES[at + 1];
        if (next !== undefined) music.setPlace(/** @type {"now" | "collection"} */ (next.id));
      },
      previous: () => {
        const at = PLACES.findIndex((place) => place.id === music.place.value);
        const previous = PLACES[at - 1];
        if (previous !== undefined) music.setPlace(/** @type {"now" | "collection"} */ (previous.id));
      },
    }));
    this._place = music.place.value;
    this._previousPlace = music.place.value;
  }

  willUpdate() {
    this._previousPlace = this._place;
    this._place = music.place.value;
  }

  updated() {
    if (this._previousPlace === "" || this._previousPlace === this._place) return;
    if (document.documentElement.dataset.size !== "compact") return;
    const from = PLACES.findIndex((place) => place.id === this._previousPlace);
    const to = PLACES.findIndex((place) => place.id === this._place);
    this._slide(this.$(".music-page"), this.$(".music-pivots"), to - from);
  }

  /**
   * @param {Element | null} page
   * @param {Element | null} head
   * @param {number} direction
   */
  _slide(page, head, direction) {
    if (direction === 0) return;
    const shift = 56 * Math.sign(direction);
    const timing = /** @type {KeyframeAnimationOptions} */ ({ duration: 260, easing: "cubic-bezier(0.2, 0, 0, 1)", fill: "backwards" });
    page?.animate([{ transform: "translateX(" + String(shift) + "px)", opacity: 0 }, { transform: "none", opacity: 1 }], timing);
    head?.animate([{ transform: "translateX(" + String(shift / 2) + "px)" }, { transform: "none" }], timing);
  }

  /** @param {string} albumId @returns {string} */
  _cover(albumId) {
    return music.covers.value.get(albumId) ?? "";
  }

  /** @param {string} albumId @returns {string} */
  _coverStyle(albumId) {
    const data = this._cover(albumId);
    return data.length === 0 ? "" : 'background-image:url("' + data + '")';
  }

  /**
   * @param {string} name
   * @param {string} label
   * @param {boolean} on
   * @param {() => void} action
   * @param {boolean} [big]
   * @param {number} [size]
   */
  _control(name, label, on, action, big = false, size = 22) {
    return html`<button type="button" class=${"music-control" + (big ? " primary" : "") + (on ? " on" : "")} aria-label=${label} @click=${(/** @type {Event} */ event) => { event.stopPropagation(); action(); }}>
      <lc-icon name=${"os-" + (name)} size=${String(size)}></lc-icon>
    </button>`;
  }

  _renderNow() {
    const cover = music.cover.value;
    const year = yearText(music.year.value);
    if (!music.hasTrack.value)
      return html`<div class="music-now">
        <div class="music-cover empty"><lc-icon name="os-music" size="48"></lc-icon></div>
        <div class="music-title">Nothing playing</div>
        <div class="music-eyebrow">Pick an album from the collection</div>
        <div class="music-scrub">
          <span class="music-time">0:00</span>
          <div class="music-progress"></div>
          <span class="music-time">0:00</span>
        </div>
        <div class="music-controls">
          ${this._control("shuffle", "Shuffle", music.shuffle.value, () => music.toggleShuffle())}
          ${this._control("prev", "Previous", false, () => music.previous())}
          ${this._control("play", "Play", false, () => void music.toggle(), true, 28)}
          ${this._control("next", "Next", false, () => music.next())}
          ${this._control("repeat", "Repeat", music.repeat.value, () => music.toggleRepeat())}
        </div>
      </div>`;

    const duration = music.duration.value;
    const percent = duration > 0 ? Math.max(0, Math.min(100, (music.position.value / duration) * 100)) : 0;
    return html`<div class="music-now">
      <div class=${"music-cover" + (cover.length === 0 ? " empty" : "")} style=${cover.length === 0 ? "" : 'background-image:url("' + cover + '")'}>
        ${cover.length === 0 ? html`<lc-icon name="os-music" size="48"></lc-icon>` : nothing}
      </div>
      <div class="music-title">${music.title.value}</div>
      <div class="music-eyebrow">${music.artist.value + (year.length > 0 ? " · " + year : "")}</div>
      <div class="music-scrub">
        <span class="music-time">${timeText(music.position.value)}</span>
        <button type="button" class="music-progress" aria-label="Seek" @click=${(/** @type {Event} */ event) => { event.stopPropagation(); this._seek(event); }}>
          <span class="music-progress-fill" style=${"width:" + String(percent) + "%"}></span>
        </button>
        <span class="music-time">${timeText(duration)}</span>
      </div>
      <div class="music-controls">
        ${this._control("shuffle", "Shuffle", music.shuffle.value, () => music.toggleShuffle())}
        ${this._control("prev", "Previous", false, () => music.previous())}
        ${this._control(music.playing.value ? "pause" : "play", music.playing.value ? "Pause" : "Play", false, () => void music.toggle(), true, 28)}
        ${this._control("next", "Next", false, () => music.next())}
        ${this._control("repeat", "Repeat", music.repeat.value, () => music.toggleRepeat())}
      </div>
    </div>`;
  }

  /** @param {Event} event */
  _seek(event) {
    if (!(event instanceof MouseEvent) || !(event.currentTarget instanceof HTMLElement)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    music.seek((event.clientX - rect.left) / rect.width);
  }

  _renderMini() {
    if (!music.hasTrack.value) return nothing;
    const cover = music.cover.value;
    return html`<button type="button" class="music-mini" @click=${() => music.setPlace("now")}>
      <span class=${"music-mini-cover" + (cover.length === 0 ? " empty" : "")} style=${cover.length === 0 ? "" : 'background-image:url("' + cover + '")'}>
        ${cover.length === 0 ? html`<lc-icon name="os-music" size="48"></lc-icon>` : nothing}
      </span>
      <span class="music-mini-text">
        <span class="music-mini-title">${music.title.value}</span>
        <span class="music-mini-artist">${music.artist.value}</span>
      </span>
      <span class="music-mini-play"><lc-icon name=${"os-" + (music.playing.value ? "pause" : "play")} size="22"></lc-icon></span>
    </button>`;
  }

  _renderCollection() {
    const albums = music.albums.value;
    return html`<div class="music-collection">
      ${albums.length === 0 ? html`<lc-empty-state description=${music.loading.value ? "Looking in Music…" : "No music yet. Put albums in the Music folder."}></lc-empty-state>` : nothing}
      <div class="music-grid" data-cascade>
        ${albums.map((album) => {
          const cover = this._cover(album.id);
          return html`<button type="button" class="music-album" data-album=${album.id} @click=${() => music.selectAlbum(album.id, true)}>
            <span class=${"music-album-cover" + (cover.length === 0 ? " empty" : "")} style=${this._coverStyle(album.id)}>
              ${cover.length === 0 ? html`<lc-icon name="os-music" size="48"></lc-icon>` : nothing}
            </span>
            <span class="music-album-name">${album.name}</span>
            <span class="music-album-artist">${album.artist}</span>
          </button>`;
        })}
      </div>
      ${this._renderMini()}
    </div>`;
  }

  render() {
    const place = music.place.value;
    return html`<div class="music-app" data-place=${place}>
      <aside class="music-nav">
        <div class="music-eyebrow">Music</div>
        <div class="music-nav-list">
          ${PLACES.map((item) => html`<button type="button" data-place=${item.id} class=${item.id === place ? "on" : ""} @click=${() => music.setPlace(/** @type {"now" | "collection"} */ (item.id))}>
            <lc-icon name=${"os-" + (item.id === "now" ? "volume" : "gridview")} size="20"></lc-icon>
            <span>${item.label}</span>
          </button>`)}
        </div>
      </aside>
      <main class="music-main">
        <div class="music-head">
          <div class="music-eyebrow">Music</div>
          <lc-segmented class="pivots music-pivots" block scrollable
            .options=${PLACES.map((item) => ({ value: item.id, label: item.label }))}
            value=${place}
            @change=${(/** @type {CustomEvent<{ value: string }>} */ event) => music.setPlace(/** @type {"now" | "collection"} */ (event.detail.value))}></lc-segmented>
        </div>
        <div class="music-page" data-cascade>
          ${place === "now" ? this._renderNow() : this._renderCollection()}
        </div>
      </main>
    </div>`;
  }
}

View.register("carlos-app-music", MusicApp);
