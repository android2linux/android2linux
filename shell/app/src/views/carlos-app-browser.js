import View from "@lightstart/light";
import { element, html, key, nothing } from "@lightstart/light/html";
import browser from "../controllers/browser.js";
import system from "../controllers/system.js";
import { splitAddress } from "../lib/address.js";
import { colourFor, downloadIcon, downloadMeta, hostForTab, hostOf, letterFor, opensInFrame, siteForHost } from "../lib/browser.js";
import { APPS_AND_SITES } from "../lib/catalog.js";
import { FRAMEABLE_HOSTS } from "../lib/frameable.js";

/** @import { BrowserTab } from "../controllers/browser.js" */
/** @import { DownloadItem } from "../lib/browser.js" */

/**
 * A frame element as the browser's APIs see it.
 * @typedef {Element & {
 *   setZoom?: (zoom: number) => unknown,
 *   reload?: () => void,
 *   addContentScripts?: (scripts: unknown[]) => unknown,
 *   executeScript?: (details: { code: string }) => unknown,
 *   request?: { createWebRequestInterceptor?: (options: unknown) => { addEventListener: (name: string, fn: (event: unknown) => void) => void } },
 * }} FrameElement
 */

/**
 * @typedef {{
 *   name: string,
 *   url: string,
 *   colour: string,
 *   text?: string,
 *   glyph?: string,
 *   font?: string,
 *   glyphColour?: string,
 *   nameColour?: string,
 * }} PinnedSite
 */

/** @type {ReadonlyArray<PinnedSite>} */
const PINNED = [
  { name: "Wikipedia", url: "https://en.wikipedia.org", colour: "#f4f4f2", text: "W", font: "400 34px Georgia, serif", glyphColour: "#000", nameColour: "#222" },
  { name: "GitHub", url: "https://github.com", colour: "#24292f", glyph: "github" },
  { name: "Hacker News", url: "https://news.ycombinator.com", colour: "#ff6600", text: "Y", font: "600 30px 'Noto Sans', sans-serif" },
  { name: "BBC News", url: "https://www.bbc.com/news", colour: "#b80000", text: "BBC", font: "700 19px 'Noto Sans', sans-serif" },
];

const FRAME_READY = "__carlos_frame_ready__";

const META_CODE = `(() => {
  const links = document.querySelectorAll('link[rel~="icon"]');
  let icon = "";
  for (const link of links) {
    const href = link.getAttribute("href");
    if (href) { icon = href; break; }
  }
  return { title: document.title || "", icon };
})()`;

/**
 * The frame's isolated world watches the page's keys the shell cannot see and logs them with the
 * tab's token; the shell performs the shortcut.
 * @param {string} token
 * @returns {string}
 */
const shortcutScript = (token) => `(() => {
  const token = ${JSON.stringify(token)};
  const isShortcut = (event) => {
    if (event.ctrlKey && !event.altKey && !event.metaKey) {
      const key = event.key.toLowerCase();
      if (key === "l" || key === "t" || key === "w" || key === "r" || key === "tab") return true;
      if (key === "+" || key === "=" || key === "-" || key === "0") return true;
      if (/^[1-9]$/.test(key)) return true;
    }
    if (event.altKey && !event.ctrlKey && !event.metaKey) {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") return true;
    }
    return event.key === "F5" || event.key === "Power";
  };
  addEventListener("keydown", (event) => {
    if (!isShortcut(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    console.log(token + JSON.stringify({ key: event.key, code: event.code, ctrlKey: event.ctrlKey, shiftKey: event.shiftKey, altKey: event.altKey, metaKey: event.metaKey }));
  }, true);
  const editable = (node) => node instanceof Element && (node.isContentEditable || node.matches("input:not([type]), input[type=text], input[type=search], input[type=url], input[type=email], input[type=password], input[type=number], input[type=tel], textarea"));
  addEventListener("focusin", (event) => {
    if (editable(event.target)) console.log(token + JSON.stringify({ edit: true }));
  }, true);
  addEventListener("focusout", (event) => {
    if (editable(event.target)) console.log(token + JSON.stringify({ edit: false }));
  }, true);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && editable(document.activeElement)) console.log(token + JSON.stringify({ edit: true }));
  });
})();`;

/**
 * The page's top colour, for the frame's own paint.
 * @returns {number}
 */
