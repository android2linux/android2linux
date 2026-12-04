/**
 * @file The colours the bars use: a colour's relative luminance, and the dark or white text that
 * reads better on it (design/GUIDELINES.md, The bars take the app's colour). Reading the app in
 * front and binding the bars is in attach/bars.js.
 */

const DARK_TEXT = "#14161c";
export const LIGHT_TEXT = "#ffffff";

/**
 * Relative luminance of a `#rrggbb`, `#rgb` or `rgb()` colour, 0 to 1.
 * @param {string} colour
 */
export const luminance = (colour) => {
  const text = colour.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  const parts = hex !== null
    ? (hex[1].length === 3 ? [...hex[1]].map((c) => c + c) : [0, 2, 4].map((at) => hex[1].slice(at, at + 2))).map((part) => parseInt(part, 16))
    : (text.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  if (parts.length < 3) return 0;
  const [r, g, b] = parts.map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * The text that reads better on a colour: dark or white, by which contrasts more with it (Hacker
 * News' orange takes dark, cobalt white).
 * @param {string} colour
 */
export const textFor = (colour) => {
  const light = luminance(colour) + 0.05;
  return light / (luminance(DARK_TEXT) + 0.05) > 1.05 / light ? DARK_TEXT : LIGHT_TEXT;
};
