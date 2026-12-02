import View from "@lightstart/light";
import backdrop from "../controllers/backdrop.js";
import { element, html, key, nothing } from "@lightstart/light/html";
import start from "../controllers/start.js";
import apps from "../controllers/apps.js";
import { appMark } from "../lib/installed.js";

/** @import { HomeTile } from "../lib/home.js" */
/** @import { CatalogEntry } from "../lib/catalog.js" */
/** @import { Installed } from "../../../contract.ts" */

/** @typedef {{ name: string, app?: string, installed?: Installed, site?: CatalogEntry }} ListEntry */

/** @param {Event} event */
const keepFocus = (event) => event.preventDefault();

class StartView extends View {
  /** @type {{ x: number, y: number } | null} */
  _drag = null;
  /** @param {PointerEvent} event */
  _down(event) {
    this._drag = { x: event.clientX, y: event.clientY };
  }

  /** @param {PointerEvent} event */
  _up(event) {
    const drag = this._drag;
    this._drag = null;
    if (drag === null) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) <= Math.abs(dy)) return;
    if (dx < 0) start.showList();
    else start.showTiles();
  }

  /**
   * @param {HomeTile} entry
   * @param {number} index
   */
  tile(entry, index) {
    return key(index, element("carlos-tile-" + entry.kind, {
      ".entry": entry,
      "data-cols": String(entry.cols),
      "data-steps": String(entry.steps),
      "data-priority": String(entry.priority),
    }));
  }

  /** @param {ListEntry} entry */
  mark(entry) {
    if (entry.installed === undefined) return html`<span class=${"app-icon " + (entry.app ?? "")}><lc-icon name=${"os-" + (entry.app !== undefined ? "app-" + entry.app : "globe")}></lc-icon></span>`;
    const mark = appMark(entry.installed);
    return html`<span class="app-icon" style=${"background:" + (mark.colour.length > 0 ? mark.colour : "var(--steel)") + ";color:" + (mark.ink ? "#15171c" : "#fff")}>
      ${mark.url.length > 0 ? html`<img src=${mark.url} alt="" />` : mark.text}
    </span>`;
  }

  list() {
    let last = "";
    return start.listEntries().map((entry) => {
      const letter = entry.name.charAt(0).toUpperCase();
      const heading = letter === last ? nothing : html`<div class="letter">${letter}</div>`;
      last = letter;
      const open = () => {
        start.showTiles();
        if (entry.app !== undefined) start.launch(entry.app);
        else if (entry.installed !== undefined) void apps.open(entry.installed.id);
        else if (entry.site?.url !== undefined) void start.openUrl(entry.site.url);
      };
      return html`${heading}<button type="button" class=${"app" + (entry.site !== undefined ? " site-app" : "")} @click=${open}>
        ${this.mark(entry)}<span>${entry.name}</span>
      </button>`;
    });
  }

  dock() {
    const missed = start.missedCalls.value;
    return html`
      <div class="dock4" slot="dock">
        <button type="button" class="sq" data-role="door" style="--mark:#8fdc4a" aria-label=${missed > 0 ? "Phone, " + missed + " missed call" + (missed === 1 ? "" : "s") : "Phone"} @click=${() => start.launch("phone")}>
          <lc-icon name="os-phone"></lc-icon>${missed > 0 ? html`<span class="n">${missed}</span>` : nothing}
        </button>
        <label class="field" @pointerdown=${(/** @type {Event} */ e) => { keepFocus(e); void start.search(); }}>
          <lc-icon name="os-search"></lc-icon><input type="text" placeholder="Search or ask" autocomplete="off" spellcheck="false" readonly />
        </label>
        <button type="button" class="sq" data-role="door" style="--mark:#ff9a4d" aria-label="Camera" @click=${() => start.launch("camera")}><lc-icon name="os-camera"></lc-icon></button>
      </div>
    `;
  }

  /** @param {CustomEvent<{ unit: number, step: number, out: number }>} event */
  _layout(event) {
    const { unit, step, out } = event.detail;
    start.grid.value = { unit, step, out };
  }

  render() {
    return html`
      <div class="start-pages" @pointerdown=${(/** @type {PointerEvent} */ e) => this._down(e)} @pointerup=${(/** @type {PointerEvent} */ e) => this._up(e)} @pointercancel=${() => { this._drag = null; }}>
        <div class="start-page start-page-list"><div class="list"><div class="head">All apps</div>${this.list()}</div></div>
        <div class="start-page start-page-tiles">
          <lc-tile-grid class="home-grid" fit columns="4" gap="6" @grid-layout=${(/** @type {CustomEvent<{ unit: number, step: number, out: number }>} */ e) => this._layout(e)}>
            ${start.tiles.value.map((entry, index) => this.tile(entry, index))}
            ${this.dock()}
          </lc-tile-grid>
        </div>
      </div>
    `;
  }

  connected() {
    this.classList.add("menu", "metro");
    this.$own(backdrop.watch(this));
  }

  updated() {
    this.classList.toggle("list-shown", start.listShown.value);
  }
}

View.register("carlos-start", StartView);
