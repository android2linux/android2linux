/**
 * @file How the lock's chosen look, its colour preset and typeface resolve: the recorded look by id
 * with a fallback to the first, the preset's theme (or the look's default), URL overrides for trying
 * a colour without saving, the package-facing font and file, and WCAG contrast.
 */

/** @import { App, LockTheme } from "../../../contract.ts" */

import { DEFAULT_FONT, FONTS, accentOf, fontOf, fontStack } from "./appearance.js";
import { luminance } from "./mark.js";

/**
 * @typedef {LockTheme & { font: string, fontUrl: string }} PackageLockTheme
 * @typedef {{ ground?: unknown, ink?: unknown, font?: unknown }} LockOverrides
 */

/** @type {Readonly<Record<string, string>>} */
const FONT_FILES = Object.freeze({
  geist: "geist.ttf",
  sora: "sora.ttf",
  bricolage: "bricolagegrotesque.ttf",
  outfit: "outfit.ttf",
});

/**
 * A colour as "#rrggbb", or null for anything else.
 * @param {unknown} value
 * @returns {string | null}
 */
export const hexOf = (value) => accentOf(value);

/**
 * One colour mixed into another: `weight` of `first`, the rest of `second`, as "#rrggbb".
 * @param {string} first
 * @param {string} second
 * @param {number} weight
 * @returns {string}
 */
export const mixHex = (first, second, weight) => {
  const a = hexOf(first) ?? "#000000";
  const b = hexOf(second) ?? "#000000";
  const amount = Math.min(1, Math.max(0, weight));
  const valueA = parseInt(a.slice(1), 16);
  const valueB = parseInt(b.slice(1), 16);
  /** @param {number} shift */
  const channel = (shift) => {
    const one = (valueA >> shift) & 255;
    const two = (valueB >> shift) & 255;
    return Math.round(one * amount + two * (1 - amount));
  };
  const hex = ((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, "0");
  return "#" + hex;
};

/** The theme the shell's own fallback lock draws, matching the Mustache look. */
export const FALLBACK_THEME = Object.freeze({
  id: "cobalt",
  name: "Cobalt",
  ground: "#2457c5",
  ink: "#f4ecd8",
  inkDim: mixHex("#f4ecd8", "#2457c5", 0.9),
  accent: "#f4ecd8",
});

/** The look a phone starts with, and the one chosen when the saved one is missing or unknown. */
export const DEFAULT_LOOK = "lock-mustache";

/**
 * The chosen lockscreen record, or the first one, or null when there are none.
 * @param {readonly App[]} looks
 * @param {unknown} chosen
 * @returns {App | null}
 */
export const lookOf = (looks, chosen) => {
  const id = typeof chosen === "string" ? chosen : "";
  return looks.find((look) => look.id === id) ?? looks.find((look) => look.id === DEFAULT_LOOK) ?? looks[0] ?? null;
};

/**
 * @param {readonly App[]} looks
 * @param {unknown} chosen
 * @returns {string}
 */
export const lookIdOf = (looks, chosen) => lookOf(looks, chosen)?.id ?? "";

/**
 * The look's theme: its saved preset among its themes, else its default, with URL overrides for
 * the ground and ink (inkDim mixed 90% ink toward the ground).
 * @param {App | null} look
 * @param {unknown} savedTheme
 * @param {LockOverrides} [overrides]
 * @returns {LockTheme}
 */
export const lockThemeOf = (look, savedTheme, overrides = {}) => {
  const lock = look?.lock ?? null;
  const themes = lock?.themes ?? [];
  const saved = typeof savedTheme === "string" ? savedTheme : "";
  const preset = themes.find((theme) => theme.id === saved) ?? themes.find((theme) => theme.id === lock?.defaultTheme) ?? themes[0] ?? FALLBACK_THEME;
  const ground = hexOf(overrides.ground) ?? preset.ground;
  const ink = hexOf(overrides.ink) ?? preset.ink;
  const inkDim = hexOf(overrides.ink) !== null ? mixHex(ink, ground, 0.9) : preset.inkDim;
  return { ...preset, ground, ink, inkDim };
};

/**
 * The chosen typeface: the URL's when it names one of the shell's, else the saved one, else the
 * shell's default.
 * @param {unknown} savedFont
 * @param {unknown} overrideFont
 * @returns {string}
 */
export const lockFontOf = (savedFont, overrideFont) => {
  const override = typeof overrideFont === "string" ? overrideFont : "";
  if (FONTS.some((font) => font.id === override)) return override;
  return fontOf(savedFont);
};

/**
 * The font file on the package's own origin, or "" for the shell's default.
 * @param {string} fontId
 * @returns {string}
 */
export const fontFileOf = (fontId) => {
  const id = fontOf(fontId);
  return id === DEFAULT_FONT ? "" : (FONT_FILES[id] ?? "");
};

/**
 * The theme a lockscreen package receives, font and font file included.
 * @param {App | null} look
 * @param {unknown} savedTheme
 * @param {unknown} savedFont
 * @param {LockOverrides} [overrides]
 * @returns {PackageLockTheme}
 */
export const packageThemeOf = (look, savedTheme, savedFont, overrides = {}) => {
  const theme = lockThemeOf(look, savedTheme, overrides);
  const fontId = lockFontOf(savedFont, overrides.font);
  const file = fontFileOf(fontId);
  return {
    ...theme,
    font: fontStack(fontId),
    fontUrl: file.length > 0 ? "/.carlos/fonts/" + file : "",
  };
};

/**
 * WCAG's contrast ratio between two colours, 1 to 21.
 * @param {string} first
 * @param {string} second
 * @returns {number}
 */
export const contrastRatio = (first, second) => {
  const one = luminance(first);
  const two = luminance(second);
  const light = Math.max(one, two);
  const dark = Math.min(one, two);
  return (light + 0.05) / (dark + 0.05);
};
