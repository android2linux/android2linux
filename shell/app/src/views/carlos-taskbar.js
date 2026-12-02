import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import browser from "../controllers/browser.js";
import clock from "../controllers/clock.js";
import desktop from "../controllers/desktop.js";
import taskbar from "../controllers/taskbar.js";
import windows from "../controllers/windows.js";
import apps from "../controllers/apps.js";
import { APPS } from "../lib/apps.js";
import { appMark } from "../lib/installed.js";
import { clockParts } from "../lib/desktop.js";

/** @param {Event} event */
const inputValue = (event) => (event.target instanceof HTMLInputElement ? event.target.value : "");

class TaskbarView extends View {
  connected() {
    this.classList.add("taskbar");
    if (this.id.length === 0) this.id = "taskbar";
  }

  /** @param {import("../lib/apps.js").AppEntry} app */
  slotButton(app) {
    const open = windows.list.value.some((win) => win.id === app.id);
    const active = open && windows.focused.value === app.id && !windows.list.value.some((win) => win.id === app.id && win.minimized);
    return html`
      <button type="button" class=${"slot" + (open ? " run" : "") + (active ? " on" : "")} data-app=${app.id} aria-label=${app.name} title=${app.name}
        @click=${() => {
          if (!open) windows.open(app.id);
          else if (active) windows.minimize(app.id);
          else windows.focus(app.id);
        }}>
        <span class=${"app-icon " + app.icon}><lc-icon name=${"os-app-" + app.icon}></lc-icon></span>
      </button>
    `;
  }

  /** @param {import("../../../contract.ts").Installed} record */
  installedSlot(record) {
    const id = apps.windowId(record.id);
    const open = windows.list.value.some((win) => win.id === id);
    const active = open && windows.focused.value === id && !windows.list.value.some((win) => win.id === id && win.minimized);
    const mark = appMark(record);
    return html`
      <button type="button" class=${"slot" + (open ? " run" : "") + (active ? " on" : "")} data-app=${id} aria-label=${record.name} title=${record.name}
        @click=${() => {
          if (!open) void apps.open(record.id);
          else if (active) windows.minimize(id);
          else windows.focus(id);
        }}>
        <span class="app-icon" style=${"background:" + (mark.colour.length > 0 ? mark.colour : "var(--steel)") + ";color:" + (mark.ink ? "#15171c" : "#fff")}>
          ${mark.url.length > 0 ? html`<img src=${mark.url} alt="" />` : mark.text}
        </span>
      </button>
    `;
  }

  render() {
    const now = clock.now.value;
    const when = clockParts(now);
    const blocked = browser.activeTab()?.blocked ?? 0;
    return html`
      <button type="button" class=${"start" + (desktop.shown.value ? " on" : "")} aria-label="Start" data-start="true"
        @click=${(/** @type {Event} */ event) => { event.stopPropagation(); desktop.toggle(); }}>
        <lc-icon name="os-grid"></lc-icon>
      </button>
      <label class="search">
        <lc-icon name="os-search"></lc-icon>
        <input type="text" spellcheck="false" autocomplete="off" placeholder="Search apps and the web" aria-label="Search apps and the web"
          @input=${(/** @type {Event} */ event) => taskbar.setFilter(inputValue(event))}
          @keydown=${(/** @type {KeyboardEvent} */ event) => {
            if (event.key === "Escape") {
              taskbar.escape();
              if (event.currentTarget instanceof HTMLInputElement) event.currentTarget.blur();
              return;
            }
            if (event.key !== "Enter") return;
            const input = event.currentTarget;
            if (!(input instanceof HTMLInputElement)) return;
            taskbar.submit(input.value);
            input.value = "";
          }} />
      </label>
      ${APPS.map((app) => this.slotButton(app))}
      ${apps.installed.value.filter((record) => windows.list.value.some((win) => win.id === apps.windowId(record.id))).map((record) => this.installedSlot(record))}
      <span class="spacer"></span>
      <div class="tray">
        <span class="blocked" title="Blocked requests in the active tab" ?hidden=${blocked === 0}>
          <lc-icon name="os-shield"></lc-icon><span>${blocked}</span>
        </span>
        <div class="clock">
          <div class="clock-time">${when.time}</div>
          <div class="clock-date">${when.date}</div>
        </div>
      </div>
    `;
  }
}

View.register("carlos-taskbar", TaskbarView);
