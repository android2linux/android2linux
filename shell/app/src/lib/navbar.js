/**
 * @file The phone's bar as gestures (design/GUIDELINES.md, "The navigation bar"): Back held opens
 * the switcher, the mustache tapped twice opens it, and so does a swipe up from the bar. Pure
 * decisions over times and distances, so they are tested without a screen.
 */

/** How long Back is held before it opens the switcher, in milliseconds. */
export const HOLD_MS = 450;

/** The longest gap between two taps on the mustache that still counts as tapped twice. */
export const DOUBLE_MS = 320;

/** How far up a finger travels from the bar before it is a swipe, in pixels. */
export const SWIPE_UP = 28;

/**
 * Whether a press held this long is a hold.
 * @param {number} downAt
 * @param {number} now
 * @returns {boolean}
 */
export const held = (downAt, now) => now - downAt >= HOLD_MS;

/**
 * Whether this tap on the mustache follows the last one closely enough to be the second of two.
 * @param {number | null} lastTapAt
 * @param {number} now
 * @returns {boolean}
 */
export const secondTap = (lastTapAt, now) => lastTapAt !== null && now - lastTapAt <= DOUBLE_MS;

/**
 * Whether a finger that went down on the bar and is now here swiped up.
 * @param {number} dx
 * @param {number} dy negative when it moved up
 * @returns {boolean}
 */
export const swipedUp = (dx, dy) => -dy >= SWIPE_UP && -dy > Math.abs(dx);
