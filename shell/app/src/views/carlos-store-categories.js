import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import store from "../controllers/store.js";
import { shelves } from "../lib/store.js";

class StoreCategories extends View {
  render() {
    const catalogue = store.catalogue.value;
    const apps = catalogue?.apps ?? [];
    const groups = shelves(apps);
    const selected = store.category.value;
    if (selected === null)
      return html`<div class="store-page">
        ${groups.length === 0
          ? html`<lc-empty-state description=${catalogue === null ? "Looking in the catalogue…" : "No categories yet."}></lc-empty-state>`
          : html`<div class="store-categories">${groups.map((group) => html`
            <button type="button" class="store-category" data-category=${group.label} @click=${() => store.setCategory(group.label)}>
              <span class="store-category-name">${group.label}</span>
              <span class="store-category-count">${String(group.apps.length)}</span>
            </button>`)}</div>`}
      </div>`;
    const group = groups.find((entry) => entry.label === selected) ?? null;
    return html`<div class="store-page">
      <button type="button" class="store-backcats" @click=${() => store.setCategory(null)}>
        <lc-icon name="os-left" size="18"></lc-icon>All categories
      </button>
      <div class="store-eyebrow">${selected}</div>
      ${group === null
        ? html`<lc-empty-state description=${"No apps in " + selected + "."}></lc-empty-state>`
        : html`<div class="store-row">${group.apps.map((app) => html`<carlos-store-tile .app=${app}></carlos-store-tile>`)}</div>`}
    </div>`;
  }
}

View.register("carlos-store-categories", StoreCategories);