const pageZoom = () => Number(document.documentElement.style.zoom) || 1;

/** @returns {boolean} */
const hasControlledFrame = () => {
  const globals = /** @type {{ HTMLControlledFrameElement?: unknown }} */ (globalThis);
  if (typeof globals.HTMLControlledFrameElement === "function") return true;
  try {
    return "src" in document.createElement("controlledframe");
  } catch {
    return false;
  }
};

class BrowserApp extends View {
  _addressFocused = false;
  _reloadTick = 0;
  /** @type {Set<string>} */
  _installed = new Set();
  /** @type {Map<string, number>} */
  _appliedZoom = new Map();

  /** @param {BrowserTab} tab */
  favicon(tab) {
    if (tab.iconUrl.length > 0)
      return html`<span class="fav"><img class="favimg" width="16" height="16" alt="" src=${tab.iconUrl} @error=${() => browser.iconFailed(tab.id)} /></span>`;
    const letter = letterFor(tab.url);
    if (letter.length === 0) return html`<span class="fav"><lc-icon name="os-globe"></lc-icon></span>`;
    return html`<span class="fav" style=${"background:" + colourFor(tab.url) + ";color:#fff"}>${letter}</span>`;
  }

  /** @param {BrowserTab} tab */
  tabButton(tab) {
    return html`
      <button type="button" class=${"tab" + (tab.id === browser.activeId.value ? " on" : "")} title=${tab.url.length > 0 ? tab.url : "New tab"} @click=${() => browser.activate(tab.id)}>
        ${this.favicon(tab)}
        <span class="title">${tab.title.length > 0 ? tab.title : "New tab"}</span>
        <span class="tab-close" role="button" aria-label="Close tab" title="Close tab" @click=${(/** @type {Event} */ event) => {
          event.stopPropagation();
          browser.closeTab(tab.id);
        }}>×</span>
      </button>
    `;
  }

  tabStrip() {
    return html`
      <div class="titlebar tabbar" style="height:var(--titlebar)">
        ${browser.tabs.value.map((tab) => key(tab.id, this.tabButton(tab)))}
        <button type="button" class="new" style="height:100%" aria-label="New tab" title="New tab" @click=${() => browser.newTab()}><lc-icon name="os-plus"></lc-icon></button>
      </div>
    `;
  }

  addressField() {
    const tab = browser.activeTab();
    const url = tab === null ? "" : tab.url;
    const parts = splitAddress(url);
    const focused = browser.addressFocused.value;
    const insecure = parts !== null && parts.scheme === "http";
    return html`
      <div class="field address-field" @mousedown=${(/** @type {MouseEvent} */ event) => {
        if (/** @type {Element} */ (event.target).closest("input") !== null) return;
        event.preventDefault();
        browser.focusAddress();
      }}>
        <span class=${"addr-status" + (insecure ? " insecure" : "")} ?hidden=${url.length === 0}>
          ${parts !== null && parts.secure
            ? html`<lc-icon name="os-lock"></lc-icon>`
            : insecure
              ? "Not secure"
              : parts !== null
                ? parts.scheme
                : nothing}
        </span>
        <div class="addr-display" ?hidden=${focused}>
          <span class=${"addr-host" + (url.length === 0 ? " placeholder" : "")}>${url.length === 0 ? "Search or enter a URL" : parts !== null ? parts.host : url}</span>
          <span class="addr-rest">${parts !== null ? parts.rest : ""}</span>
        </div>
        <input id="address" type="text" spellcheck="false" autocomplete="off" placeholder="Search or enter a URL" aria-label="Address" ?hidden=${!focused} .value=${browser.addressText.value}
          @focus=${() => {
            if (!browser.addressFocused.value) browser.focusAddress();
          }}
          @blur=${() => browser.blurAddress()}
          @input=${(/** @type {Event} */ event) => {
            browser.addressText.value = /** @type {HTMLInputElement} */ (event.target).value;
          }}
          @keydown=${(/** @type {KeyboardEvent} */ event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              browser.blurAddress();
              return;
            }
            if (event.key !== "Enter") return;
            event.preventDefault();
            browser.submitAddress();
          }} />
      </div>
    `;
  }

