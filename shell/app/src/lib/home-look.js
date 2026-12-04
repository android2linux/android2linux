/**
 * @file How the phone's home resolves: a home package by id, or the shell's own tiles; and the
 * home's own settings (its layout, how it marks an app, ...), each the saved choice when the home
 * offers it, else the home's default. Its colours are the system theme's (lib/theme.js).
 */

/** @import { App } from "../../../contract.ts" */

import { TILES } from "./layouts.js";

export { TILES };

/** The home a phone starts with when it has it. */
export const DEFAULT_HOME = "home-mustache";

/**
 * The chosen home package, or null for the tiles (chosen, or no package to show).
 * @param {readonly App[]} homes
 * @param {unknown} chosen
 * @returns {App | null}
 */
export const homeOf = (homes, chosen) => {
  const id = typeof chosen === "string" ? chosen : "";
  if (id === TILES) return null;
  return homes.find((home) => home.id === id) ?? homes.find((home) => home.id === DEFAULT_HOME) ?? null;
};

/**
 * The home's settings as saved: an object of option ids and choices (an older row kept them as a
 * JSON string, read the same way); anything else is {}.
 * @param {unknown} saved
 * @returns {Record<string, string>}
 */
export const savedOptionsOf = (saved) => {
  let value = saved;
  if (typeof saved === "string") {
    if (saved.length === 0) return {};
    try {
      value = JSON.parse(saved);
    } catch {
      return {};
    }
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  /** @type {Record<string, string>} */
  const out = {};
  for (const [id, choice] of Object.entries(value)) if (typeof choice === "string") out[id] = choice;
  return out;
};

/**
 * The settings a URL tries: "layout:words,marks:glyph" as an object; anything else is {}.
 * @param {unknown} text
 * @returns {Record<string, string>}
 */
export const argOptionsOf = (text) => {
  /** @type {Record<string, string>} */
  const out = {};
  if (typeof text !== "string") return out;
  for (const pair of text.split(",")) {
    const [id, choice] = pair.split(":").map((part) => part.trim());
    if (id !== undefined && choice !== undefined && id.length > 0 && choice.length > 0) out[id] = choice;
  }
  return out;
};

/**
 * Every setting the home offers, each the saved (or overridden) choice when it is one of its
 * choices, else the home's default.
 * @param {App | null} home
 * @param {Record<string, string>} saved
 * @param {Record<string, string>} [overrides]
 * @returns {Record<string, string>}
 */
export const homeOptionsOf = (home, saved, overrides = {}) => {
  /** @type {Record<string, string>} */
  const out = {};
  for (const option of home?.home?.options ?? []) {
    const known = (/** @type {unknown} */ value) => typeof value === "string" && option.choices.some((choice) => choice.id === value);
    const override = overrides[option.id];
    const kept = saved[option.id];
    out[option.id] = known(override) ? /** @type {string} */ (override) : known(kept) ? /** @type {string} */ (kept) : option.default;
  }
  return out;
};
