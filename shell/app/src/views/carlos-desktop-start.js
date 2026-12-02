import View from "@lightstart/light";
import { html, key, nothing } from "@lightstart/light/html";
import browser from "../controllers/browser.js";
import clock from "../controllers/clock.js";
import desktop from "../controllers/desktop.js";
import hub from "../controllers/hub.js";
import start from "../controllers/start.js";
import apps from "../controllers/apps.js";
import system from "../controllers/system.js";
import { APPS } from "../lib/apps.js";
import { TILES } from "../lib/catalog.js";
import { dateParts, filterEntries, groupByLetter, tabLabel } from "../lib/desktop.js";
import { appMark } from "../lib/installed.js";

/** @import { CatalogEntry } from "../lib/catalog.js" */

/** @typedef {{ text: string, big?: boolean, dim?: boolean, size?: string, color?: string }} LiveLine */
/** @typedef {{ wide?: boolean, tall?: boolean, ink?: boolean, color?: string, mark?: string, role?: string, glyph?: string, glyphText?: string, glyphFont?: string, glyphColor?: string, name?: string, nameColor?: string, live?: LiveLine[], count?: string, label?: string, onClick?: () => void }} TileOptions */
/** @typedef {{ name: string, app?: string, installed?: import("../../../contract.ts").Installed, site?: CatalogEntry }} ListEntry */

class DesktopStartView extends View {
  connected() {
    this.classList.add("menu", "metro");
    this.hidden = true;
    /** @param {PointerEvent} event */
    const outside = (event) => {
      if (!desktop.shown.value) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (this.contains(target) || target.closest("[data-start]") !== null) return;
      if (target.closest(".taskbar .search") !== null) return;
      desktop.close();
    };
    /** @param {KeyboardEvent} event */
    const escape = (event) => {
      if (event.key !== "Escape" || !desktop.shown.value) return;
      event.preventDefault();
      desktop.close();
    };
    let metaAlone = false;
    /** @param {KeyboardEvent} event */
    const metaDown = (event) => {
      if (event.key === "Meta") metaAlone = true;
      else metaAlone = false;
    };
    /** @param {KeyboardEvent} event */
    const metaUp = (event) => {
      if (event.key === "Meta" && metaAlone && system.size.value !== "compact") desktop.toggle();
      metaAlone = false;
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    document.addEventListener("keydown", metaDown, true);
    document.addEventListener("keyup", metaUp, true);
    this.$own(() => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
      document.removeEventListener("keydown", metaDown, true);
      document.removeEventListener("keyup", metaUp, true);
    });
  }

  updated() {
    this.hidden = !desktop.shown.value || system.size.value === "compact";
  }

  /** @param {TileOptions} options */
  tile(options) {
    const classes = "tile"
      + (options.wide === true ? " w" : "")
      + (options.tall === true ? " tall" : "")
      + (options.ink === true ? " ink" : "")
      + (options.glyph !== undefined || options.glyphText !== undefined ? " has-glyph" : "");
    const style = [options.color !== undefined ? "--tile:" + options.color : "", options.mark !== undefined ? "--mark:" + options.mark : ""].filter((part) => part.length > 0).join(";");
    const glyphStyle = [options.glyphFont !== undefined ? "font:" + options.glyphFont : "", options.glyphColor !== undefined ? "color:" + options.glyphColor : ""].filter((part) => part.length > 0).join(";");
    return html`
      <button type="button" class=${classes} data-role=${options.role ?? nothing} style=${style} aria-label=${options.label ?? options.name ?? nothing}
        @click=${options.onClick ?? (() => undefined)}>
        ${options.glyphText !== undefined
          ? html`<span class="glyph" style=${glyphStyle}>${options.glyphText}</span>`
          : options.glyph !== undefined
            ? html`<span class="glyph" style=${glyphStyle}><lc-icon name=${"os-" + options.glyph}></lc-icon></span>`
            : nothing}
        ${options.live === undefined ? nothing : html`<div class="live">${options.live.map((line) => html`<span class=${line.big === true ? "big" : "line" + (line.dim === true ? " dim" : "")} style=${[line.size !== undefined ? "font-size:" + line.size : "", line.color !== undefined ? "color:" + line.color : ""].filter((part) => part.length > 0).join(";")}>${line.text}</span>`)}</div>`}
        ${options.name === undefined ? nothing : html`<span class="name" style=${options.nameColor !== undefined ? "color:" + options.nameColor : ""}>${options.name}</span>`}
        ${options.count === undefined ? nothing : html`<span class="count">${options.count}</span>`}
      </button>
    `;
  }

