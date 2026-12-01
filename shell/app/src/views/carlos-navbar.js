import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import windows from "../controllers/windows.js";

/** @param {Event} event */
const keepFocus = (event) => event.preventDefault();

class NavBar extends View {
  render() {
    return html`
      <button type="button" aria-label="Apps" @pointerdown=${keepFocus} @click=${() => void windows.switcher()}><lc-icon name="os-nav-recents"></lc-icon></button>
      <button type="button" aria-label="Home" @pointerdown=${keepFocus} @click=${() => windows.home()}><lc-icon name="os-nav-home"></lc-icon></button>
      <button type="button" aria-label="Back" @pointerdown=${keepFocus} @click=${() => windows.back()}><lc-icon name="os-nav-back"></lc-icon></button>
    `;
  }
}

View.register("carlos-navbar", NavBar);
