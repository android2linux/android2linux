/**
 * @file The phone's bar (design/GUIDELINES.md, "The navigation bar"), Windows Phone's order with
 * carlOS's mark: Back (held, the switcher; with the keyboard up, it closes the keyboard), the
 * mustache (Start; tapped twice, or once on the home itself, the switcher) and Search. A swipe up from the bar opens the
 * switcher too. A finger landing on a button gives a short vibration on carlOS, as on Android.
 */
import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import keyboard from "../controllers/keyboard.js";
import windows from "../controllers/windows.js";
import { HOLD_MS, held, homeOpensSwitcher, secondTap, swipedUp } from "../lib/navbar.js";
import start from "../controllers/start.js";
import { backend, isNative } from "../lib/backend/index.js";

const keepFocus = (/** @type {Event} */ event) => event.preventDefault();

class NavBar extends View {
  /** @type {{ id: number, x: number, y: number, at: number } | null} */
  _press = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  _hold = null;
  _consumed = false;
  /** @type {number | null} */
  _lastHome = null;

  connected() {
    this.addEventListener("pointerdown", (event) => {
      keepFocus(event);
      this._press = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp };
      this._consumed = false;
      this.setPointerCapture(event.pointerId);
      const target = event.target instanceof Element ? event.target.closest("button") : null;
      if (target !== null && isNative()) void Promise.resolve(backend().call.haptic()).catch(() => false);
      if (target?.dataset.nav === "back" && !keyboard.shown.value)
        this._hold = setTimeout(() => {
          this._hold = null;
          this._consumed = true;
          void windows.switcher();
        }, HOLD_MS);

    });
    this.addEventListener("pointermove", (event) => {
      const press = this._press;
      if (press === null || event.pointerId !== press.id || this._consumed) return;
      if (swipedUp(event.clientX - press.x, event.clientY - press.y)) {
        this._cancelHold();
        this._consumed = true;
        void windows.switcher();
      }
    });
    const end = (/** @type {PointerEvent} */ event) => {
      const press = this._press;
      if (press === null || event.pointerId !== press.id) return;
      this._press = null;
      this._cancelHold();
      if (event.type !== "pointerup" || this._consumed || held(press.at, event.timeStamp)) return;
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("carlos-navbar button");
      if (target instanceof HTMLElement) this._tap(target.dataset.nav ?? "", event.timeStamp);
    };
    this.addEventListener("pointerup", end);
    this.addEventListener("pointercancel", end);
    this.$own(() => this._cancelHold());
    return null;
  }

  _cancelHold() {
    if (this._hold === null) return;
    clearTimeout(this._hold);
    this._hold = null;
  }

  /**
   * @param {string} which
   * @param {number} now
   */
  _tap(which, now) {
    if (which === "back") windows.back();
    else if (which === "home") {
      if (homeOpensSwitcher({
        app: windows.front.value !== null,
        search: document.querySelector("carlos-search:not([hidden])") !== null,
        quick: document.querySelector("#quicksettings.open") !== null,
        switcher: document.querySelector("#switcher:not([hidden])") !== null,
        list: start.listShown.value,
        locked: document.body.classList.contains("locked"),
      })) {
        this._lastHome = null;
        void windows.switcher();
        return;
      }
      if (secondTap(this._lastHome, now)) {
        this._lastHome = null;
        void windows.switcher();
        return;
      }
      this._lastHome = now;
      windows.home();
    } else if (which === "search") void this._search();
  }

  async _search() {
    const { default: search } = await import("../controllers/search.js");
    search.open();
  }

  /**
   * A keyboard's Enter or Space on a button: the same as a tap (a hold has no keyboard form; the
   * switcher is the mustache pressed twice).
   * @param {KeyboardEvent} event
   */
  _key(event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    const target = event.target instanceof HTMLElement ? event.target : null;
    this._tap(target?.dataset.nav ?? "", event.timeStamp);
  }

  render() {
    const typing = keyboard.shown.value;
    return html`
      <button type="button" data-nav="back" aria-label=${typing ? "Close the keyboard" : "Back, hold for the switcher"} @keydown=${(/** @type {KeyboardEvent} */ e) => this._key(e)}><lc-icon name=${typing ? "os-nav-down" : "os-nav-back"}></lc-icon></button>
      <button type="button" data-nav="home" class="nav-home" aria-label="Start" @keydown=${(/** @type {KeyboardEvent} */ e) => this._key(e)}><lc-icon name="os-nav-mustache"></lc-icon></button>
      <button type="button" data-nav="search" aria-label="Search" @keydown=${(/** @type {KeyboardEvent} */ e) => this._key(e)}><lc-icon name="os-search"></lc-icon></button>
    `;
  }
}

View.register("carlos-navbar", NavBar);
