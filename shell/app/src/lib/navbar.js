/**
 * @file The phone's bar as gestures (design/GUIDELINES.md, "The navigation bar"): Back held opens
 * the switcher, the mustache tapped twice opens it, or once when the home is already in front with
 * nothing over it, and so does a swipe up from the bar. Pure decisions over times, distances and
 * what is on screen, so they are tested without a screen.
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

/**
 * Whether one tap on the mustache opens the switcher: the home is in front, with no app, search,
 * quick settings, switcher, All apps or lock over it (Home there would do nothing).
 * @param {{ app: boolean, search: boolean, quick: boolean, switcher: boolean, list: boolean, locked: boolean }} open
 * @returns {boolean}
 */
export const homeOpensSwitcher = (open) => !open.app && !open.search && !open.quick && !open.switcher && !open.list && !open.locked;

/** How the navigation bar's three buttons sit: across its width, or together in the middle. */
export const NAV_BUTTONS = Object.freeze(/** @type {const} */ ([
  { id: "spread", name: "Spread" },
  { id: "centred", name: "Centred" },
]));

/**
 * A saved choice read into one of NAV_BUTTONS' ids; spread when unknown.
 * @param {unknown} value
 * @returns {"spread" | "centred"}
 */
export const navButtonsOf = (value) => (value === "centred" ? "centred" : "spread");
