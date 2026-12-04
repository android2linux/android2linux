/**
 * @file The system theme (design/GUIDELINES.md, "Colour"): the chosen preset from the generated
 * `themes.js`, or a seed tried from the address bar, with every role derived the way
 * design/system/tokens.mjs derives it; the custom properties the page sets from it; what a lock
 * screen or a home is given of it; and the contrast rule, which also decides how an app's mark is
 * drawn on the ground. An app colour from the design palette maps to the theme's own (Palette
 * recolours the tiles). The page applies a theme as a Light theme object (`lightThemeOf`), under the
 * names Light's components read too.
 */

import { APP_TILES, DEFAULT_THEME, MARK_DISTANCE, THEMES } from "./themes.js";

/** @import { Theme } from "./themes.js" */

/**
 * @typedef {{ id: string, name: string, scheme: "dark" | "light", ground: string, ink: string, inkDim: string, accent: string, onAccent: string, surface: string, raised: string, font: string, fontUrl: string, apps: Record<string, string> }} PackageTheme
 */

/**
 * @param {string} hex
 * @returns {[number, number, number]}
 */
const channels = (hex) => {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

/** @param {number[]} rgb @returns {string} */
const hexOfRgb = (rgb) => "#" + rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, "0")).join("");

/**
 * A colour as "#rrggbb", or null for anything else (three digits widen, the # is optional).
 * @param {unknown} value
 * @returns {string | null}
 */
export const hexColor = (value) => {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(text)) return "#" + text;
  if (/^[0-9a-f]{3}$/.test(text)) return "#" + [...text].map((c) => c + c).join("");
  return null;
};

/**
 * `weight` of `a` mixed into `b`.
 * @param {string} a
 * @param {string} b
 * @param {number} weight
 * @returns {string}
 */
export const mix = (a, b, weight) => {
  const [x, y] = [channels(a), channels(b)];
  return hexOfRgb(x.map((c, i) => c * weight + y[i] * (1 - weight)));
};

/** @param {string} hex @returns {number} */
const luminance = (hex) => {
  /** @param {number} c */
  const linear = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = channels(hex);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};

/**
 * WCAG's contrast ratio between two "#rrggbb" colours, 1 to 21.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** @param {string} hex @returns {[number, number, number]} */
