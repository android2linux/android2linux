import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import notifications from "../controllers/notifications.js";
import { markOf } from "../lib/mark.js";

const APP_IDS = new Set(["browser", "files", "music", "terminal", "notes", "settings", "photos", "tasks"]);
const SWIPE_DISMISS = 24;

class NotificationBanner extends View {
  /** @type {number | null} */
  _startY = null;
  _swiped = false;
  _shown = "";

  updated() {
    const notice = notifications.banner.value;
    const banner = this.querySelector(".notification-banner");
    if (notice === null || banner === null || this._shown === notice.id) return;
    this._shown = notice.id;
    requestAnimationFrame(() => requestAnimationFrame(() => banner.classList.add("open")));
  }

  render() {
    const notice = notifications.banner.value;
    if (notice === null) return nothing;
    const record = notice.record;
    const mark = record === null ? null : markOf(record);
    const known = record === null && APP_IDS.has(notice.app);
    return html`
      <div class="notification-banner" id="notification-banner" role="status" tabindex="0"
        @pointerdown=${(/** @type {PointerEvent} */ e) => { this._startY = e.clientY; this._swiped = false; }}
        @pointerup=${(/** @type {PointerEvent} */ e) => {
          if (this._startY === null) return;
          const rise = this._startY - e.clientY;
          this._startY = null;
          if (rise >= SWIPE_DISMISS) { this._swiped = true; notifications.dismiss(notice.id); }
        }}
        @pointercancel=${() => { this._startY = null; }}
        @click=${() => { if (this._swiped) { this._swiped = false; return; } notifications.open(notice); }}>
        <span class=${"app-icon" + (known ? " " + notice.app : "")} style=${mark !== null ? "background:" + mark.color + ";color:" + (mark.ink ? "#15171c" : "#fff") : known ? "" : "background:var(--text-muted)"}>
          ${record !== null ? html`<carlos-app-mark .app=${record}></carlos-app-mark>` : html`<lc-icon name=${"os-" + (known ? "app-" + notice.app : notice.app)}></lc-icon>`}
        </span>
        <div class="notification-body">
          <div class="notification-app">${notice.appName.length > 0 ? notice.appName : notice.app}</div>
          <div class="notification-title">${notice.title}</div>
          ${notice.text.length > 0 ? html`<div class="notification-text">${notice.text}</div>` : nothing}
          ${notice.actions.length === 0 ? nothing : html`<div class="notification-actions">${notice.actions.map((action) => html`
            <button type="button" class=${"notification-action" + (action.primary ? " primary" : "")} @click=${(/** @type {Event} */ e) => { e.stopPropagation(); notifications.act(notice, action); }}>${action.label}</button>`)}</div>`}
        </div>
      </div>
    `;
  }
}

View.register("carlos-notification", NotificationBanner);
