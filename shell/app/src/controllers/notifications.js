import { Controller } from "@lightstart/light/controller/class";
import { computed, signal } from "@lightstart/light/signals";
import preferences from "./preferences.js";
import system from "./system.js";

/**
 * A notice: from an app, with a title, a first line of text, what a tap opens, and up to two
 * actions. One banner shows at a time on a phone, for five seconds (ten with actions); the list
 * keeps the last fifty for quick settings. Do not disturb keeps them in the list without a banner.
 * @typedef {{ label: string, run: () => void, primary: boolean }} NoticeAction
 * @typedef {{ id: string, app: string, appName: string, title: string, text: string, onOpen: (() => void) | null, actions: NoticeAction[], record: import("../../../contract.ts").App | null }} Notice
 * @typedef {{ app?: string, appName?: string, title?: string, text?: string, onOpen?: () => void, actions?: { label?: string, run?: () => void, primary?: boolean }[], record?: import("../../../contract.ts").App | null }} NoticeOptions
 */

const SHOW_MS = 5000;
const SHOW_ACTIONS_MS = 10000;
const MAX_ACTIONS = 2;
const LIMIT = 50;

class Notifications extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<Notice[]>} */
  items = signal(/** @type {Notice[]} */ ([]));
  /** The notice showing as a banner, or null. @type {import("@lightstart/light/signals").Signal<Notice | null>} */
  banner = signal(/** @type {Notice | null} */ (null));
  quiet = computed(() => preferences.saved.value?.quiet === true);
  /** @type {string[]} */
  _pending = [];
  /** @type {ReturnType<typeof setTimeout> | null} */
  _timer = null;
  _seq = 0;

  constructor() {
    super("notifications");
  }

  connected() {
    this.$own(() => {
      if (this._timer !== null) clearTimeout(this._timer);
    });
    return null;
  }

  /**
   * @param {NoticeOptions} [options]
   * @returns {string} the notice's id
   */
  notify(options = {}) {
    /** @type {NoticeAction[]} */
    const actions = [];
    for (const entry of options.actions ?? []) {
      if (actions.length >= MAX_ACTIONS || typeof entry.run !== "function") continue;
      actions.push({ label: String(entry.label ?? ""), run: entry.run, primary: entry.primary === true });
    }
    const notice = {
      id: "n" + String(++this._seq),
      app: typeof options.app === "string" && options.app.length > 0 ? options.app : "files",
      appName: typeof options.appName === "string" ? options.appName : "",
      title: String(options.title ?? ""),
      text: String(options.text ?? "").split("\n")[0],
      onOpen: typeof options.onOpen === "function" ? options.onOpen : null,
      actions,
      record: options.record ?? null,
    };
    this.items.value = [notice, ...this.items.value].slice(0, LIMIT);
    if (!this.quiet.value) this._pending.push(notice.id);
    this._pump();
    return notice.id;
  }

  _pump() {
    if (this.quiet.value || this.banner.value !== null) return;
    while (this._pending.length > 0) {
      const id = this._pending.shift();
      const notice = this.items.value.find((item) => item.id === id);
      if (notice === undefined || system.size.value !== "compact") continue;
      this.banner.value = notice;
      this._timer = setTimeout(() => this.dismiss(notice.id), notice.actions.length > 0 ? SHOW_ACTIONS_MS : SHOW_MS);
      return;
    }
  }

  /** @param {string} id */
  dismiss(id) {
    this.items.value = this.items.value.filter((item) => item.id !== id);
    this._pending = this._pending.filter((pending) => pending !== id);
    if (this.banner.value?.id === id) this._hideBanner();
  }

  /** Takes the banner off the screen and leaves its notice in the list (a screenshot about to be taken). @returns {void} */
  clearBanner() {
    if (this.banner.value !== null) this._hideBanner();
  }

  _hideBanner() {
    if (this._timer !== null) clearTimeout(this._timer);
    this._timer = null;
    this.banner.value = null;
    setTimeout(() => this._pump(), 150);
  }

  /** @param {Notice} notice */
  open(notice) {
    notice.onOpen?.();
    this.dismiss(notice.id);
  }

  /**
   * @param {Notice} notice
   * @param {NoticeAction} action
   */
  act(notice, action) {
    try {
      action.run();
    } finally {
      this.dismiss(notice.id);
    }
  }

  /** @param {boolean} on */
  async setQuiet(on) {
    await preferences.save({ quiet: on });
    if (on) {
      this._pending = [];
      if (this.banner.value !== null) this._hideBanner();
    }
  }

  clear() {
    this.items.value = [];
    this._pending = [];
    if (this.banner.value !== null) this._hideBanner();
  }
}

export default new Notifications();
