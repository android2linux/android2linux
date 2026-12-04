import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import screenshot from "../controllers/screenshot.js";

class ScreenFlashView extends View {
  render() {
    return screenshot.flash.value ? html`<div class="screen-flash" aria-hidden="true"></div>` : nothing;
  }
}

View.register("carlos-screen-flash", ScreenFlashView);
