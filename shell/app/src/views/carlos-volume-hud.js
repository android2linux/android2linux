import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import volumeHud from "../controllers/volume-hud.js";

class VolumeHudView extends View {
  render() {
    const shown = volumeHud.shown.value;
    if (shown === null) return nothing;
    return html`
      <div class="volume-hud" role="status" aria-label=${shown.muted ? "Volume off" : "Volume " + String(shown.level) + "%"}>
        <span class="volume-hud-value">${shown.muted ? "" : String(shown.level)}</span>
        <span class="volume-hud-track"><span class="volume-hud-fill" style=${"height:" + String(shown.level) + "%"}></span></span>
        <lc-icon name=${shown.muted ? "os-mute" : "os-volume"} size="20"></lc-icon>
      </div>
    `;
  }
}

View.register("carlos-volume-hud", VolumeHudView);