  everyday() {
    const downloads = desktop.downloads.value;
    const summary = hub.summary.value;
    const messages = summary.apps.find((app) => app.id === "messages")?.count ?? 0;
    const date = dateParts(clock.now.value);
    const hasMessages = APPS.some((app) => app.id === "messages");
    return html`
      <div class="desktop-group">
        <h2>Everyday</h2>
        <div class="tiles">
          ${this.tile({
            wide: true,
            color: TILES.cobalt,
            role: "live",
            glyph: "globe",
            live: [{ big: true, text: tabLabel(browser.tabCount.value) }, { dim: true, text: browser.activeTitle.value }],
            name: "Browser",
            onClick: () => desktop.launch("browser"),
          })}
          ${this.tile({
            color: TILES.files,
            role: "door",
            glyph: "folder",
            name: "Files",
            count: downloads === null ? "" : String(downloads),
            onClick: () => desktop.launch("files"),
          })}
          ${this.tile({
            color: TILES.steel,
            role: "door",
            mark: "#c8d1de",
            glyph: "settings",
            name: "Settings",
            onClick: () => desktop.launch("settings"),
          })}
          ${hasMessages ? this.tile({
            color: TILES.teal,
            role: "live",
            glyph: "message",
            name: "Messages",
            count: messages > 0 ? String(messages) : "",
            onClick: () => desktop.launch("messages"),
          }) : nothing}
          ${this.tile({
            wide: true,
            color: TILES.crimson,
            role: "live",
            live: [{ big: true, text: date.day, size: "30px" }, { text: date.weekday }],
            name: date.month,
            onClick: () => undefined,
          })}
        </div>
      </div>
    `;
  }

  pinned() {
    return html`
      <div class="desktop-group">
        <h2>Pinned sites</h2>
        <div class="tiles">
          ${this.tile({
            wide: true,
            color: "#f4f4f2",
            role: "door",
            mark: "#d8d8d8",
            glyphText: "W",
            glyphFont: "400 44px Georgia, serif",
            glyphColor: "#000",
            live: [{ text: "Wikipedia", color: "#222" }, { text: "The free encyclopedia", color: "#666" }],
            onClick: () => desktop.openUrl("https://en.wikipedia.org"),
          })}
          ${this.tile({
            color: "#24292f",
            role: "door",
            mark: "#fff",
            glyph: "github",
            name: "GitHub",
            onClick: () => desktop.openUrl("https://github.com"),
          })}
          ${this.tile({
            color: "#ff6600",
            role: "door",
            mark: "#ff8a3d",
            glyphText: "Y",
            glyphFont: "600 40px 'Noto Sans', sans-serif",
            name: "Hacker News",
            onClick: () => desktop.openUrl("https://news.ycombinator.com"),
          })}
          ${this.tile({
            wide: true,
            color: "#b80000",
            role: "door",
            mark: "#e45b5b",
            live: [{ dim: true, text: "Top stories" }, { text: "The morning's headlines" }],
            name: "BBC News",
            onClick: () => desktop.openUrl("https://www.bbc.com/news"),
          })}
        </div>
      </div>
    `;
  }

  /** @param {ListEntry} entry */
  row(entry) {
    const open = () => {
      if (entry.app !== undefined) desktop.launch(entry.app);
      else if (entry.installed !== undefined) void apps.open(entry.installed.id);
      else if (entry.site !== undefined && entry.site.url !== undefined) desktop.openUrl(entry.site.url);
    };
    const site = entry.site;
    return html`
      <button type="button" class=${"app" + (site !== undefined ? " site-app" : "")} @click=${open}>
        ${site !== undefined
          ? html`<span class="app-icon" style=${"background:" + (site.bg ?? "var(--steel)") + ";color:" + (site.ink === true ? "#15171c" : "#fff")}>${site.text !== undefined ? html`<span style=${"font:" + (site.glyphFont ?? "600 20px 'Noto Sans', sans-serif")}>${site.text}</span>` : html`<lc-icon name=${"os-" + (site.glyph ?? "globe")}></lc-icon>`}</span>`
          : entry.installed !== undefined
            ? this.installedMark(entry.installed)
            : html`<span class=${"app-icon " + (entry.app ?? "")}><lc-icon name=${"os-app-" + (entry.app ?? "")}></lc-icon></span>`}
        <span>${entry.name}</span>
      </button>
    `;
  }

  /** @param {import("../../../contract.ts").Installed} record */
  installedMark(record) {
    const mark = appMark(record);
    return html`<span class="app-icon" style=${"background:" + (mark.colour.length > 0 ? mark.colour : "var(--steel)") + ";color:" + (mark.ink ? "#15171c" : "#fff")}>
      ${mark.url.length > 0 ? html`<img src=${mark.url} alt="" />` : mark.text}
    </span>`;
  }

  list() {
    const groups = groupByLetter(filterEntries(start.listEntries(), desktop.filter.value));
    return html`<div class="list">
      <div class="head">All apps</div>
      ${groups.map((group) => html`<div class=${"letter" + (group.entries.every((entry) => entry.site !== undefined) ? " site-letter" : "")}>${group.letter}</div>${group.entries.map((entry) => key(entry.name, this.row(entry)))}`)}
    </div>`;
  }

  render() {
    const visible = desktop.shown.value && system.size.value !== "compact";
    return html`
      <div class="rail" data-visible=${visible ? "true" : "false"}>
        <span><lc-icon name="os-list"></lc-icon></span>
        <span class="spacer"></span>
        <div class="me"><lc-icon name="os-user"></lc-icon></div>
        <span><lc-icon name="os-doc"></lc-icon></span>
        <span><lc-icon name="os-image"></lc-icon></span>
        <span><lc-icon name="os-settings"></lc-icon></span>
        <span><lc-icon name="os-power"></lc-icon></span>
      </div>
      ${this.list()}
      <div class="tilescol"><div class="groups">${this.everyday()}${this.pinned()}</div></div>
    `;
  }
}

View.register("carlos-desktop-start", DesktopStartView);
