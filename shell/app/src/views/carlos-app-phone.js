import View from "@lightstart/light";
import { html, key, nothing } from "@lightstart/light/html";
import phone from "../controllers/phone.js";
import { avatarColour, collapseLog, contactFor, digitsOf, formatDial, formatTime, initialOf, matchText, personCalls } from "../lib/phone.js";

/** @import { CallLogEntry, Contact } from "../../../contract.ts" */
/** @typedef {CallLogEntry & { count?: number, name?: string }} RowEntry */
/** @typedef {{ kind: "letters", letters: string[] } | { kind: "import" } | { kind: "contact", person: Contact | null } | { kind: "delete", person: Contact }} Overlay */

const PIVOTS = ["recents", "people", "keypad"];
const DIAL_KEYS = [
  ["1", ""],
  ["2", "ABC"],
  ["3", "DEF"],
  ["4", "GHI"],
  ["5", "JKL"],
  ["6", "MNO"],
  ["7", "PQRS"],
  ["8", "TUV"],
  ["9", "WXYZ"],
  ["*", ""],
  ["0", "+"],
  ["#", ""],
];

class PhoneApp extends View {
  /** @type {ReturnType<typeof setTimeout> | null} */
  _holdTimer = null;
  _held = false;
  _lastView = "";
  _overlayKind = "";
  _rowCount = 0;

  /** @param {RowEntry} entry */
  callRow(entry) {
    const known = contactFor(phone.contacts.value, entry.number);
    const name = typeof entry.name === "string" && entry.name.length > 0 ? entry.name : known !== null ? known.contact.name : "";
    const who = name.length > 0 ? name : entry.number;
    const count = typeof entry.count === "number" ? entry.count : 0;
    const how = entry.missed ? "Missed" : entry.direction === "out" ? "Outgoing" : "Incoming";
    return html`
      <div class="phone-callrow" @click=${() => {
        if (known !== null) phone.openPerson(known.contact);
        else phone.placeCall(entry.number);
      }}>
        ${name.length > 0
          ? html`<span class="phone-avatar" style=${"background:" + avatarColour(name)}>${initialOf(name)}</span>`
          : html`<span class="phone-avatar unknown"><lc-icon name="os-user"></lc-icon></span>`}
        <div class="phone-grow">
          <div class=${"phone-who" + (entry.missed ? " missed" : "")}>
            <span class="phone-who-name">${who}</span>
            ${count > 1 ? html`<span class="phone-count"> (${count})</span>` : nothing}
          </div>
          <div class="phone-how">
            <lc-icon name=${"os-" + (entry.missed ? "callin" : entry.direction === "out" ? "callout" : "callin")}></lc-icon>
            <span>${how + " · " + (name.length > 0 ? "mobile" : "Rio de Janeiro")}</span>
          </div>
        </div>
        <span class="phone-time">${formatTime(entry.at)}</span>
        <button class="phone-dial" type="button" aria-label=${"Call " + who} @click=${(/** @type {Event} */ event) => {
          event.stopPropagation();
          phone.placeCall(entry.number);
        }}><lc-icon name="os-phone"></lc-icon></button>
      </div>
    `;
  }

  /** @param {Contact} person */
  personRow(person) {
    const first = (person.numbers || [])[0];
    return html`
      <div class="phone-person" tabindex="0" role="button" @click=${() => phone.openPerson(person)} @keydown=${(/** @type {KeyboardEvent} */ event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        phone.openPerson(person);
      }}>
        <span class="phone-avatar" style=${"background:" + avatarColour(person.name)}>${initialOf(person.name)}</span>
        <div class="phone-grow">
          <div class="phone-person-name">${person.name}</div>
          <div class="phone-person-kind">${first !== undefined ? first.kind : ""}</div>
        </div>
      </div>
    `;
  }

  recents() {
    const rows = collapseLog(phone.log.value);
    if (rows.length === 0) return html`<lc-empty-state description="No calls"></lc-empty-state>`;
    return rows.map((entry) => key(entry.id, this.callRow(entry)));
  }

  people() {
    const people = [...phone.contacts.value].sort((left, right) => left.name.localeCompare(right.name));
    if (people.length === 0)
      return html`
        <lc-empty-state description="No people yet. People come from a .vcf file (Google Contacts and Android export one) or are added here."></lc-empty-state>
        <button class="phone-import-row" type="button" aria-label="Import contacts" @click=${() => phone.openImport()}>
          <lc-icon name="os-download"></lc-icon><span class="phone-grow">Import contacts</span><lc-icon name="os-chevron"></lc-icon>
        </button>
      `;

    /** @type {Map<string, Contact[]>} */
    const groups = new Map();
    for (const person of people) {
      const letter = person.name.trim().charAt(0).toUpperCase() || "#";
      const group = groups.get(letter);
      if (group === undefined) groups.set(letter, [person]);
      else group.push(person);
    }
    const letters = [...groups.keys()];
    return [...groups].map(([letter, list]) => key(letter, html`
      <button class="phone-letter" type="button" aria-label=${"Jump to " + letter} data-letter=${letter} @click=${() => phone.openLetters(letters)}>${letter.toLowerCase()}</button>
      ${list.map((person) => key(person.id, this.personRow(person)))}
    `));
  }

