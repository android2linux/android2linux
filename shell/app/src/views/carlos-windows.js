import View from "@lightstart/light";
import { element, html, key, nothing } from "@lightstart/light/html";
import system from "../controllers/system.js";
import windows from "../controllers/windows.js";
import apps from "../controllers/apps.js";
import { attachBars } from "../attach/bars.js";
import { attachLaunchMotion } from "../attach/launch-motion.js";
import { attachWindowDrag } from "../attach/window-drag.js";
import { appById, appTag } from "../lib/apps.js";
import { textOn } from "../lib/installed.js";
import { markOf } from "../lib/mark.js";

/** @import { Win } from "../controllers/windows.js" */

class WindowsView extends View {
  /** @type {string | null} */
  _shown = null;
  /** @type {ReturnType<typeof attachLaunchMotion> | null} */
  _motion = null;
  /** @type {ReturnType<typeof attachBars> | null} */
  _bars = null;
  /** The drag and resize wired to each window's frame, by app id. @type {Map<string, () => void>} */
  _drags = new Map();

  connected() {
    const compact = () => system.size.value === "compact";
    this._motion = attachLaunchMotion({ startElement: () => document.getElementById("start-menu"), compact });
    /** @param {string} id */
    const frameOf = (id) => /** @type {HTMLElement | null} */ (this.querySelector(`.fwin[data-app="${id}"]`));
    this._bars = attachBars({
      root: this,
      content: () => {
        const id = windows.front.value;
        return compact() && id !== null ? /** @type {HTMLElement | null} */ (frameOf(id)?.querySelector(".win-content") ?? null) : null;
      },
    });
    windows.departure = (id, then) => {
      const frame = frameOf(id);
      if (frame === null || this._motion === null) then();
      else this._motion.closing(id, frame, then);
    };
    const area = new ResizeObserver(() => {
      windows.area.value = { width: this.clientWidth, height: this.clientHeight };
    });
    area.observe(this);
    this.$own(() => {
      area.disconnect();
      this._motion?.dispose();
      this._bars?.dispose();
      for (const undo of this._drags.values()) undo();
      this._drags.clear();
      windows.departure = null;
      document.documentElement.style.removeProperty("--carlos-app-color");
      document.documentElement.style.removeProperty("--carlos-app-fg");
    });
  }

  _wireDrags() {
    const live = new Set(windows.list.value.map((win) => win.id));
    for (const [id, undo] of this._drags)
      if (!live.has(id) || this.querySelector(`.fwin[data-app="${id}"]`) === null) {
        undo();
        this._drags.delete(id);
      }
    for (const win of windows.list.value) {
      if (this._drags.has(win.id)) continue;
      const frame = /** @type {HTMLElement | null} */ (this.querySelector(`.fwin[data-app="${win.id}"]`));
      if (frame === null) continue;
      const id = win.id;
      this._drags.set(id, attachWindowDrag(frame, {
        area: () => windows.area.value,
        isMaximized: () => windows.list.value.find((entry) => entry.id === id)?.maximized === true,
        onPlace: (rect) => windows.place(id, rect),
      }));
    }
  }

  updated() {
    this._wireDrags();
    const front = windows.front.value;
    const record = front === null ? null : apps.appOfWindow(front);
    const root = document.documentElement.style;
    if (record !== null) {
      root.setProperty("--carlos-app-color", record.color.length > 0 ? record.color : "var(--color-surface)");
      root.setProperty("--carlos-app-fg", textOn(record.color));
    } else {
      root.removeProperty("--carlos-app-color");
      root.removeProperty("--carlos-app-fg");
    }
    this._bars?.schedule();
    if (front === this._shown) return;
    this._shown = front;
    if (front === null) return;
    const frame = /** @type {HTMLElement | null} */ (this.querySelector(`.fwin[data-app="${front}"]`));
    if (frame !== null) this._motion?.opened(front, frame);
  }

  /** @param {import("../../../contract.ts").Installed} record */
  installedIcon(record) {
    const mark = markOf(record);
    return html`<span class="app-icon small" style=${"background:" + mark.color + ";color:" + (mark.ink ? "#15171c" : "#fff")}>
      <carlos-app-mark .app=${record}></carlos-app-mark>
    </span>`;
  }

  /** @param {Win} win */
  frame(win) {
    const app = appById(win.id);
    const record = apps.appOfWindow(win.id);
    const focused = windows.focused.value === win.id;
    const area = windows.area.value;
    const box = win.maximized ? { x: 0, y: 0, width: area.width, height: area.height } : win;
    const colour = record === null ? "" : record.color.length > 0 ? record.color : "var(--color-surface)";
    const style = `left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px;z-index:${win.z};${win.minimized ? "display:none" : ""}${record === null ? "" : `--carlos-app-color:${colour};--carlos-app-fg:${textOn(record.color)}`}`;
    return html`
      <div class=${"fwin" + (focused ? " focused" : "") + (win.maximized ? " maximized" : "")} data-app=${win.id} style=${style} @pointerdown=${() => windows.focus(win.id)}>
        <header class=${"titlebar" + (app?.titleClass ? " " + app.titleClass : "")} @dblclick=${() => windows.toggleMaximize(win.id)}>
          ${record !== null
            ? html`${this.installedIcon(record)}<span class="titlebar-title">${win.title}</span>`
            : app?.window?.bare === true
              ? nothing
              : app === null
                ? html`<span class=${"app-icon " + win.id + " small"}><lc-icon name=${"os-app-" + win.id}></lc-icon></span><span class="titlebar-title">${win.title}</span>`
                : html`<span class=${"app-icon " + win.id + " small"}><carlos-app-mark .app=${app}></carlos-app-mark></span><span class="titlebar-title">${win.title}</span>`}
          <div class="titlebar-extra"></div>
          <span class="titlebar-spacer"></span>
          <div class="caption">
            <button type="button" class="cap-btn" aria-label="Minimise" @click=${(/** @type {Event} */ e) => { e.stopPropagation(); windows.minimize(win.id); }}><lc-icon name="os-min"></lc-icon></button>
            <button type="button" class="cap-btn" aria-label=${win.maximized ? "Restore" : "Maximise"} @click=${(/** @type {Event} */ e) => { e.stopPropagation(); windows.toggleMaximize(win.id); }}><lc-icon name=${"os-" + (win.maximized ? "restore" : "max")}></lc-icon></button>
            <button type="button" class="cap-btn close" aria-label="Close" @click=${(/** @type {Event} */ e) => { e.stopPropagation(); windows.close(win.id); }}><lc-icon name="os-x"></lc-icon></button>
          </div>
        </header>
        <div class="win-content">${record !== null ? element("carlos-app-site") : element(appTag(win.id))}</div>
        <div class="rz rz-r"></div><div class="rz rz-b"></div><div class="rz rz-br"></div>
      </div>
    `;
  }

  render() {
    return html`${windows.list.value.map((win) => key(win.id, this.frame(win)))}`;
  }
}

View.register("carlos-windows", WindowsView);
