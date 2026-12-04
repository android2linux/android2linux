import View from "@lightstart/light";
import { html, key, nothing } from "@lightstart/light/html";
import messages from "../controllers/messages.js";
import { avatarChar, avatarColour, filterConversations, formatTime, nameFor } from "../lib/messages.js";

/** @import { Conversation, Message } from "../../../contract.ts" */

class MessagesApp extends View {
  _lastConversation = "";
  _lastCount = -1;
  _searchOpen = false;

  /** @param {Conversation} entry */
  thread(entry) {
    const who = nameFor(messages.contacts.value, entry.number);
    return html`
      <div class="messages-thread" tabindex="0" role="button" @click=${() => void messages.openConversation(entry.number)} @keydown=${(/** @type {KeyboardEvent} */ event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        void messages.openConversation(entry.number);
      }}>
        <span class="messages-avatar" style=${"background:" + avatarColour(who)}>${avatarChar(who)}</span>
        <div class="messages-thread-body">
          <div class="messages-thread-number">${who}</div>
          <div class="messages-thread-last">${entry.last}</div>
        </div>
        <div class="messages-thread-meta">
          <span class="messages-time">${formatTime(entry.at)}</span>
          ${entry.unread > 0 ? html`<span class="messages-unread">${entry.unread}</span>` : nothing}
        </div>
      </div>
    `;
  }

  /** @param {Conversation} entry */
  suggestion(entry) {
    const who = nameFor(messages.contacts.value, entry.number);
    return html`
      <div class="messages-thread" tabindex="0" role="button" @click=${() => {
        messages.newTo.value = entry.number;
        /** @type {HTMLInputElement | null} */ (this.$(".messages-new-input"))?.focus();
      }}>
        <span class="messages-avatar" style=${"background:" + avatarColour(who)}>${avatarChar(who)}</span>
        <div class="messages-thread-body">
          <div class="messages-thread-number">${who}</div>
          <div class="messages-thread-last">Message</div>
        </div>
      </div>
    `;
  }

  /** @param {Message} message @param {Message | undefined} next */
  bubble(message, next) {
    const time = next === undefined || next.mine !== message.mine;
    return key(message.id + (time ? ":time" : ""), html`
      <div class=${"messages-bubble " + (message.mine ? "me" : "them")}>${message.text}</div>
      ${time ? html`<div class=${"messages-msgtime " + (message.mine ? "end" : "start")}>${formatTime(message.at)}</div>` : nothing}
    `);
  }

  threads() {
    if (messages.listError.value.length > 0)
      return html`<lc-empty-state description=${messages.listError.value}></lc-empty-state>`;

    if (!messages.available.value)
      return html`<lc-empty-state description="No modem: this device can't send or receive SMS."></lc-empty-state>`;

    const shown = filterConversations(messages.conversations.value, messages.search.value, messages.contacts.value);
    if (shown.length === 0)
      return html`<lc-empty-state description=${messages.search.value.trim().length > 0 ? "No messages match" : "No messages"}></lc-empty-state>`;

    return shown.map((entry) => key(entry.number, this.thread(entry)));
  }

  conversation() {
    return html`
      <section class="messages-conversation">
        <div class="messages-conv-head">
          <div class="messages-eyebrow">Messages</div>
          <div class="messages-number">${nameFor(messages.contacts.value, messages.currentNumber.value)}</div>
        </div>
        <div class="messages-bubbles">
          ${messages.messages.value.length === 0
            ? html`<lc-empty-state description="No messages"></lc-empty-state>`
            : messages.messages.value.map((message, index) => this.bubble(message, messages.messages.value[index + 1]))}
        </div>
        <div class="messages-error" ?hidden=${messages.convError.value.length === 0}>${messages.convError.value}</div>
        <div class="messages-compose">
          <input class="messages-input" type="text" spellcheck="false" autocomplete="off" placeholder="Message" aria-label="Message" .value=${messages.draft.value} @input=${(/** @type {Event} */ event) => {
            messages.draft.value = /** @type {HTMLInputElement} */ (event.target).value;
          }} @keydown=${(/** @type {KeyboardEvent} */ event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            void messages.sendCurrent();
          }}>
          <button class="messages-send" type="button" aria-label="Send" title="Send" @click=${() => void messages.sendCurrent()}><lc-icon name="os-send"></lc-icon></button>
        </div>
      </section>
    `;
  }

