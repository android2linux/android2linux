import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import { withSwipeThreshold } from "@lightstart/components/mixins/swipe-threshold.js";
import notifications from "../controllers/notifications.js";

const APP_IDS = new Set(["browser", "files", "music", "terminal", "notes", "settings", "photos", "tasks"]);
const SWIPE_DISMISS = 24;

const NotificationBase = View.createClass("carlos-notification", {
  mixins: [withSwipeThreshold({ axis: "y", threshold: SWIPE_DISMISS, ratio: 0 })],
});

class NotificationBanner extends NotificationBase {
  static $trackRender = true;
  static $methodHooks = true;

  _swiped = false;
  _shown = "";

  updated() {
    const notice = notifications.banner.value;
    const banner = this.querySelector(".notification-banner");
    if (notice === null || banner === null || this._shown === notice.id) return;
    this._shown = notice.id;
    this._swiped = false;
    requestAnimationFrame(() => requestAnimationFrame(() => banner.classList.add("open")));
  }

  /** @param {number} direction */
  onSwipe(direction) {
    if (direction >= 0) return;
    const notice = notifications.banner.value;
    if (notice === null) return;
    this._swiped = true;
    notifications.dismiss(notice.id);
  }

  render() {
    const notice = notifications.banner.value;
    if (notice === null) return nothing;
    const record = notice.record;
    const known = record === null && APP_IDS.has(notice.app);
    return html`
      <div class="notification-banner" id="notification-banner" role="status" tabindex="0"
        @click=${() => { if (this._swiped) { this._swiped = false; return; } notifications.open(notice); }}>
        ${record !== null
          ? html`<carlos-app-mark class="app-icon" .app=${record}></carlos-app-mark>`
          : html`<span class=${"app-icon" + (known ? " " + notice.app : "")} style=${known ? "" : "background:var(--text-muted)"}><lc-icon name=${"os-" + (known ? "app-" + notice.app : notice.app)}></lc-icon></span>`}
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
