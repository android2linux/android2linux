/**
 * @file The accents or symbols a held key offers, a row above the key; the chosen one is marked
 * over, and the board's press reads the keys' data to take it where the finger lifts.
 */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html } from "@lightstart/light/html";

/** @typedef {{ left: number, bottom: number, chars: string[], over: string | null }} Popup */
/** @typedef {Popup & { id: number }} VariantItem */

class KeyboardVariants extends View.props({
  items: /** @type {import("@lightstart/light/types").TypeDefinition<VariantItem[]>} */ (T.array({ defaultValue: [] })),
}) {
  render() {
    return html`${this.items.map((popup) => {
      const style = "left:" + String(popup.left) + "px;bottom:" + String(popup.bottom) + "px";
      return html`
        <div class="variants" data-press=${String(popup.id)} style=${style}>
          ${popup.chars.map((char) => html`<button type="button" tabindex="-1" class=${"variant" + (popup.over === char ? " over" : "")} data-char=${char}>${char}</button>`)}
        </div>`;
    })}`;
  }
}

View.register("carlos-keyboard-variants", KeyboardVariants);
