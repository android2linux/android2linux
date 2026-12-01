/**
 * @file The apps and sites Start can draw and the colours and marks they use. `url` opens in the
 * browser, `app` starts one of the shell's apps; `start: false` keeps a site off the tiles, with its
 * way in through All apps only. The hub's sources (SMS, a site's tab) resolve to their square here.
 */

/**
 * @typedef {{ name: string, bg?: string, mark?: string, glyph?: string, text?: string, ink?: boolean, url?: string, app?: string, start?: boolean, glyphFont?: string }} CatalogEntry
 */

/** Each app's colour, from the design system's tokens. */
export const TILES = Object.freeze({
  cobalt: "var(--app-browser)",
  files: "var(--app-files)",
  steel: "var(--app-settings)",
  crimson: "var(--app-calendar)",
  night: "var(--night)",
  teal: "var(--teal)",
  terminal: "#0b0e14",
});

/** @type {ReadonlyArray<CatalogEntry>} */
export const APPS_AND_SITES = Object.freeze([
  { name: "X", bg: "#101114", mark: "#fff", glyph: "x", url: "https://x.com" },
  { name: "Instagram", bg: "#c13584", mark: "#f06fb0", glyph: "instagram", url: "https://www.instagram.com" },
  { name: "Claude", bg: "#d97757", mark: "#f0a07f", glyph: "claude", ink: true, url: "https://claude.ai" },
  { name: "DeepSeek", bg: "#4d6bfe", mark: "#8ea4ff", glyph: "deepseek", url: "https://chat.deepseek.com" },
  { name: "WhatsApp", bg: "#128c4a", mark: "#4fd27e", glyph: "whatsapp", url: "https://web.whatsapp.com" },
  { name: "Hacker News", bg: "#ff6600", mark: "#ff8a3d", text: "Y", ink: true, url: "https://news.ycombinator.com" },
  { name: "Lobsters", bg: "#9a1b1b", mark: "#e45b5b", text: "L", url: "https://lobste.rs" },
  { name: "Lichess", bg: "#f4f4f2", mark: "#d8d8d8", text: "♞", ink: true, url: "https://lichess.org", start: false },
  { name: "GitHub", bg: "#24292f", mark: "#fff", glyph: "github", url: "https://github.com" },
  { name: "Settings", app: "settings", mark: "#c8d1de" },
  { name: "Terminal", app: "terminal", mark: "#6ff0b0" },
]);

/** The hub's SMS square: not a site, so it has its own dark teal. */
export const HUB_MESSAGES = Object.freeze({ name: "Messages", color: "#00807e", glyph: "messages" });

/**
 * The hub's square for a source: "messages", an app id, a site's name or its host.
 * @param {string} id
 * @returns {CatalogEntry | typeof HUB_MESSAGES | null}
 */
export const hubApp = (id) => {
  if (typeof id !== "string" || id.length === 0) return null;
  const key = id.toLowerCase();
  if (key === "messages") return HUB_MESSAGES;
  const bare = key.replace(/^www\./, "");
  for (const entry of APPS_AND_SITES) {
    if (entry.app !== undefined && entry.app.toLowerCase() === key) return entry;
    if (entry.name.toLowerCase() === key) return entry;
    if (entry.url !== undefined && hostOf(entry.url).replace(/^www\./, "") === bare) return entry;
  }
  return null;
};

/**
 * @param {string} url
 * @returns {string} the URL's host in lower case, or "" when it is not a URL
 */
export const hostOf = (url) => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
};
