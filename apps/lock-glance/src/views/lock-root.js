import View from "@lightstart/light";
import { html } from "@lightstart/light/html";

class LockRoot extends View {
  render() {
    return html`<lock-face></lock-face>`;
  }
}

View.register("lock-root", LockRoot);
