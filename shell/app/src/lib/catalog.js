/**
 * @file The colours Start's own tiles use, the hub's messages square, and the site a hub source
 * names among the installed apps.
 */

/** @import { Installed } from "../../../contract.ts" */

/** Each app's colour, from the design system's tokens. */
export const TILES = Object.freeze({
  cobalt: "var(--color-app-browser)",
  files: "var(--color-app-files)",
  steel: "var(--color-app-settings)",
  crimson: "var(--color-app-calendar)",
  night: "var(--color-night)",
  teal: "var(--color-teal)",
  terminal: "#0b0e14",
});

/** The hub's SMS square: not a site, so it has its own dark teal. */
export const HUB_MESSAGES = Object.freeze({ name: "Messages", color: "#00807e", glyph: "messages" });

/**
 * The hub's square for a source: "messages", or an installed app by id, name or host.
 * @param {string} id
 * @param {readonly Installed[]} installed
 * @returns {Installed | typeof HUB_MESSAGES | null}
 */
export const hubApp = (id, installed) => {
  if (typeof id !== "string" || id.length === 0) return null;
  const key = id.toLowerCase();
  if (key === "messages") return HUB_MESSAGES;
  const bare = key.replace(/^www\./, "");
  for (const record of installed) {
    if (record.id.toLowerCase() === key) return record;
    if (record.name.toLowerCase() === key) return record;
    if (hostOf(record.entry).replace(/^www\./, "") === bare) return record;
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