  toolbar() {
    const tab = browser.activeTab();
    const loading = tab !== null && tab.loading;
    const blocked = browser.blockedCount.value;
    const zoom = tab === null ? 1 : tab.zoom;
    return html`
      <div class="toolbar">
        <button type="button" class="nb" aria-label="Back" title="Back" ?disabled=${!browser.canGoBack()} @click=${() => browser.goBack()}><lc-icon name="os-left"></lc-icon></button>
        <button type="button" class="nb" aria-label="Forward" title="Forward" ?disabled=${!browser.canGoForward()} @click=${() => browser.goForward()}><lc-icon name="os-right"></lc-icon></button>
        <button type="button" class="nb" aria-label=${loading ? "Stop" : "Reload"} title=${loading ? "Stop" : "Reload"} @click=${() => browser.reload()}><lc-icon name=${"os-" + (loading ? "x" : "reload")}></lc-icon></button>
        ${this.addressField()}
        <button type="button" class="badge zoom-badge" ?hidden=${Math.abs(zoom - 1) < 0.001} title="Reset zoom" aria-label="Reset zoom" @click=${() => browser.resetZoom()}>${String(Math.round(zoom * 100)) + "%"}</button>
        <span id="blocked" class="badge blocked-badge" ?hidden=${blocked === 0} title="Blocked requests in this tab">${blocked > 0 ? String(blocked) + " blocked" : ""}</span>
        <button type="button" class="nb" id="downloads" aria-label="Downloads" title="Downloads" @click=${() => {
          if (system.size.value === "compact") {
            browser.setTabsView("downloads");
            browser.showTabs.value = true;
          } else browser.downloadsOpen.value = !browser.downloadsOpen.value;
        }}><lc-icon name="os-download"></lc-icon></button>
        <button type="button" class="nb tabs-count" aria-label="Tabs" title="Tabs" @click=${() => browser.toggleTabs()}>${String(browser.tabs.value.length)}</button>
        <button type="button" class="nb" aria-label="More" title="More" @click=${() => {
          if (system.size.value === "compact") browser.moreOpen.value = true;
        }}><lc-icon name="os-more"></lc-icon></button>
      </div>
    `;
  }

  newTabPage() {
    const tab = browser.activeTab();
    const empty = tab === null || tab.url.length === 0;
    return html`
      <div class="newtab" ?hidden=${!empty}>
        <div class="nt-search">
          <lc-icon name="os-search"></lc-icon>
          <input type="text" spellcheck="false" autocomplete="off" placeholder="Search or enter a URL" aria-label="Search or enter a URL"
            @keydown=${(/** @type {KeyboardEvent} */ event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              const input = /** @type {HTMLInputElement} */ (event.target);
              const value = input.value;
              input.value = "";
              browser.openUrl(value);
            }} />
        </div>
        <div class="nt-tiles">${PINNED.map((site) => this.tile(site))}</div>
      </div>
    `;
  }

  /** @param {PinnedSite} site */
  tile(site) {
    return html`
      <button type="button" class="nt-tile" style=${"--tile:" + site.colour} title=${site.url} @click=${() => browser.openUrl(site.url)}>
        <span class="glyph" style=${(site.font !== undefined ? "font:" + site.font + ";" : "") + (site.glyphColour !== undefined ? "color:" + site.glyphColour : "")}>
          ${site.glyph !== undefined ? html`<lc-icon name=${"os-" + (site.glyph)}></lc-icon>` : site.text}
        </span>
        <span class="name" style=${site.nameColour !== undefined ? "color:" + site.nameColour : ""}>${site.name}</span>
      </button>
    `;
  }

  /** @param {BrowserTab} tab @returns {boolean} */
  _outside(tab) {
    return !hasControlledFrame() && tab.url.length > 0 && !opensInFrame(tab.url, FRAMEABLE_HOSTS);
  }

  /** @param {BrowserTab} tab @param {string} style */
  outside(tab, style) {
    const host = hostOf(tab.url).replace(/^www\./, "");
    const site = siteForHost(hostOf(tab.url));
    const entry = site === null ? undefined : APPS_AND_SITES.find((item) => item.url === site.url);
    const name = site?.name ?? host;
    return html`
      <div class="view outside" data-outside=${tab.id} style=${style}>
        <div class="outside-card">
          <span class="outside-mark" style=${"background:" + (entry?.bg ?? colourFor(tab.url))}>
            ${entry?.glyph !== undefined ? html`<lc-icon name=${"os-" + entry.glyph}></lc-icon>` : html`<b>${entry?.text ?? letterFor(tab.url)}</b>`}
          </span>
          <h2>${name} opens in a new tab</h2>
          <p>On a carlOS phone it opens right here. In a browser tab, ${host} doesn't allow being shown inside another page.</p>
          <button type="button" class="outside-open" @click=${() => window.open(tab.url, "_blank", "noopener")}>Open ${host}</button>
        </div>
      </div>
    `;
  }

