/**
 * @file Quick settings' head: the time, large, and the date with the battery beside it.
 */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html } from "@lightstart/light/html";

class QuickHead extends View.props({
  time: T.string({ defaultValue: "" }),
  when: T.string({ defaultValue: "" }),
}) {
  render() {
    return html`<div class="qs-head">
      <span class="qs-clock">${this.time}</span>
      <span class="qs-when">${this.when}</span>
    </div>`;
  }
}

View.register("carlos-quick-head", QuickHead);