  person() {
    const person = phone.currentPerson.value;
    if (person === null) return nothing;
    const first = (person.numbers || [])[0];
    const recent = personCalls(person, phone.log.value);
    return html`
      <div class="phone-contact-name">${person.name}</div>
      <div class="phone-photo" style=${"background:" + avatarColour(person.name)}>${initialOf(person.name)}</div>
      ${(person.numbers || []).map((entry) => html`
        <button class="phone-lrow" type="button" aria-label=${"Call " + entry.kind} @click=${() => phone.placeCall(entry.number)}>
          <span class="phone-kind" style="background:var(--color-lime)"><lc-icon name="os-phone"></lc-icon></span>
          <div class="phone-grow">
            <div class="phone-lrow-title">${"Call " + (entry.kind || "mobile")}</div>
            <div class="phone-lrow-caption">${entry.number}</div>
          </div>
        </button>
      `)}
      ${first === undefined ? nothing : html`
        <button class="phone-lrow" type="button" aria-label="Text" @click=${() => phone.textNumber(first.number)}>
          <span class="phone-kind" style="background:var(--color-teal)"><lc-icon name="os-message"></lc-icon></span>
          <div class="phone-grow">
            <div class="phone-lrow-title">Text</div>
            <div class="phone-lrow-caption">In Messages</div>
          </div>
        </button>
      `}
      ${recent.length === 0 ? nothing : html`
        <div class="phone-eyebrow phone-recent-eyebrow">Recent</div>
        ${recent.slice(0, 6).map((entry) => key(entry.id, this.callRow({ ...entry, name: person.name, count: 0 })))}
      `}
    `;
  }

  keypad() {
    return html`
      <div class="phone-dialnum">${formatDial(phone.keypadText.value)}</div>
      <div class="phone-dialmatch">${matchText(phone.contacts.value, phone.keypadText.value)}</div>
      <div class="phone-spacer"></div>
      <div class="phone-dialpad">
        ${DIAL_KEYS.map(([digit, letters]) => key(digit, html`
          <button class="phone-key" type="button" aria-label=${digit} data-key=${digit}
            @pointerdown=${() => digit === "0" ? this.holdStart() : undefined}
            @pointerup=${() => digit === "0" ? this.holdCancel() : undefined}
            @pointerleave=${() => digit === "0" ? this.holdCancel() : undefined}
            @click=${() => {
              if (digit === "0" && this._held) {
                this._held = false;
                return;
              }
              phone.addKey(digit);
            }}>
            <span>${digit}</span><small>${letters.length > 0 ? letters : "\u00a0"}</small>
          </button>
        `))}
      </div>
      <div class="phone-dialgo">
        <button class="phone-callbtn" type="button" aria-label="Call" @click=${() => {
          if (digitsOf(phone.keypadText.value).length > 0) phone.placeCall(phone.keypadText.value);
        }}><lc-icon name="os-phone"></lc-icon></button>
        <button class="phone-back" type="button" aria-label="Backspace" @click=${() => phone.backspace()}><lc-icon name="os-left"></lc-icon></button>
      </div>
    `;
  }

