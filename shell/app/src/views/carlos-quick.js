import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import { effect } from "@lightstart/light/signals";
import clock from "../controllers/clock.js";
import notifications from "../controllers/notifications.js";
import quick from "../controllers/quick.js";
import { markOf } from "../lib/mark.js";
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
 * A track the finger drags across: the level follows it and is committed on release.
 * @param {number} level
 * @param {(level: number) => void} commit
 */
const track = (level, commit) => {
  /** @param {PointerEvent} event */
  const at = (event) => {
    const rect = /** @type {HTMLElement} */ (event.currentTarget).getBoundingClientRect();
    return Math.max(0, Math.min(100, Math.round(rect.width > 0 ? ((event.clientX - rect.left) / rect.width) * 100 : 0)));
  };
  /** @param {PointerEvent} event @param {number} value */
  const show = (event, value) => {
    const fill = /** @type {HTMLElement} */ (event.currentTarget).querySelector(".qs-fill");
    if (fill instanceof HTMLElement) fill.style.width = value + "%";
  };
  let dragging = false;
  return html`
    <div class="qs-track" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${String(level)}
      @pointerdown=${(/** @type {PointerEvent} */ e) => { dragging = true; /** @type {HTMLElement} */ (e.currentTarget).setPointerCapture(e.pointerId); show(e, at(e)); e.preventDefault(); }}
      @pointermove=${(/** @type {PointerEvent} */ e) => { if (dragging) show(e, at(e)); }}
      @pointerup=${(/** @type {PointerEvent} */ e) => { if (!dragging) return; dragging = false; commit(at(e)); }}
      @pointercancel=${() => { dragging = false; }}
      @keydown=${(/** @type {KeyboardEvent} */ e) => {
        const step = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -5 : e.key === "ArrowRight" || e.key === "ArrowUp" ? 5 : 0;
        if (e.key === "Home") commit(0);
        else if (e.key === "End") commit(100);
        else if (step !== 0) commit(Math.max(0, Math.min(100, level + step)));
        else return;
        e.preventDefault();
      }}>
      <div class="qs-track-line"><i class="qs-fill" style=${"width:" + level + "%"}></i></div>
    </div>`;
};

const CLOSE_SHARE = 0.2;
const CLOSE_FLICK = 0.5;
const FOLLOW = 8;

class QuickView extends View {
  /** @type {{ id: number, y: number, lastY: number, lastT: number, velocity: number, following: boolean } | null} */
  _drag = null;
  _dragged = false;

  connected() {
    this.classList.add("quicksettings");
    this.id = "quicksettings";
    /** @param {KeyboardEvent} event */
    const escape = (event) => {
      if (quick.shown.value && event.key === "Escape") {
        event.preventDefault();
        quick.close();
      }
    };
    document.addEventListener("keydown", escape);
    this.$own(() => document.removeEventListener("keydown", escape));
    const follow = effect(() => {
      const pulled = quick.pulled.value;
      const shown = quick.shown.value;
      this.hidden = !shown && pulled === null;
      this.classList.toggle("open", shown);
      this.style.transition = pulled === null ? "" : "none";
      this.style.transform = pulled === null ? "" : "translateY(" + String(Math.min(0, pulled - (this.offsetHeight || innerHeight))) + "px)";
    });
    this.$own(() => follow.dispose());
    this.addEventListener("pointerdown", (event) => this._down(event));
    this.addEventListener("pointermove", (event) => this._move(event));
    this.addEventListener("pointerup", (event) => this._up(event));
    this.addEventListener("pointercancel", (event) => this._up(event));
  }

  /** @param {PointerEvent} event */
  _down(event) {
    this._dragged = false;
    if (!quick.shown.value || this._onSlider(event) || this._inNotes(event)) return;
    this._drag = { id: event.pointerId, y: event.clientY, lastY: event.clientY, lastT: event.timeStamp, velocity: 0, following: false };
  }

  /** @param {PointerEvent} event */
  _move(event) {
    const drag = this._drag;
    if (drag === null || event.pointerId !== drag.id) return;
    const rise = drag.y - event.clientY;
    if (!drag.following && rise > FOLLOW) {
      drag.following = true;
      this.setPointerCapture(event.pointerId);
      this.style.transition = "none";
    }
    drag.velocity = (drag.lastY - event.clientY) / Math.max(1, event.timeStamp - drag.lastT);
    drag.lastY = event.clientY;
    drag.lastT = event.timeStamp;
    if (drag.following) this.style.transform = "translateY(" + String(-Math.max(0, rise)) + "px)";
  }

  /** @param {PointerEvent} event */
  _up(event) {
    const drag = this._drag;
    if (drag === null || event.pointerId !== drag.id) return;
    this._drag = null;
    if (!drag.following) return;
    this._dragged = true;
    const rise = event.type === "pointerup" ? drag.y - event.clientY : 0;
    this.style.transition = "";
    this.style.transform = "";
    if (rise > (this.offsetHeight || innerHeight) * CLOSE_SHARE || (event.type === "pointerup" && drag.velocity > CLOSE_FLICK)) quick.close();
  }

  /** @param {Event} event */
  _onSlider(event) {
    return event.target instanceof Element && event.target.closest(".qs-slider, .qs-track") !== null;
  }

  /** @param {Event} event */
  _inNotes(event) {
    return event.target instanceof Element && event.target.closest(".qs-notes.scrolls") !== null;
  }

  updated() {
    const notes = this.querySelector(".qs-notes");
    if (notes instanceof HTMLElement) notes.classList.toggle("scrolls", notes.scrollHeight > notes.clientHeight + 1);
  }

  /** @param {Notice} item */
  note(item) {
    /** @type {{ x: number, y: number } | null} */
    let start = null;
    let swiped = false;
    const record = item.record;
    const mark = record === null ? null : markOf(record);
    const known = record === null && APP_IDS.has(item.app);
    return html`
      <div class="qs-message" role="button" tabindex="0"
        @pointerdown=${(/** @type {PointerEvent} */ e) => { start = { x: e.clientX, y: e.clientY }; swiped = false; }}
        @pointerup=${(/** @type {PointerEvent} */ e) => {
          if (start === null) return;
          const dx = e.clientX - start.x;
          const dy = e.clientY - start.y;
          start = null;
          if (Math.abs(dx) >= SWIPE_ROW && Math.abs(dx) > Math.abs(dy)) { swiped = true; notifications.dismiss(item.id); }
        }}
        @click=${() => { if (swiped) { swiped = false; return; } quick.close(); notifications.open(item); }}>
        <span class=${"app-icon" + (known ? " " + item.app : "")} style=${mark !== null ? "background:" + mark.color + ";color:" + (mark.ink ? "#15171c" : "#fff") : known ? "" : "background:var(--text-muted)"}>
          ${record !== null ? html`<carlos-app-mark .app=${record}></carlos-app-mark>` : html`<lc-icon name=${"os-" + (known ? "app-" + item.app : item.app)}></lc-icon>`}
        </span>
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
          ${brightness.present ? html`<div class="qs-slider"><span class="qs-slider-icon"><lc-icon name="os-sun"></lc-icon></span>${track(brightness.level, (level) => void quick.setBrightness(level))}</div>` : nothing}
          ${volume.present ? html`<div class="qs-slider"><button type="button" class=${"qs-slider-icon" + (volume.muted ? " muted" : "")} aria-label=${volume.muted ? "Unmute" : "Mute"} @click=${() => void quick.toggleMute()}><lc-icon name=${"os-" + (volume.muted ? "mute" : "volume")}></lc-icon></button>${track(volume.level, (level) => void quick.setVolume(level))}</div>` : nothing}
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
