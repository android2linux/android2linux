import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import { withPointerDrag } from "@lightstart/components/mixins/pointer-drag.js";
import clock from "../controllers/clock.js";
import device from "../controllers/device.js";
import notifications from "../controllers/notifications.js";
import quick from "../controllers/quick.js";
import { clockText } from "../lib/time.js";

const StatusBarBase = View.createClass("carlos-statusbar", { mixins: [withPointerDrag({})] });

class StatusBar extends StatusBarBase {
  static $trackRender = true;
  static $methodHooks = true;

  /** @type {{ following: boolean } | null} */
  _pull = null;
  /** @type {{ y: number, at: number, velocity: number } | null} */
  _last = null;

  /** @param {{ y: number }} start */
  onDragStart({ y }) {
    this._pull = { following: false };
    this._last = { y, at: performance.now(), velocity: 0 };
  }

  /** @param {{ dy: number, y: number }} move */
  onDragMove({ dy, y }) {
    const pull = this._pull;
    if (pull === null) return;
    if (!pull.following && dy > 8 && quick.pullBegin()) pull.following = true;
    if (pull.following) quick.pullMove(dy);
    const last = this._last;
    const now = performance.now();
    this._last = { y, at: now, velocity: last === null ? 0 : (y - last.y) / Math.max(1, now - last.at) };
  }

  /** @param {{ dx: number, dy: number, cancelled: boolean }} end */
  onDragEnd({ dx, dy, cancelled }) {
    const pull = this._pull;
    const velocity = this._last?.velocity ?? 0;
    this._pull = null;
    this._last = null;
    if (pull === null) return;
    if (pull.following) {
      const panel = document.getElementById("quicksettings");
      quick.pullEnd(cancelled ? 0 : dy, cancelled ? 0 : velocity, panel?.offsetHeight || innerHeight);
      return;
    }
    const tap = Math.abs(dy) < 8 && Math.abs(dx) < 8;
    if (!cancelled && (dy >= 24 || tap)) quick.open();
  }

  render() {
    const battery = device.battery.value;
    const cell = device.cell.value;
    return html`
      <span class="time">${clockText(clock.now.value)}</span>
      <span class="statusbar-state">
        ${notifications.quiet.value ? html`<span class="quiet" aria-label="Do not disturb"><lc-icon name="os-moon"></lc-icon></span>` : nothing}
        ${cell === null ? nothing : html`<span class=${"signal" + (cell.data ? "" : " data-off")}>
          <span class="bars">${[0, 1, 2, 3].map((i) => html`<i class=${i < cell.bars ? "on" : ""}></i>`)}</span>
          <span class="tech">${cell.tech}</span>
        </span>`}
        ${device.wifi.value ? html`<span class="wifi"><lc-icon name="os-wifi"></lc-icon></span>` : nothing}
        ${battery === null ? nothing : html`<span class=${"battery" + (battery.charging ? " charging" : "") + (battery.low ? " low" : "")}>
          <span class="level">${battery.level}%</span>
          <span class="gauge"><i style=${"width:" + battery.level + "%"}></i></span>
        </span>`}
      </span>
    `;
  }
}

View.register("carlos-statusbar", StatusBar);
