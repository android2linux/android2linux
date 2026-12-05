import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import { effect } from "@lightstart/light/signals";
import { withPointerDrag } from "@lightstart/components/mixins/pointer-drag.js";
import { withEscapeKey } from "@lightstart/components/mixins/escape-key.js";
import clock from "../controllers/clock.js";
import notifications from "../controllers/notifications.js";
import quick from "../controllers/quick.js";
import { pad } from "../lib/time.js";

/** @import { Notice } from "../controllers/notifications.js" */

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SWIPE_ROW = 24;
const APP_IDS = new Set(["browser", "files", "music", "terminal", "notes", "settings", "photos", "tasks"]);

/**
 * @param {string} glyph
 * @param {string} label
 * @param {boolean} on
 * @param {() => void} action
 * @param {boolean} [hidden]
 */
const tile = (glyph, label, on, action, hidden = false) => hidden ? nothing : html`
  <button type="button" class=${"qs-tile" + (on ? " on" : "")} aria-pressed=${on ? "true" : "false"} @click=${action}>
    <span class="qs-icon"><lc-icon name=${"os-" + (glyph)}></lc-icon></span><span class="qs-label">${label}</span>
  </button>`;

/**
 * @param {Element} track
 * @param {number} x
 * @returns {number}
 */
const levelAt = (track, x) => {
  const rect = track.getBoundingClientRect();
  return Math.max(0, Math.min(100, Math.round(rect.width > 0 ? ((x - rect.left) / rect.width) * 100 : 0)));
};

/**
 * @param {string} kind
 * @param {number} level
 * @param {(event: KeyboardEvent) => void} keys
 */
const track = (kind, level, keys) => html`
  <div class="qs-track" data-quick-track=${kind} tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${String(level)} @keydown=${keys}>
    <div class="qs-track-line"><i class="qs-fill" style=${"width:" + level + "%"}></i></div>
  </div>`;

const CLOSE_SHARE = 0.2;
const CLOSE_FLICK = 0.5;
const FOLLOW = 8;

/**
 * The panel's own gesture state: which control the finger started on, where it began, and how
 * fast it is moving. `withPointerDrag` owns the pointer bookkeeping; this says what the deltas do.
 * @typedef {{
 *   kind: "panel" | "track" | "note" | "none",
 *   track: HTMLElement | null,
 *   trackKind: string | null,
 *   fill: HTMLElement | null,
 *   note: string | null,
 *   panel: boolean,
 *   startY: number,
 *   lastY: number,
 *   lastT: number,
 *   velocity: number,
 *   following: boolean,
 * }} Gesture
 */

/** @typedef {{ x: number, y: number, event: Event }} DragStart */
/** @typedef {{ x: number, y: number }} DragPoint */
/** @typedef {{ x: number, y: number, dx: number, dy: number, cancelled: boolean }} DragEnd */

const QuickBase = View.createClass("carlos-quick", { mixins: [withPointerDrag({ capture: false }), withEscapeKey] });

class QuickView extends QuickBase {
  static $methodHooks = true;
  static $trackRender = true;

  /** @type {Gesture | null} */
  _gesture = null;
  _dragged = false;
  /** @type {string | null} */
  _swiped = null;

  connected() {
    this.classList.add("quicksettings");
    this.id = "quicksettings";
    const follow = effect(() => {
      const pulled = quick.pulled.value;
      const shown = quick.shown.value;
      this.hidden = !shown && pulled === null;
      this.classList.toggle("open", shown);
      this.style.transition = pulled === null ? "" : "none";
      this.style.transform = pulled === null ? "" : "translateY(" + String(Math.min(0, pulled - (this.offsetHeight || innerHeight))) + "px)";
    });
    this.$own(() => follow.dispose());
  }

  /** @param {KeyboardEvent} event */
  onEscape(event) {
    if (!quick.shown.value) return;
    event.preventDefault();
    quick.close();
  }

