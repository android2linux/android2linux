/**
 * @file A row of the keyboard's characters: the keys of one layout line, each marked down while a
 * finger holds it; the board's presses read the keys' data.
 */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html } from "@lightstart/light/html";

class KeyboardRow extends View.props({
  chars: T.string({ defaultValue: "" }),
  upper: T.boolean({ defaultValue: false }),
  down: /** @type {import("@lightstart/light/types").TypeDefinition<string[]>} */ (T.array({ defaultValue: [] })),
  inset: T.boolean({ defaultValue: false }),
}) {
  /** @param {string} base */
  _key(base) {
    const label = this.upper ? base.toUpperCase() : base;
    const key = "char:" + base;
    return html`<button type="button" tabindex="-1" class=${"key" + (this.down.includes(key) ? " down" : "")} data-key=${key} data-base=${base} data-char=${label}>${label}</button>`;
  }

  render() {
    return html`<div class=${"row" + (this.inset ? " inset" : "")}>${[...this.chars].map((base) => this._key(base))}</div>`;
  }
}

View.register("carlos-keyboard-row", KeyboardRow);
