/**
 * @file The tiles above the keys that show the key under each finger, a little wider than the key
 * the thumb hides, with the letter large and light.
 */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html } from "@lightstart/light/html";

/** @typedef {{ text: string, left: number, width: number, bottom: number }} Preview */

class KeyboardPreview extends View.props({
  items: /** @type {import("@lightstart/light/types").TypeDefinition<Preview[]>} */ (T.array({ defaultValue: [] })),
}) {
  render() {
    return html`${this.items.map((preview) => {
      const style = "left:" + String(preview.left) + "px;width:" + String(preview.width) + "px;bottom:" + String(preview.bottom) + "px";
      return html`<div class="preview" style=${style}>${preview.text}</div>`;
    })}`;
  }
}

View.register("carlos-keyboard-preview", KeyboardPreview);