  /** @param {BrowserTab} tab */
  frame(tab) {
    if (tab.url.length === 0 && !tab.attachable) return nothing;
    const active = tab.id === browser.activeId.value;
    const style = "display:" + (active ? "block" : "none") + ";";
    if (this._outside(tab)) return this.outside(tab, style);
    const src = !tab.attached && tab.url.length > 0 ? { src: tab.url } : {};
    if (hasControlledFrame()) return element("controlledframe", {
        class: "view",
        "data-tab": tab.id,
        partition: "persist:web",
        style,
        ...src,
        "@loadstart": () => browser.started(tab.id),
        "@loadstop": (/** @type {Event} */ event) => {
          browser.loaded(tab.id, event);
          this._afterLoad(tab.id);
        },
        "@loadabort": (/** @type {Event} */ event) => browser.failed(tab.id, event),
        "@consolemessage": (/** @type {Event} */ event) => {
          const ev = /** @type {{ message?: unknown, consoleMessage?: { message?: unknown } }} */ (event);
          const message = typeof ev.message === "string" ? ev.message : ev.consoleMessage?.message;
          if (message === FRAME_READY) {
            browser.started(tab.id);
            return;
          }
          if (typeof message === "string") browser.frameMessage(tab.id, message);
        },
        "@newwindow": (/** @type {Event} */ event) => void this._newWindow(event),
        "@permissionrequest": (/** @type {Event} */ event) => this._permission(event),
      }, nothing);
    return element("iframe", {
      class: "view",
      "data-tab": tab.id,
      style,
      ...src,
      "@load": (/** @type {Event} */ event) => {
        browser.loaded(tab.id, event);
        this._afterLoad(tab.id);
      },
      "@loadstart": () => browser.started(tab.id),
      "@error": () => browser.failed(tab.id),
    }, nothing);
  }

  /** @param {BrowserTab} tab */
  tabCard(tab) {
    return html`
      <div class=${"tab-card" + (tab.id === browser.activeId.value ? " on" : "")} @click=${() => {
        browser.activate(tab.id);
        browser.showTabs.value = false;
      }}>
        <div class="tab-card-head">
          ${this.favicon(tab)}
          <span class="title">${tab.title.length > 0 ? tab.title : "New tab"}</span>
          <button type="button" class="tab-card-close" aria-label="Close tab" @click=${(/** @type {Event} */ event) => {
            event.stopPropagation();
            browser.closeTab(tab.id);
          }}>×</button>
        </div>
        <div class="tab-card-body">${tab.url.length > 0 ? hostForTab(tab.url) : "New tab"}</div>
      </div>
    `;
  }

  /** @param {DownloadItem} item */
  downloadRow(item) {
    const [glyph, colour] = downloadIcon(item.file);
    const name = item.file.split("/").pop() ?? item.file;
    const percent = item.total > 0 ? Math.max(0, Math.min(100, Math.round((item.received / item.total) * 100))) : 0;
    return html`
      <div class="dl">
        <span class="k" style=${"background:" + colour}><lc-icon name=${"os-" + (glyph)}></lc-icon></span>
        <div>
          <div class="n" title=${item.state === "failed" ? item.url + " (failed)" : item.url}>${name}</div>
          <div class="m">${downloadMeta(item)}</div>
          ${item.state === "progress" && item.total > 0 ? html`<div class="bar"><i style=${"width:" + percent + "%"}></i></div>` : nothing}
        </div>
      </div>
    `;
  }

  downloadsFlyout() {
    const items = browser.downloads.value;
    return html`
      <div class="fly" ?hidden=${!browser.downloadsOpen.value}>
        <div class="fly-head">
          <span>Downloads</span>
          <span class="fly-open" role="button" @click=${() => browser.openDownloadsFolder()}>Open folder</span>
        </div>
        ${items.length === 0 ? html`<div class="dl-empty">No downloads yet.</div>` : items.map((item) => key(item.id, this.downloadRow(item)))}
        <div class="fly-foot">Downloads land in Home › Downloads.</div>
      </div>
    `;
  }

