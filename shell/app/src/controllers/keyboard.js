import { Controller } from "@lightstart/light/controller/class";
import { event, signal } from "@lightstart/light/signals";
import navigation, { LAYER } from "./navigation.js";
import system from "./system.js";
import { backend } from "../lib/backend/index.js";
import {
  isDoubleSpace,
  isWordChar,
  shiftAfterChar,
  shiftAfterSpace,
  shiftAfterTap,
} from "../lib/keyboard.js";
import { createSuggest } from "../lib/suggest.js";

/** @import { Layer, Shift } from "../lib/keyboard.js" */
/** @import { Offers } from "../lib/suggest.js" */

/**
 * The focused field as carlos-root reads it: the word before its caret (null in a page's field,
 * where only the keyboard's count is known) and whether it is empty.
 * @typedef {{ word: string | null, empty: boolean }} Field
 */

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
  /** @type {ReturnType<typeof setTimeout> | null} */
  _frameTimer = null;
  _lastFrameKeyAt = 0;
  _suggest = createSuggest();
  /** @type {Field} */
  _field = { word: null, empty: false };
  /** @type {import("@lightstart/light/signals").Emitter<void>} */
  blurField = event();
  /** @type {(() => void) | null} */
  _layer = null;

  constructor() {
    super("keyboard");
  }

  connected() {
    this.$own(() => this._layer?.());
    this.$own(() => {
      if (this._frameTimer !== null) clearTimeout(this._frameTimer);
    });
    return null;
  }

  /**
   * Where the learned words are kept (carlos-root hands in the page's storage).
   * @param {import("../lib/suggest.js").SuggestOptions["storage"]} storage
   */
  useStorage(storage) {
    this._suggest = createSuggest({ storage });
  }

  /** A field took the focus. @param {Field} field */
  fieldFocused(field) {
    this._field = field;
    if (system.size.value !== "compact") return;
    this.open();
    this._showOffers(true);
  }

  /**
   * A field in a page's frame (a Browser tab, a site's or a Light app's window) took or lost the
   * focus: on a phone the keyboard follows, a moment late on losing it so moving from one field to
   * the next does not drop and raise it, and not at all while keys are being typed (each key gives
   * the frame its focus back first, which the frame hears as the field losing it and taking it).
   * @param {boolean} editing
   * @param {() => void} refocus gives the frame back the focus before a key goes to it
   */
  frameField(editing, refocus) {
    if (system.size.value !== "compact") return;
    if (this._frameTimer !== null) clearTimeout(this._frameTimer);
    this._frameTimer = null;
    if (editing) {
      this.beforeKey = () => {
        this._lastFrameKeyAt = Date.now();
        refocus();
      };
      this.open();
      return;
    }
    if (Date.now() - this._lastFrameKeyAt < 800) return;
    this._frameTimer = setTimeout(() => {
      this._frameTimer = null;
      this.beforeKey = null;
      this.close();
    }, 400);
  }

  /** The focused field changed (typed into, or its caret moved). @param {Field} field */
  fieldChanged(field) {
    this._field = field;
    if (this.shown.value) this._showOffers(true);
  }

  /** The focus left the fields (not for another field or a page's frame). @returns {void} */
  fieldLeft() {
    this._field = { word: null, empty: false };
    this.close();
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

  /** @returns {string | null} */
  _fieldWord() {
    return this._field.word;
  }

  /** @returns {boolean} */
  _fieldEmpty() {
    return this._field.empty;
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
        this.blurField.emit();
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
