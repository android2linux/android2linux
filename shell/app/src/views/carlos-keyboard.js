import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import keyboard from "../controllers/keyboard.js";
import {
  LETTERS,
  REPEAT_DELAY,
  REPEAT_EVERY,
  SYMBOLS,
  VARIANT_DELAY,
  variantsFor,
} from "../lib/keyboard.js";
import { animate } from "../attach/motion.js";

/** @typedef {{ key: string, base: string, char: string | null, action: string | null, repeat: boolean, variants: string[] }} Entry */
/** @typedef {{ text: string, left: number, width: number, bottom: number }} Preview */
/** @typedef {{ bottom: number, left: number, chars: string[], over: string | null }} Popup */
/** @typedef {{ id: number, key: string, base: string, char: string | null, action: string | null, repeat: boolean, variants: string[], timer: number | null, preview: Preview | null, popup: Popup | null }} Press */

class KeyboardView extends View {
  /** @type {Map<number, Press>} */
  _presses = new Map();
  /** @type {Animation | null} */
  _slide = null;
  _lastShown = false;

  connected() {
    this.classList.add("keyboard");
    this.id = "keyboard";
    this.hidden = !keyboard.shown.value;
    this._lastShown = keyboard.shown.value;
    this.addEventListener("pointerdown", this._onDown);
    this.addEventListener("pointermove", this._onMove);
    this.addEventListener("pointerup", this._onUp);
    this.addEventListener("pointercancel", this._onCancel);
    this.$own(() => {
      this.removeEventListener("pointerdown", this._onDown);
      this.removeEventListener("pointermove", this._onMove);
      this.removeEventListener("pointerup", this._onUp);
      this.removeEventListener("pointercancel", this._onCancel);
      this._clearPresses();
      this._slide?.cancel();
    });
  }

  updated() {
    const shown = keyboard.shown.value;
    if (shown === this._lastShown) return;
    this._lastShown = shown;
    this._slide?.cancel();
    this._slide = null;
    if (shown) {
      this.hidden = false;
      this._slide = animate(this, [{ transform: "translateY(100%)" }, { transform: "translateY(0)" }], { easing: "spring:snappy", fill: "backwards" });
      const rise = this._slide;
      rise.finished.then(() => {
        if (this._slide === rise) this._slide = null;
      }, () => undefined);
      return;
    }
    const fall = animate(this, [{ transform: "translateY(0)" }, { transform: "translateY(100%)" }], { duration: "leave", easing: "ease-in", fill: "forwards" });
    this._slide = fall;
    fall.finished.then(() => {
      if (this._slide !== fall) return;
      this._slide = null;
      this.hidden = true;
      fall.cancel();
    }, () => undefined);
  }

  /** @param {string} key @returns {boolean} */
  _isDown(key) {
    for (const press of this._presses.values()) if (press.key === key) return true;
    return false;
  }

  /** @param {string} key @returns {Element | null} */
  _elementOfKey(key) {
    for (const element of this.querySelectorAll("button.key")) if (element.getAttribute("data-key") === key) return element;
    return null;
  }