const labOf = (hex) => {
  /** @param {number} c */
  const lin = (c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = channels(hex).map(lin);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  /** @param {number} t */
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
};

/**
 * How far apart two "#rrggbb" colours look (CIE76 ΔE): hue counts, not only lightness.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export const distance = (a, b) => {
  const [p, q] = [labOf(a), labOf(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};

/**
 * How an app's mark is drawn on a ground: in its square, or, when its colour is too close to the
 * ground to be told apart (ΔE under MARK_DISTANCE), its glyph in the ink. A colour that is not
 * "#rrggbb" keeps its square.
 * @param {string} color
 * @param {string} ground
 * @returns {"square" | "ink"}
 */
export const markOn = (color, ground) => {
  const one = hexColor(color);
  const two = hexColor(ground);
  return one !== null && two !== null && distance(one, two) < MARK_DISTANCE ? "ink" : "square";
};

/** @param {string} ink @param {string} ground @param {number} ratio @returns {string} */
const dimmed = (ink, ground, ratio) => {
  for (let weight = 0.5; weight <= 1; weight += 0.02) {
    const colour = mix(ink, ground, weight);
    if (contrast(colour, ground) >= ratio) return colour;
  }
  return ink;
};

/** @param {string} hex @param {number} a @returns {string} */
const alpha = (hex, a) => {
  const [r, g, b] = channels(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

/**
 * Every role of a seed, as tokens.mjs `derive` makes them: surfaces step from the ground toward
 * the ink, text dims as far as 4.5:1 and 3:1 allow, the status colours and shadows by scheme.
 * @param {{ scheme: "dark" | "light", ground: string, ink: string, accent: string }} seed
 * @returns {Record<string, string>}
 */
export const derive = (seed) => {
  const { ground, ink, accent, scheme } = seed;
  /** @param {number} weight */
  const step = (weight) => mix(ink, ground, weight);
  const base = THEMES[scheme === "dark" ? "night" : "day"].roles;
  const onAccent = contrast(ground, accent) >= 4.5 ? ground : ["#ffffff", "#000000"].sort((a, b) => contrast(b, accent) - contrast(a, accent))[0];
  return {
    ground,
    bar: step(0.025),
    pane: step(0.04),
    surface: step(0.06),
    chrome: step(0.09),
    raised: step(0.11),
    field: mix("#000000", ground, scheme === "dark" ? 0.12 : 0.05),
    hover: step(0.14),
    scrim: alpha(mix("#000000", ground, 0.7), 0.6),
    text: ink,
    text2: dimmed(ink, ground, 4.5),
    text3: dimmed(ink, ground, 3),
    accent,
    onAccent,
    accentSoft: alpha(accent, 0.2),
    accentText: contrast(accent, ground) >= 4.5 ? accent : ink,
    secure: base.secure,
    warning: base.warning,
    danger: base.danger,
    shadow1: base.shadow1,
    shadow2: base.shadow2,
    shadow3: base.shadow3,
    shadow4: base.shadow4,
  };
};

/**
 * The theme by id, or the default; with the address bar's ground, ink and accent tried over it
 * (the roles derived again from the changed seed, the scheme from the new ground's lightness).
 * @param {unknown} id
 * @param {{ ground?: unknown, ink?: unknown, accent?: unknown }} [overrides]
 * @returns {Theme}
 */
export const themeOf = (id, overrides = {}) => {
  const preset = (typeof id === "string" ? THEMES[id] : undefined) ?? THEMES[DEFAULT_THEME];
  const ground = hexColor(overrides.ground);
  const ink = hexColor(overrides.ink);
  const accent = hexColor(overrides.accent);
  if (ground === null && ink === null && accent === null) return preset;
  const seed = {
    scheme: /** @type {"dark" | "light"} */ (ground === null ? preset.scheme : luminance(ground) > 0.35 ? "light" : "dark"),
    ground: ground ?? preset.ground,
    ink: ink ?? preset.ink,
    accent: accent ?? (ink ?? preset.accent),
  };
  return { ...preset, ...seed, roles: derive(seed) };
};

/**
 * A theme as a Light theme object for `applyTheme`: the ground is `canvas.background`, the scrim
 * `canvas.backdrop`, text the `text` group (`accent` the accent where it reads on the ground), the
 * accent `color.primary` with its `on-primary` and `primary-soft`, the surfaces, the states, the
 * palette and each app's tile (`app-<id>`) the `color` group, the shadows the `shadow` group, and
 * square corners through Light's shape roles.
 * @param {Theme} theme
 * @returns {Record<string, unknown>}
 */
export const lightThemeOf = (theme) => {
  const r = theme.roles;
  const role = (/** @type {string} */ name) => r[name] ?? "";
  const tiles = Object.fromEntries(Object.entries(APP_TILES).map(([app, colour]) => ["app-" + app, theme.apps[colour] ?? colour]));
  return {
    name: "carlos-" + theme.id,
    canvas: { background: role("ground"), backdrop: role("scrim") },
    text: { color: role("text"), secondary: role("text2"), muted: role("text3"), accent: role("accentText") },
    color: {
      primary: role("accent"),
      "on-primary": role("onAccent"),
      "primary-soft": role("accentSoft"),
      bar: role("bar"),
      pane: role("pane"),
      surface: role("surface"),
      chrome: role("chrome"),
      raised: role("raised"),
      field: role("field"),
      hover: role("hover"),
      success: role("secure"),
      warning: role("warning"),
      danger: role("danger"),
      ...theme.apps,
      ...tiles,
    },
    border: { color: role("hover"), width: "1px" },
    shadow: { 1: role("shadow1"), 2: role("shadow2"), 3: role("shadow3"), 4: role("shadow4"), field: "none", box: role("shadow3") },
    radius: { field: "0", selector: "0", box: "0" },
    lc: {
      switch: {
        width: "44px",
        height: "22px",
        padding: "4px",
        "thumb-size": "14px",
        "border-radius": "0",
        "thumb-border-radius": "0",
        "thumb-shadow": "none",
        "track-background": role("hover"),
        "checked-track-background": role("accent"),
        "thumb-background": role("text2"),
        "thumb-checked-background": "#ffffff",
      },
      segmented: {
        "track-background": role("field"),
        "border-radius": "0",
        gap: "0",
        "track-padding": "0",
        "option-padding": "0 12px",
        "option-min-height": "32px",
        "font-size": "13px",
        "line-height": "1.3",
        "font-weight": "400",
        "selected-font-weight": "600",
        color: role("text2"),
        "hover-color": role("text"),
        "hover-background": role("hover"),
        "selected-background": role("accent"),
        "selected-color": role("onAccent"),
      },
      button: {
        "md-height": "32px",
        "md-padding-x": "14px",
        "md-font-size": "13px",
        "line-height": "1.3",
        "font-weight": "400",
        "primary-font-weight": "600",
        "border-radius": "0",
        "border-width": "0",
        shadow: "none",
        background: role("hover"),
        color: role("text"),
        "default-hover-background": role("chrome"),
        "primary-background": role("accent"),
        "primary-border-color": role("accent"),
        "primary-color": role("onAccent"),
        "primary-hover-background": "var(--color-primary-light)",
        "primary-hover-border-color": "var(--color-primary-light)",
        "disabled-opacity": "0.4",
      },
      slider: {
        height: "32px",
        "track-h": "4px",
        "thumb-size": "0",
        "thumb-border-width": "0",
        "thumb-shadow": "none",
        "border-radius": "0",
        "thumb-border-radius": "0",
        "fill-color": role("text"),
        "track-background": role("hover"),
      },
      "setting-row": {
        gap: "24px",
        "min-height": "52px",
        padding: "14px 20px",
        background: role("raised"),
        "border-width": "0",
        "text-gap": "2px",
        "label-color": role("text"),
        "description-color": role("text2"),
        "control-gap": "12px",
      },
    },
  };
};

/**
 * What a lock screen or a home is given: the theme's few colours it draws with, its app palette
 * and the lock's typeface.
 * @param {Theme} theme
 * @param {{ font: string, fontUrl: string }} face
 * @returns {PackageTheme}
 */
export const packageThemeOf = (theme, face) => ({
  id: theme.id,
  name: theme.name,
  scheme: theme.scheme,
  ground: theme.roles.ground,
  ink: theme.roles.text,
  inkDim: theme.roles.text2,
  accent: theme.roles.accent,
  onAccent: theme.roles.onAccent,
  surface: theme.roles.surface,
  raised: theme.roles.raised,
  font: face.font,
  fontUrl: face.fontUrl,
  apps: { ...theme.apps },
});

/** The design palette's own colours, by value: what an app record's hex names. @type {Map<string, string>} */
const PALETTE_BY_HEX = new Map(Object.entries(THEMES.night.apps).map(([name, value]) => [value.toLowerCase(), name]));

/**
 * An app's colour in a theme: a design palette colour becomes the theme's own (Palette's teal for
 * the Browser's cobalt), anything else stays.
 * @param {string} color
 * @param {Theme} theme
 * @returns {string}
 */
export const appColorIn = (color, theme) => {
  const name = typeof color === "string" ? PALETTE_BY_HEX.get(color.toLowerCase()) : undefined;
  return name === undefined ? color : (theme.apps[name] ?? color);
};

/** The theme the page is in, for the app colours a record names as hex (`tint`). @type {import("./themes.js").Theme} */
let current = THEMES[DEFAULT_THEME];

/** @param {Theme} theme */
export const setCurrentTheme = (theme) => {
  current = theme;
};

/**
 * An app's colour in the page's theme.
 * @param {string} color
 * @returns {string}
 */
export const tint = (color) => appColorIn(color, current);

/** Where the website runs the phone from: trycarlos.dev, and a machine's own server while working on it. @type {RegExp[]} */
const SITE_ORIGINS = [/^https:\/\/(www\.)?trycarlos\.dev$/, /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

/**
 * What the website asks of the phone it frames, or null when the message is not one: from an
 * allowed origin, `{ carlos: "look", theme?, layout? }` with known ids. Unknown ids are left out.
 * @param {string} origin
 * @param {unknown} data
 * @returns {{ theme: string, layout: string } | null}
 */
export const lookMessageOf = (origin, data) => {
  if (!SITE_ORIGINS.some((pattern) => pattern.test(origin))) return null;
  if (typeof data !== "object" || data === null || Reflect.get(data, "carlos") !== "look") return null;
  const theme = Reflect.get(data, "theme");
  const layout = Reflect.get(data, "layout");
  return {
    theme: typeof theme === "string" && Object.hasOwn(THEMES, theme) ? theme : "",
    layout: typeof layout === "string" && /^[a-z]{1,20}$/.test(layout) ? layout : "",
  };
};
