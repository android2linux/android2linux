/** @file Times as the shell writes them: 24-hour, zero-padded. */

/** @param {number} value */
export const pad = (value) => String(value).padStart(2, "0");

/**
 * @param {Date} date
 * @returns {string}
 */
export const clockText = (date) => pad(date.getHours()) + ":" + pad(date.getMinutes());
