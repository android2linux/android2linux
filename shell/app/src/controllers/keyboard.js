import { Controller } from "@lightstart/light/controller/class";
import { effect, signal } from "@lightstart/light/signals";
import navigation, { LAYER } from "./navigation.js";
import system from "./system.js";
import { backend } from "../lib/backend/index.js";
import {
  EDITABLE,
  isDoubleSpace,
  isWordChar,
  shiftAfterChar,
  shiftAfterSpace,
  shiftAfterTap,
  wordBefore,
} from "../lib/keyboard.js";
import { createSuggest } from "../attach/suggest.js";

/** @import { Layer, Shift } from "../lib/keyboard.js" */
/** @import { Offers } from "../lib/suggest.js" */

class Keyboard extends Controller {
  shown = signal(false);
  /** @type {import("@lightstart/light/signals").Signal<Layer>} */
  layer = signal(/** @type {Layer} */ ("letters"));
  /** @type {import("@lightstart/light/signals").Signal<Shift>} */
  shift = signal(/** @type {Shift} */ ("off"));
  /** @type {import("@lightstart/light/signals").Signal<Offers>} */
  offers = signal(/** @type {Offers} */ (["", "", ""]));
  typed = "";
  word = "";
  lastSpaceAt = 0;
  lastShiftTap = 0;
  /** @type {(() => void) | null} */
  beforeKey = null;
  _suggest = createSuggest();
  /** @type {(() => void) | null} */
  _layer = null;

  constructor() {
    super("keyboard");
  }

  connected() {
    if (typeof document === "undefined") return null;
    const applied = effect(() => {
      document.body.classList.toggle("keyboard-open", this.shown.value);
    });
    this.$own(() => applied.dispose());
    /** @param {FocusEvent} event */
    const focusIn = (event) => {
      if (system.size.value === "compact" && event.target instanceof Element && event.target.matches(EDITABLE)) {
        this.open();
        this._showOffers(true);
      }
    };
    /** @param {Event} event */
    const input = (event) => {
      if (this.shown.value && (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) this._showOffers(true);
    };
    /** @param {FocusEvent} event */
    const focusOut = (event) => {
      if (!(event.target instanceof Element) || !event.target.matches(EDITABLE)) return;
      const next = event.relatedTarget;
      if (next instanceof Element && (next.matches(EDITABLE) || next.tagName === "CONTROLLEDFRAME")) return;
      this.close();
    };
    document.addEventListener("focusin", focusIn);
    document.addEventListener("input", input);
    document.addEventListener("focusout", focusOut);
    this.$own(() => {
      document.removeEventListener("focusin", focusIn);
      document.removeEventListener("input", input);
      document.removeEventListener("focusout", focusOut);
      this._layer?.();
    });
    return null;
  }

  _beforeKey() {
    if (typeof this.beforeKey === "function") this.beforeKey();
  }

  /** @param {string} text */
  _insert(text) {
    const call = backend().call;
    Promise.resolve(call.insertText(text)).catch((error) => {
      void backend().log("warn", "keyboard: " + String(error));
    });
  }

  /** @param {string} key */
  _press(key) {
    const call = backend().call;
    Promise.resolve(call.pressKey(key)).catch((error) => {
      void backend().log("warn", "keyboard: " + String(error));
    });
  }

  /**
   * In a field of the shell's own, the word before the caret is read from the field; in a page's
   * field only the keyboard's count is known.
   * @returns {string | null}
   */
  _fieldWord() {
    const field = document.activeElement;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return null;
    if (typeof field.selectionStart !== "number") return null;
    return wordBefore(field.value, field.selectionStart);
  }

  /** @returns {boolean} */
  _fieldEmpty() {
    const focused = document.activeElement;
    if (!(focused instanceof Element) || !focused.matches(EDITABLE)) return false;
    if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) return focused.value === "";
    return (focused.textContent || "") === "";
  }

  /**
   * @param {boolean} [fromField] after the field itself changed or took focus
   */
  _showOffers(fromField = false) {
    if (fromField) {
      const known = this._fieldWord();
      if (known !== null) this.word = known;
    }
    this.offers.value = this._suggest.suggest(this.word);
  }

  _endWord() {
    if (this.word.length > 0) this._suggest.learn(this.word);
    this.word = "";
    this._showOffers();
  }

  _putLayer() {
    this._layer?.();
    this._layer = navigation.layer({
      priority: LAYER.keyboard,
      back: () => {
        if (!this.shown.value) return false;
        this.close();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        return true;
      },
      home: () => this.close(),
    });
  }

  open() {
    if (this.shown.value) return;
    this.shown.value = true;
    this._putLayer();
    this.typed = "";
    this.lastSpaceAt = 0;
    this.word = "";
    this.offers.value = ["", "", ""];
    this.shift.value = this._fieldEmpty() ? "once" : "off";
    void this._suggest.load();
  }

  close() {
    if (!this.shown.value) return;
    this.shown.value = false;
    this._layer?.();
    this._layer = null;
    this.layer.value = "letters";
    this.shift.value = "off";
    this.typed = "";
    this.lastSpaceAt = 0;
  }

  toggle() {
    if (this.shown.value) this.close();
    else this.open();
  }

  /** @param {string} char */
  typeChar(char) {
    this._beforeKey();
    this._insert(char);
    this.typed = (this.typed + char).slice(-2);
    if (isWordChar(char)) {
      this.word += char;
      this._showOffers();
    } else this._endWord();
    this.shift.value = shiftAfterChar(this.layer.value, this.shift.value, this.typed);
  }

  typeSpace() {
    this._beforeKey();
    this._endWord();
    const now = Date.now();
    if (isDoubleSpace(this.typed, now, this.lastSpaceAt)) {
      this._press("Backspace");
      this._insert(". ");
      this.typed = (this.typed.slice(0, -1) + ". ").slice(-2);
    } else {
      this._insert(" ");
      this.typed = (this.typed + " ").slice(-2);
    }
    this.lastSpaceAt = now;
    this.shift.value = shiftAfterSpace(this.shift.value, this.typed);
  }

  tapShift() {
    this._beforeKey();
    const now = Date.now();
    this.shift.value = shiftAfterTap(this.shift.value, now - this.lastShiftTap);
    this.lastShiftTap = now;
  }

  toggleLayer() {
    this._beforeKey();
    if (this.layer.value === "letters") {
      this.layer.value = "symbols";
      this.shift.value = "off";
    } else this.layer.value = "letters";
  }

  pressBackspace() {
    this._beforeKey();
    this._press("Backspace");
    if (this.word.length > 0) {
      this.word = this.word.slice(0, -1);
      this._showOffers();
    }
  }

  pressEnter() {
    this._beforeKey();
    this._endWord();
    this._press("Enter");
  }

  /**
   * A tap on a suggestion: the word typed so far goes, the suggestion and a space come instead.
   * @param {number} index
   */
  async acceptOffer(index) {
    const choice = this.offers.value[index];
    if (!choice) return;
    const known = this._fieldWord();
    const count = known !== null ? known.length : this.word.length;
    this.word = "";
    this._beforeKey();
    try {
      const call = backend().call;
      for (let i = 0; i < count; i++) await call.pressKey("Backspace");
      await call.insertText(choice + " ");
    } catch (error) {
      void backend().log("warn", "keyboard: " + String(error));
    }
    this._suggest.learn(choice);
    this.typed = (choice + " ").slice(-2);
    this.lastSpaceAt = 0;
    if (this.layer.value === "letters" && this.shift.value === "once") this.shift.value = "off";
  }
}

export default new Keyboard();