  /** @param {DragStart} gesture */
  onDragStart({ x, y, event }) {
    this._dragged = false;
    this._swiped = null;
    const target = event.target instanceof Element ? event.target : null;
    const track = /** @type {HTMLElement | null} */ (target?.closest(".qs-track") ?? null);
    const note = target?.closest(".qs-message") ?? null;
    const scroller = target?.closest(".qs-notes.scrolls") != null;
    const panel = quick.shown.value && track === null && !scroller;
    const kind = !quick.shown.value ? "none" : track !== null ? "track" : note !== null ? "note" : panel ? "panel" : "none";
    const fill = track?.querySelector(".qs-fill") ?? null;
    this._gesture = {
      kind,
      track,
      trackKind: track?.dataset.quickTrack ?? null,
      fill: fill instanceof HTMLElement ? fill : null,
      note: note instanceof HTMLElement ? note.dataset.notice ?? null : null,
      panel,
      startY: y,
      lastY: y,
      lastT: performance.now(),
      velocity: 0,
      following: false,
    };
    if (this._gesture.kind === "track") this._showTrack(x);
  }

  /** @param {DragPoint} gesture */
  onDragMove({ x, y }) {
    const state = this._gesture;
    if (state === null) return;
    if (state.kind === "track") {
      this._showTrack(x);
      return;
    }
    if (!state.panel) return;
    const now = performance.now();
    const rise = state.startY - y;
    if (!state.following && rise > FOLLOW) {
      state.following = true;
      this.style.transition = "none";
    }
    state.velocity = (state.lastY - y) / Math.max(1, now - state.lastT);
    state.lastY = y;
    state.lastT = now;
    if (state.following) this.style.transform = "translateY(" + String(-Math.max(0, rise)) + "px)";
  }

  /** @param {DragEnd} gesture */
  onDragEnd({ x, y, dx, dy, cancelled }) {
    const state = this._gesture;
    this._gesture = null;
    if (state === null) return;
    if (state.kind === "track") {
      if (!cancelled && state.track !== null && state.trackKind !== null) this._commitTrack(state.trackKind, levelAt(state.track, x));
      return;
    }
    if (state.note !== null && !cancelled && Math.abs(dx) >= SWIPE_ROW && Math.abs(dx) > Math.abs(dy)) {
      this._swiped = state.note;
      notifications.dismiss(state.note);
    }
    if (!state.panel) return;
    const rise = cancelled ? 0 : state.startY - y;
    this.style.transition = "";
    this.style.transform = "";
    if (!state.following) return;
    this._dragged = true;
    if (!cancelled && (rise > (this.offsetHeight || innerHeight) * CLOSE_SHARE || state.velocity > CLOSE_FLICK)) quick.close();
  }

  /** @param {number} x */
  _showTrack(x) {
    const state = this._gesture;
    if (state === null || state.track === null || state.fill === null) return;
    state.fill.style.width = levelAt(state.track, x) + "%";
  }

  /**
   * @param {string} kind
   * @param {number} level
   */
  _commitTrack(kind, level) {
    if (kind === "volume") void quick.setVolume(level);
    else void quick.setBrightness(level);
  }

  /**
   * @param {KeyboardEvent} event
   * @param {string} kind
   * @param {number} level
   */
  _trackKey(event, kind, level) {
    const step = event.key === "ArrowLeft" || event.key === "ArrowDown" ? -5 : event.key === "ArrowRight" || event.key === "ArrowUp" ? 5 : 0;
    let next = null;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = 100;
    else if (step !== 0) next = Math.max(0, Math.min(100, level + step));
    if (next === null) return;
    event.preventDefault();
    this._commitTrack(kind, next);
  }

  updated() {
    const notes = this.querySelector(".qs-notes");
    if (notes instanceof HTMLElement) notes.classList.toggle("scrolls", notes.scrollHeight > notes.clientHeight + 1);
  }