  tabsPage() {
    const view = browser.tabsView.value;
    return html`
      <div class="tabs-page" ?hidden=${!browser.showTabs.value}>
        <div class="pivots">
          <button type="button" class=${view === "tabs" ? "on" : ""} @click=${() => browser.setTabsView("tabs")}>tabs</button>
          <button type="button" class=${view === "downloads" ? "on" : ""} @click=${() => browser.setTabsView("downloads")}>downloads</button>
        </div>
        <div class="tab-cards" ?hidden=${view !== "tabs"}>${browser.tabs.value.map((tab) => key(tab.id, this.tabCard(tab)))}</div>
        <div class="downloads-list" ?hidden=${view !== "downloads"}>
          ${browser.downloads.value.length === 0 ? html`<div class="dl-empty">No downloads</div>` : browser.downloads.value.map((item) => key(item.id, this.downloadRow(item)))}
        </div>
        <button type="button" class="tabs-new" ?hidden=${view !== "tabs"} @click=${() => {
          browser.showTabs.value = false;
          browser.newTab();
        }}><lc-icon name="os-plus"></lc-icon>New tab</button>
      </div>
    `;
  }

  moreSheet() {
    const tab = browser.activeTab();
    const loading = tab !== null && tab.loading;
    const zoom = tab === null ? 1 : tab.zoom;
    return html`
      <div class="more-scrim" ?hidden=${!browser.moreOpen.value} @click=${() => { browser.moreOpen.value = false; }}></div>
      <div class="more-sheet" ?hidden=${!browser.moreOpen.value}>
        <div class="more-grip"></div>
        <button type="button" class="more-row more-forward" ?disabled=${!browser.canGoForward()} @click=${() => {
          browser.moreOpen.value = false;
          browser.goForward();
        }}><span class="more-icon"><lc-icon name="os-right"></lc-icon></span><span class="more-label">Forward</span></button>
        <button type="button" class="more-row more-reload" @click=${() => {
          browser.moreOpen.value = false;
          browser.reload();
        }}><span class="more-icon"><lc-icon name=${"os-" + (loading ? "x" : "reload")}></lc-icon></span><span class="more-label">${loading ? "Stop" : "Reload"}</span></button>
        <button type="button" class="more-row more-newtab" @click=${() => {
          browser.moreOpen.value = false;
          browser.newTab();
        }}><span class="more-icon"><lc-icon name="os-plus"></lc-icon></span><span class="more-label">New tab</span></button>
        <button type="button" class="more-row more-downloads" @click=${() => {
          browser.moreOpen.value = false;
          browser.setTabsView("downloads");
          browser.showTabs.value = true;
        }}><span class="more-icon"><lc-icon name="os-download"></lc-icon></span><span class="more-label">Downloads</span></button>
        <div class="more-row more-zoom">
          <span class="more-icon"><lc-icon name="os-search"></lc-icon></span>
          <span class="more-label">Zoom</span>
          <span class="more-controls">
            <button type="button" class="more-step" aria-label="Zoom out" @click=${() => browser.zoomBy(-0.1)}>−</button>
            <span class="more-value">${String(Math.round(zoom * 100)) + "%"}</span>
            <button type="button" class="more-step" aria-label="Zoom in" @click=${() => browser.zoomBy(0.1)}>+</button>
            <button type="button" class="more-reset" @click=${() => browser.resetZoom()}>Reset</button>
          </span>
        </div>
      </div>
    `;
  }

  /** @param {string} id @returns {FrameElement | null} */
  _frameFor(id) {
    const el = this.$('[data-tab="' + id + '"]');
    if (el === null) return null;
    return /** @type {FrameElement} */ (/** @type {unknown} */ (el));
  }

  /** @param {BrowserTab} tab @param {FrameElement} frame */
  _installFrame(tab, frame) {
    if (this._installed.has(tab.id)) return;
    this._installed.add(tab.id);
    this._intercept(tab, frame);
    this._contentScripts(tab, frame);
  }

