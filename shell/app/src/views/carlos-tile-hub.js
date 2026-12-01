import View from "@lightstart/light";
import { html, nothing } from "@lightstart/light/html";
import T from "@lightstart/light/types";
import clock from "../controllers/clock.js";
import hub from "../controllers/hub.js";
import start from "../controllers/start.js";
import { HUB_MESSAGES, hubApp } from "../lib/catalog.js";
import { ago } from "../lib/hub.js";

/** @import { HomeTile } from "../lib/home.js" */
/** @import { CatalogEntry } from "../lib/catalog.js" */

/**
 * A source's square: its colour and glyph or letter.
 * @param {CatalogEntry | typeof HUB_MESSAGES} entry
 * @param {string} className
 * @param {string} font
 */
const square = (entry, className, font) => {
  const color = entry === HUB_MESSAGES ? HUB_MESSAGES.color : /** @type {CatalogEntry} */ (entry).bg ?? "var(--steel)";
  const text = entry === HUB_MESSAGES ? undefined : /** @type {CatalogEntry} */ (entry).text;
  const glyph = entry === HUB_MESSAGES ? HUB_MESSAGES.glyph : /** @type {CatalogEntry} */ (entry).glyph ?? /** @type {CatalogEntry} */ (entry).app ?? "apps";
  return html`<span class=${className} style=${"background:" + color + (text !== undefined ? ";font:" + font : "")}>${text !== undefined ? text : html`<lc-icon name=${"os-" + (glyph === "messages" ? "app-messages" : glyph)}></lc-icon>`}</span>`;
};

/** @param {string} id */
const openSource = (id) => {
  const entry = hubApp(id);
  if (entry === null) return;
  if (entry === HUB_MESSAGES) start.launch("messages");
  else if (/** @type {CatalogEntry} */ (entry).url !== undefined) void start.openUrl(/** @type {string} */ (/** @type {CatalogEntry} */ (entry).url));
};

class HubTile extends View.props({
  entry: /** @type {import("@lightstart/light/types").TypeDefinition<HomeTile | null>} */ (T.object({ attribute: false, defaultValue: null })),
}) {
  connected() {
    this.classList.add("tile", "w", "tall", "hub");
    this.dataset.role = "live";
    this.style.setProperty("--tile", "var(--teal)");
    this.setAttribute("role", "button");
    this.setAttribute("aria-label", "Messages");
    this.addEventListener("click", () => {
      const latest = hub.summary.value.latest;
      if (latest !== null && hubApp(latest.app) !== null) openSource(latest.app);
      else start.launch("messages");
    });
  }

  render() {
    const { total, latest, apps, senders } = hub.summary.value;
    const counting = total > 0;
    const source = latest === null ? null : hubApp(latest.app);
    const message = counting ? "" : source === null ? "No messages" : latest?.text ?? "";
    return html`
      <span class="hub-eyebrow">Messages</span>
      ${counting || source === null || latest === null ? nothing : html`<div class="hub-from">${square(source, "hub-app", "600 12px 'Noto Sans', sans-serif")}<span class="hub-who">${latest.from}</span><span class="hub-ago">${ago(latest.at, clock.now.value.getTime())}</span></div>`}
      <div class=${"hubmsg" + (!counting && source === null ? " empty" : "")}>${message}</div>
      ${counting ? html`<div class="hub-big">${total} new</div><div class="hub-senders">${senders.slice(0, 3).join(", ")}</div>` : nothing}
      <div class="hub-apps">${counting ? apps.map((app) => {
        const entry = hubApp(app.id);
        if (entry === null) return nothing;
        return html`<button type="button" class="appct" aria-label=${entry.name + ", " + app.count + " new"} @click=${(/** @type {Event} */ e) => { e.stopPropagation(); openSource(app.id); }}>
          ${square(entry, "sq", "600 16px 'Noto Sans', sans-serif")}<span class="ct">${app.count}</span>
        </button>`;
      }) : nothing}</div>
    `;
  }
}

View.register("carlos-tile-hub", HubTile);
