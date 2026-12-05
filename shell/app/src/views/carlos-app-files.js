import View from "@lightstart/light";
import { html, key, nothing } from "@lightstart/light/html";
import files from "../controllers/files.js";
import system from "../controllers/system.js";
import { PLACE_ICONS, SORT_CHOICES, dateText, formatBytes, gigabytes, kindOf } from "../lib/files.js";

/** @import { Entry } from "../../../contract.ts" */

/**
 * @param {Event} event
 * @returns {string}
 */
const inputValue = (event) => (event.target instanceof HTMLInputElement ? event.target.value : "");

class FilesApp extends View {
  /** @type {ReturnType<typeof setTimeout> | null} */
  _pressTimer = null;
  _pressX = 0;
  _pressY = 0;
  _suppressClick = false;

  connected() {
    void files.open();
    const onKey = (/** @type {KeyboardEvent} */ event) => {
      const prompt = files.prompt.value;
      if (prompt === null) return;
      if (event.key === "Escape") {
        event.preventDefault();
        files.finishPrompt(null);
      } else if (event.key === "Enter") {
        event.preventDefault();
        files.finishPrompt(prompt.value === undefined ? true : prompt.value);
      }
    };
    document.addEventListener("keydown", onKey, true);
    this.$own(() => document.removeEventListener("keydown", onKey, true));
    return null;
  }

  disconnected() {
    this.pressStop();
    files.close();
    return null;
  }

  updated() {
    const field = /** @type {HTMLInputElement | null} */ (this.$(".files-search-field input"));
    if (field !== null) field.type = "text";
  }

  /**
   * @param {Entry} entry
   * @param {PointerEvent} event
   */
  pressStart(entry, event) {
    if (files.selectMode.value || !event.isPrimary || event.button !== 0) return;
    if (system.size.value !== "compact") return;
    this._suppressClick = false;
    this._pressX = event.clientX;
    this._pressY = event.clientY;
    this.pressStop();
    this._pressTimer = setTimeout(() => {
      this._pressTimer = null;
      this._suppressClick = true;
      files.enterSelection(entry);
    }, 500);
  }

  /** @param {PointerEvent} event */
  pressMove(event) {
    if (this._pressTimer === null) return;
    if (Math.abs(event.clientX - this._pressX) > 8 || Math.abs(event.clientY - this._pressY) > 8) this.pressStop();
  }

  pressStop() {
    if (this._pressTimer !== null) {
      clearTimeout(this._pressTimer);
      this._pressTimer = null;
    }
  }

  /** @param {Entry} entry */
  rowClick(entry) {
    if (this._suppressClick) {
      this._suppressClick = false;
      return;
    }
    files.clickEntry(entry);
  }

  /** @param {Entry} entry */
  rowSub(entry) {
    const details = [entry.type || (entry.kind === "folder" ? "Folder" : "File")];
    if (entry.kind !== "folder") details.push(formatBytes(entry.size));
    const when = dateText(entry.modified);
    if (when.length > 0) details.push(when);
    return details.join(" \u00b7 ");
  }

  /** @param {Entry} entry */
  row(entry) {
    const selectedNow = files.selectMode.value ? files.selection.value.includes(entry) : files.selected.value === entry;
    const [iconName, color] = kindOf(entry);
    const type = entry.type || (entry.kind === "folder" ? "Folder" : "File");
    return html`
      <div
        class=${"row" + (selectedNow ? " on" : "")}
        tabindex="0"
        @click=${() => this.rowClick(entry)}
        @dblclick=${() => files.openEntry(entry)}
        @keydown=${(/** @type {KeyboardEvent} */ event) => { if (event.key === "Enter") files.enterEntry(entry); }}
        @pointerdown=${(/** @type {PointerEvent} */ event) => this.pressStart(entry, event)}
        @pointermove=${(/** @type {PointerEvent} */ event) => this.pressMove(event)}
        @pointerup=${() => this.pressStop()}
        @pointercancel=${() => this.pressStop()}
        @pointerleave=${() => this.pressStop()}
        @contextmenu=${(/** @type {Event} */ event) => event.preventDefault()}
      >
        <span class="n">
          <span class="k" style=${"background:" + color}><lc-icon name=${"os-" + (iconName)}></lc-icon></span>
          <span class="row-name">${entry.name}</span>
          <span class="row-sub">${this.rowSub(entry)}</span>
        </span>
        <span class="m">${dateText(entry.modified)}</span>
        <span class="m">${type}</span>
        <span class="m">${entry.kind === "folder" ? "" : formatBytes(entry.size)}</span>
      </div>
    `;
  }

