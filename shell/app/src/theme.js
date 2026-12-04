/**
 * @file The theme the page paints first (`defineApp({ theme })`), before the person's own is
 * applied: the default preset as a Light theme object (lib/theme.js `lightThemeOf`).
 */
import { DEFAULT_THEME, THEMES } from "./lib/themes.js";
import { lightThemeOf } from "./lib/theme.js";

const preset = THEMES[DEFAULT_THEME];
if (preset === undefined) throw new Error("no theme " + DEFAULT_THEME);

export default lightThemeOf(preset);
