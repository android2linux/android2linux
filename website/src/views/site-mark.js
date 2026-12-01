/** @file The mustache, in `currentColor`, cropped to its ink. */
import View from "@lightstart/light";
import { html, svg } from "@lightstart/light/html";
import { MUSTACHE } from "../lib/brand.js";

class SiteMark extends View {
  render() {
    return html`<svg viewBox="6 76 244 102" aria-hidden="true">${svg`<path d=${MUSTACHE} fill="currentColor"></path>`}</svg>`;
  }
}

View.register("site-mark", SiteMark);