  storage() {
    const storage = files.storage.value;
    const total = storage !== null && typeof storage.total === "number" ? storage.total : 0;
    const free = storage !== null && typeof storage.free === "number" ? storage.free : 0;
    const used = total > 0 ? Math.max(0, Math.min(100, ((total - free) / total) * 100)) : 0;
    return html`
      <div class="label">Storage</div>
      <div class="drive">
        <div><b>Data</b><span>${total > 0 ? " \u00b7 " + gigabytes(free) + " free of " + gigabytes(total) : " \u00b7 unknown"}</span></div>
        <div class="bar"><i style=${"width:" + used + "%"}></i></div>
        <div class="drive-note">The system is sealed apart.</div>
      </div>
    `;
  }

  places() {
    return html`
      <div class="label">Places</div>
      ${files.places.value.map((place) => html`
        <button type="button" class=${"item" + (place.path === files.path.value ? " on" : "")} @click=${() => void files.navigate(place.path)}>
          <lc-icon name=${"os-" + (PLACE_ICONS[place.id] ?? "folder")}></lc-icon>
          <span>${place.name}</span>
        </button>
      `)}
    `;
  }

  path() {
    let walked = "";
    const segments = files.path.value.split("/").filter((part) => part.length > 0);
    return html`
      <button type="button" class="crumb home" @click=${() => void files.navigate("")}>Home</button>
      ${segments.map((segment) => {
        walked = walked.length > 0 ? walked + "/" + segment : segment;
        const target = walked;
        return html`<lc-icon name="os-chevron" class="crumb-sep"></lc-icon><button type="button" class="crumb" @click=${() => void files.navigate(target)}>${segment}</button>`;
      })}
    `;
  }

  desktopCommands() {
    const selected = files.selected.value;
    return [
      { id: "new-folder", icon: "os-plus", short: "new folder", long: "New folder", primary: true },
      { id: "rename-selected", icon: "os-notes", short: "rename", long: "Rename", disabled: selected === null },
      { id: "delete-selected", icon: "os-x", short: "delete", long: "Delete", disabled: selected === null },
    ];
  }

  compactCommands() {
    if (files.selectMode.value) {
      const selection = files.selection.value;
      const target = selection.length === 1 ? selection[0] : undefined;
      const items = selection.length > 0
        ? [{ id: "delete-selection", icon: "os-x", short: "delete", long: "Delete" }]
        : [];
      if (target !== undefined) items.push({ id: "rename-target", icon: "os-notes", short: "rename", long: "Rename" });
      if (target !== undefined && target.kind === "folder") items.push({ id: "open-target", icon: "os-right", short: "open", long: "Open" });
      items.push({ id: "cancel-selection", icon: "os-x", short: "cancel", long: "Cancel" });
      return items;
    }
    if (files.selected.value === null)
      return [
        { id: "new-folder", icon: "os-plus", short: "new folder", long: "New folder" },
        { id: "search", icon: "os-search", short: "search", long: "Search" },
        { id: "sort", icon: "os-list", short: "sort", long: "Sort" },
        { id: "select", icon: "os-gridview", short: "select", long: "Select" },
      ];

    return [
      { id: "open-selected", icon: "os-right", short: "open", long: "Open" },
      { id: "rename-selected", icon: "os-notes", short: "rename", long: "Rename" },
      { id: "delete-selected", icon: "os-x", short: "delete", long: "Delete" },
    ];
  }

  /** @param {CustomEvent<{ id: string }>} event */
  command(event) {
    const id = event.detail.id;
    const selection = files.selection.value;
    const target = selection.length === 1 ? selection[0] : undefined;
    if (id === "new-folder") void files.newFolder();
    else if (id === "rename-selected") void files.renameSelected();
    else if (id === "delete-selected") void files.removeSelected();
    else if (id === "search") files.openSearch();
    else if (id === "sort") files.openSort();
    else if (id === "select") files.enterSelection();
    else if (id === "open-selected") files.openSelected();
    else if (id === "delete-selection") void files.deleteSelection();
    else if (id === "rename-target" && target !== undefined) void files.renameTarget(target);
    else if (id === "open-target" && target !== undefined) files.openEntry(target);
    else if (id === "cancel-selection") files.cancelSelection();
  }

  prompt() {
    const prompt = files.prompt.value;
    if (prompt === null) return nothing;
    return html`
      <carlos-sheet class="prompt" ?open=${true} ?grip=${true} title=${prompt.title} @close=${() => files.finishPrompt(null)}>
        ${prompt.value !== undefined ? html`<lc-input class="prompt-input" spellcheck="false" .value=${prompt.value} @input=${(/** @type {CustomEvent<{ value: string }>} */ event) => files.setPromptValue(event.detail.value)}></lc-input>` : nothing}
        ${typeof prompt.note === "string" && prompt.note.length > 0 ? html`<div class="prompt-note">${prompt.note}</div>` : nothing}
        <div slot="actions" class="prompt-actions">
          <button type="button" class="fbtn" @click=${() => files.finishPrompt(null)}>Cancel</button>
          <button type="button" class="fbtn primary" @click=${() => files.finishPrompt(prompt.value === undefined ? true : prompt.value)}>${prompt.confirm ?? "OK"}</button>
        </div>
      </carlos-sheet>
    `;
  }

