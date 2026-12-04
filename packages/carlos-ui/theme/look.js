/**
 * @file The theme carlOS gives a look: the few colours a lock screen or a home draws with (its
 * ground, ink, dimmed ink and accent), as a Light theme object the look applies with Light's
 * `applyTheme`, so its stylesheet reads Light's names (`--canvas-background`, `--text-color`,
 * `--text-secondary`, `--color-primary`).
 */

/**
 * @typedef {{ id: string, name: string, ground: string, ink: string, inkDim: string, accent: string, font: string, fontUrl: string }} LookTheme
 */

/**
 * A look's theme as a Light theme object: the ground `canvas.background`, the ink `text.color`, the
 * dimmed ink `text.secondary`, the accent `color.primary`; its dark side the same (a look pins its
 * scheme, and Light would otherwise derive a dark side for a light theme). The typeface stays the
 * look's own (`theme.font`), set as `--font-family-base` where the look draws.
 * @param {LookTheme} theme
 * @returns {Record<string, unknown>}
 */
export const lookThemeOf = (theme) => {
  const colours = {
    canvas: { background: theme.ground },
    text: { color: theme.ink, secondary: theme.inkDim },
    color: { primary: theme.accent },
  };
  return { name: "carlos-" + theme.id, ...colours, dark: colours };
};
