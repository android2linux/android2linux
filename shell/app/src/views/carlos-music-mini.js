/** @file Music's mini player: the strip under the collection, a tap back to now playing. */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html, nothing } from "@lightstart/light/html";

/** @typedef {{ type: "now" }} MiniEvent */

class MusicMini extends View.props({
  hasTrack: T.boolean({ defaultValue: false }),
  cover: T.string({ defaultValue: "" }),
  title: T.string({ defaultValue: "" }),
  artist: T.string({ defaultValue: "" }),
  playing: T.boolean({ defaultValue: false }),
}) {
  render() {
    if (!this.hasTrack) return nothing;
    const cover = this.cover;
    return html`<button type="button" class="music-mini" @click=${() => this.$emit("carlos-music-mini", { type: "now" })}>
      <span class=${"music-mini-cover" + (cover.length === 0 ? " empty" : "")} style=${cover.length === 0 ? "" : 'background-image:url("' + cover + '")'}>
        ${cover.length === 0 ? html`<lc-icon name="os-music" size="48"></lc-icon>` : nothing}
      </span>
      <span class="music-mini-text">
        <span class="music-mini-title">${this.title}</span>
        <span class="music-mini-artist">${this.artist}</span>
      </span>
      <span class="music-mini-play"><lc-icon name=${"os-" + (this.playing ? "pause" : "play")} size="22"></lc-icon></span>
    </button>`;
  }
}

View.register("carlos-music-mini", MusicMini);
