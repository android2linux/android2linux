import View from "@lightstart/light";
import { element, html, key, nothing } from "@lightstart/light/html";
import system from "../controllers/system.js";
import windows from "../controllers/windows.js";
import { attachBlend } from "../lib/blend.js";
import { attachLaunchMotion } from "../lib/launch-motion.js";
import { attachWindowDrag } from "../lib/window-drag.js";
import { appById, appTag } from "../lib/apps.js";

/** @import { Win } from "../controllers/windows.js" */

class WindowsView extends View {
  /** @type {string | null} */
  _shown = null;
  /** @type {ReturnType<typeof attachLaunchMotion> | null} */
  _motion = null;
  /** @type {ReturnType<typeof attachBlend> | null} */
  _blend = null;
  /** The drag and resize wired to each window's frame, by app id. @type {Map<string, () => void>} */
  _drags = new Map();

  connected() {
    const compact = () => system.size.value === "compact";
    this._motion = attachLaunchMotion({ startElement: () => document.getElementById("start-menu"), compact });
    /** @param {string} id */
    const frameOf = (id) => /** @type {HTMLElement | null} */ (this.querySelector(`.fwin[data-app="${id}"]`));
    this._blend = attachBlend({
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
      this._blend?.dispose();
      for (const undo of this._drags.values()) undo();
      this._drags.clear();
      windows.departure = null;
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
    this._blend?.schedule();
    if (front === this._shown) return;
    this._shown = front;
    if (front === null) return;
    const frame = /** @type {HTMLElement | null} */ (this.querySelector(`.fwin[data-app="${front}"]`));
    if (frame !== null) this._motion?.opened(front, frame);
  }

  /** @param {Win} win */
  frame(win) {
    const app = appById(win.id);
    const focused = windows.focused.value === win.id;
    const area = windows.area.value;
    const box = win.maximized ? { x: 0, y: 0, width: area.width, height: area.height } : win;
    const style = `left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px;z-index:${win.z};${win.minimized ? "display:none" : ""}`;
    return html`
      <div class=${"fwin" + (focused ? " focused" : "") + (win.maximized ? " maximized" : "")} data-app=${win.id} style=${style} @pointerdown=${() => windows.focus(win.id)}>
        <header class=${"titlebar" + (app?.titleClass ? " " + app.titleClass : "")} @dblclick=${() => windows.toggleMaximize(win.id)}>
          ${app?.bare === true ? nothing : html`<span class=${"app-icon " + win.id + " small"}><lc-icon name=${"os-" + ("app-" + (app?.icon ?? win.id))}></lc-icon></span><span class="titlebar-title">${win.title}</span>`}
          <div class="titlebar-extra"></div>
          <span class="titlebar-spacer"></span>
          <div class="caption">
            <button type="button" class="cap-btn" aria-label="Minimise" @click=${(/** @type {Event} */ e) => { e.stopPropagation(); windows.minimize(win.id); }}><lc-icon name="os-min"></lc-icon></button>
            <button type="button" class="cap-btn" aria-label=${win.maximized ? "Restore" : "Maximise"} @click=${(/** @type {Event} */ e) => { e.stopPropagation(); windows.toggleMaximize(win.id); }}><lc-icon name=${"os-" + (win.maximized ? "restore" : "max")}></lc-icon></button>
            <button type="button" class="cap-btn close" aria-label="Close" @click=${(/** @type {Event} */ e) => { e.stopPropagation(); windows.close(win.id); }}><lc-icon name="os-x"></lc-icon></button>
          </div>
        </header>
        <div class="win-content">${element(appTag(win.id))}</div>
        <div class="rz rz-r"></div><div class="rz rz-b"></div><div class="rz rz-br"></div>
      </div>
    `;
  }

  render() {
    return html`${windows.list.value.map((win) => key(win.id, this.frame(win)))}`;
  }
}

View.register("carlos-windows", WindowsView);