  newMessage() {
    const suggestions = messages.conversations.value.slice(0, 5);
    return html`
      <section class="messages-new">
        <div class="messages-conv-head">
          <div class="messages-eyebrow">Messages</div>
          <div class="messages-new-title">New message</div>
        </div>
        <div class="messages-to">
          <input class="messages-to-input" type="text" spellcheck="false" autocomplete="off" placeholder="Number" aria-label="To: phone number" .value=${messages.newTo.value} @input=${(/** @type {Event} */ event) => {
            messages.newTo.value = /** @type {HTMLInputElement} */ (event.target).value;
          }} @keydown=${(/** @type {KeyboardEvent} */ event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            /** @type {HTMLInputElement | null} */ (this.$(".messages-new-input"))?.focus();
          }}>
        </div>
        <div class="messages-suggestions">
          ${suggestions.length === 0 ? nothing : html`
            <div class="messages-eyebrow messages-suggestions-label">Suggestions</div>
            ${suggestions.map((entry) => key(entry.number, this.suggestion(entry)))}
          `}
        </div>
        <div class="messages-new-space"></div>
        <div class="messages-error" ?hidden=${messages.newError.value.length === 0}>${messages.newError.value}</div>
        <div class="messages-compose">
          <input class="messages-new-input" type="text" spellcheck="false" autocomplete="off" placeholder="Message" aria-label="Message" .value=${messages.newDraft.value} @input=${(/** @type {Event} */ event) => {
            messages.newDraft.value = /** @type {HTMLInputElement} */ (event.target).value;
          }} @keydown=${(/** @type {KeyboardEvent} */ event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            void messages.sendNew();
          }}>
          <button class="messages-send" type="button" aria-label="Send" title="Send" @click=${() => void messages.sendNew()}><lc-icon name="os-send"></lc-icon></button>
        </div>
      </section>
    `;
  }

  /** @param {string} label @param {string} glyph @param {() => void} action */
  command(label, glyph, action) {
    return html`
      <button class="messages-cmd" type="button" @click=${action}>
        <span class="ring"><lc-icon name=${"os-" + (glyph)}></lc-icon></span>
        <span>${label}</span>
      </button>
    `;
  }

  connected() {
    messages.show();
    return null;
  }

  disconnected() {
    messages.close();
    return null;
  }

  updated() {
    const open = messages.searchOpen.value;
    if (open && !this._searchOpen)
      /** @type {HTMLInputElement | null} */ (this.$(".messages-search-input"))?.focus();

    this._searchOpen = open;
    const number = messages.currentNumber.value;
    const count = messages.messages.value.length;
    if (number !== this._lastConversation || count !== this._lastCount) {
      this._lastConversation = number;
      this._lastCount = count;
      const bubbles = this.$(".messages-bubbles");
      if (bubbles !== null) bubbles.scrollTop = bubbles.scrollHeight;
    }
  }

  render() {
    const view = messages.view.value;
    return html`
      <div class="messages-app" data-view=${view}>
        <div class="messages-sidebar">
          <div class="messages-head">
            <div class="messages-eyebrow">Messages</div>
            <div class="messages-headrow">
              <div class="messages-pivot">conversations</div>
              <button class="messages-newbtn" type="button" aria-label="New message" title="New message" @click=${() => messages.openNew()}><lc-icon name="os-plus"></lc-icon></button>
            </div>
          </div>
          <div class="messages-search" ?hidden=${!messages.searchOpen.value}>
            <lc-icon name="os-search"></lc-icon>
            <input class="messages-search-input" type="text" spellcheck="false" autocomplete="off" placeholder="Search messages" aria-label="Search messages" .value=${messages.search.value} @input=${(/** @type {Event} */ event) => messages.setSearch(/** @type {HTMLInputElement} */ (event.target).value)}>
            <button class="messages-search-close" type="button" aria-label="Close search" title="Close search" @click=${() => messages.closeSearch()}><lc-icon name="os-x"></lc-icon></button>
          </div>
          <div class="messages-threads" data-cascade="">${this.threads()}</div>
          <div class="messages-cmdbar">
            ${this.command("new message", "plus", () => messages.openNew())}
            ${this.command("search", "search", () => messages.openSearch())}
          </div>
        </div>
        <div class="messages-content">
          ${this.conversation()}
          ${this.newMessage()}
          <div class="messages-placeholder">Select a conversation</div>
        </div>
      </div>
    `;
  }
}

View.register("carlos-app-messages", MessagesApp);
