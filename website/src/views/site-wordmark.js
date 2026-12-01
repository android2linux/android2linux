/** @file "carlOS", carl light and OS heavy, as outlines in `currentColor`, `height` px tall. */
import View from "@lightstart/light";
import { html, svg } from "@lightstart/light/html";
import T from "@lightstart/light/types";
import { WORDMARK } from "../lib/brand.js";

class SiteWordmark extends View.props({ height: T.number({ defaultValue: 22 }) }) {
  render() {
    const scale = this.height / WORDMARK.height;
    return html`<svg viewBox=${WORDMARK.viewBox} width=${Math.round(WORDMARK.width * scale)} height=${this.height} role="img" aria-label="carlOS" fill="currentColor">${WORDMARK.letters.map((letter) => svg`<path transform=${letter.transform} d=${letter.d}></path>`)}</svg>`;
  }
}

View.register("site-wordmark", SiteWordmark);
