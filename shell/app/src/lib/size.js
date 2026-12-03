/**
 * @file The page's size class (design/GUIDELINES.md: Compact under 600 px, Medium to 1199, Expanded
 * from 1200) and the phone's zoom. Chromium won't make an installed app's window narrower than
 * 500 px, so the phone session gives the shell a 540 px logical screen and the page zooms itself
 * back to 360, the width the design draws a phone at. The person's text size lays the phone out
 * narrower (larger) or wider (smaller).
 */

export const PHONE_WIDTH = 360;

/** The phone's text sizes, as the width the page lays itself out at: narrower is larger. */
export const TEXT_SIZES = Object.freeze([
  { id: "small", name: "Small", width: 400 },
  { id: "default", name: "Default", width: PHONE_WIDTH },
  { id: "large", name: "Large", width: 330 },
  { id: "larger", name: "Larger", width: 300 },
]);

/**
 * The layout width for a text size, the default's for an unknown one.
 * @param {unknown} id
 * @returns {number}
 */
export const layoutWidthOf = (id) => TEXT_SIZES.find((size) => size.id === id)?.width ?? PHONE_WIDTH;

/**
 * @param {number} width the window's width in CSS pixels
 * @returns {"compact" | "medium" | "expanded"}
 */
export const sizeOf = (width) => (width < 600 ? "compact" : width < 1200 ? "medium" : "expanded");

/**
 * @param {"compact" | "medium" | "expanded"} size
 * @param {number} width the window's width in CSS pixels
 * @param {number} [layout] the width the page lays itself out at (the text size's)
 * @returns {number}
 */
export const zoomFor = (size, width, layout = PHONE_WIDTH) => (size === "compact" && width > 430 ? width / layout : 1);
