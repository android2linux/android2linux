/**
 * @file The keyboard's suggestion strip: the words it offers above the keys, the likeliest in the
 * middle and a step brighter; a tap on one is the board's press to read and type.
 */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html } from "@lightstart/light/html";

class KeyboardStrip extends View.props({
  offers: /** @type {import("@lightstart/light/types").TypeDefinition<string[]>} */ (T.array({ defaultValue: [] })),
  shown: T.boolean({ defaultValue: false }),
}) {
  render() {
    return html`
      <div class="sugg" data-shown=${this.shown ? "true" : "false"}>
        ${this.offers.map((text, index) => html`<button type="button" tabindex="-1" class=${index === 1 ? "best" : ""} data-offer=${String(index)}>${text}</button>`)}
      </div>`;
  }
}

View.register("carlos-keyboard-strip", KeyboardStrip);
