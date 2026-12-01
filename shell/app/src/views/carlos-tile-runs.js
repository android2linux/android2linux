import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import T from "@lightstart/light/types";
import start from "../controllers/start.js";

/** @import { HomeTile } from "../lib/home.js" */

class RunsTile extends View.props({
  entry: /** @type {import("@lightstart/light/types").TypeDefinition<HomeTile | null>} */ (T.object({ attribute: false, defaultValue: null })),
}) {
  connected() {
    this.classList.add("tile", "runs");
    this.setAttribute("role", "button");
    this.setAttribute("tabindex", "0");
    this.addEventListener("click", () => {
      if (start.runs.value === null) start.launch("tasks");
    });
  }

  render() {
    const runs = start.runs.value;
    const door = runs === null;
    this.dataset.role = door ? "door" : "live";
    this.classList.toggle("has-glyph", door);
    this.style.setProperty("--tile", door ? "var(--app-tasks)" : "var(--cyan)");
    if (door) this.style.setProperty("--mark", "#ff6b81");
    else this.style.removeProperty("--mark");
    this.setAttribute("aria-label", door ? "Tasks" : "Runs");
    if (door) return html`<span class="glyph"><lc-icon name="os-app-tasks"></lc-icon></span><span class="name">Tasks</span>`;
    return html`
      <span class="name">Runs</span>
      <div class="live"><span class="big">${runs.distance.toFixed(1)}</span><span class="line">${(runs.unit ?? "km") + " · " + (runs.period ?? "week")}</span></div>
    `;
  }
}

View.register("carlos-tile-runs", RunsTile);
