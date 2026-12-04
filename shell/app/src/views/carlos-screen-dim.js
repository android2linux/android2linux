import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import power from "../controllers/power.js";

class ScreenDimView extends View {
  render() {
    const dim = power.dim.value;
    return dim === "" ? nothing : html`<div class=${"screen-dim " + dim} aria-hidden="true"></div>`;
  }
}

View.register("carlos-screen-dim", ScreenDimView);
