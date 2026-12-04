import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import store from "../controllers/store.js";
import windows from "../controllers/windows.js";
import { STORE_PLACES, shelves } from "../lib/store.js";

class StoreApp extends View {
  connected() {
    this.$own(windows.onBack("store", () => store.back()));
    void store.enter();
  }

  render() {
    const catalogue = store.catalogue.value;
    const groups = shelves(catalogue?.apps ?? []);
    const place = store.place.value;
    const selected = store.category.value;
    const app = store.app.value;
    return html`<div class="store-app" data-place=${place}>
      <aside class="store-nav" aria-label="Store">
        <div class="store-nav-eyebrow">Store</div>
        <div class="store-nav-items">
          ${STORE_PLACES.map((item) => html`<button type="button" class=${"store-nav-item" + (item.id === place && selected === null ? " on" : "")}
            data-place=${item.id} @click=${() => store.setPlace(/** @type {"discover" | "categories" | "installed"} */ (item.id))}>
            <lc-icon name=${"os-" + item.icon} size="17"></lc-icon>
            <span>${item.title}</span>
          </button>`)}
        </div>
        <div class="store-nav-label">Categories</div>
        <div class="store-nav-items">
          ${groups.map((group) => html`<button type="button" class=${"store-nav-item" + (place === "categories" && selected === group.label ? " on" : "")}
            data-category=${group.label} @click=${() => store.setCategory(group.label)}>
            <lc-icon name="os-gridview" size="17"></lc-icon>
            <span>${group.label}</span>
          </button>`)}
        </div>
      </aside>
      <main class="store-main">
        ${app === null ? html`
          <div class="store-head">
            <div class="store-head-left">
              <div class="store-eyebrow">Store</div>
              <lc-segmented class="pivots store-pivots" block
                .options=${STORE_PLACES.map((item) => ({ value: item.id, label: item.label }))}
                value=${place}
                @change=${(/** @type {CustomEvent<{ value: string }>} */ event) => store.setPlace(/** @type {"discover" | "categories" | "installed"} */ (event.detail.value))}></lc-segmented>
              <h1 class="store-headline">${place}</h1>
            </div>
            <label class="store-field">
              <lc-icon name="os-search" size="18"></lc-icon>
              <input type="text" placeholder="Search apps and sites" aria-label="Search apps and sites" autocomplete="off" spellcheck="false"
                .value=${store.query.value}
                @input=${(/** @type {Event} */ event) => store.setQuery(event.target instanceof HTMLInputElement ? event.target.value : "")}>
            </label>
          </div>` : nothing}
        ${app !== null
          ? html`<carlos-store-app-page></carlos-store-app-page>`
          : place === "installed"
            ? html`<carlos-store-installed></carlos-store-installed>`
            : place === "categories"
              ? html`<carlos-store-categories></carlos-store-categories>`
              : html`<carlos-store-discover></carlos-store-discover>`}
      </main>
      <carlos-store-install></carlos-store-install>
      <carlos-store-addsite></carlos-store-addsite>
    </div>`;
  }
}

View.register("carlos-app-store", StoreApp);
