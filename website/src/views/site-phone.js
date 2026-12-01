/**
 * @file The live phone: the carlOS app (its own build, at the `os` argument's address,
 * os.trycarlos.dev unless the query names another) in a flat frame, sized to the window's height,
 * opened on the demo backend, set up and in the look `phone` names. The prerendered page carries the
 * default address; once it runs, the frame follows the page's own arguments.
 */
import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import app from "../app.js";

const ACCENT = "0abfbc";

class SitePhone extends View {
  _scale = 0.64;

  connected() {
    if (typeof window === "undefined") return;
    const fit = () => {
      const room = window.innerWidth <= 900 ? Math.min(window.innerHeight * 0.9, 760) : window.innerHeight * 0.64;
      this._scale = Math.max(0.45, Math.min(1, room / 844));
      this.style.setProperty("--s", String(this._scale));
    };
    fit();
    window.addEventListener("resize", fit);
    this.$own(() => window.removeEventListener("resize", fit));
  }

  updated() {
    const frame = this.querySelector("iframe");
    const wanted = this.source();
    if (frame !== null && frame.getAttribute("src") !== wanted) frame.setAttribute("src", wanted);
  }

  source() {
    const base = app.args.string("os") ?? "https://os.trycarlos.dev/";
    const look = app.args.string("phone") === "palette" ? "&theme=solid&look=palette" : "&theme=dark&background=aurora-hills";
    return base + "?backend=demo&setup=skip&unlock=auto&accent=" + ACCENT + look;
  }

  render() {
    return html`
      <div class="phone" id="phone">
        <div class="screen"><iframe title="carlOS, running" src=${this.source()} loading="lazy"></iframe></div>
        <div class="live"><i></i>Running in this tab · tap around</div>
      </div>
    `;
  }
}

View.register("site-phone", SitePhone);
