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
    this.style.setProperty("--carlos-tile", door ? "var(--color-app-tasks)" : "var(--color-cyan)");
    if (door) this.style.setProperty("--carlos-mark", "#ff6b81");
    else this.style.removeProperty("--carlos-mark");
    this.setAttribute("aria-label", door ? "Tasks" : "Runs");
    if (door) return html`<carlos-tile .role=${"door"} name="Tasks"><span slot="glyph"><lc-icon name="os-app-tasks"></lc-icon></span></carlos-tile>`;
    return html`
      <carlos-tile .role=${"live"} name="Runs">
        <span slot="live" class="big">${runs.distance.toFixed(1)}</span>
        <span slot="live" class="line">${(runs.unit ?? "km") + " · " + (runs.period ?? "week")}</span>
      </carlos-tile>
    `;
  }
}

View.register("carlos-tile-runs", RunsTile);