  /** @param {Overlay} overlay */
  sheet(overlay) {
    if (overlay.kind === "letters")
      return html`
        <div class="phone-sheet phone-letters-sheet">
          <div class="phone-letters">
            ${overlay.letters.map((letter) => html`
              <button class="phone-letterbtn" type="button" aria-label=${"Jump to " + letter} @click=${() => {
                phone.closeOverlay();
                this.$('[data-letter="' + letter + '"]')?.scrollIntoView({ block: "start" });
              }}>${letter.toLowerCase()}</button>
            `)}
          </div>
        </div>
      `;

    if (overlay.kind === "import")
      return html`
        <div class="phone-sheet">
          <div class="phone-grip"></div>
          <div class="phone-sheet-title">Import contacts</div>
          <div class="phone-sheet-caption">A .vcf file under your home, as Google Contacts and Android export one.</div>
          <input class="phone-field" type="text" spellcheck="false" autocomplete="off" placeholder="Downloads/contacts.vcf" aria-label="Path to the .vcf file" .value=${phone.importPath.value} @input=${(/** @type {Event} */ event) => phone.setImportPath(/** @type {HTMLInputElement} */ (event.target).value)}>
          <div class="phone-sheet-status" ?hidden=${!phone.importStatusShown.value}>${phone.importStatus.value}</div>
          <div class="phone-actions">
            <button class="phone-btn" type="button" @click=${() => phone.closeOverlay()}>Cancel</button>
            <button class="phone-btn primary" type="button" @click=${() => phone.runImport()}>Import</button>
          </div>
        </div>
      `;

    if (overlay.kind === "delete")
      return html`
        <div class="phone-sheet">
          <div class="phone-grip"></div>
          <div class="phone-sheet-title">${"Delete “" + overlay.person.name + "”?"}</div>
          <div class="phone-sheet-caption">The calls in recents stay.</div>
          <div class="phone-actions">
            <button class="phone-btn" type="button" @click=${() => phone.closeOverlay()}>Cancel</button>
            <button class="phone-btn danger" type="button" @click=${() => phone.deleteContact()}>Delete</button>
          </div>
        </div>
      `;

    return html`
      <div class="phone-sheet">
        <div class="phone-grip"></div>
        <div class="phone-sheet-title">${overlay.person === null ? "New person" : "Edit person"}</div>
        <input class="phone-field" type="text" spellcheck="false" autocomplete="off" placeholder="Name" aria-label="Name" .value=${phone.contactName.value} @input=${(/** @type {Event} */ event) => phone.setContactName(/** @type {HTMLInputElement} */ (event.target).value)}>
        <div class="phone-eyebrow">Numbers</div>
        <div class="phone-numberrows">
          ${phone.contactRows.value.map((row, index) => html`
            <div class="phone-numberrow">
              <input class="phone-field" type="text" spellcheck="false" autocomplete="off" placeholder="+55 21 5550-0100" aria-label="Number" .value=${row.number} @input=${(/** @type {Event} */ event) => phone.setContactNumber(index, /** @type {HTMLInputElement} */ (event.target).value)}>
              <input class="phone-field phone-kindfield" type="text" spellcheck="false" autocomplete="off" placeholder="mobile" aria-label="Kind" .value=${row.kind} @input=${(/** @type {Event} */ event) => phone.setContactKind(index, /** @type {HTMLInputElement} */ (event.target).value)}>
              <button class="phone-numremove" type="button" aria-label="Remove number" @click=${() => phone.removeContactRow(index)}><lc-icon name="os-x"></lc-icon></button>
            </div>
          `)}
        </div>
        <button class="phone-addnumber" type="button" aria-label="Add number" @click=${() => phone.addContactRow()}><lc-icon name="os-plus"></lc-icon><span>Add number</span></button>
        <div class="phone-error" ?hidden=${phone.contactError.value.length === 0}>${phone.contactError.value}</div>
        <div class="phone-actions">
          <button class="phone-btn" type="button" @click=${() => phone.closeOverlay()}>Cancel</button>
          <button class="phone-btn primary" type="button" @click=${() => phone.saveContact()}>Save</button>
        </div>
      </div>
    `;
  }

  overlayView() {
    const overlay = phone.overlay.value;
    if (overlay === null) return nothing;
    return html`
      <div class="phone-overlay">
        <div class="phone-scrim" @click=${() => phone.closeOverlay()}></div>
        ${this.sheet(overlay)}
      </div>
    `;
  }

  commands() {
    const view = phone.view.value;
    const person = phone.currentPerson.value;
    if (view === "person" && person !== null)
      return html`
        <button class="phone-cmd" type="button" aria-label="Edit" @click=${() => phone.openContact(person)}>
          <span class="ring"><lc-icon name="os-settings"></lc-icon></span><span class="phone-cmd-short">edit</span><span class="phone-cmd-long">Edit</span>
        </button>
        <button class="phone-cmd" type="button" aria-label="Delete" @click=${() => phone.openDelete(person)}>
          <span class="ring"><lc-icon name="os-trash"></lc-icon></span><span class="phone-cmd-short">delete</span><span class="phone-cmd-long">Delete</span>
        </button>
      `;

    if (view === "people")
      return html`
        <button class="phone-cmd" type="button" aria-label="New person" @click=${() => phone.openContact(null)}>
          <span class="ring"><lc-icon name="os-plus"></lc-icon></span><span class="phone-cmd-short">new person</span><span class="phone-cmd-long">New person</span>
        </button>
        <button class="phone-cmd" type="button" aria-label="Import contacts" @click=${() => phone.openImport()}>
          <span class="ring"><lc-icon name="os-download"></lc-icon></span><span class="phone-cmd-short">import contacts</span><span class="phone-cmd-long">Import contacts</span>
        </button>
      `;

    return nothing;
  }

  hasCommands() {
    const view = phone.view.value;
    return (view === "person" && phone.currentPerson.value !== null) || view === "people";
  }

