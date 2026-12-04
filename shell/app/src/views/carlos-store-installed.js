import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import apps from "../controllers/apps.js";
import search from "../controllers/search.js";
import store from "../controllers/store.js";
import { gotText } from "../lib/store.js";
import { markOf } from "../lib/mark.js";

/** @import { Installed } from "../../../contract.ts" */

class StoreInstalled extends View {
  /** @param {Installed} entry */
  _row(entry) {
    const icon = markOf(entry);
    return html`<lc-list-row static class="store-rowitem" data-app-id=${entry.id} label=${entry.name} hint=${gotText(entry)} role="button" tabindex="0"
      @click=${() => apps.open(entry.id)}
      @keydown=${(/** @type {KeyboardEvent} */ event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        apps.open(entry.id);
      }}
      @contextmenu=${(/** @type {Event} */ event) => {
        event.preventDefault();
        store.openMenu(entry.id);
      }}>
      <span slot="leading" class="store-kind" style=${"background:" + icon.color + ";color:" + (icon.ink ? "#15171c" : "#fff")}>
        <carlos-app-mark .app=${entry}></carlos-app-mark>
      </span>
      <button slot="trailing" type="button" class="store-more" aria-label=${"More for " + entry.name} @click=${(/** @type {Event} */ event) => {
        event.stopPropagation();
        store.openMenu(entry.id);
      }}><lc-icon name="os-more" size="20"></lc-icon></button>
    </lc-list-row>`;
  }

  /** @param {Installed} entry */
  _menu(entry) {
    return html`<div class="store-menu-scrim" @click=${() => store.closeMenu()}></div>
      <div class="store-menu" role="menu" aria-label=${entry.name}>
        <button type="button" role="menuitem" @click=${() => store.openInstalled(entry.id)}>Open</button>
        <button type="button" role="menuitem" @click=${() => void store.toggleNotifications(entry)}>Notifications ${entry.notifications ? "off" : "on"}</button>
        <button type="button" role="menuitem" class="danger" @click=${() => void store.uninstall(entry.id)}>Remove</button>
      </div>`;
  }

  commandItems() {
    return [
      { id: "add-site", icon: "os-plus", short: "add a site", long: "add a site" },
      { id: "search", icon: "os-search", short: "search", long: "search" },
    ];
  }

  /** @param {CustomEvent<{ id: string }>} event */
  command(event) {
    if (event.detail.id === "add-site") store.openAddSite();
    else if (event.detail.id === "search") search.open();
  }

  render() {
    const installed = apps.installed.value;
    const menu = store.menu.value;
    return html`<div class="store-page store-installed">
      ${installed.length === 0
        ? html`<lc-empty-state description="Nothing installed yet. Add a site, or pick one in the catalogue."></lc-empty-state>`
        : html`<div class="store-rows">${installed.map((entry) => this._row(entry))}</div>`}
      <carlos-command-bar .items=${this.commandItems()} @command=${(/** @type {CustomEvent<{ id: string }>} */ event) => this.command(event)}></carlos-command-bar>
      ${menu === null ? nothing : this._menu(menu)}
    </div>`;
  }
}

View.register("carlos-store-installed", StoreInstalled);