  /** @param {BrowserTab} tab @param {FrameElement} frame */
  _intercept(tab, frame) {
    const request = frame.request;
    if (request === undefined || typeof request.createWebRequestInterceptor !== "function") return;
    try {
      const interceptor = request.createWebRequestInterceptor({ urlPatterns: ["http://*/*", "https://*/*"], blocking: true });
      interceptor.addEventListener("beforerequest", (event) => {
        const ev = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (event));
        const value = ev.request;
        if (typeof value !== "object" || value === null) return;
        const request = /** @type {Record<string, unknown>} */ (value);
        if (request.type === "main-frame") return;
        const host = hostOf(typeof request.url === "string" ? request.url : "");
        if (host.length === 0 || !browser.isBlocked(host)) return;
        if (typeof ev.preventDefault === "function") /** @type {() => void} */ (ev.preventDefault)();
        browser.blockRequest(tab.id, host);
      });
    } catch (error) {
      browser.log("warn", "could not install the request interceptor: " + String(error));
    }
  }

  /** @param {BrowserTab} tab @param {FrameElement} frame */
  _contentScripts(tab, frame) {
    if (typeof frame.addContentScripts !== "function") return;
    try {
      const added = frame.addContentScripts([{
        name: "carlos-shortcuts",
        js: { code: shortcutScript(tab.token) },
        urlPatterns: ["http://*/*", "https://*/*"],
        runAt: "document-start",
        allFrames: true,
        matchAboutBlank: true,
      }]);
      Promise.resolve(added).catch((error) => browser.log("warn", "could not install the shortcut listener: " + String(error)));
    } catch (error) {
      browser.log("warn", "could not install the shortcut listener: " + String(error));
    }
  }

  /** @param {string} id */
  _afterLoad(id) {
    const frame = this._frameFor(id);
    const run = frame?.executeScript;
    if (frame !== null && typeof run === "function") browser.reportIdentity((code) => run.call(frame, { code }));
    this._readMeta(id);
    this._applyZoom(id, true);
  }

  /** @param {string} id */
  _readMeta(id) {
    const tab = browser.get(id);
    const frame = this._frameFor(id);
    if (tab === null || frame === null || tab.url.length === 0) return;
    if (typeof frame.executeScript === "function") {
      let out;
      try {
        out = frame.executeScript({ code: META_CODE });
      } catch {
        return;
      }
      Promise.resolve(out).then((raw) => this._applyMeta(id, raw), () => undefined);
      return;
    }
    if (frame instanceof HTMLIFrameElement)
      try {
        const doc = frame.contentDocument;
        if (doc === null) return;
        const link = doc.querySelector('link[rel~="icon"]');
        browser.setMeta(id, doc.title, link?.getAttribute("href") ?? "");
      } catch {}
  }

  /** @param {string} id @param {unknown} raw */
  _applyMeta(id, raw) {
    const first = Array.isArray(raw) ? raw[0] : raw;
    const value = typeof first === "object" && first !== null && "result" in first ? /** @type {Record<string, unknown>} */ (first).result : first;
    if (typeof value !== "object" || value === null) return;
    const data = /** @type {Record<string, unknown>} */ (value);
    browser.setMeta(id, typeof data.title === "string" ? data.title : "", typeof data.icon === "string" ? data.icon : "");
  }

  /** @param {string} id @param {boolean} [force] */
  _applyZoom(id, force = false) {
    const tab = browser.get(id);
    const frame = this._frameFor(id);
    if (tab === null || frame === null || typeof frame.setZoom !== "function") return;
    if (!force && this._appliedZoom.get(id) === tab.zoom) return;
    this._appliedZoom.set(id, tab.zoom);
    try {
      const applied = frame.setZoom(tab.zoom * pageZoom());
      Promise.resolve(applied).catch(() => undefined);
    } catch (error) {
      browser.log("warn", "zoom failed: " + String(error));
    }
  }

  /** @param {Event} event */
  async _newWindow(event) {
    const ev = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (event));
    const popup = typeof ev.window === "object" && ev.window !== null ? /** @type {Record<string, unknown>} */ (ev.window) : null;
    const winner = popup !== null && typeof popup.targetUrl === "string" ? popup.targetUrl : typeof ev.targetUrl === "string" ? ev.targetUrl : "";
    if (popup !== null && typeof popup.attach === "function") {
      const popupTab = browser.createAttachedTab();
      await this.$requestUpdate();
      const frame = this._frameFor(popupTab.id);
      if (frame === null) return;
      const fallback = (/** @type {string} */ why) => {
        browser.log("warn", "could not attach the new window (" + why + "); opening " + winner + " detached");
        if (winner.length > 0) browser.navigateTo(popupTab.id, winner);
      };
      try {
        const attached = /** @type {(frame: Element) => unknown} */ (popup.attach)(/** @type {Element} */ (/** @type {unknown} */ (frame)));
        Promise.resolve(attached).catch((error) => fallback(String(error)));
        if (winner.length > 0) browser.adoptWindow(popupTab.id, winner);
        return;
      } catch (error) {
        fallback(String(error));
        return;
      }
    }
    browser.log("warn", "newwindow has no attach; opening " + winner + " detached");
    if (winner.length > 0) browser.openTab(winner);
  }

  /** @param {Event} event */
  _permission(event) {
    const ev = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (event));
    const nested = typeof ev.permissionRequest === "object" && ev.permissionRequest !== null ? /** @type {Record<string, unknown>} */ (ev.permissionRequest) : {};
    const permission = typeof ev.permission === "string" ? ev.permission : typeof nested.permission === "string" ? nested.permission : "";
    const raw = ev.request ?? nested.request;
    const request = typeof raw === "object" && raw !== null ? /** @type {Record<string, unknown>} */ (raw) : null;
    const url = request !== null && typeof request.url === "string" ? request.url : typeof ev.url === "string" ? ev.url : "";
    if (permission === "download" && request !== null && typeof request.allow === "function")
      try {
        /** @type {() => void} */ (request.allow)();
        browser.log("info", "permission allowed download " + url);
        return;
      } catch (error) {
        browser.log("warn", "could not allow download: " + String(error));
      }
    try {
      if (request !== null && typeof request.deny === "function") /** @type {() => void} */ (request.deny)();
      else if (request !== null && typeof request.cancel === "function") /** @type {() => void} */ (request.cancel)();
      else if (typeof ev.preventDefault === "function") /** @type {() => void} */ (ev.preventDefault)();
    } catch (error) {
      browser.log("warn", "could not deny " + permission + ": " + String(error));
    }
    browser.log("info", "permission denied " + permission + " " + url);
  }

  connected() {
    this.style.display = "flex";
    this.style.flexDirection = "column";
    this.style.flex = "1";
    this.style.minHeight = "0";
    this.style.minWidth = "0";
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible" || document.body.classList.contains("locked")) return;
      const tab = browser.activeTab();
      if (tab !== null && tab.url.length > 0) this._readMeta(tab.id);
    }, 2000);
    this.$own(() => clearInterval(timer));
    if (browser.tabs.value.length === 0) browser.createTab("");
    return null;
  }

  updated() {
    const focused = browser.addressFocused.value;
    if (focused && !this._addressFocused) {
      const input = /** @type {HTMLInputElement | null} */ (this.$("#address"));
      input?.focus();
      input?.select();
    }
    this._addressFocused = focused;
    const tick = browser.reloadTick.value;
    if (tick !== this._reloadTick) {
      this._reloadTick = tick;
      const tab = browser.activeTab();
      const frame = tab === null ? null : this._frameFor(tab.id);
      if (tab !== null && frame !== null)
        if (typeof frame.reload === "function") frame.reload();
        else frame.setAttribute("src", tab.url);
    }
    for (const tab of browser.tabs.value) {
      if (this._outside(tab)) browser.shownOutside(tab.id);
      const frame = this._frameFor(tab.id);
      if (frame === null) continue;
      this._installFrame(tab, frame);
      this._applyZoom(tab.id);
    }
  }

  render() {
    const tab = browser.activeTab();
    const loading = tab !== null && tab.loading;
    const compact = system.size.value === "compact";
    return html`
      <div class=${"browser-app" + (browser.showTabs.value ? " tabs-open" : "")}>
        ${compact ? nothing : this.tabStrip()}
        ${this.toolbar()}
        <div class="progress" ?hidden=${!loading}><i></i></div>
        <div class="views">
          ${this.newTabPage()}
          ${browser.tabs.value.map((entry) => key(entry.id, this.frame(entry)))}
        </div>
        ${compact ? nothing : this.downloadsFlyout()}
        ${compact ? this.tabsPage() : nothing}
        ${compact ? this.moreSheet() : nothing}
      </div>
    `;
  }
}

View.register("carlos-app-browser", BrowserApp);
