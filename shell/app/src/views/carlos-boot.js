import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import { effect } from "@lightstart/light/signals";
import app from "../app.js";
import boot from "../controllers/boot.js";

const NAME = app.title ?? app.name;

class BootView extends View {
  connected() {
    this.id = "boot";
    this.setAttribute("aria-hidden", "true");
    const applied = effect(() => {
      this.hidden = boot.done.value;
      this.style.display = boot.done.value ? "none" : "";
    });
    this.$own(() => applied.dispose());
  }

  firstUpdated() {
    void boot.play(this);
  }

  render() {
    return html`
      <div class="boot-picture"></div>
      <div class="boot-glow"></div>
      <div class="boot-stage">
        <div class="boot-name">${[...NAME].map((character) => html`<span class=${character === " " ? "boot-letter space" : "boot-letter"}>${character}</span>`)}</div>
        <div class="boot-rule"></div>
        <div class="boot-caption">${boot.caption.value}</div>
      </div>
    `;
  }
}

View.register("carlos-boot", BootView);