  holdStart() {
    this.holdCancel();
    this._held = false;
    this._holdTimer = setTimeout(() => {
      this._held = true;
      phone.addKey("+");
    }, 500);
  }

  holdCancel() {
    if (this._holdTimer !== null) {
      clearTimeout(this._holdTimer);
      this._holdTimer = null;
    }
  }

  slide() {
    const view = phone.view.value;
    const from = PIVOTS.indexOf(this._lastView);
    const to = PIVOTS.indexOf(view);
    this._lastView = view;
    if (from < 0 || to < 0 || from === to) return;
    if (document.documentElement.dataset.size !== "compact") return;
    const direction = Math.sign(to - from);
    const body = this.$(".phone-body");
    const head = this.$(".phone-pivots");
    body?.animate([{ transform: "translateX(" + String(56 * direction) + "px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 220, easing: "ease", fill: "backwards" });
    head?.animate([{ transform: "translateX(" + String(28 * direction) + "px)" }, { transform: "none" }], { duration: 220, easing: "ease", fill: "backwards" });
  }

  watchSwipes() {
    /** @type {{ id: number, x: number, y: number } | null} */
    let start = null;
    let taken = false;
    /** @type {{ x: number, y: number } | null} */
    let touch = null;
    const down = (/** @type {PointerEvent} */ event) => {
      if (document.documentElement.dataset.size !== "compact") return;
      if (event.target instanceof Element && event.target.closest("input, textarea, .no-swipe") !== null) return;
      start = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const up = (/** @type {PointerEvent} */ event) => {
      if (start === null || event.pointerId !== start.id) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      start = null;
      if (event.type !== "pointerup" || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      taken = true;
      if (dx < 0) phone.stepPivot(1);
      else phone.stepPivot(-1);
    };
    const touchStart = (/** @type {TouchEvent} */ event) => {
      touch = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
      taken = false;
    };
    const touchEnd = (/** @type {TouchEvent} */ event) => {
      if (touch === null || event.changedTouches.length === 0) return;
      const dx = event.changedTouches[0].clientX - touch.x;
      const dy = event.changedTouches[0].clientY - touch.y;
      touch = null;
      if (taken) {
        taken = false;
        return;
      }
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (dx < 0) phone.stepPivot(1);
      else phone.stepPivot(-1);
    };
    const cancel = () => {
      start = null;
    };
    this.addEventListener("pointerdown", down);
    this.addEventListener("pointerup", up);
    this.addEventListener("pointercancel", cancel);
    this.addEventListener("touchstart", touchStart, { passive: true });
    this.addEventListener("touchend", touchEnd, { passive: true });
    this.$own(() => {
      this.removeEventListener("pointerdown", down);
      this.removeEventListener("pointerup", up);
      this.removeEventListener("pointercancel", cancel);
      this.removeEventListener("touchstart", touchStart);
      this.removeEventListener("touchend", touchEnd);
    });
  }

  connected() {
    phone.show();
    this.watchSwipes();
    return null;
  }

  disconnected() {
    this.holdCancel();
    phone.close();
    return null;
  }

  updated() {
    this.slide();
    const overlay = phone.overlay.value;
    const kind = overlay === null ? "" : overlay.kind;
    if (kind === "contact" && this._overlayKind !== "contact")
      /** @type {HTMLInputElement | null} */ (this.$(".phone-sheet .phone-field"))?.focus();

    if (kind === "contact" && phone.contactRows.value.length > this._rowCount && this._overlayKind === "contact") {
      const rows = this.$$(".phone-numberrow");
      const last = /** @type {Element | undefined} */ (rows[rows.length - 1]);
      /** @type {HTMLInputElement | null} */ (last?.querySelector(".phone-field"))?.focus();
    }
    this._overlayKind = kind;
    this._rowCount = phone.contactRows.value.length;
  }

  render() {
    const view = phone.view.value;
    return html`
      <div class="phone-app" data-view=${view}>
        <div class="phone-head">
          <div class="phone-eyebrow">Phone</div>
          ${view === "person" ? nothing : html`
            <div class="phone-pivots">
              ${PIVOTS.map((id) => html`
                <button class=${"phone-pivot" + (view === id ? " on" : "")} type="button" @click=${() => phone.setView(id)}>${id}</button>
              `)}
            </div>
          `}
        </div>
        <div class="phone-body" data-cascade="">
          ${view === "recents" ? this.recents() : nothing}
          ${view === "people" ? this.people() : nothing}
          ${view === "keypad" ? this.keypad() : nothing}
          ${view === "person" ? this.person() : nothing}
        </div>
        <div class="phone-cmdbar" ?hidden=${!this.hasCommands()}>${this.commands()}</div>
        ${this.overlayView()}
      </div>
    `;
  }
}

View.register("carlos-app-phone", PhoneApp);
