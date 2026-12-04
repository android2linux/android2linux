import { html } from "@lightstart/light/html";
import { defineComponent } from "@lightstart/light";

export default defineComponent({
  tag: "carlos-empty",
  style: true,
  props: {},

  render() {
    return html`<slot></slot>`;
  },
});

/**
 * Empty state
 *
 * @component
 * @tag carlos-empty
 *
 * What a list or a page says when it has nothing to show: a line of secondary text, padded from
 * what is above and below it.
 *
 * @slot - The words
 */
