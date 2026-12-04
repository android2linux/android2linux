/**
 * @file carlOS's host API as a lock screen, a home or a Light app reaches it (ARCHITECTURE.md, "The
 * host API"). carlOS injects `window.carlos` into the app's frame, which may come after the app
 * starts (the shell's iframe injects it on load), so `whenCarlos` waits for it. `follow` keeps a
 * signal on one of carlOS's values: it asks for it once and then takes every event that carries
 * it, owned by the controller that follows it. The shapes carlOS sends are checked before they
 * reach a signal (`isLines`, `isMusic`). The theme carlOS gives a look (its ground, ink, dimmed ink
 * and accent) becomes a Light theme object with `lightThemeOf`, which the look applies with Light's
 * `applyTheme`, so its stylesheet reads Light's names (`--canvas-background`, `--text-color`,
 * `--text-secondary`, `--color-primary`).
 */

/**
 * The client carlOS puts on the page.
 * @typedef {{
 *   present: boolean,
 *   ready: Promise<unknown>,
 *   can: (name: string) => boolean,
 *   request: (method: string, args?: unknown[]) => Promise<unknown>,
 *   on: (name: string, fn: (value: unknown) => void) => () => void,
 * }} Carlos
 */

/** @typedef {{ kind: string, label: string, text: string, detail: string }} Line */
/** @typedef {{ id: string, name: string, ground: string, ink: string, inkDim: string, accent: string, font: string, fontUrl: string }} Theme */
/** @typedef {{ title: string, artist: string, playing: boolean, position: number, duration: number, at: number }} Music */

/**
 * carlOS's client, once it is there; null when it has not come after `waitMs` (a page opened on
 * its own, without the dev stand-in).
 * @param {number} [waitMs]
 * @returns {Promise<Carlos | null>}
 */
export const whenCarlos = (waitMs = 3000) => new Promise((resolve) => {
  const started = Date.now();
  const look = () => {
    const found = /** @type {{ carlos?: Carlos }} */ (/** @type {unknown} */ (globalThis)).carlos;
    if (found !== undefined) resolve(found);
    else if (Date.now() - started > waitMs) resolve(null);
    else setTimeout(look, 20);
  };
  look();
});

/**
 * @param {unknown} value
 * @returns {value is Line[]}
 */
export const isLines = (value) => Array.isArray(value) && value.every((line) => typeof line === "object" && line !== null && typeof Reflect.get(line, "label") === "string");

/**
 * @param {unknown} value
 * @returns {value is Music}
 */
export const isMusic = (value) => typeof value === "object" && value !== null && typeof Reflect.get(value, "title") === "string" && typeof Reflect.get(value, "position") === "number";

/**
 * Keeps one of carlOS's values: asks for it with `method` (when given) and takes every `event`
 * that carries it, each through `take`, which decides what of it to keep. Answers the function
 * that stops following, for the controller's `$own`.
 * @param {Carlos} carlos
 * @param {{ method?: string, event: string, take: (value: unknown) => void }} what
 * @returns {Promise<() => void>}
 */
export const follow = async (carlos, { method, event, take }) => {
  const stop = carlos.on(event, take);
  if (method !== undefined) take(await carlos.request(method).catch(() => null));
  return stop;
};

/**
 * The theme carlOS gives a look as a Light theme object: the ground `canvas.background`, the ink
 * `text.color`, the dimmed ink `text.secondary`, the accent `color.primary`; its dark side the same
 * (a look pins its scheme, and Light would otherwise derive a dark side for a light theme). The
 * typeface stays the look's own (`theme.font`), set as `--font-family-base` where the look draws.
 * @param {Theme} theme
 * @returns {Record<string, unknown>}
 */
export const lightThemeOf = (theme) => {
  const colours = {
    canvas: { background: theme.ground },
    text: { color: theme.ink, secondary: theme.inkDim },
    color: { primary: theme.accent },
  };
  return { name: "carlos-" + theme.id, ...colours, dark: colours };
};
