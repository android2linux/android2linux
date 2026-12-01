/**
 * @file The page's size class (design/GUIDELINES.md: Compact under 600 px, Medium to 1199, Expanded
 * from 1200) and the phone's zoom. Chromium won't make an installed app's window narrower than
 * 500 px, so the phone session gives the shell a 540 px logical screen and the page zooms itself
 * back to 360, the width the design draws a phone at.
 */

export const PHONE_WIDTH = 360;

/**
 * @param {number} width the window's width in CSS pixels
 * @returns {"compact" | "medium" | "expanded"}
 */
export const sizeOf = (width) => (width < 600 ? "compact" : width < 1200 ? "medium" : "expanded");

/**
 * @param {"compact" | "medium" | "expanded"} size
 * @param {number} width the window's width in CSS pixels
 * @returns {number}
 */
export const zoomFor = (size, width) => (size === "compact" && width > 430 ? width / PHONE_WIDTH : 1);
