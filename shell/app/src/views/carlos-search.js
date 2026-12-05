import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import apps from "../controllers/apps.js";
import search from "../controllers/search.js";
import store from "../controllers/store.js";
import { appById } from "../lib/apps.js";
import { markOf } from "../lib/mark.js";
import { looksLikeAddress, readTask } from "../lib/search.js";
import { matchApps } from "../lib/store.js";

/** @import { App } from "../../../contract.ts" */
/** @import { AppListEntry } from "../lib/installed.js" */

/**
 * @param {string} icon
 * @param {string} title
 * @param {string} caption
 * @param {() => void} action
 */
const row = (icon, title, caption, action) => html`
  <lc-list-row label=${title} hint=${caption} @select=${action}>
    <span slot="leading" class="kind"><lc-icon name=${"os-" + (icon)}></lc-icon></span>
  </lc-list-row>`;

class SearchView extends View {
  connected() {
    this.classList.add("search-page");
    this.id = "search-page";
  }

  updated() {
    this.hidden = !search.shown.value;
    if (!search.shown.value) return;
    const focus = () => {
      const field = /** @type {HTMLInputElement | null} */ (this.querySelector(".search-field input"));
      if (field === null) return false;
      field.type = "text";
      field.focus();
      return true;
    };
    if (focus()) return;
    requestAnimationFrame(() => {
      if (focus()) return;
      requestAnimationFrame(() => focus());
    });
  }

  /** @param {ReadonlyArray<AppListEntry>} entries */
  cells(entries) {
    return html`<div class="search-apps">${entries.map((entry) => {
      const installed = entry.installed;
      if (installed !== undefined) {
        const icon = markOf(installed);
        return html`<button type="button" class="search-cell" @click=${() => apps.open(installed.id)}>
          <span class="app-icon" style=${"background:" + icon.color + ";color:" + (icon.ink ? "#15171c" : "#fff")}><carlos-app-mark .app=${installed}></carlos-app-mark></span><span>${entry.name}</span>
        </button>`;
      }
      const app = entry.app === undefined ? null : appById(entry.app);
      if (app === null) return nothing;
      return html`<button type="button" class="search-cell" @click=${() => search.launch(app.id)}>
        <span class=${"app-icon " + app.id}><carlos-app-mark .app=${app}></carlos-app-mark></span><span>${app.name}</span>
      </button>`;
    })}</div>`;
  }

  /** @param {App} app @returns {string} */
  _storeCaption(app) {
    const first = app.description.split(/[.:]/)[0]?.trim() ?? "";
    const layout = app.adapter !== null ? "Phone layout" : app.kind === "pwa" ? "Works offline" : "";
    return [first, layout].filter((part) => part.length > 0).join(" · ");
  }

  /** @param {App} app */
  _storeRow(app) {
    const icon = markOf(app);
    return html`<lc-list-row label=${app.name} hint=${this._storeCaption(app)} @select=${() => search.showInStore(app)}>
      <span slot="leading" class="kind store-kind" style=${"background:" + icon.color + ";color:" + (icon.ink ? "#15171c" : "#fff")}><carlos-app-mark .app=${app}></carlos-app-mark></span>
      <span slot="trailing" class="store-btn primary small">Install</span>
    </lc-list-row>`;
  }

  chips() {
    const selected = search.selected.value;
    /**
     * @param {string} label
     * @param {string | null} color
     * @param {string | null} id
     */
    const chip = (label, color, id) => html`
      <button type="button" class=${"search-chip" + (selected === id ? " on" : "")} @click=${() => { search.selected.value = id; }}>
        ${color === null ? nothing : html`<span class="pdot" style=${"background:" + color}></span>`}<span>${label}</span>
      </button>`;
    return html`<div class="search-add-chips">${chip("Inbox", null, null)}${search.projects.value.map((project) => chip(project.name, project.color, project.id))}</div>`;
  }

  results() {
    const query = search.query.value.trim();
    const value = query.toLowerCase();
    const entries = apps.list.value.filter((entry) => value.length === 0 || entry.name.toLowerCase().includes(value));
    if (query.length === 0)
      return html`<div class="search-body">${entries.length === 0 ? nothing : html`<div class="search-eyebrow">All apps</div>${this.cells(entries)}`}<div class="search-results"></div></div>`;
    const parsed = readTask(query);
    const installed = new Set(apps.installed.value.map((entry) => entry.id));
    const catalogue = matchApps(query, store.catalogue.value?.apps ?? []).filter((app) => !installed.has(app.id));
    return html`<div class="search-body"><div class="search-results">
      <div class="search-add">
        <div class="search-eyebrow">Add</div>
        <lc-list-row label=${parsed.title} hint=${parsed.caption} @select=${() => void search.addTask(query)}>
          <span slot="leading" class="kind"><lc-icon name="os-plus"></lc-icon></span>
        </lc-list-row>
        ${this.chips()}
      </div>
      ${entries.length === 0 ? nothing : html`<div class="search-eyebrow">Apps</div>${this.cells(entries)}`}
      ${catalogue.length === 0 ? nothing : html`<div class="search-eyebrow">From the store</div>${catalogue.map((app) => this._storeRow(app))}`}
      ${looksLikeAddress(query) ? html`<div class="search-eyebrow">Go to</div>${row("globe", query, "Open in a browser", () => search.go(query))}` : nothing}
      <div class="search-eyebrow">Search the web</div>${row("search", query, "Search the web", () => search.go(query))}
    </div></div>`;
  }

  render() {
    if (!search.shown.value) return nothing;
    return html`
      <lc-search class="search-field" .query=${search.query.value} placeholder="Search" aria-label="Search" spellcheck="false"
        @search-input=${(/** @type {CustomEvent<string>} */ e) => { search.query.value = e.detail; }}
        @keydown=${(/** @type {KeyboardEvent} */ e) => { if (e.key === "Enter") { e.preventDefault(); search.go(search.query.value); } }}></lc-search>
      ${this.results()}
    `;
  }
}

View.register("carlos-search", SearchView);
