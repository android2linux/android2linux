import { defineComponent } from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";

/**
 * @file A Metro tile: a full-bleed coloured square with its mark in the middle, its name in the
 * corner, and, for a live tile, a number or label in the body. The grid's data attributes on the
 * caller choose how many columns and steps it takes; a door shows a glyph, a live tile a number,
 * and a content tile its own body.
 */

export default defineComponent({
  tag: "carlos-tile",
  style: true,
  props: {
    role: "door",
    name: "",
    count: "",
    ink: false,
    color: "",
    mark: "",
  },

  render() {
    const role = this.role === "live" || this.role === "content" ? this.role : "door";
    if (this.color.length > 0) this.style.setProperty("--carlos-tile-color", this.color);
    else this.style.removeProperty("--carlos-tile-color");
    if (this.mark.length > 0) this.style.setProperty("--carlos-tile-mark", this.mark);
    else this.style.removeProperty("--carlos-tile-mark");
    this.toggleAttribute("data-ink", this.ink === true);
    this.dataset.role = role;
    return html`
      <slot name="cover" part="carlos-tile-cover"></slot>
      ${role === "content" ? nothing : html`<span class="glyph" part="carlos-tile-glyph"><slot name="glyph"></slot></span><div class="live" part="carlos-tile-live"><slot name="live"></slot></div>`}
      <slot part="carlos-tile-body"></slot>
      ${this.name.length > 0 ? html`<span class="name" part="carlos-tile-name">${this.name}</span>` : nothing}
      ${this.count.length > 0 ? html`<span class="count" part="carlos-tile-count">${this.count}</span>` : nothing}
    `;
  },
});

/**
 * Tile
 *
 * @component
 * @tag carlos-tile
 *
 * A Metro tile: the app's colour fills it, the mark sits in the middle, the name in the corner,
 * and a live tile shows its number or label through the `live` slot. A caller puts the grid's
 * `data-cols`, `data-steps` and `data-priority` on the host and hands the colour in through the
 * `color` prop or `--carlos-tile-color`, so the tile never names a literal. Without one it
 * inherits its host's paint, which keeps the theme's glass, dark and tinted tile looks.
 *
 * @prop {"door"|"live"|"content"} role What the tile is: a door with a glyph, a live number, or a body.
 * @prop {string} name The word in the corner, left out when empty.
 * @prop {string} count A count badge in the corner, left out when empty.
 * @prop {boolean} ink Dark text for a light tile.
 * @prop {string} color The tile's colour, a theme name or the app's colour.
 * @prop {string} mark The glyph's colour on a door, a theme name or the app's colour.
 *
 * @slot glyph - The mark: a `carlos-app-mark` used bare, an `lc-icon`, an image or letters.
 * @slot live - The number or label a live tile shows.
 * @slot cover - The photo or album art a content tile fills itself with.
 * @slot - The body of a content tile.
 *
 * @part carlos-tile-cover - The cover slot, a transparent box so its content lays out in the tile.
 * @part carlos-tile-glyph - The mark's box.
 * @part carlos-tile-live - The live number or label.
 * @part carlos-tile-body - The default slot's container.
 * @part carlos-tile-name - The name in the corner.
 * @part carlos-tile-count - The count badge.
 *
 * @cssprop --carlos-tile-color - The tile's colour.
 * @cssprop --carlos-tile-background - A background that overrides the colour, inherited by default.
 * @cssprop --carlos-tile-mark - The mark's colour.
 * @cssprop --carlos-tile-ink - The ink used when `ink` is set.
 * @cssprop --carlos-tile-name-font - The name's font.
 * @cssprop --carlos-tile-name-color - The name's colour.
 * @cssprop --carlos-tile-glyph-size - The mark's size.
 * @cssprop --carlos-tile-live-big-size - A live tile's number size.
 */
