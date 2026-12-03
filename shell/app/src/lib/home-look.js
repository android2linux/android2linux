/**
 * @file How the phone's chosen home resolves: a home package by id, or the shell's own tiles; its
 * colour preset (the saved one, else the lock's, so a Mustache home follows a Mustache lock, else the
 * home's default); and the home's own settings (its layout, how it marks an app, ...), each the saved
 * choice when the home offers it, else the home's default.
 */

/** @import { App, LockTheme } from "../../../contract.ts" */

import { FALLBACK_THEME, hexOf, mixHex } from "./lock-look.js";

/** The shell's own home, Start's tiles: never a package, always there. */
export const TILES = "tiles";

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
 * A home's colour preset: the saved one among its themes, else the lock's (by id), else its
 * default, with URL overrides for the ground and ink as the lock has them.
 * @param {App | null} home
 * @param {unknown} savedTheme
 * @param {unknown} lockTheme
 * @param {{ ground?: unknown, ink?: unknown }} [overrides]
 * @returns {LockTheme}
 */
export const homeThemeOf = (home, savedTheme, lockTheme, overrides = {}) => {
  const look = home?.home ?? null;
  const themes = look?.themes ?? [];
  /** @param {unknown} id */
  const find = (id) => (typeof id === "string" && id.length > 0 ? themes.find((theme) => theme.id === id) : undefined);
  const preset = find(savedTheme) ?? find(lockTheme) ?? find(look?.defaultTheme) ?? themes[0] ?? FALLBACK_THEME;
  const ground = hexOf(overrides.ground) ?? preset.ground;
  const ink = hexOf(overrides.ink) ?? preset.ink;
  const inkDim = hexOf(overrides.ink) !== null ? mixHex(ink, ground, 0.9) : preset.inkDim;
  return { ...preset, ground, ink, inkDim };
};

/**
 * The saved choices, read from their JSON: an object of option id to choice id; anything else is {}.
 * @param {unknown} json
 * @returns {Record<string, string>}
 */
export const savedOptionsOf = (json) => {
  if (typeof json !== "string" || json.length === 0) return {};
  try {
    const value = JSON.parse(json);
    if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
    /** @type {Record<string, string>} */
    const out = {};
    for (const [id, choice] of Object.entries(value)) if (typeof choice === "string") out[id] = choice;
    return out;
  } catch {
    return {};
  }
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
