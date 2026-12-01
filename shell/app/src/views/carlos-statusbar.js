import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import clock from "../controllers/clock.js";
import device from "../controllers/device.js";
import notifications from "../controllers/notifications.js";
import quick from "../controllers/quick.js";
import { clockText } from "../lib/time.js";

class StatusBar extends View {
  /** @type {{ id: number, x: number, y: number, following: boolean, lastY: number, lastT: number, velocity: number } | null} */
  _drag = null;

  connected() {
    this.addEventListener("pointerdown", (event) => {
      this._drag = { id: event.pointerId, x: event.clientX, y: event.clientY, following: false, lastY: event.clientY, lastT: event.timeStamp, velocity: 0 };
      this.setPointerCapture(event.pointerId);
    });
    this.addEventListener("pointermove", (event) => {
      const drag = this._drag;
      if (drag === null || event.pointerId !== drag.id) return;
      const pulled = event.clientY - drag.y;
      if (!drag.following && pulled > 8 && quick.pullBegin()) drag.following = true;
      if (drag.following) quick.pullMove(pulled);
      drag.velocity = (event.clientY - drag.lastY) / Math.max(1, event.timeStamp - drag.lastT);
      drag.lastY = event.clientY;
      drag.lastT = event.timeStamp;
    });
    /** @param {PointerEvent} event */
    const finish = (event) => {
      const drag = this._drag;
      if (drag === null || event.pointerId !== drag.id) return;
      this._drag = null;
      const pulled = event.clientY - drag.y;
      const cancelled = event.type === "pointercancel";
      if (drag.following) {
        const panel = document.getElementById("quicksettings");
        quick.pullEnd(cancelled ? 0 : pulled, cancelled ? 0 : drag.velocity, panel?.offsetHeight || innerHeight);
        return;
      }
      const tap = Math.abs(pulled) < 8 && Math.abs(event.clientX - drag.x) < 8;
      if (!cancelled && (pulled >= 24 || tap)) quick.open();
    };
    this.addEventListener("pointerup", finish);
    this.addEventListener("pointercancel", finish);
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
