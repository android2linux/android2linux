import { Controller } from "@lightstart/light/controller/class";
import { effect, signal } from "@lightstart/light/signals";
import windows from "./windows.js";
import { backend } from "../lib/backend/index.js";

/** @import { Contact, Conversation, Message } from "../../../contract.ts" */

const POLL = 15000;

class Messages extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<"list" | "conversation" | "new">} */
  view = signal(/** @type {"list" | "conversation" | "new"} */ ("list"));
  /** @type {import("@lightstart/light/signals").Signal<string>} */
  currentNumber = signal("");
  /** @type {import("@lightstart/light/signals").Signal<string>} */
  search = signal("");
  searchOpen = signal(false);
  available = signal(true);
  /** @type {import("@lightstart/light/signals").Signal<Conversation[]>} */
  conversations = signal(/** @type {Conversation[]} */ ([]));
  /** @type {import("@lightstart/light/signals").Signal<Message[]>} */
  messages = signal(/** @type {Message[]} */ ([]));
  /** @type {import("@lightstart/light/signals").Signal<Contact[]>} */
  contacts = signal(/** @type {Contact[]} */ ([]));
  draft = signal("");
  newTo = signal("");
  newDraft = signal("");
  convError = signal("");
  newError = signal("");
  listError = signal("");
  contactsPrimed = false;
  /** @type {ReturnType<typeof setInterval> | null} */
  timer = null;
  wasFocused = false;

  constructor() {
    super("messages");
  }

  connected() {
    this.$own(windows.onBack("messages", () => this.back()));
    const applied = effect(() => {
      const open = windows.list.value.some((win) => win.id === "messages");
      const focused = open && windows.focused.value === "messages";
      if (!focused) {
        this.wasFocused = false;
        return;
      }
      if (this.wasFocused) return;
      this.wasFocused = true;
      void this.loadContacts();
    });
    this.$own(() => applied.dispose());
    return null;
  }

  /** @returns {Promise<void>} */
  async loadContacts() {
    try {
      const list = await backend().call.contacts();
      this.contacts.value = Array.isArray(list) ? list : [];
    } catch {
      this.contacts.value = [];
    }
    this.contactsPrimed = true;
  }

  show() {
    this.startPolling();
    void this.refresh();
  }

  close() {
    this.stopPolling();
    this.view.value = "list";
    this.currentNumber.value = "";
    this.messages.value = [];
    this.conversations.value = [];
    this.search.value = "";
    this.searchOpen.value = false;
    this.draft.value = "";
    this.newTo.value = "";
    this.newDraft.value = "";
    this.convError.value = "";
    this.newError.value = "";
    this.listError.value = "";
    this.available.value = true;
    this.wasFocused = false;
  }

  /** @returns {Promise<void>} */
  async refresh() {
    if (!this.contactsPrimed) await this.loadContacts();
    try {
      const present = await backend().call.messagesAvailable();
      this.available.value = present === true;
      const list = await backend().call.conversations();
      this.conversations.value = Array.isArray(list) ? list : [];
      this.listError.value = "";
      if (this.view.value === "conversation" && this.currentNumber.value.length > 0) await this.loadConversation();
    } catch {
      this.listError.value = "Could not read messages";
    }
  }

  startPolling() {
    this.stopPolling();
    this.timer = setInterval(() => {
      void this.refresh();
    }, POLL);
  }

  stopPolling() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** @param {string} number @returns {Promise<void>} */
  async openConversation(number) {
    this.currentNumber.value = number;
    this.view.value = "conversation";
    this.draft.value = "";
    this.convError.value = "";
    await this.loadConversation();
  }

  /** @returns {Promise<void>} */
  async loadConversation() {
    const number = this.currentNumber.value;
    if (number.length === 0) return;
    try {
      const list = await backend().call.conversation(number);
      this.messages.value = Array.isArray(list) ? list : [];
    } catch {
      this.convError.value = "Could not read this conversation";
    }
  }

  openNew() {
    this.view.value = "new";
    this.currentNumber.value = "";
    this.newTo.value = "";
    this.newDraft.value = "";
    this.newError.value = "";
  }

  openSearch() {
    this.search.value = "";
    this.searchOpen.value = true;
  }

  closeSearch() {
    this.search.value = "";
    this.searchOpen.value = false;
  }

  /** @param {string} value */
  setSearch(value) {
    this.search.value = value;
  }

  /** @returns {Promise<void>} */
  async sendCurrent() {
    const number = this.currentNumber.value;
    if (number.length === 0) return;
    const text = this.draft.value;
    try {
      const result = await backend().call.sendMessage(number, text);
      if (result !== null && result.ok === true) {
        this.draft.value = "";
        this.convError.value = "";
        await this.loadConversation();
      } else
        this.convError.value = result !== null && typeof result.error === "string" && result.error.length > 0 ? result.error : "Could not send";

    } catch {
      this.convError.value = "Could not send";
    }
  }

  /** @returns {Promise<void>} */
  async sendNew() {
    const number = this.newTo.value.trim();
    const text = this.newDraft.value;
    try {
      const result = await backend().call.sendMessage(number, text);
      if (result !== null && result.ok === true) {
        this.newTo.value = "";
        this.newDraft.value = "";
        this.newError.value = "";
        await this.openConversation(number);
      } else
        this.newError.value = result !== null && typeof result.error === "string" && result.error.length > 0 ? result.error : "Could not send";

    } catch {
      this.newError.value = "Could not send";
    }
  }

  back() {
    if (!windows.list.value.some((win) => win.id === "messages")) return false;
    if (this.view.value !== "list") {
      this.view.value = "list";
      return true;
    }
    if (this.searchOpen.value) {
      this.closeSearch();
      return true;
    }
    return false;
  }

  /** The Phone's Text row: the app comes forward on that number's conversation. @param {string} number */
  openNumber(number) {
    windows.open("messages");
    if (typeof number === "string" && number.length > 0) void this.openConversation(number);
  }
}

export default new Messages();
