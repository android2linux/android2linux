import View from "@lightstart/light";
import { html } from "@lightstart/light/html";

class HomeRoot extends View {
  render() {
    return html`<home-face></home-face>`;
  }
}

View.register("home-root", HomeRoot);