  /** @param {number} x @param {number} y @returns {Element | null} */
  _nearest(x, y) {
    /** @type {Element | null} */
    let best = null;
    let bestDistance = Infinity;
    for (const element of this.querySelectorAll("button.key")) {
      const rect = element.getBoundingClientRect();
      const dx = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
      const dy = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = element;
      }
    }
    return best;
  }

  /** @param {Element} element @returns {Entry} */
  _entryOf(element) {
    const char = element.getAttribute("data-char");
    const base = element.getAttribute("data-base") ?? "";
    const action = element.getAttribute("data-action");
    const key = element.getAttribute("data-key") ?? base;
    return {
      key,
      base,
      char,
      action,
      repeat: element.getAttribute("data-repeat") === "true",
      variants: char === null ? [] : variantsFor(keyboard.layer.value, base, keyboard.shift.value),
    };
  }

  _paint() {
    void this.$requestUpdate();
  }

  /** @param {Press} press */
  _showPreview(press) {
    const element = this._elementOfKey(press.key);
    if (element === null) return;
    const keyRect = element.getBoundingClientRect();
    const baseRect = this.getBoundingClientRect();
    press.preview = {
      text: element.textContent ?? "",
      left: keyRect.left - baseRect.left - 7,
      width: keyRect.width + 14,
      bottom: baseRect.bottom - keyRect.top + 6,
    };
    this._paint();
  }

  /** @param {Press} press */
  _showVariants(press) {
    press.timer = null;
    press.preview = null;
    const element = this._elementOfKey(press.key);
    if (element === null) return;
    const keyRect = element.getBoundingClientRect();
    const baseRect = this.getBoundingClientRect();
    const chars = press.variants;
    const width = chars.length * 40 + Math.max(0, chars.length - 1) * 4 + 8;
    const half = width / 2;
    const center = keyRect.left - baseRect.left + keyRect.width / 2;
    press.popup = {
      bottom: baseRect.bottom - keyRect.top + 6,
      left: Math.max(half + 4, Math.min(center, baseRect.width - half - 4)),
      chars,
      over: null,
    };
    this._paint();
  }

  /** @param {Press} press @param {number} x @param {number} y @returns {string | null} */
  _pickAt(press, x, y) {
    const popup = this.querySelector('[data-press="' + String(press.id) + '"]');
    if (!(popup instanceof Element)) return null;
    for (const variant of popup.querySelectorAll(".variant")) {
      const rect = variant.getBoundingClientRect();
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return variant.getAttribute("data-char");
    }
    return null;
  }

  /** @param {string | null} action */
  _act(action) {
    if (action === "shift") keyboard.tapShift();
    else if (action === "layer") keyboard.toggleLayer();
    else if (action === "backspace") keyboard.pressBackspace();
    else if (action === "space") keyboard.typeSpace();
    else if (action === "enter") keyboard.pressEnter();
  }

  /** @param {Press} press */
  _endPress(press) {
    this._presses.delete(press.id);
    if (press.timer !== null) {
      window.clearTimeout(press.timer);
      window.clearInterval(press.timer);
      press.timer = null;
    }
    press.preview = null;
    press.popup = null;
    if (this.hasPointerCapture(press.id)) this.releasePointerCapture(press.id);
    this._paint();
  }

  /** @param {Press} press @param {string} char */
  _typeFrom(press, char) {
    this._endPress(press);
    keyboard.typeChar(char);
  }

  _clearPresses() {
    for (const press of this._presses.values())
      if (press.timer !== null) {
        window.clearTimeout(press.timer);
        window.clearInterval(press.timer);
      }

    this._presses.clear();
  }

  /** @param {Press} press @param {Entry} entry */
  _onEntry(press, entry) {
    if (press.timer !== null) {
      window.clearTimeout(press.timer);
      press.timer = null;
    }
    press.key = entry.key;
    press.base = entry.base;
    press.char = entry.char;
    press.action = entry.action;
    press.repeat = entry.repeat;
    press.variants = entry.variants;
    press.timer = entry.variants.length > 0 ? window.setTimeout(() => this._showVariants(press), VARIANT_DELAY) : null;
    this._showPreview(press);
  }

  /** @param {PointerEvent} event */
  _onDown(event) {
    event.preventDefault();
    if (event.target instanceof Element) {
      const offer = event.target.closest("[data-offer]");
      if (offer !== null) {
        void keyboard.acceptOffer(Number(offer.getAttribute("data-offer")));
        return;
      }
    }
    for (const other of [...this._presses.values()]) {
      const char = other.char;
      if (char !== null && other.popup === null) this._typeFrom(other, char);
    }
    const element = this._nearest(event.clientX, event.clientY);
    if (element === null) return;
    try {
      this.setPointerCapture(event.pointerId);
    } catch {
    }
    const entry = this._entryOf(element);
    const press = /** @type {Press} */ ({
      id: event.pointerId,
      key: entry.key,
      base: entry.base,
      char: entry.char,
      action: entry.action,
      repeat: entry.repeat,
      variants: entry.variants,
      timer: null,
      preview: null,
      popup: null,
    });
    this._presses.set(event.pointerId, press);
    if (entry.char === null) {
      this._act(entry.action);
      if (entry.repeat)
        press.timer = window.setTimeout(() => {
          press.timer = window.setInterval(() => this._act(entry.action), REPEAT_EVERY);
        }, REPEAT_DELAY);

      this._paint();
      return;
    }
    this._showPreview(press);
    if (entry.variants.length > 0) press.timer = window.setTimeout(() => this._showVariants(press), VARIANT_DELAY);
  }

  /** @param {PointerEvent} event */
  _onMove(event) {
    const press = this._presses.get(event.pointerId);
    if (press === undefined || press.char === null) return;
    if (press.popup !== null) {
      const next = this._pickAt(press, event.clientX, event.clientY);
      if (next !== press.popup.over) {
        press.popup.over = next;
        this._paint();
      }
      return;
    }
    const element = this._nearest(event.clientX, event.clientY);
    if (element === null) return;
    const entry = this._entryOf(element);
    if (entry.key !== press.key && entry.char !== null) this._onEntry(press, entry);
  }

  /** @param {PointerEvent} event */
  _onUp(event) {
    const press = this._presses.get(event.pointerId);
    if (press === undefined) return;
    if (press.char === null) {
      this._endPress(press);
      return;
    }
    if (press.popup !== null) {
      const choice = this._pickAt(press, event.clientX, event.clientY) ?? press.popup.over;
      const element = this._nearest(event.clientX, event.clientY);
      const entry = element === null ? null : this._entryOf(element);
      if (choice !== null) this._typeFrom(press, choice);
      else if (entry !== null && entry.key === press.key) this._typeFrom(press, press.char);
      else this._endPress(press);
      return;
    }
    this._typeFrom(press, press.char);
  }

  /** @param {PointerEvent} event */
  _onCancel(event) {
    const press = this._presses.get(event.pointerId);
    if (press !== undefined) this._endPress(press);
  }

  render() {
    const shown = keyboard.shown.value;
    const layer = keyboard.layer.value;
    const shift = keyboard.shift.value;
    const offers = keyboard.offers.value;
    const chars = layer === "letters" ? LETTERS : SYMBOLS;
    const upper = layer === "letters" && shift !== "off";
    /** @param {string} base */
    const charKey = (base) => {
      const label = upper ? base.toUpperCase() : base;
      const key = "char:" + base;
      return html`<button type="button" tabindex="-1" class=${"key" + (this._isDown(key) ? " down" : "")} data-key=${key} data-base=${base} data-char=${label}>${label}</button>`;
    };
    /**
     * @param {string} action
     * @param {import("@lightstart/light/html").TemplateValue} content
     * @param {string} className
     * @param {string} key
     */
    const actionKey = (action, content, className, key) => html`<button type="button" tabindex="-1" class=${"key " + className + (this._isDown(key) ? " down" : "")} data-action=${action} data-key=${key} data-repeat=${action === "backspace" ? "true" : "false"}>${content}</button>`;
    const shiftClass = "wide mod shift" + (shift === "once" ? " on" : shift === "lock" ? " on lock" : "");
    const third = layer === "letters"
      ? html`${actionKey("shift", html`<lc-icon name="os-shift"></lc-icon>`, shiftClass, "action:shift")}${[...chars[2]].map(charKey)}${actionKey("backspace", html`<lc-icon name="os-backspace"></lc-icon>`, "wide mod", "action:backspace")}`
      : html`${actionKey("layer", "abc", "wide mod", "action:layer")}${[...chars[2]].map(charKey)}${actionKey("backspace", html`<lc-icon name="os-backspace"></lc-icon>`, "wide mod", "action:backspace")}`;
    const strip = html`
      <div class="sugg" data-shown=${shown ? "true" : "false"}>
        ${offers.map((text, index) => html`<button type="button" tabindex="-1" class=${index === 1 ? "best" : ""} data-offer=${String(index)}>${text}</button>`)}
      </div>`;
    const previews = [...this._presses.values()].flatMap((press) => {
      const preview = press.preview;
      if (preview === null) return [];
      const style = "left:" + String(preview.left) + "px;width:" + String(preview.width) + "px;bottom:" + String(preview.bottom) + "px";
      return [html`<div class="preview" style=${style}>${preview.text}</div>`];
    });
    const popups = [...this._presses.values()].flatMap((press) => {
      const popup = press.popup;
      if (popup === null) return [];
      const style = "left:" + String(popup.left) + "px;bottom:" + String(popup.bottom) + "px";
      return [html`
        <div class="variants" data-press=${String(press.id)} style=${style}>
          ${popup.chars.map((char) => html`<button type="button" tabindex="-1" class=${"variant" + (popup.over === char ? " over" : "")} data-char=${char}>${char}</button>`)}
        </div>`];
    });
    return html`
      ${strip}
      <div class="row">${[...chars[0]].map(charKey)}</div>
      <div class=${"row" + (chars[1].length < 10 ? " inset" : "")}>${[...chars[1]].map(charKey)}</div>
      <div class="row">${third}</div>
      <div class="row">
        ${actionKey("layer", layer === "letters" ? "&123" : "abc", "wide mod", "action:layer")}
        ${charKey(",")}
        ${actionKey("space", "space", "space", "action:space")}
        ${charKey(".")}
        ${actionKey("enter", html`<lc-icon name="os-enter"></lc-icon>`, "wide enter", "action:enter")}
      </div>
      ${previews}
      ${popups}
    `;
  }
}

View.register("carlos-keyboard", KeyboardView);
