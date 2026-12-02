import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import store from "../controllers/store.js";

class StoreAddSite extends View {
  render() {
    if (!store.addSiteOpen.value) return nothing;
    return html`<div class="store-overlay">
      <div class="store-scrim" @click=${() => store.closeAddSite()}></div>
      <div class="store-sheet store-addsite" role="dialog" aria-label="Add a site">
        <div class="store-grip"></div>
        <div class="store-sheet-title">Add a site</div>
        <div class="store-sheet-caption">Any address. A site with a web manifest brings its own name, icon and colour.</div>
        <input class="store-input" type="url" placeholder="https://example.com" aria-label="Address" .value=${store.addSiteText.value}
          @input=${(/** @type {Event} */ event) => store.setAddSiteText(event.target instanceof HTMLInputElement ? event.target.value : "")}
          @keydown=${(/** @type {KeyboardEvent} */ event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            void store.addSite(store.addSiteText.value);
          }}>
        ${store.error.value.length === 0 ? nothing : html`<div class="store-error">${store.error.value}</div>`}
        <div class="store-sheet-actions">
          <button type="button" class="store-btn" @click=${() => store.closeAddSite()}>Cancel</button>
          <button type="button" class="store-btn primary" @click=${() => void store.addSite(store.addSiteText.value)}>Add</button>
        </div>
      </div>
    </div>`;
  }
}

View.register("carlos-store-addsite", StoreAddSite);