  sort() {
    if (!files.sortOpen.value) return nothing;
    return html`
      <carlos-sheet class="files-sort" ?open=${true} ?grip=${true} title="Sort by" @close=${() => files.closeSort()}>
        <div class="sort-options">
          ${SORT_CHOICES.map(([id, label]) => html`
            <button type="button" class=${"sort-option" + (files.sortKey.value === id ? " on" : "")} @click=${() => files.setSortKey(id)}>
              <span>${label}</span>
              <span class="sort-check">\u2713</span>
            </button>
          `)}
        </div>
        <div class="sort-directions">
          ${/** @type {Array<[boolean, string]>} */ ([[true, "Ascending"], [false, "Descending"]]).map(([ascending, label]) => html`
            <button type="button" class=${"sort-direction" + (files.sortAscending.value === ascending ? " on" : "")} @click=${() => files.setSortAscending(ascending)}>${label}</button>
          `)}
        </div>
      </carlos-sheet>
    `;
  }

  render() {
    const shown = files.visible.value;
    const compact = system.size.value === "compact";
    const searchLabel = "Search " + files.folderName.value;
    return html`
      <div class="files-app">
        <div class="files-head">
          <div class="files-eyebrow">Files</div>
          <lc-segmented class="pivots files-pivots" block scrollable ?hidden=${files.searching.value}
            .options=${files.places.value.map((place) => ({ value: place.path, label: place.name }))}
            value=${files.path.value}
            @change=${(/** @type {CustomEvent<{ value: string }>} */ event) => void files.navigate(event.detail.value)}></lc-segmented>
          <div class="files-search" ?hidden=${!files.searching.value}>
            <lc-icon name="os-search"></lc-icon>
            <input type="text" spellcheck="false" autocomplete="off" aria-label="Search this folder" .value=${files.filter.value} @input=${(/** @type {Event} */ event) => files.setFilter(inputValue(event))}>
            <button type="button" class="files-search-close" aria-label="Close search" @click=${() => files.closeSearch()}><lc-icon name="os-x"></lc-icon></button>
          </div>
        </div>
        <div class="files-crumb">${["home", ...files.path.value.split("/").filter((part) => part.length > 0)].join(" \u203a ") + " \u00b7 " + shown.length + (shown.length === 1 ? " item" : " items")}</div>

        <carlos-command-bar ?hidden=${compact} .items=${this.desktopCommands()} @command=${(/** @type {CustomEvent<{ id: string }>} */ event) => this.command(event)}></carlos-command-bar>

        <div class="addr">
          <button type="button" class=${"nb" + (files.canBack.value ? "" : " dim")} aria-label="Back" title="Back" @click=${() => files.goBack()}><lc-icon name="os-left"></lc-icon></button>
          <button type="button" class=${"nb" + (files.canForward.value ? "" : " dim")} aria-label="Forward" title="Forward" @click=${() => files.goForward()}><lc-icon name="os-right"></lc-icon></button>
          <button type="button" class=${"nb" + (files.canUp.value ? "" : " dim")} aria-label="Up" title="Up" @click=${() => files.goUp()}><lc-icon name="os-up"></lc-icon></button>
          <button type="button" class="nb" aria-label="Refresh" title="Refresh" @click=${() => void files.refresh()}><lc-icon name="os-reload"></lc-icon></button>
          <div class="path">${this.path()}</div>
          <lc-search class="files-search-field" .query=${files.filter.value} placeholder=${searchLabel}
            aria-label=${searchLabel} spellcheck="false"
            @search-input=${(/** @type {CustomEvent<string>} */ event) => files.setFilter(event.detail)}></lc-search>
        </div>

        <div class="files-body">
          <aside class="nav places">
            <div class="nav-list">${this.places()}</div>
            <div>${this.storage()}</div>
          </aside>
          <main class="file-list">
            <div class="cols">
              <span>Name</span><span>Date modified</span><span>Type</span><span>Size</span>
            </div>
            <div class="rows" data-cascade>
              ${shown.map((entry) => key(entry.name, this.row(entry)))}
              ${compact && shown.length === 0 && files.filter.value.trim().length > 0 ? html`<lc-empty-state description="No files match"></lc-empty-state>` : nothing}
            </div>
          </main>
        </div>

        <div class="status">
          <span>${files.statusItems.value}</span>
          <span class=${"status-right" + (files.error.value.length > 0 ? " error" : "")}>${files.statusRight.value}</span>
        </div>

        <carlos-command-bar ?hidden=${!compact} notice=${files.selectMode.value ? files.selection.value.length + " selected" : ""} .items=${this.compactCommands()} @command=${(/** @type {CustomEvent<{ id: string }>} */ event) => this.command(event)}></carlos-command-bar>
        ${this.prompt()}
        ${this.sort()}
      </div>
    `;
  }
}

View.register("carlos-app-files", FilesApp);
