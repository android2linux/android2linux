/** @file Phone's sheets: the letter jump, Import contacts, Delete person, and the new or edited person. */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html, nothing } from "@lightstart/light/html";

/** @import { Contact } from "../../../contract.ts" */

/** @typedef {{ number: string, kind: string }} ContactRow */
/** @typedef {{ kind: "letters", letters: string[] } | { kind: "import" } | { kind: "contact", person: Contact | null } | { kind: "delete", person: Contact }} Overlay */
/**
 * @typedef {{
 *   type: "close" | "import-run" | "delete" | "add-number" | "save",
 * } | {
 *   type: "import-path" | "name", value: string,
 * } | {
 *   type: "number" | "kind", index: number, value: string,
 * } | {
 *   type: "remove-number", index: number,
 * } | {
 *   type: "letters-jump", letter: string,
 * }} SheetsEvent
 */

class PhoneSheets extends View.props({
  overlay: /** @type {import("@lightstart/light/types").TypeDefinition<Overlay | null>} */ (T.object({ attribute: false, defaultValue: null })),
  importPath: T.string({ defaultValue: "" }),
  importStatus: T.string({ defaultValue: "" }),
  importStatusShown: T.boolean({ defaultValue: false }),
  contactName: T.string({ defaultValue: "" }),
  contactRows: /** @type {import("@lightstart/light/types").TypeDefinition<ContactRow[]>} */ (T.array({ defaultValue: [] })),
  contactError: T.string({ defaultValue: "" }),
}) {
  _overlayKind = "";
  _rowCount = 0;

  updated() {
    const overlay = this.overlay;
    const kind = overlay === null ? "" : overlay.kind;
    if (kind === "contact" && this._overlayKind !== "contact") {
      const field = this.$("carlos-sheet .phone-field input");
      if (field instanceof HTMLElement) field.focus();
      else requestAnimationFrame(() => /** @type {HTMLInputElement | null} */ (this.$("carlos-sheet .phone-field input"))?.focus());
    }
    if (kind === "contact" && this.contactRows.length > this._rowCount && this._overlayKind === "contact") {
      const rows = this.$$(".phone-numberrows lc-list-row");
      const last = /** @type {Element | undefined} */ (rows[rows.length - 1]);
      const field = last?.querySelector(".phone-field input");
      if (field instanceof HTMLElement) field.focus();
      else requestAnimationFrame(() => /** @type {HTMLInputElement | null} */ (last?.querySelector(".phone-field input"))?.focus());
    }
    this._overlayKind = kind;
    this._rowCount = this.contactRows.length;
  }

  render() {
    const overlay = this.overlay;
    if (overlay === null) return nothing;
    if (overlay.kind === "letters")
      return html`
        <carlos-sheet ?open=${true} class="phone-letters-sheet" @close=${() => this.$emit("carlos-phone-sheets", { type: "close" })}>
          <div class="phone-letters">
            ${overlay.letters.map((letter) => html`
              <button class="phone-letterbtn" type="button" aria-label=${"Jump to " + letter} @click=${() => this.$emit("carlos-phone-sheets", { type: "letters-jump", letter })}>${letter.toLowerCase()}</button>
            `)}
          </div>
        </carlos-sheet>
      `;

    if (overlay.kind === "import")
      return html`
        <carlos-sheet ?open=${true} ?grip=${true} title="Import contacts" caption="A .vcf file under your home, as Google Contacts and Android export one." @close=${() => this.$emit("carlos-phone-sheets", { type: "close" })}>
          <lc-input class="phone-field" type="text" autocomplete="off" spellcheck="false" placeholder="Downloads/contacts.vcf" aria-label="Path to the .vcf file" .value=${this.importPath} @input=${(/** @type {CustomEvent<{ value: string }>} */ event) => this.$emit("carlos-phone-sheets", { type: "import-path", value: event.detail.value })}></lc-input>
          <div class="phone-sheet-status" ?hidden=${!this.importStatusShown}>${this.importStatus}</div>
          <div slot="actions" class="phone-actions">
            <button class="phone-btn" type="button" @click=${() => this.$emit("carlos-phone-sheets", { type: "close" })}>Cancel</button>
            <button class="phone-btn primary" type="button" @click=${() => this.$emit("carlos-phone-sheets", { type: "import-run" })}>Import</button>
          </div>
        </carlos-sheet>
      `;

    if (overlay.kind === "delete")
      return html`
        <carlos-sheet ?open=${true} ?grip=${true} title=${"Delete “" + overlay.person.name + "”?"} caption="The calls in recents stay." @close=${() => this.$emit("carlos-phone-sheets", { type: "close" })}>
          <div slot="actions" class="phone-actions">
            <button class="phone-btn" type="button" @click=${() => this.$emit("carlos-phone-sheets", { type: "close" })}>Cancel</button>
            <button class="phone-btn danger" type="button" @click=${() => this.$emit("carlos-phone-sheets", { type: "delete" })}>Delete</button>
          </div>
        </carlos-sheet>
      `;

    return html`
      <carlos-sheet ?open=${true} ?grip=${true} title=${overlay.person === null ? "New person" : "Edit person"} @close=${() => this.$emit("carlos-phone-sheets", { type: "close" })}>
        <lc-input class="phone-field" type="text" autocomplete="off" spellcheck="false" placeholder="Name" aria-label="Name" .value=${this.contactName} @input=${(/** @type {CustomEvent<{ value: string }>} */ event) => this.$emit("carlos-phone-sheets", { type: "name", value: event.detail.value })}></lc-input>
        <div class="phone-eyebrow">Numbers</div>
        <div class="phone-numberrows">
          ${this.contactRows.map((row, index) => html`
            <lc-list-row static>
              <lc-input slot="label" class="phone-field" type="text" autocomplete="off" spellcheck="false" placeholder="+55 21 5550-0100" aria-label="Number" .value=${row.number} @input=${(/** @type {CustomEvent<{ value: string }>} */ event) => this.$emit("carlos-phone-sheets", { type: "number", index, value: event.detail.value })}></lc-input>
              <lc-input slot="label" class="phone-field phone-kindfield" type="text" autocomplete="off" spellcheck="false" placeholder="mobile" aria-label="Kind" .value=${row.kind} @input=${(/** @type {CustomEvent<{ value: string }>} */ event) => this.$emit("carlos-phone-sheets", { type: "kind", index, value: event.detail.value })}></lc-input>
              <button slot="trailing" class="phone-numremove" type="button" aria-label="Remove number" @click=${() => this.$emit("carlos-phone-sheets", { type: "remove-number", index })}><lc-icon name="os-x"></lc-icon></button>
            </lc-list-row>
          `)}
        </div>
        <button class="phone-addnumber" type="button" aria-label="Add number" @click=${() => this.$emit("carlos-phone-sheets", { type: "add-number" })}><lc-icon name="os-plus"></lc-icon><span>Add number</span></button>
        <div class="phone-error" ?hidden=${this.contactError.length === 0}>${this.contactError}</div>
        <div slot="actions" class="phone-actions">
          <button class="phone-btn" type="button" @click=${() => this.$emit("carlos-phone-sheets", { type: "close" })}>Cancel</button>
          <button class="phone-btn primary" type="button" @click=${() => this.$emit("carlos-phone-sheets", { type: "save" })}>Save</button>
        </div>
      </carlos-sheet>
    `;
  }
}

View.register("carlos-phone-sheets", PhoneSheets);
