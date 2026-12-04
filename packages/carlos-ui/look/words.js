/**
 * @file The look's date words: the weekday and month names, and the date as the faces write it.
 */

/** The days of the week, Sunday first. */
export const WEEKDAYS = Object.freeze(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);

/** The months, January first. */
export const MONTHS = Object.freeze(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);

/**
 * The date as an eyebrow: "Wednesday · 2 December", or with another separator.
 * @param {Date} date
 * @param {string} [separator]
 * @returns {string}
 */
export const dateText = (date, separator = " · ") => WEEKDAYS[date.getDay()] + separator + String(date.getDate()) + " " + MONTHS[date.getMonth()];