  /** @param {Notice} item */
  note(item) {
    const record = item.record;
    const known = record === null && APP_IDS.has(item.app);
    return html`
      <div class="qs-message" role="button" tabindex="0" data-notice=${item.id}
        @click=${() => {
          if (this._swiped === item.id) {
            this._swiped = null;
            return;
          }
          quick.close();
          notifications.open(item);
        }}>
        ${record !== null
          ? html`<carlos-app-mark class="app-icon" .app=${record}></carlos-app-mark>`
          : html`<span class=${"app-icon" + (known ? " " + item.app : "")} style=${known ? "" : "background:var(--text-muted)"}><lc-icon name=${"os-" + (known ? "app-" + item.app : item.app)}></lc-icon></span>`}
        <div class="qs-message-body">
          <div class="qs-message-title">${item.title}</div><div class="qs-message-text">${item.text}</div>
          ${item.actions.length === 0 ? nothing : html`<div class="notification-actions">${item.actions.map((action) => html`
            <button type="button" class=${"notification-action" + (action.primary ? " primary" : "")} @click=${(/** @type {Event} */ e) => { e.stopPropagation(); notifications.act(item, action); }}>${action.label}</button>`)}</div>`}
        </div>
      </div>`;
  }

  /** @param {Event} event */
  _onControl(event) {
    return event.target instanceof Element && event.target.closest(".qs-tile, .qs-slider, .qs-track, .qs-notifications") !== null;
  }

  render() {
    if (!quick.visible.value) return nothing;
    const now = clock.now.value;
    const date = WEEKDAYS[now.getDay()] + " " + now.getDate() + " " + MONTHS[now.getMonth()];
    const battery = quick.battery.value;
    const volume = quick.volume.value;
    const brightness = quick.brightness.value;
    const wifi = quick.wifi.value;
    const items = notifications.items.value;
    return html`
      <div class="qs-body"
        @click=${(/** @type {Event} */ e) => {
          if (this._dragged) {
            this._dragged = false;
            return;
          }
          if (!this._onControl(e)) quick.close();
        }}>
        <div class="qs-head"><span class="qs-clock">${pad(now.getHours()) + ":" + pad(now.getMinutes())}</span><span class="qs-when">${battery.length > 0 ? date + " · " + battery : date}</span></div>
        <div class="qs-grid">
          ${tile("wifi", wifi.connected === true ? "Connected" : "Wi-Fi", wifi.on, () => void quick.toggleWifi(), !wifi.present)}
          ${tile("mobile", "Mobile data", quick.mobile.value.on, () => void quick.toggleMobile(), !quick.mobile.value.present)}
          ${tile("plane", "Airplane mode", quick.airplane.value.on, () => void quick.toggleAirplane(), !quick.airplane.value.present)}
          ${tile("shield", "Blocking", quick.blocking.value, () => void quick.toggleBlocking())}
          ${tile("moon", "Do not disturb", notifications.quiet.value, () => void notifications.setQuiet(!notifications.quiet.value))}
          ${tile("power", "Power", false, () => void quick.power())}
          ${tile("settings", "All settings", false, () => quick.openSettings())}
        </div>
        <div class="qs-sliders">
          ${brightness.present ? html`<div class="qs-slider"><span class="qs-slider-icon"><lc-icon name="os-sun"></lc-icon></span>${track("brightness", brightness.level, (e) => this._trackKey(e, "brightness", brightness.level))}</div>` : nothing}
          ${volume.present ? html`<div class="qs-slider"><button type="button" class=${"qs-slider-icon" + (volume.muted ? " muted" : "")} aria-label=${volume.muted ? "Unmute" : "Mute"} @click=${() => void quick.toggleMute()}><lc-icon name=${"os-" + (volume.muted ? "mute" : "volume")}></lc-icon></button>${track("volume", volume.level, (e) => this._trackKey(e, "volume", volume.level))}</div>` : nothing}
        </div>
        <div class="qs-notifications">
          <div class="qs-notes-head"><div class="qs-eyebrow">Notifications</div>${items.length === 0 ? nothing : html`<button type="button" class="qs-clear" @click=${() => notifications.clear()}>Clear all</button>`}</div>
          <div class="qs-notes">${items.length === 0 ? html`<lc-empty-state description="No notifications"></lc-empty-state>` : items.map((item) => this.note(item))}</div>
        </div>
      </div>
    `;
  }
}

View.register("carlos-quick", QuickView);
