import T from "@lightstart/light/types";
import { defineComponent } from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";

/**
 * @file An app's commands, as one bar on the desktop and as ringed circles over a short label on
 * a phone, from the same items.
 */

/**
 * @typedef {Object} CommandBarItem
 * @property {string} id The word `command` carries when the item is pressed.
 * @property {string} icon An `lc-icon` name.
 * @property {string} short The lowercase label a phone shows under the glyph.
 * @property {string} long The label the desktop row shows.
 * @property {boolean} [primary] The one command the screen exists for.
 * @property {boolean} [active] Whether the item is the current one.
 * @property {boolean} [hidden] Leave the item off the bar.
 * @property {boolean} [disabled] Show the item but do not take a press.
 */

export default defineComponent({
  tag: "carlos-command-bar",
  style: true,
  props: {
    items: /** @type {import("@lightstart/light/types").TypeDefinition<CommandBarItem[]>} */ (T.array({ defaultValue: [] })),
    notice: T.string({ defaultValue: "" }),
    variant: T.string({ defaultValue: "bar", enum: ["bar", "band"] }),
  },
  events: {
    command: T.object({ id: T.string() }),
  },

  /** @param {CommandBarItem} item */
  _pick(item) {
    if (item.disabled === true) return;
    this.$emit("command", { id: item.id });
  },

  render() {
    const items = /** @type {CommandBarItem[]} */ (this.items).filter((item) => item.hidden !== true);
    const notice = /** @type {string} */ (this.notice);
    return html`
      <div part="carlos-command-bar-bar" class=${notice.length > 0 ? "with-notice" : ""} role="toolbar">
        ${notice.length > 0 ? html`<div part="carlos-command-bar-notice">${notice}</div>` : nothing}
        ${items.map((item) => html`
          <button
            type="button"
            part="carlos-command-bar-item"
            class=${item.primary === true ? "primary" : item.active === true ? "active" : ""}
            aria-label=${item.long}
            aria-pressed=${item.active === true ? "true" : nothing}
            ?disabled=${item.disabled === true}
            @click=${() => this._pick(item)}
          >
            <span part="carlos-command-bar-ring"><lc-icon name=${item.icon}></lc-icon></span>
            <span part="carlos-command-bar-label" class="short">${item.short}</span>
            <span part="carlos-command-bar-label" class="long">${item.long}</span>
          </button>
        `)}
      </div>
    `;
  },
});

/**
 * Command bar
 *
 * @component
 * @tag carlos-command-bar
 *
 * An app's commands: a 48 px row of icon and long-label buttons on the desktop, a bottom bar of
 * outlined glyphs over a short lowercase label on a phone, both from the same `items`. A press
 * answers with a `command` event carrying the item's `id`; the view decides what it does.
 *
 * `variant="band"` draws the same items as a floating strip over a canvas, with the label under
 * each glyph and no ring.
 *
 * @prop {CommandBarItem[]} items The commands, in order: `{ id, icon, short, long, primary?, active?, hidden?, disabled? }`
 * @prop {string} notice A line above the commands, such as a count of what is selected; empty draws nothing
 * @prop {"bar" | "band"} variant `bar` is the app's bar, `band` the floating strip over a canvas
 *
 * @part carlos-command-bar-bar - The bar the items sit on
 * @part carlos-command-bar-notice - The line above the commands
 * @part carlos-command-bar-item - One command
 * @part carlos-command-bar-ring - The circle around a phone's glyph
 * @part carlos-command-bar-label - A command's short or long label
 */
